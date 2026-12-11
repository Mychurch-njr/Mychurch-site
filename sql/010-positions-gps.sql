-- MYCHURCH : placer les églises sur la carte (positions GPS)
-- À exécuter une seule fois dans Supabase > SQL Editor. Peut être relancé sans risque.

-- 1. Liste des lieux avec leur position actuelle (réservé à l'administrateur)
create or replace function lieux_a_localiser()
returns table (id uuid, nom text, ville text, commune text, avenue text, lat double precision, lng double precision)
language sql stable security definer set search_path = public, extensions as $$
  select l.id, l.nom, l.ville, l.commune, l.avenue,
         st_y(l.position::geometry), st_x(l.position::geometry)
  from lieux l
  where est_admin()
  order by (l.position is null) desc, l.ville, l.nom;
$$;
grant execute on function lieux_a_localiser() to authenticated;

-- 2. Définir la position d'un lieu (administrateur, ou responsable de ce lieu)
create or replace function definir_position(p_lieu uuid, p_lat double precision, p_lng double precision)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Coordonnées invalides';
  end if;
  if not (est_admin() or exists (
    select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = p_lieu
  )) then
    raise exception 'Action non autorisée';
  end if;
  update lieux set position = st_makepoint(p_lng, p_lat)::geography where id = p_lieu;
end;
$$;
grant execute on function definir_position(uuid, double precision, double precision) to authenticated;
