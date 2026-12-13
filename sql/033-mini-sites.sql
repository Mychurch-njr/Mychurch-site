-- MYCHURCH module 28 : mini-sites des églises (version gratuite : adresse /mini-site?e=nom, sans nom de domaine payant)
-- À exécuter une fois dans Supabase > SQL Editor (après 032).

create table if not exists minisites (
  lieu_id   uuid primary key references lieux(id) on delete cascade,
  slug      text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  actif     boolean not null default true,
  histoire  text check (char_length(histoire) <= 3000),
  vision    text check (char_length(vision) <= 1500),
  mission   text check (char_length(mission) <= 1500),
  couleur   text not null default '#16348C' check (couleur ~ '^#[0-9A-Fa-f]{6}$'),
  mis_a_jour timestamptz not null default now()
);
create table if not exists predications (
  id         uuid primary key default gen_random_uuid(),
  lieu_id    uuid not null references lieux(id) on delete cascade,
  titre      text not null check (char_length(titre) between 3 and 120),
  predicateur text check (char_length(predicateur) <= 100),
  jour       date not null default current_date,
  url        text not null check (url ~* '^https://'),
  cree_le    timestamptz not null default now()
);
alter table minisites enable row level security;
alter table predications enable row level security;

drop policy if exists "minisites lecture" on minisites;
drop policy if exists "minisites gestion" on minisites;
drop policy if exists "predications lecture" on predications;
drop policy if exists "predications gestion" on predications;
create policy "minisites lecture" on minisites for select using (actif or gere_lieu(lieu_id));
create policy "minisites gestion" on minisites for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id));
create policy "predications lecture" on predications for select using (true);
create policy "predications gestion" on predications for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id));

create or replace function minisite_touch() returns trigger language plpgsql as $$ begin new.mis_a_jour := now(); return new; end $$;
drop trigger if exists minisite_touch_t on minisites;
create trigger minisite_touch_t before update on minisites for each row execute function minisite_touch();

-- Lien du mini-site d'une église (pour la fiche publique)
create or replace function slug_minisite(p_lieu uuid) returns text
language sql stable security definer set search_path = public as $$
  select slug from minisites where lieu_id = p_lieu and actif;
$$;
grant execute on function slug_minisite(uuid) to anon, authenticated;
