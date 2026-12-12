-- MYCHURCH : module 26, gestion interne des églises (registre des membres et présences)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 018). Peut être relancé sans risque.
-- Données PRIVÉES de l'église : visibles uniquement par ses responsables (et l'administration centrale).

create table if not exists registre_membres (
  id            uuid primary key default gen_random_uuid(),
  lieu_id       uuid not null references lieux(id) on delete cascade,
  prenom        text not null check (char_length(prenom) between 1 and 80),
  nom           text not null check (char_length(nom) between 1 and 80),
  sexe          text check (sexe in ('M', 'F')),
  naissance     date,
  telephone     text check (telephone is null or char_length(telephone) <= 40),
  adresse       text check (adresse is null or char_length(adresse) <= 200),
  departement   text check (departement is null or char_length(departement) <= 80),
  statut        text not null default 'actif' check (statut in ('actif', 'visiteur', 'ancien')),
  date_adhesion date,
  notes         text check (notes is null or char_length(notes) <= 500),
  cree_le       timestamptz not null default now()
);
create index if not exists registre_lieu_idx on registre_membres (lieu_id, nom);

create table if not exists seances_presence (
  id         uuid primary key default gen_random_uuid(),
  lieu_id    uuid not null references lieux(id) on delete cascade,
  titre      text not null check (char_length(titre) between 1 and 120),
  jour       date not null default current_date,
  visiteurs  int not null default 0 check (visiteurs between 0 and 100000),
  cree_le    timestamptz not null default now()
);
create index if not exists seances_lieu_idx on seances_presence (lieu_id, jour desc);

create table if not exists presences (
  seance_id uuid not null references seances_presence(id) on delete cascade,
  membre_id uuid not null references registre_membres(id) on delete cascade,
  primary key (seance_id, membre_id)
);

alter table registre_membres enable row level security;
alter table seances_presence enable row level security;
alter table presences enable row level security;

drop policy if exists "gestion registre" on registre_membres;
create policy "gestion registre" on registre_membres for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id));
drop policy if exists "gestion seances" on seances_presence;
create policy "gestion seances" on seances_presence for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id));
drop policy if exists "gestion presences" on presences;
create policy "gestion presences" on presences for all to authenticated
  using (exists (select 1 from seances_presence s where s.id = seance_id and gere_lieu(s.lieu_id)))
  with check (
    exists (select 1 from seances_presence s where s.id = seance_id and gere_lieu(s.lieu_id))
    and exists (select 1 from registre_membres m join seances_presence s on s.lieu_id = m.lieu_id where m.id = membre_id and s.id = seance_id)
  );
