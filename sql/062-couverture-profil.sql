-- 062 — Photo de couverture des profils (même disposition que les pages Facebook)
alter table profils add column if not exists couverture_url text;

drop function if exists profil_vu(uuid);
create or replace function profil_vu(p_id uuid)
returns table (id uuid, nom text, photo_url text, ville text, eglise text, lieu_id uuid, fonction text, nb_amis int, relation text, couverture_url text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_moi uuid := auth.uid();
  v_amis boolean;
  v_rel text;
  pr profils%rowtype;
begin
  if v_moi is null then return; end if;
  select * into pr from profils where profils.id = p_id;
  if not found then return; end if;
  if p_id <> v_moi then
    if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then return; end if;
    if est_mineur(p_id) then return; end if;
  end if;
  v_amis := p_id = v_moi or sont_amis(v_moi, p_id);
  v_rel := case
    when p_id = v_moi then 'soi'
    when v_amis then 'amis'
    when exists (select 1 from amities where demandeur = v_moi and destinataire = p_id) then 'envoyee'
    when exists (select 1 from amities where demandeur = p_id and destinataire = v_moi) then 'recue'
    else 'aucune' end;
  return query select
    p_id,
    case when p_id = v_moi or pr.visibilite->>'nom' = 'public' or (v_amis and pr.visibilite->>'nom' = 'contacts')
         then coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Un fidèle') else 'Un fidèle' end,
    case when p_id = v_moi or pr.visibilite->>'photo' = 'public' or (v_amis and pr.visibilite->>'photo' = 'contacts') then pr.photo_url end,
    case when p_id = v_moi or pr.visibilite->>'ville' = 'public' or (v_amis and pr.visibilite->>'ville' = 'contacts') then pr.ville end,
    case when p_id = v_moi or pr.visibilite->>'eglise' = 'public' or (v_amis and pr.visibilite->>'eglise' = 'contacts')
         then (select l.nom from lieux l where l.id = pr.lieu_id) end,
    case when p_id = v_moi or pr.visibilite->>'eglise' = 'public' or (v_amis and pr.visibilite->>'eglise' = 'contacts') then pr.lieu_id end,
    case when p_id = v_moi or pr.visibilite->>'fonction' = 'public' or (v_amis and pr.visibilite->>'fonction' = 'contacts') then pr.fonction end,
    (select count(*)::int from amities a where a.statut = 'acceptee' and p_id in (a.demandeur, a.destinataire)),
    v_rel,
    case when p_id = v_moi or pr.visibilite->>'photo' = 'public' or (v_amis and pr.visibilite->>'photo' = 'contacts') then pr.couverture_url end;
end $$;
grant execute on function profil_vu(uuid) to authenticated;
