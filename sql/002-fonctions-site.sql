-- MYCHURCH : complément pour le site web (à exécuter après le premier script)
-- Supabase > SQL Editor > New query > coller > Run

-- 1. Sécurité des tables de référence (lecture publique, aucune écriture publique)
alter table religions     enable row level security;
alter table organisations enable row level security;
drop policy if exists "religions visibles" on religions;
drop policy if exists "organisations visibles" on organisations;
create policy "religions visibles"     on religions     for select using (true);
create policy "organisations visibles" on organisations for select using (true);

-- 2. Vue publique des lieux, avec latitude / longitude prêtes pour la carte
--    (security_invoker : les règles de sécurité de la table « lieux » s'appliquent)
create or replace view lieux_publics with (security_invoker = true) as
select l.id, l.nom, l.organisation_id, o.nom as organisation, l.religion_id, l.confession, l.denomination,
       l.pays, l.ville, l.commune, l.quartier, l.avenue, l.telephone, l.email, l.horaires, l.langues,
       l.presentation, l.statut,
       st_y(l.position::geometry) as lat,
       st_x(l.position::geometry) as lng
from lieux l
left join organisations o on o.id = l.organisation_id
where l.statut in ('verifie', 'en_attente');

grant select on lieux_publics to anon, authenticated;

-- 3. Recherche du site : texte + religion + commune + rayon, triée par distance
create or replace function rechercher_lieux(
  p_lat      double precision,
  p_lng      double precision,
  p_rayon_km double precision default null,   -- null = sans limite
  p_texte    text default null,
  p_religion text default null,
  p_commune  text default null,
  p_limite   int  default 50
)
returns table (
  id uuid, nom text, organisation_id uuid, organisation text, religion_id text,
  confession text, denomination text, ville text, commune text, quartier text, avenue text,
  statut statut_verif, lat double precision, lng double precision, distance_km double precision
)
language sql stable security invoker as $$
  select l.id, l.nom, l.organisation_id, o.nom, l.religion_id,
         l.confession, l.denomination, l.ville, l.commune, l.quartier, l.avenue,
         l.statut,
         st_y(l.position::geometry),
         st_x(l.position::geometry),
         st_distance(l.position, st_makepoint(p_lng, p_lat)::geography) / 1000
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
