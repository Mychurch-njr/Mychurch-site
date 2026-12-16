-- 042 : audience globale de la plateforme (administrateur central uniquement)
-- À exécuter une fois dans Supabase > SQL Editor.

create or replace function audience_plateforme()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not est_admin() then raise exception 'Réservé à l''administration centrale'; end if;
  select jsonb_build_object(
    'comptes',            (select count(*) from profils),
    'comptes_7j',         (select count(*) from profils where cree_le >= now() - interval '7 days'),
    'comptes_30j',        (select count(*) from profils where cree_le >= now() - interval '30 days'),
    'lieux',              (select count(*) from lieux),
    'lieux_verifies',     (select count(*) from lieux where statut = 'verifie'),
    'lieux_sur_carte',    (select count(*) from lieux where position is not null and statut = 'verifie'),
    'vues_lieux',         (select coalesce(sum(vues), 0) from lieux),
    'abonnements',        (select count(*) from abonnements),
    'abonnements_30j',    (select count(*) from abonnements where cree_le >= now() - interval '30 days'),
    'publications',       (select count(*) from publications),
    'publications_30j',   (select count(*) from publications where cree_le >= now() - interval '30 days'),
    'commentaires',       (select count(*) from commentaires),
    'jaimes',             (select count(*) from jaimes),
    'messages',           (select count(*) from messages),
    'messages_30j',       (select count(*) from messages where cree_le >= now() - interval '30 days'),
    'prieres',            (select count(*) from prieres),
    'evenements',         (select count(*) from evenements),
    'evenements_a_venir', (select count(*) from evenements where debut >= now()),
    'inscriptions_evenements', (select count(*) from inscriptions_evenements),
    'opportunites',       (select count(*) from opportunites),
    'produits',           (select count(*) from produits),
    'cours',              (select count(*) from cours),
    'pubs_vues',          (select coalesce(sum(vues), 0) from pubs),
    'pubs_clics',         (select coalesce(sum(clics), 0) from pubs),
    'villes', coalesce((select jsonb_agg(x) from (
        select coalesce(nullif(l.ville, ''), 'Non précisée') as nom, count(*) as lieux,
               coalesce(sum(l.nb), 0) as abonnes
        from (select l2.*, (select count(*) from abonnements a where a.lieu_id = l2.id) as nb from lieux l2) l
        group by 1 order by 2 desc limit 8) x), '[]'::jsonb),
    'denominations', coalesce((select jsonb_agg(x) from (
        select coalesce(nullif(denomination, ''), 'Non précisée') as nom, count(*) as lieux
        from lieux group by 1 order by 2 desc limit 8) x), '[]'::jsonb),
    'top_lieux', coalesce((select jsonb_agg(x) from (
        select l.id, l.nom, l.ville, l.vues,
               (select count(*) from abonnements a where a.lieu_id = l.id) as abonnes
        from lieux l order by l.vues desc, l.cree_le desc limit 10) x), '[]'::jsonb),
    'comptes_par_jour', coalesce((select jsonb_agg(x order by x.jour) from (
        select to_char(d::date, 'DD/MM') as jour,
               (select count(*) from profils p where p.cree_le::date = d::date) as n
        from generate_series(current_date - 13, current_date, interval '1 day') d) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
grant execute on function audience_plateforme() to authenticated;
