-- MYCHURCH Kongo : en-tête du profil façon Facebook (P1)
-- À exécuter une fois dans Supabase > SQL Editor (après 071).
-- Badge « Responsable », liste des abonnés, invitation à son église.

create or replace function badge_profil(p_id uuid) returns table (lieu_id uuid, lieu_nom text)
language sql stable security definer set search_path = public as $$
  select l.id, l.nom from roles r join lieux l on l.id = r.lieu_id
  where r.utilisateur = p_id and r.niveau = 'responsable' and auth.uid() is not null and not est_mineur(p_id)
  order by l.nom limit 1;
$$;
revoke all on function badge_profil(uuid) from public, anon;
grant execute on function badge_profil(uuid) to authenticated;

create or replace function abonnes_de(p_id uuid) returns table (id uuid, nom text, photo_url text)
language plpgsql stable security definer set search_path = public as $$
declare v_moi uuid := auth.uid();
begin
  if v_moi is null then return; end if;
  if p_id <> v_moi then
    if est_mineur(p_id) then return; end if;
    if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then return; end if;
  end if;
  return query
    select a.abonne, nom_public(a.abonne), (select pr.photo_url from profils pr where pr.id = a.abonne)
    from abonnes_profils a
    where a.suivi = p_id and not est_mineur(a.abonne)
      and not exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = a.abonne) or (b.bloqueur = a.abonne and b.bloque = v_moi))
    order by a.cree_le desc limit 200;
end $$;
revoke all on function abonnes_de(uuid) from public, anon;
grant execute on function abonnes_de(uuid) to authenticated;

-- « Inviter à mon église » : notification à la personne (une invitation par semaine et par personne)
create or replace function inviter_eglise(p_dest uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); v_lieu uuid; v_nom text;
begin
  if v_moi is null then raise exception 'Connexion requise'; end if;
  if p_dest = v_moi or est_mineur(v_moi) or est_mineur(p_dest) then raise exception 'Invitation impossible'; end if;
  if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_dest) or (b.bloqueur = p_dest and b.bloque = v_moi)) then raise exception 'Invitation impossible'; end if;
  select pr.lieu_id into v_lieu from profils pr where pr.id = v_moi;
  if v_lieu is null then raise exception 'Choisissez d’abord votre église dans votre profil'; end if;
  select nom into v_nom from lieux where id = v_lieu;
  if exists (select 1 from notifications_perso where utilisateur = p_dest and acteur = v_moi and type = 'invitation_eglise' and cree_le > now() - interval '7 days') then
    raise exception 'Vous avez déjà invité cette personne cette semaine';
  end if;
  perform notifier(p_dest, 'invitation_eglise', v_moi, v_nom, '/lieu?id=' || v_lieu::text);
  return v_nom;
end $$;
revoke all on function inviter_eglise(uuid) from public, anon;
grant execute on function inviter_eglise(uuid) to authenticated;
-- RETRAIT : drop function if exists badge_profil(uuid), abonnes_de(uuid), inviter_eglise(uuid);
