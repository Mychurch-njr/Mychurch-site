-- MYCHURCH : schéma de base de données (PostgreSQL + PostGIS)
-- À coller dans l'éditeur SQL de Supabase (SQL Editor > New query > Run).

-- 1. Activer la géolocalisation
create extension if not exists postgis;

-- 2. Référentiels
create table religions (
  id    text primary key,            -- 'chr', 'isl', 'jud', 'hin', 'bou', 'aut'
  nom   text not null
);

create table organisations (          -- réseaux qui ont plusieurs branches (CEPAC, CBCO…)
  id          uuid primary key default gen_random_uuid(),
  nom         text not null,
  religion_id text references religions(id),
  site_web    text,
  cree_le     timestamptz default now()
);

-- 3. Lieux de culte
create type statut_verif as enum ('en_attente', 'verifie', 'suspendu', 'refuse');

create table lieux (
  id              uuid primary key default gen_random_uuid(),
  nom             text not null,
  organisation_id uuid references organisations(id),     -- vide si lieu indépendant
  religion_id     text not null references religions(id),
  confession      text,
  denomination    text,
  pays            text not null default 'RD Congo',
  ville           text not null,
  commune         text,
  quartier        text,
  avenue          text,
  position        geography(Point, 4326),                -- coordonnées GPS
  telephone       text,
  email           text,
  horaires        text,
  langues         text,
  presentation    text,
  statut          statut_verif not null default 'en_attente',
  cree_par        uuid references auth.users(id),
  cree_le         timestamptz default now(),
  modifie_le      timestamptz default now()
);
create index lieux_position_idx on lieux using gist (position);
create index lieux_ville_commune_idx on lieux (ville, commune);

-- 4. Propositions envoyées par le formulaire « Proposer un lieu »
create table propositions (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null,
  religion_id text references religions(id),
  confession  text,
  ville       text not null,
  commune     text not null,
  quartier    text,
  avenue      text,
  telephone   text,
  horaires    text,
  presentation text,
  propose_par_responsable boolean default false,
  auteur      uuid references auth.users(id),
  statut      statut_verif not null default 'en_attente',
  cree_le     timestamptz default now()
);

-- 5. Avis, événements, abonnements
create table avis (
  id        uuid primary key default gen_random_uuid(),
  lieu_id   uuid not null references lieux(id) on delete cascade,
  auteur    uuid not null references auth.users(id),
  note      int not null check (note between 1 and 5),
  texte     text,
  modere    boolean default false,          -- visible seulement après modération
  cree_le   timestamptz default now(),
  unique (lieu_id, auteur)                  -- un avis par personne et par lieu
);

create table evenements (
  id        uuid primary key default gen_random_uuid(),
  lieu_id   uuid not null references lieux(id) on delete cascade,
  titre     text not null,
  type      text,                           -- Culte, Prière, Conférence, Direct…
  debut     timestamptz not null,
  fin       timestamptz,
  description text
);

create table abonnements (
  utilisateur uuid references auth.users(id) on delete cascade,
  lieu_id     uuid references lieux(id) on delete cascade,
  cree_le     timestamptz default now(),
  primary key (utilisateur, lieu_id)
);

-- 6. Rôles d'administration (4 niveaux du cahier des charges)
create type niveau_admin as enum ('central', 'national', 'local', 'responsable');
create table roles (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  niveau      niveau_admin not null,
  pays        text,          -- pour 'national' et 'local'
  zone        text,          -- commune ou province pour 'local'
  lieu_id     uuid references lieux(id)    -- pour 'responsable'
);
alter table roles enable row level security;
create policy "voir ses roles" on roles for select using (auth.uid() = utilisateur);

-- 7. Sécurité : chacun ne voit que ce qu'il a le droit de voir
alter table lieux        enable row level security;
alter table propositions enable row level security;
alter table avis         enable row level security;
alter table evenements   enable row level security;
alter table abonnements  enable row level security;

create policy "lieux publics visibles"     on lieux for select using (statut in ('verifie', 'en_attente'));
create policy "evenements visibles"        on evenements for select using (true);
create policy "avis moderes visibles"      on avis for select using (modere);
create policy "proposer un lieu"           on propositions for insert with check (true);
create policy "ecrire son avis"            on avis for insert with check (auth.uid() = auteur);
create policy "gerer ses abonnements"      on abonnements for all using (auth.uid() = utilisateur);

-- 8. Recherche par proximité : lieux à moins de X km d'un point
create or replace function lieux_proches(lat double precision, lng double precision, rayon_km double precision)
returns table (id uuid, nom text, religion_id text, distance_km double precision)
language sql stable as $$
  select l.id, l.nom, l.religion_id,
         st_distance(l.position, st_makepoint(lng, lat)::geography) / 1000 as distance_km
  from lieux l
  where l.statut in ('verifie', 'en_attente')
    and st_dwithin(l.position, st_makepoint(lng, lat)::geography, rayon_km * 1000)
  order by distance_km;
$$;

-- 9. Données de départ
insert into religions (id, nom) values
  ('chr', 'Christianisme'), ('isl', 'Islam'), ('jud', 'Judaïsme'),
  ('hin', 'Hindouisme'), ('bou', 'Bouddhisme'), ('aut', 'Autres spiritualités');

-- Exemple d'ajout d'un lieu (longitude d'abord, puis latitude) :
-- insert into lieux (nom, religion_id, confession, ville, commune, quartier, avenue, position)
-- values ('Église CEPAC Bandal', 'chr', 'Protestantisme', 'Kinshasa', 'Bandalungwa', 'Moulaert',
--         'Av. Kasa-Vubu', st_makepoint(15.2862, -4.3405)::geography);
