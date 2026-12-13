-- MYCHURCH module 9 : gestion financière interne des églises (privée)
-- À exécuter une fois dans Supabase > SQL Editor (après 028).
-- Simple comptabilité de caisse : aucune transaction d'argent réelle ne passe par la plateforme.

create table if not exists finances_operations (
  id          uuid primary key default gen_random_uuid(),
  lieu_id     uuid not null references lieux(id) on delete cascade,
  type        text not null check (type in ('recette', 'depense')),
  categorie   text not null check (char_length(categorie) between 2 and 40),
  montant     numeric(14,2) not null check (montant > 0),
  devise      text not null default 'USD' check (devise in ('USD', 'CDF', 'EUR')),
  jour        date not null default current_date,
  description text check (char_length(description) <= 500),
  statut      text not null default 'validee' check (statut in ('en_attente', 'validee', 'refusee', 'annulee')),
  saisi_par   uuid references auth.users(id) on delete set null,
  decide_par  uuid references auth.users(id) on delete set null,
  decide_le   timestamptz,
  motif       text,
  cree_le     timestamptz not null default now()
);
create index if not exists finances_ops_idx on finances_operations (lieu_id, jour desc);

create table if not exists finances_budgets (
  id         uuid primary key default gen_random_uuid(),
  lieu_id    uuid not null references lieux(id) on delete cascade,
  annee      int not null check (annee between 2000 and 2100),
  categorie  text not null check (char_length(categorie) between 2 and 40),
  montant    numeric(14,2) not null check (montant >= 0),
  devise     text not null default 'USD' check (devise in ('USD', 'CDF', 'EUR')),
  unique (lieu_id, annee, categorie, devise)
);

create table if not exists finances_journal (
  id        bigint generated always as identity primary key,
  lieu_id   uuid not null,
  operation uuid,
  acteur    uuid,
  action    text not null,
  detail    text,
  quand     timestamptz not null default now()
);

alter table finances_operations enable row level security;
alter table finances_budgets enable row level security;
alter table finances_journal enable row level security;

drop policy if exists "fin ops lecture" on finances_operations;
drop policy if exists "fin ops ajout" on finances_operations;
drop policy if exists "fin budgets" on finances_budgets;
drop policy if exists "fin journal lecture" on finances_journal;
create policy "fin ops lecture" on finances_operations for select to authenticated using (gere_lieu(lieu_id));
create policy "fin ops ajout" on finances_operations for insert to authenticated with check (gere_lieu(lieu_id) and saisi_par = auth.uid());
create policy "fin budgets" on finances_budgets for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id));
create policy "fin journal lecture" on finances_journal for select to authenticated using (gere_lieu(lieu_id));
-- Pas de modification ni de suppression directe des opérations : tout passe par les fonctions ci-dessous (traçabilité).

-- Nombre de responsables de l'église (pour le double contrôle)
create or replace function nb_responsables(p_lieu uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from roles where lieu_id = p_lieu and niveau = 'responsable';
$$;
grant execute on function nb_responsables(uuid) to authenticated;

-- À l'enregistrement : une dépense s'il y a plusieurs responsables attend la validation d'un autre responsable
create or replace function fin_avant_ajout() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.saisi_par := auth.uid();
  if new.type = 'depense' and nb_responsables(new.lieu_id) >= 2 then new.statut := 'en_attente';
  else new.statut := 'validee'; new.decide_par := auth.uid(); new.decide_le := now(); end if;
  new.motif := null;
  return new;
end $$;
drop trigger if exists fin_avant on finances_operations;
create trigger fin_avant before insert on finances_operations for each row execute function fin_avant_ajout();

create or replace function fin_apres_ajout() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into finances_journal (lieu_id, operation, acteur, action, detail)
  values (new.lieu_id, new.id, auth.uid(), 'saisie', new.type || ' ' || new.montant || ' ' || new.devise || ' · ' || new.categorie || ' · ' || new.statut);
  return new;
end $$;
drop trigger if exists fin_apres on finances_operations;
create trigger fin_apres after insert on finances_operations for each row execute function fin_apres_ajout();

-- Validation / refus d'une dépense (autre personne que celle qui l'a saisie) ; annulation d'une opération validée (motif obligatoire)
create or replace function decider_operation(p_id uuid, p_action text, p_motif text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o finances_operations;
begin
  select * into o from finances_operations where id = p_id;
  if not found or not gere_lieu(o.lieu_id) then raise exception 'Action non autorisée'; end if;
  if p_action in ('validee', 'refusee') then
    if o.statut <> 'en_attente' then raise exception 'Cette dépense n''est plus en attente.'; end if;
    if o.saisi_par = auth.uid() then raise exception 'La validation doit être faite par un autre responsable.'; end if;
    if p_action = 'refusee' and coalesce(trim(p_motif), '') = '' then raise exception 'Indiquez le motif du refus.'; end if;
    update finances_operations set statut = p_action, decide_par = auth.uid(), decide_le = now(), motif = nullif(trim(p_motif), '') where id = p_id;
  elsif p_action = 'annulee' then
    if o.statut not in ('validee', 'en_attente') then raise exception 'Opération non annulable.'; end if;
    if coalesce(trim(p_motif), '') = '' then raise exception 'Indiquez le motif de l''annulation.'; end if;
    update finances_operations set statut = 'annulee', decide_par = auth.uid(), decide_le = now(), motif = trim(p_motif) where id = p_id;
  else raise exception 'Action inconnue'; end if;
  insert into finances_journal (lieu_id, operation, acteur, action, detail) values (o.lieu_id, p_id, auth.uid(), p_action, coalesce(trim(p_motif), ''));
end $$;
grant execute on function decider_operation(uuid, text, text) to authenticated;

-- Rapport annuel par mois et par devise (opérations validées uniquement)
create or replace function rapport_finances(p_lieu uuid, p_annee int)
returns table (mois int, devise text, recettes numeric, depenses numeric)
language sql stable security definer set search_path = public as $$
  select extract(month from o.jour)::int, o.devise,
         coalesce(sum(o.montant) filter (where o.type = 'recette'), 0),
         coalesce(sum(o.montant) filter (where o.type = 'depense'), 0)
  from finances_operations o
  where o.lieu_id = p_lieu and gere_lieu(p_lieu) and o.statut = 'validee' and extract(year from o.jour) = p_annee
  group by 1, 2 order by 1, 2;
$$;
grant execute on function rapport_finances(uuid, int) to authenticated;
