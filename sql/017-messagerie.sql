-- MYCHURCH : module 6, messagerie (privée, groupes par code, contact avec les responsables d'une église)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 016). Peut être relancé sans risque.

create table if not exists conversations (
  id       uuid primary key default gen_random_uuid(),
  type     text not null check (type in ('prive', 'groupe', 'eglise')),
  nom      text check (nom is null or char_length(nom) between 2 and 80),
  createur uuid not null references auth.users(id) on delete cascade,
  lieu_id  uuid references lieux(id) on delete cascade,        -- pour le type 'eglise'
  code     text unique,                                         -- code d'invitation d'un groupe
  cree_le  timestamptz not null default now()
);

create table if not exists participants (
  conversation_id uuid not null references conversations(id) on delete cascade,
  utilisateur     uuid not null references auth.users(id) on delete cascade,
  role            text not null default 'membre' check (role in ('admin', 'membre')),
  lu_jusqua       timestamptz not null default now(),
  ajoute_le       timestamptz not null default now(),
  primary key (conversation_id, utilisateur)
);
create index if not exists participants_user_idx on participants (utilisateur);

create table if not exists messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  auteur          uuid not null references auth.users(id) on delete cascade,
  texte           text check (texte is null or char_length(texte) between 1 and 2000),
  photo_url       text,
  retire          boolean not null default false,
  cree_le         timestamptz not null default now(),
  check (texte is not null or photo_url is not null)
);
create index if not exists messages_conv_idx on messages (conversation_id, cree_le desc);

create table if not exists messages_signalements (
  message_id  uuid not null references messages(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (message_id, utilisateur)
);

alter table conversations enable row level security;
alter table participants enable row level security;
alter table messages enable row level security;
alter table messages_signalements enable row level security;

create or replace function est_participant(p_conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from participants where conversation_id = p_conv and utilisateur = auth.uid());
$$;

create or replace function nom_public(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(concat_ws(' ',
           case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
           case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle')
  from (select p_id as id) x left join profils pr on pr.id = x.id;
$$;

-- Aucune lecture directe : tout passe par les fonctions. Seuls l'envoi de message et le signalement sont autorisés.
drop policy if exists "envoyer un message" on messages;
create policy "envoyer un message" on messages for insert to authenticated
  with check (auteur = auth.uid() and retire = false and est_participant(conversation_id));
drop policy if exists "supprimer mon message" on messages;
create policy "supprimer mon message" on messages for delete to authenticated using (auteur = auth.uid());
drop policy if exists "signaler un message" on messages_signalements;
create policy "signaler un message" on messages_signalements for insert to authenticated
  with check (utilisateur = auth.uid() and exists (select 1 from messages m where m.id = message_id and est_participant(m.conversation_id)));

-- Anti-spam et blocage
create or replace function controler_message() returns trigger language plpgsql security definer set search_path = public as $$
declare v_type text; v_autre uuid;
begin
  if (select count(*) from messages where auteur = new.auteur and cree_le > now() - interval '1 day') >= 400 then
    raise exception 'Limite atteinte : 400 messages par jour.';
  end if;
  select type into v_type from conversations where id = new.conversation_id;
  if v_type = 'prive' then
    select utilisateur into v_autre from participants where conversation_id = new.conversation_id and utilisateur <> new.auteur limit 1;
    if v_autre is null then raise exception 'Cette personne a quitté la conversation.'; end if;
    if exists (select 1 from blocages b where (b.bloqueur = new.auteur and b.bloque = v_autre) or (b.bloqueur = v_autre and b.bloque = new.auteur)) then
      raise exception 'Vous ne pouvez pas écrire à cette personne.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists controler_message on messages;
create trigger controler_message before insert on messages for each row execute function controler_message();

create or replace function masquer_message_signale() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from messages_signalements where message_id = new.message_id) >= 2 then
    update messages set retire = true where id = new.message_id;
  end if;
  return new;
end $$;
drop trigger if exists masquer_message_signale on messages_signalements;
create trigger masquer_message_signale after insert on messages_signalements for each row execute function masquer_message_signale();

-- Ouvrir (ou retrouver) une conversation privée
create or replace function ouvrir_conversation(p_autre uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_autre = auth.uid() then raise exception 'Vous ne pouvez pas vous écrire à vous-même.'; end if;
  if not exists (select 1 from auth.users where id = p_autre) then raise exception 'Utilisateur introuvable'; end if;
  if exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = p_autre) or (b.bloqueur = p_autre and b.bloque = auth.uid())) then
    raise exception 'Vous ne pouvez pas écrire à cette personne.';
  end if;
  select c.id into v from conversations c
   where c.type = 'prive'
     and exists (select 1 from participants a where a.conversation_id = c.id and a.utilisateur = auth.uid())
     and exists (select 1 from participants b where b.conversation_id = c.id and b.utilisateur = p_autre)
   limit 1;
  if v is null then
    insert into conversations (type, createur) values ('prive', auth.uid()) returning id into v;
    insert into participants (conversation_id, utilisateur, role) values (v, auth.uid(), 'membre'), (v, p_autre, 'membre');
  end if;
  return v;
end $$;
grant execute on function ouvrir_conversation(uuid) to authenticated;

-- Écrire à l'équipe d'une église (tous les responsables la reçoivent)
create or replace function contacter_eglise(p_lieu uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if not exists (select 1 from roles r where r.lieu_id = p_lieu and r.niveau = 'responsable') then
    raise exception 'Cette église n’a pas encore de responsable inscrit sur MYCHURCH.';
  end if;
  select c.id into v from conversations c where c.type = 'eglise' and c.lieu_id = p_lieu and c.createur = auth.uid() limit 1;
  if v is null then
    insert into conversations (type, createur, lieu_id) values ('eglise', auth.uid(), p_lieu) returning id into v;
    insert into participants (conversation_id, utilisateur, role) values (v, auth.uid(), 'membre');
  end if;
  -- les responsables actuels rejoignent (y compris ceux arrivés depuis)
  insert into participants (conversation_id, utilisateur, role)
    select v, r.utilisateur, 'admin' from roles r where r.lieu_id = p_lieu and r.niveau = 'responsable'
    on conflict do nothing;
  return v;
end $$;
grant execute on function contacter_eglise(uuid) to authenticated;

-- Groupes privés, rejoints avec un code
create or replace function creer_groupe(p_nom text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; v_code text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if (select count(*) from conversations where createur = auth.uid() and type = 'groupe' and cree_le > now() - interval '1 day') >= 5 then
    raise exception 'Limite atteinte : 5 groupes par jour.';
  end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from conversations where code = v_code);
  end loop;
  insert into conversations (type, nom, createur, code) values ('groupe', trim(p_nom), auth.uid(), v_code) returning id into v;
  insert into participants (conversation_id, utilisateur, role) values (v, auth.uid(), 'admin');
  return v;
end $$;
grant execute on function creer_groupe(text) to authenticated;

create or replace function rejoindre_groupe(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select id into v from conversations where type = 'groupe' and code = upper(trim(p_code));
  if v is null then raise exception 'Code inconnu.'; end if;
  if (select count(*) from participants where conversation_id = v) >= 200 then raise exception 'Ce groupe est complet (200 membres).'; end if;
  insert into participants (conversation_id, utilisateur) values (v, auth.uid()) on conflict do nothing;
  return v;
end $$;
grant execute on function rejoindre_groupe(text) to authenticated;

create or replace function quitter_conversation(p_conv uuid) returns void
language sql security definer set search_path = public as $$
  delete from participants where conversation_id = p_conv and utilisateur = auth.uid();
$$;
grant execute on function quitter_conversation(uuid) to authenticated;

create or replace function retirer_membre(p_conv uuid, p_utilisateur uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from participants where conversation_id = p_conv and utilisateur = auth.uid() and role = 'admin') then
    raise exception 'Action non autorisée';
  end if;
  if p_utilisateur = auth.uid() then raise exception 'Utilisez « Quitter ».'; end if;
  delete from participants where conversation_id = p_conv and utilisateur = p_utilisateur;
end $$;
grant execute on function retirer_membre(uuid, uuid) to authenticated;

-- Lecture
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
         (select case when m.photo_url is not null and m.texte is null then '📷 Photo' else m.texte end
            from messages m where m.conversation_id = c.id and not m.retire order by m.cree_le desc limit 1),
         coalesce((select m.cree_le from messages m where m.conversation_id = c.id and not m.retire order by m.cree_le desc limit 1), c.cree_le),
         (select count(*)::int from messages m where m.conversation_id = c.id and not m.retire and m.auteur <> auth.uid() and m.cree_le > p.lu_jusqua),
         c.lieu_id
  from participants p join conversations c on c.id = p.conversation_id
  where p.utilisateur = auth.uid()
  order by 6 desc;
$$;
grant execute on function mes_conversations() to authenticated;

create or replace function messages_conversation(p_conv uuid, p_limite int default 60)
returns table (id uuid, texte text, photo_url text, cree_le timestamptz, auteur uuid, auteur_nom text, a_moi boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.texte, m.photo_url, m.cree_le, m.auteur, nom_public(m.auteur), m.auteur = auth.uid()
    from messages m
    where m.conversation_id = p_conv and est_participant(p_conv) and not m.retire
      and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = m.auteur)
    order by m.cree_le desc
    limit least(greatest(p_limite, 1), 200)
  ) t order by cree_le;
$$;
grant execute on function messages_conversation(uuid, int) to authenticated;

create or replace function membres_conversation(p_conv uuid)
returns table (utilisateur uuid, nom text, role text)
language sql stable security definer set search_path = public as $$
  select p.utilisateur, nom_public(p.utilisateur), p.role
  from participants p where p.conversation_id = p_conv and est_participant(p_conv) order by p.ajoute_le;
$$;
grant execute on function membres_conversation(uuid) to authenticated;

create or replace function marquer_lu(p_conv uuid) returns void
language sql security definer set search_path = public as $$
  update participants set lu_jusqua = now() where conversation_id = p_conv and utilisateur = auth.uid();
$$;
grant execute on function marquer_lu(uuid) to authenticated;

create or replace function nb_messages_non_lus() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum((select count(*) from messages m where m.conversation_id = p.conversation_id and not m.retire
                         and m.auteur <> auth.uid() and m.cree_le > p.lu_jusqua)), 0)::int
  from participants p where p.utilisateur = auth.uid();
$$;
grant execute on function nb_messages_non_lus() to authenticated;

-- Photos : chemins impossibles à deviner, lecture par lien
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-messages', 'photos-messages', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "photos messages lecture" on storage.objects;
drop policy if exists "photos messages ajout" on storage.objects;
create policy "photos messages lecture" on storage.objects for select using (bucket_id = 'photos-messages');
create policy "photos messages ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-messages' and (storage.foldername(name))[1] = auth.uid()::text);
