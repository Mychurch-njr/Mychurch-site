-- 043 : messages vocaux qui disparaissent après écoute (économie de stockage)
-- À exécuter une fois dans Supabase > SQL Editor.

-- 1. Colonnes
alter table messages add column if not exists audio_chemin text;
alter table messages add column if not exists audio_duree int;
alter table messages add column if not exists audio_efface boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_audio_duree_check') then
    alter table messages add constraint messages_audio_duree_check check (audio_duree is null or audio_duree between 1 and 60);
  end if;
end $$;

-- Un message doit contenir du texte, une photo ou un vocal
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'messages'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%photo_url%' loop
    execute format('alter table messages drop constraint %I', c.conname);
  end loop;
end $$;
alter table messages drop constraint if exists messages_contenu_check;
alter table messages add constraint messages_contenu_check
  check (texte is not null or photo_url is not null or audio_chemin is not null or audio_efface);

-- Le fichier doit se trouver dans le dossier de la conversation et de l'auteur
create or replace function messages_verifier_audio() returns trigger language plpgsql as $$
begin
  if new.audio_chemin is not null and tg_op = 'INSERT' then
    if new.audio_chemin not like new.conversation_id::text || '/' || new.auteur::text || '/%' then
      raise exception 'Fichier audio invalide';
    end if;
    if new.audio_duree is null then raise exception 'Durée audio manquante'; end if;
  end if;
  return new;
end $$;
drop trigger if exists messages_verifier_audio on messages;
create trigger messages_verifier_audio before insert on messages for each row execute function messages_verifier_audio();

-- 2. Écoutes
create table if not exists audios_ecoutes (
  message_id  uuid not null references messages(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  ecoute_le   timestamptz not null default now(),
  primary key (message_id, utilisateur)
);
alter table audios_ecoutes enable row level security;
-- aucun accès direct : tout passe par les fonctions ci-dessous

-- 3. Stockage privé, fichiers très légers
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audios-messages', 'audios-messages', false, 1048576,
        array['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do update set public = false, file_size_limit = 1048576;
drop policy if exists "audios messages lecture" on storage.objects;
drop policy if exists "audios messages ajout" on storage.objects;
create policy "audios messages lecture" on storage.objects for select to authenticated
  using (bucket_id = 'audios-messages' and est_participant(((storage.foldername(name))[1])::uuid));
create policy "audios messages ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'audios-messages' and (storage.foldername(name))[2] = auth.uid()::text
              and est_participant(((storage.foldername(name))[1])::uuid));

-- 4. Effacement d'un fichier vocal
create or replace function effacer_audio_interne(p_message uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_chemin text;
begin
  select audio_chemin into v_chemin from messages where id = p_message and not audio_efface;
  if v_chemin is null then return; end if;
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'audios-messages' and name = v_chemin;
  exception when others then null;
  end;
  update messages set audio_efface = true, audio_chemin = null where id = p_message;
end $$;
revoke all on function effacer_audio_interne(uuid) from public, anon, authenticated;

-- 5. Écouter : enregistre l'écoute et donne le chemin du fichier
create or replace function ecouter_audio(p_message uuid) returns text
language plpgsql security definer set search_path = public as $$
declare m messages%rowtype;
begin
  select * into m from messages where id = p_message;
  if m.id is null or not est_participant(m.conversation_id) then raise exception 'Message introuvable'; end if;
  if m.auteur = auth.uid() then raise exception 'Vous ne pouvez pas réécouter votre propre message'; end if;
  if m.audio_efface or m.audio_chemin is null then raise exception 'Ce message vocal a disparu'; end if;
  if exists (select 1 from audios_ecoutes where message_id = p_message and utilisateur = auth.uid()) then
    raise exception 'Message déjà écouté : il ne peut plus être réécouté';
  end if;
  insert into audios_ecoutes (message_id, utilisateur) values (p_message, auth.uid());
  return m.audio_chemin;
end $$;
grant execute on function ecouter_audio(uuid) to authenticated;

-- Tous les autres participants ont-ils écouté ?
create or replace function audio_tous_ont_ecoute(p_message uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from messages m
    join participants p on p.conversation_id = m.conversation_id and p.utilisateur <> m.auteur
    where m.id = p_message
      and not exists (select 1 from audios_ecoutes e where e.message_id = m.id and e.utilisateur = p.utilisateur));
$$;
revoke all on function audio_tous_ont_ecoute(uuid) from public, anon, authenticated;

-- Fin de l'écoute : efface le fichier si tout le monde l'a écouté
create or replace function finir_ecoute_audio(p_message uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from audios_ecoutes where message_id = p_message and utilisateur = auth.uid()) then return; end if;
  if audio_tous_ont_ecoute(p_message) then perform effacer_audio_interne(p_message); end if;
end $$;
grant execute on function finir_ecoute_audio(uuid) to authenticated;

-- Nettoyage : écoutés par tous (depuis plus de 2 min) ou vieux de plus de 7 jours
create or replace function purger_audios() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select m.id from messages m
           where m.audio_chemin is not null and not m.audio_efface
             and (m.cree_le < now() - interval '7 days'
                  or (audio_tous_ont_ecoute(m.id)
                      and (select max(e.ecoute_le) from audios_ecoutes e where e.message_id = m.id) < now() - interval '2 minutes'))
           limit 200 loop
    perform effacer_audio_interne(r.id); n := n + 1;
  end loop;
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'audios-messages' and created_at < now() - interval '8 days';
  exception when others then null;
  end;
  return n;
end $$;
grant execute on function purger_audios() to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-audios';
    perform cron.schedule('purge-audios', '*/15 * * * *', 'select purger_audios()');
  end if;
exception when others then null;
end $$;

-- 6. Lecture des messages (avec l'état du vocal)
create or replace function messages_conversation_v2(p_conv uuid, p_limite int default 100)
returns table (id uuid, texte text, photo_url text, cree_le timestamptz, auteur uuid, auteur_nom text, a_moi boolean,
               audio_duree int, audio_etat text)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.texte, m.photo_url, m.cree_le, m.auteur, nom_public(m.auteur), m.auteur = auth.uid(),
           m.audio_duree,
           case
             when m.audio_duree is null and not m.audio_efface then null
             when m.audio_efface then 'efface'
             when m.auteur = auth.uid() then 'envoye'
             when exists (select 1 from audios_ecoutes e where e.message_id = m.id and e.utilisateur = auth.uid()) then 'ecoute'
             else 'a_ecouter'
           end
    from messages m
    where m.conversation_id = p_conv and est_participant(p_conv) and not m.retire
      and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = m.auteur)
    order by m.cree_le desc
    limit least(greatest(p_limite, 1), 200)
  ) t order by cree_le;
$$;
grant execute on function messages_conversation_v2(uuid, int) to authenticated;

-- 7. Aperçu dans la liste des conversations
create or replace function mes_conversations()
returns table (id uuid, type text, titre text, code text, dernier_texte text, dernier_le timestamptz, non_lus int, lieu_id uuid)
language sql stable security definer set search_path = public as $$
  select c.id, c.type,
         case c.type
           when 'groupe' then c.nom
           when 'eglise' then case when c.createur = auth.uid() then (select l.nom from lieux l where l.id = c.lieu_id)
                                   else nom_public(c.createur) || ' · ' || coalesce((select l.nom from lieux l where l.id = c.lieu_id), 'Église') end
           else coalesce((select nom_public(o.utilisateur) from participants o where o.conversation_id = c.id and o.utilisateur <> auth.uid() limit 1), 'Conversation terminée')
         end,
         case when c.type = 'groupe' then c.code end,
         (select case when m.texte is null and m.photo_url is not null then '📷 Photo'
                      when m.texte is null and m.audio_duree is not null then '🎤 Message vocal'
                      else m.texte end
            from messages m where m.conversation_id = c.id and not m.retire order by m.cree_le desc limit 1),
         coalesce((select m.cree_le from messages m where m.conversation_id = c.id and not m.retire order by m.cree_le desc limit 1), c.cree_le),
         (select count(*)::int from messages m where m.conversation_id = c.id and not m.retire and m.auteur <> auth.uid() and m.cree_le > p.lu_jusqua),
         c.lieu_id
  from participants p join conversations c on c.id = p.conversation_id
  where p.utilisateur = auth.uid()
  order by 6 desc;
$$;
grant execute on function mes_conversations() to authenticated;

-- 8. Si l'auteur supprime son message, le fichier vocal est effacé aussi
create or replace function messages_effacer_audio_suppression() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.audio_chemin is not null then
    begin
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'audios-messages' and name = old.audio_chemin;
    exception when others then null;
    end;
  end if;
  return old;
end $$;
drop trigger if exists messages_effacer_audio_suppression on messages;
create trigger messages_effacer_audio_suppression before delete on messages for each row execute function messages_effacer_audio_suppression();
