-- MYCHURCH module 15 : playlists, chorales (extras musique)
-- À exécuter une fois dans Supabase > SQL Editor (après 025).

create table if not exists playlists (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  nom         text not null check (char_length(nom) between 1 and 80),
  publique    boolean not null default false,
  cree_le     timestamptz default now()
);
create table if not exists playlist_titres (
  playlist  uuid not null references playlists(id) on delete cascade,
  media     uuid not null references medias(id) on delete cascade,
  ajoute_le timestamptz default now(),
  primary key (playlist, media)
);
alter table playlists enable row level security;
alter table playlist_titres enable row level security;

drop policy if exists "playlists lecture" on playlists;
drop policy if exists "playlists gestion" on playlists;
create policy "playlists lecture" on playlists for select using (publique or utilisateur = auth.uid());
create policy "playlists gestion" on playlists for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());

drop policy if exists "titres lecture" on playlist_titres;
drop policy if exists "titres gestion" on playlist_titres;
create policy "titres lecture" on playlist_titres for select
  using (exists (select 1 from playlists p where p.id = playlist and (p.publique or p.utilisateur = auth.uid())));
create policy "titres gestion" on playlist_titres for all to authenticated
  using (exists (select 1 from playlists p where p.id = playlist and p.utilisateur = auth.uid()))
  with check (exists (select 1 from playlists p where p.id = playlist and p.utilisateur = auth.uid()));

create or replace function limiter_playlists() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'playlists' then
    if (select count(*) from playlists where utilisateur = new.utilisateur) >= 30 then raise exception 'Limite de 30 playlists atteinte.'; end if;
  else
    if (select count(*) from playlist_titres where playlist = new.playlist) >= 200 then raise exception 'Limite de 200 titres par playlist atteinte.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists lim_playlists on playlists;
create trigger lim_playlists before insert on playlists for each row execute function limiter_playlists();
drop trigger if exists lim_titres on playlist_titres;
create trigger lim_titres before insert on playlist_titres for each row execute function limiter_playlists();

-- Chorales des églises
create table if not exists chorales (
  id          uuid primary key default gen_random_uuid(),
  lieu_id     uuid not null references lieux(id) on delete cascade,
  nom         text not null check (char_length(nom) between 2 and 100),
  description text check (char_length(description) <= 1000),
  cree_le     timestamptz default now()
);
create table if not exists chorale_morceaux (
  id        uuid primary key default gen_random_uuid(),
  chorale   uuid not null references chorales(id) on delete cascade,
  titre     text not null check (char_length(titre) between 1 and 120),
  url       text not null,
  cree_le   timestamptz default now()
);
alter table chorales enable row level security;
alter table chorale_morceaux enable row level security;
drop policy if exists "chorales lecture" on chorales;
drop policy if exists "chorales gestion" on chorales;
drop policy if exists "morceaux lecture" on chorale_morceaux;
drop policy if exists "morceaux gestion" on chorale_morceaux;
create policy "chorales lecture" on chorales for select using (true);
create policy "chorales gestion" on chorales for all to authenticated using (gere_lieu(lieu_id) or est_admin()) with check (gere_lieu(lieu_id));
create policy "morceaux lecture" on chorale_morceaux for select using (true);
create policy "morceaux gestion" on chorale_morceaux for all to authenticated
  using (exists (select 1 from chorales c where c.id = chorale and (gere_lieu(c.lieu_id) or est_admin())))
  with check (exists (select 1 from chorales c where c.id = chorale and gere_lieu(c.lieu_id)));
