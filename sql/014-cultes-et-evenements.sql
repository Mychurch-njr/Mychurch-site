-- MYCHURCH : module 4, cultes et événements (inscriptions, participants, événements proches)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 013). Peut être relancé sans risque.

-- 1. Nouvelles informations sur les événements
alter table evenements add column if not exists capacite int check (capacite is null or capacite > 0);
alter table evenements add column if not exists inscription_ouverte boolean not null default false;
alter table evenements add column if not exists serie_id uuid;          -- cultes répétés chaque semaine
alter table evenements add column if not exists adresse text;           -- lieu précis si différent de l'église
create index if not exists evenements_debut_idx on evenements (debut);
create index if not exists evenements_serie_idx on evenements (serie_id);

-- 2. Inscriptions
create table if not exists inscriptions_evenements (
  evenement_id uuid not null references evenements(id) on delete cascade,
  utilisateur  uuid not null references auth.users(id) on delete cascade,
  present      boolean not null default false,
  cree_le      timestamptz not null default now(),
  primary key (evenement_id, utilisateur)
);
alter table inscriptions_evenements enable row level security;

drop policy if exists "voir ses inscriptions" on inscriptions_evenements;
drop policy if exists "s inscrire" on inscriptions_evenements;
drop policy if exists "se desinscrire" on inscriptions_evenements;
create policy "voir ses inscriptions" on inscriptions_evenements for select to authenticated using (utilisateur = auth.uid());
create policy "s inscrire" on inscriptions_evenements for insert to authenticated with check (utilisateur = auth.uid() and present = false);
create policy "se desinscrire" on inscriptions_evenements for delete to authenticated using (utilisateur = auth.uid());

create or replace function verifier_inscription() returns trigger language plpgsql security definer set search_path = public as $$
declare e evenements%rowtype;
begin
  select * into e from evenements where id = new.evenement_id;
  if not found then raise exception 'Événement introuvable'; end if;
  if not e.inscription_ouverte then raise exception 'Les inscriptions ne sont pas ouvertes pour cet événement'; end if;
  if coalesce(e.fin, e.debut + interval '3 hours') < now() then raise exception 'Cet événement est terminé'; end if;
  if e.capacite is not null and (select count(*) from inscriptions_evenements i where i.evenement_id = e.id) >= e.capacite then
    raise exception 'Cet événement est complet';
  end if;
  return new;
end $$;
drop trigger if exists verifier_inscription on inscriptions_evenements;
create trigger verifier_inscription before insert on inscriptions_evenements for each row execute function verifier_inscription();

-- 3. Nombre d'inscrits et état de ma propre inscription (public)
create or replace function info_inscription(p_evenement uuid)
returns table (nb_inscrits int, inscrit boolean)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from inscriptions_evenements i where i.evenement_id = p_evenement),
         exists (select 1 from inscriptions_evenements i where i.evenement_id = p_evenement and i.utilisateur = auth.uid());
$$;
grant execute on function info_inscription(uuid) to anon, authenticated;

-- 4. Participants (responsable de l'église ou administrateur)
create or replace function participants_evenement(p_evenement uuid)
returns table (utilisateur uuid, prenom text, nom text, present boolean, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select i.utilisateur, p.prenom, p.nom, i.present, i.cree_le
  from inscriptions_evenements i
  join evenements e on e.id = i.evenement_id
  left join profils p on p.id = i.utilisateur
  where i.evenement_id = p_evenement and gere_lieu(e.lieu_id)
  order by i.cree_le;
$$;
grant execute on function participants_evenement(uuid) to authenticated;

create or replace function marquer_present(p_evenement uuid, p_utilisateur uuid, p_present boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not gere_lieu((select lieu_id from evenements where id = p_evenement)) then raise exception 'Action non autorisée'; end if;
  update inscriptions_evenements set present = p_present where evenement_id = p_evenement and utilisateur = p_utilisateur;
end $$;
grant execute on function marquer_present(uuid, uuid, boolean) to authenticated;

-- 5. Événements à venir, avec distance si le lieu a une position
create or replace function evenements_proches(
  p_lat double precision default null, p_lng double precision default null,
  p_rayon_km double precision default null, p_type text default null, p_limite int default 40
)
returns table (
  id uuid, titre text, type text, debut timestamptz, lieu_id uuid, lieu_nom text, commune text,
  inscription_ouverte boolean, distance_km double precision
)
language sql stable security definer set search_path = public, extensions as $$
  select e.id, e.titre, e.type, e.debut, l.id, l.nom, l.commune, e.inscription_ouverte,
         case when p_lat is not null and l.position is not null
              then st_distance(l.position, st_makepoint(p_lng, p_lat)::geography) / 1000 end
  from evenements e
  join lieux l on l.id = e.lieu_id and l.statut in ('verifie', 'en_attente')
  where coalesce(e.fin, e.debut + interval '3 hours') >= now()
    and (p_type is null or e.type = p_type)
    and (p_rayon_km is null or (l.position is not null and p_lat is not null
         and st_dwithin(l.position, st_makepoint(p_lng, p_lat)::geography, p_rayon_km * 1000)))
  order by e.debut
  limit least(greatest(p_limite, 1), 100);
$$;
grant execute on function evenements_proches(double precision, double precision, double precision, text, int) to anon, authenticated;
