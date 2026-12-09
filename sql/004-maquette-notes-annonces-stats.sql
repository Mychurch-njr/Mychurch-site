-- MYCHURCH : notes moyennes, annonces, statistiques (à exécuter après 003)
-- Supabase > SQL Editor > New query > coller > Run

-- 1. Compteur de vues et annonces des lieux
alter table lieux add column if not exists vues int not null default 0;

create table if not exists annonces (
  id      uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references lieux(id) on delete cascade,
  titre   text not null,
  texte   text,
  cree_le timestamptz default now()
);
alter table annonces enable row level security;
drop policy if exists "annonces visibles" on annonces;
drop policy if exists "responsable publie annonce" on annonces;
drop policy if exists "responsable supprime annonce" on annonces;
create policy "annonces visibles" on annonces for select using (true);
create policy "responsable publie annonce" on annonces for insert
  with check (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = annonces.lieu_id));
create policy "responsable supprime annonce" on annonces for delete
  using (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = annonces.lieu_id));

-- 2. Vue publique : on ajoute la note moyenne et le nombre d'avis (avis modérés seulement)
create or replace view lieux_publics with (security_invoker = true) as
select l.id, l.nom, l.organisation_id, o.nom as organisation, l.religion_id, l.confession, l.denomination,
       l.pays, l.ville, l.commune, l.quartier, l.avenue, l.telephone, l.email, l.horaires, l.langues,
       l.presentation, l.statut,
       st_y(l.position::geometry) as lat,
       st_x(l.position::geometry) as lng,
       (select round(avg(a.note)::numeric, 1)::float8 from avis a where a.lieu_id = l.id and a.modere) as note_moyenne,
       (select count(*)::int from avis a where a.lieu_id = l.id and a.modere) as nb_avis
from lieux l
left join organisations o on o.id = l.organisation_id
where l.statut in ('verifie', 'en_attente');
grant select on lieux_publics to anon, authenticated;

-- 3. Recherche : même fonction, avec la note moyenne en plus
drop function if exists rechercher_lieux(double precision, double precision, double precision, text, text, text, int);
create or replace function rechercher_lieux(
  p_lat double precision, p_lng double precision,
  p_rayon_km double precision default null, p_texte text default null,
  p_religion text default null, p_commune text default null, p_limite int default 50
)
returns table (
  id uuid, nom text, organisation_id uuid, organisation text, religion_id text,
  confession text, denomination text, ville text, commune text, quartier text, avenue text,
  statut statut_verif, lat double precision, lng double precision, distance_km double precision,
  note_moyenne double precision, nb_avis int
)
language sql stable security invoker as $$
  select l.id, l.nom, l.organisation_id, o.nom, l.religion_id,
         l.confession, l.denomination, l.ville, l.commune, l.quartier, l.avenue,
         l.statut,
         st_y(l.position::geometry),
         st_x(l.position::geometry),
         st_distance(l.position, st_makepoint(p_lng, p_lat)::geography) / 1000,
         (select round(avg(a.note)::numeric, 1)::float8 from avis a where a.lieu_id = l.id and a.modere),
         (select count(*)::int from avis a where a.lieu_id = l.id and a.modere)
  from lieux l
  left join organisations o on o.id = l.organisation_id
  where l.statut in ('verifie', 'en_attente')
    and l.position is not null
    and (p_rayon_km is null or st_dwithin(l.position, st_makepoint(p_lng, p_lat)::geography, p_rayon_km * 1000))
    and (p_religion is null or l.religion_id = p_religion)
    and (p_commune is null or l.commune ilike p_commune)
    and (p_texte is null or concat_ws(' ', l.nom, o.nom, l.confession, l.denomination, l.commune, l.quartier, l.avenue)
                            ilike '%' || p_texte || '%')
  order by 15
  limit p_limite;
$$;
grant execute on function rechercher_lieux to anon, authenticated;

-- 4. Compter une vue de fiche (accessible à tous, ne modifie que le compteur)
create or replace function compter_vue(p_lieu uuid) returns void
language sql security definer set search_path = public as $$
  update lieux set vues = vues + 1 where id = p_lieu;
$$;
grant execute on function compter_vue to anon, authenticated;

-- 5. Statistiques d'un lieu, réservées à son responsable et aux administrateurs
create or replace function stats_lieu(p_lieu uuid)
returns table (vues int, abonnes int, nb_avis int)
language sql stable security definer set search_path = public as $$
  select l.vues,
         (select count(*)::int from abonnements s where s.lieu_id = l.id),
         (select count(*)::int from avis a where a.lieu_id = l.id and a.modere)
  from lieux l
  where l.id = p_lieu
    and exists (select 1 from roles r where r.utilisateur = auth.uid()
                and ((r.niveau = 'responsable' and r.lieu_id = l.id) or r.niveau in ('central', 'national', 'local')));
$$;
grant execute on function stats_lieu to authenticated;
