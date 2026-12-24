-- MYCHURCH Kongo : recherche en onglets (affichage D) — publications, photos, pages média
-- À exécuter une fois dans Supabase > SQL Editor (après 069).
create or replace function rechercher_publications(p_texte text, p_photos boolean default false, p_limite int default 20)
returns table (id uuid, texte text, cree_le timestamptz, auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text,
               photo_url text, photos text[], nb_jaimes int, nb_commentaires int)
language sql stable security definer set search_path = public as $$
  select f.id, f.texte, f.cree_le, f.auteur_nom, f.auteur_photo, f.lieu_id, f.lieu_nom, f.photo_url, f.photos, f.nb_jaimes, f.nb_commentaires
  from (
    select p.id as pid from publications p
    where char_length(btrim(coalesce(p_texte, ''))) >= 2 and not p.retire and p.audience = 'public'
      and (p.programme_le is null or p.programme_le <= now())
      and (case when p_photos then (p.photo_url is not null or cardinality(coalesce(p.photos, '{}')) > 0)
                else p.texte ilike '%' || replace(replace(replace(btrim(p_texte), '\', '\\'), '%', '\%'), '_', '\_') || '%' end)
      and (not p_photos or p.texte ilike '%' || replace(replace(replace(btrim(p_texte), '\', '\\'), '%', '\%'), '_', '\_') || '%'
           or exists (select 1 from lieux l where l.id = p.lieu_id and l.nom ilike '%' || replace(replace(replace(btrim(p_texte), '\', '\\'), '%', '\%'), '_', '\_') || '%'))
    order by p.cree_le desc limit least(greatest(coalesce(p_limite, 20), 1), 40)
  ) s
  cross join lateral fil_publications(1, null, null, null, false, s.pid) f
  order by f.cree_le desc;
$$;
grant execute on function rechercher_publications(text, boolean, int) to anon, authenticated;

create or replace function rechercher_pages_media(p_texte text, p_limite int default 10)
returns table (id uuid, nom text, logo_url text, description text)
language sql stable security definer set search_path = public as $$
  select m.id, m.nom, m.logo_url, left(coalesce(m.description, ''), 140)
  from organes_media m
  where m.statut = 'approuve' and char_length(btrim(coalesce(p_texte, ''))) >= 2
    and m.nom ilike '%' || replace(replace(replace(btrim(p_texte), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by m.nom limit least(greatest(coalesce(p_limite, 10), 1), 30);
$$;
grant execute on function rechercher_pages_media(text, int) to anon, authenticated;
-- RETRAIT : drop function if exists rechercher_publications(text, boolean, int), rechercher_pages_media(text, int);
