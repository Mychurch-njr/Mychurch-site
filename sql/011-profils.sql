-- MYCHURCH : module 1, profils complets des utilisateurs
-- À exécuter une seule fois dans Supabase > SQL Editor. Peut être relancé sans risque.

create table if not exists profils (
  id          uuid primary key references auth.users(id) on delete cascade,
  prenom      text,
  nom         text,
  naissance   date,
  sexe        text check (sexe in ('homme', 'femme')),
  ville       text,
  lieu_id     uuid references lieux(id) on delete set null,   -- église de rattachement (facultative)
  fonction    text,
  photo_url   text,
  -- visibilité de chaque information : 'public', 'contacts' ou 'prive'
  visibilite  jsonb not null default '{"nom":"public","photo":"public","ville":"contacts","eglise":"contacts","fonction":"contacts","naissance":"prive","sexe":"prive"}'::jsonb,
  cree_le     timestamptz not null default now(),
  maj_le      timestamptz not null default now()
);
alter table profils enable row level security;

drop policy if exists "voir son profil" on profils;
drop policy if exists "creer son profil" on profils;
drop policy if exists "modifier son profil" on profils;
create policy "voir son profil"     on profils for select using (auth.uid() = id);
create policy "creer son profil"    on profils for insert with check (auth.uid() = id);
create policy "modifier son profil" on profils for update using (auth.uid() = id) with check (auth.uid() = id);

-- Profil visible par les autres : seulement les informations marquées « public »
create or replace function profil_public(p_id uuid)
returns table (id uuid, prenom text, nom text, photo_url text, ville text, lieu_id uuid, fonction text)
language sql stable security definer set search_path = public as $$
  select p.id,
         case when p.visibilite->>'nom' = 'public' then p.prenom end,
         case when p.visibilite->>'nom' = 'public' then p.nom end,
         case when p.visibilite->>'photo' = 'public' then p.photo_url end,
         case when p.visibilite->>'ville' = 'public' then p.ville end,
         case when p.visibilite->>'eglise' = 'public' then p.lieu_id end,
         case when p.visibilite->>'fonction' = 'public' then p.fonction end
  from profils p where p.id = p_id;
$$;
grant execute on function profil_public(uuid) to anon, authenticated;

-- Photos de profil : chacun écrit uniquement dans son propre dossier
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-profils', 'photos-profils', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "photos profils lecture" on storage.objects;
drop policy if exists "photos profils ajout" on storage.objects;
drop policy if exists "photos profils modification" on storage.objects;
drop policy if exists "photos profils suppression" on storage.objects;
create policy "photos profils lecture" on storage.objects for select using (bucket_id = 'photos-profils');
create policy "photos profils ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-profils' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos profils modification" on storage.objects for update to authenticated
  using (bucket_id = 'photos-profils' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos profils suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'photos-profils' and (storage.foldername(name))[1] = auth.uid()::text);
