-- 044 : stories (photos visibles 24 h)
-- Personnes adultes : visibles par leurs amis. Églises (responsables) : visibles par tous.
-- À exécuter une fois dans Supabase > SQL Editor.

create table if not exists stories (
  id        uuid primary key default gen_random_uuid(),
  auteur    uuid not null references auth.users(id) on delete cascade,
  lieu_id   uuid references lieux(id) on delete cascade,      -- story publiée au nom d'une église
  chemin    text not null,
  url       text not null check (url ~* '^https://'),
  legende   text check (legende is null or char_length(legende) <= 200),
  cree_le   timestamptz not null default now(),
  expire_le timestamptz not null default now() + interval '24 hours'
);
create index if not exists stories_expire_idx on stories (expire_le);
create index if not exists stories_auteur_idx on stories (auteur, cree_le desc);
create index if not exists stories_lieu_idx on stories (lieu_id, cree_le desc);
alter table stories enable row level security;   -- aucun accès direct : tout passe par les fonctions

create table if not exists stories_vues (
  story_id    uuid not null references stories(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  vu_le       timestamptz not null default now(),
  primary key (story_id, utilisateur)
);
alter table stories_vues enable row level security;

-- Stockage : photos légères, chemins impossibles à deviner
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stories', 'stories', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "stories lecture" on storage.objects;
drop policy if exists "stories ajout" on storage.objects;
create policy "stories lecture" on storage.objects for select using (bucket_id = 'stories');
create policy "stories ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);

-- Qui peut voir une story ?
create or replace function story_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from stories s
    where s.id = p_id and s.expire_le > now()
      and (
        (s.lieu_id is not null and exists (select 1 from lieux l where l.id = s.lieu_id and l.statut = 'verifie'))
        or (auth.uid() is not null and (s.auteur = auth.uid() or (s.lieu_id is null and sont_amis(s.auteur, auth.uid()))))
      )
      and not exists (select 1 from blocages b
                      where (b.bloqueur = auth.uid() and b.bloque = s.auteur) or (b.bloque = auth.uid() and b.bloqueur = s.auteur))
  );
$$;
grant execute on function story_visible(uuid) to anon, authenticated;

-- Publier
create or replace function publier_story(p_chemin text, p_url text, p_legende text default null, p_lieu uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' then raise exception 'Fichier invalide'; end if;
  if p_lieu is not null then
    if not gere_lieu(p_lieu) then raise exception 'Vous ne gérez pas cette église'; end if;
  else
    if est_mineur(auth.uid()) then raise exception 'Les stories ne sont pas disponibles pour les comptes de moins de 18 ans'; end if;
  end if;
  if (select count(*) from stories where auteur = auth.uid() and cree_le > now() - interval '24 hours') >= 15 then
    raise exception 'Limite de 15 stories par 24 h atteinte';
  end if;
  insert into stories (auteur, lieu_id, chemin, url, legende)
  values (auth.uid(), p_lieu, p_chemin, p_url, nullif(trim(p_legende), '')) returning id into v_id;
  return v_id;
end $$;
grant execute on function publier_story(text, text, text, uuid) to authenticated;

-- Barre de stories : un rond par personne ou église
create or replace function stories_actives()
returns table (cle text, nom text, photo text, est_eglise boolean, lieu_id uuid, auteur uuid, nb int, derniere timestamptz, tout_vu boolean, miniature text)
language sql stable security definer set search_path = public as $$
  with v as (
    select s.*, case when s.lieu_id is not null then 'l:' || s.lieu_id::text else 'u:' || s.auteur::text end as k
    from stories s where story_visible(s.id)
  )
  select v.k,
         case when max(v.lieu_id::text) is not null then (select l.nom from lieux l where l.id = max(v.lieu_id::text)::uuid)
              else nom_public(max(v.auteur::text)::uuid) end,
         case when max(v.lieu_id::text) is not null then (select l.photo_url from lieux l where l.id = max(v.lieu_id::text)::uuid)
              else (select pr.photo_url from profils pr where pr.id = max(v.auteur::text)::uuid and pr.visibilite->>'photo' = 'public') end,
         max(v.lieu_id::text) is not null,
         max(v.lieu_id::text)::uuid,
         max(v.auteur::text)::uuid,
         count(*)::int,
         max(v.cree_le),
         coalesce(bool_and(v.auteur = auth.uid() or exists (select 1 from stories_vues sv where sv.story_id = v.id and sv.utilisateur = auth.uid())), false),
         (array_agg(v.url order by v.cree_le desc))[1]
  from v group by v.k
  order by 9 asc, 8 desc
  limit 60;
$$;
grant execute on function stories_actives() to anon, authenticated;

-- Contenu d'un groupe de stories
create or replace function stories_groupe(p_cle text)
returns table (id uuid, url text, legende text, cree_le timestamptz, expire_le timestamptz, vu boolean, peut_gerer boolean, nb_vues int)
language sql stable security definer set search_path = public as $$
  select s.id, s.url, s.legende, s.cree_le, s.expire_le,
         (s.auteur = auth.uid() or exists (select 1 from stories_vues sv where sv.story_id = s.id and sv.utilisateur = auth.uid())),
         (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))),
         case when s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))
              then (select count(*)::int from stories_vues sv where sv.story_id = s.id) end
  from stories s
  where story_visible(s.id)
    and (case when s.lieu_id is not null then 'l:' || s.lieu_id::text else 'u:' || s.auteur::text end) = p_cle
  order by s.cree_le asc;
$$;
grant execute on function stories_groupe(text) to anon, authenticated;

-- Marquer comme vue
create or replace function voir_story(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not story_visible(p_id) then return; end if;
  if exists (select 1 from stories where id = p_id and auteur = auth.uid()) then return; end if;
  insert into stories_vues (story_id, utilisateur) values (p_id, auth.uid()) on conflict do nothing;
end $$;
grant execute on function voir_story(uuid) to authenticated;

-- Supprimer (auteur ou responsable de l'église)
create or replace function supprimer_story(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s stories%rowtype;
begin
  select * into s from stories where id = p_id;
  if s.id is null then return; end if;
  if not (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))) then raise exception 'Non autorisé'; end if;
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'stories' and name = s.chemin;
  exception when others then null;
  end;
  delete from stories where id = p_id;
end $$;
grant execute on function supprimer_story(uuid) to authenticated;

-- Nettoyage des stories expirées (lignes + fichiers)
create or replace function purger_stories() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, chemin from stories where expire_le < now() limit 200 loop
    begin
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'stories' and name = r.chemin;
    exception when others then null;
    end;
    delete from stories where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function purger_stories() to anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-stories';
    perform cron.schedule('purge-stories', '*/30 * * * *', 'select purger_stories()');
  end if;
exception when others then null;
end $$;
