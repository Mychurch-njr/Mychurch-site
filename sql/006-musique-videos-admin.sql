-- MYCHURCH : musique gospel, clips, profil administrateur, vidéos des églises
-- À exécuter une fois dans Supabase > SQL Editor (après 005).

-- 1. Qui est administrateur ? (niveau « central » dans la table roles)
create or replace function est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'central');
$$;

-- 2. Musique gospel et clips
create table if not exists medias (
  id         uuid primary key default gen_random_uuid(),
  type       text not null check (type in ('musique', 'clip')),
  titre      text not null,
  artiste    text,
  url        text not null,          -- lien YouTube ou fichier audio/vidéo direct (.mp3, .mp4…)
  pochette   text,                   -- image (facultatif)
  cree_par   uuid references auth.users(id) on delete set null,
  cree_le    timestamptz default now()
);
alter table medias enable row level security;
drop policy if exists "medias visibles" on medias;
drop policy if exists "admin ajoute media" on medias;
drop policy if exists "admin modifie media" on medias;
drop policy if exists "admin supprime media" on medias;
create policy "medias visibles"    on medias for select using (true);
create policy "admin ajoute media" on medias for insert with check (est_admin());
create policy "admin modifie media" on medias for update using (est_admin());
create policy "admin supprime media" on medias for delete using (est_admin());

-- 3. Vidéo liée à un événement d'église
alter table evenements add column if not exists video_url text;

-- l'administrateur peut modérer les événements (retirer une vidéo ou un événement)
drop policy if exists "admin modifie evenement" on evenements;
drop policy if exists "admin supprime evenement" on evenements;
create policy "admin modifie evenement"  on evenements for update using (est_admin());
create policy "admin supprime evenement" on evenements for delete using (est_admin());

-- 4. Vous nommer administrateur
-- D'abord : créez votre compte sur le site (page Connexion).
-- Ensuite, remplacez l'adresse ci-dessous par la vôtre et exécutez cette ligne :
-- insert into roles (utilisateur, niveau) select id, 'central' from auth.users where email = 'VOTRE-ADRESSE@exemple.com';
