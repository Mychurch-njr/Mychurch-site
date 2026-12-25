-- MYCHURCH Kongo : albums automatiques du profil (Profil, Couverture, Stories) — S4
-- À exécuter une fois dans Supabase > SQL Editor (après 077). L'album « Publications » vient des publications déjà chargées.
create or replace function albums_de(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); pr profils; v_profil jsonb; v_couv jsonb; v_stories jsonb;
begin
  if v_moi is null then return null; end if;
  if p_id <> v_moi then
    if est_mineur(p_id) then return null; end if;
    if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then return null; end if;
  end if;
  select * into pr from profils where id = p_id;
  if not found then return null; end if;
  -- photos de profil : l'actuelle puis les anciennes (photo toujours publique)
  select coalesce(jsonb_agg(x.url order by x.rang, x.cree_le desc), '[]'::jsonb) into v_profil from (
    select pr.photo_url as url, 0 as rang, now() as cree_le where pr.photo_url is not null
    union all
    select h.url, 1, h.cree_le from photos_profil_hist h where h.utilisateur = p_id and h.url is distinct from pr.photo_url
  ) x;
  select coalesce(jsonb_agg(x.url order by x.rang, x.cree_le desc), '[]'::jsonb) into v_couv from (
    select pr.couverture_url as url, 0 as rang, now() as cree_le where pr.couverture_url is not null
    union all
    select h.url, 1, h.cree_le from couvertures_hist h where h.utilisateur = p_id and h.url is distinct from pr.couverture_url
  ) x;
  -- stories gardées : la personne et ses amis seulement
  if p_id = v_moi or sont_amis(p_id, v_moi) then
    select coalesce(jsonb_agg(s.url order by s.cree_le desc), '[]'::jsonb) into v_stories from souvenirs s where s.utilisateur = p_id;
  else
    v_stories := '[]'::jsonb;
  end if;
  return jsonb_build_object('profil', v_profil, 'couverture', v_couv, 'stories', v_stories);
end $$;
revoke all on function albums_de(uuid) from public, anon;
grant execute on function albums_de(uuid) to authenticated;
-- RETRAIT : drop function if exists albums_de(uuid);
