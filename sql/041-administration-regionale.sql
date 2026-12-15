-- 041 : Tableau de bord des administrateurs locaux et nationaux
-- National : tous les lieux de son pays. Local : les lieux de sa zone (commune ou ville).
-- Peut suspendre/réactiver un lieu et traiter les demandes d'accès responsable. Le badge « vérifié » reste réservé à l'administration centrale.
-- Sans danger si exécuté plusieurs fois.

create or replace function perimetre_admin()
returns table (niveau text, pays text, zone text)
language sql stable security definer set search_path = public as $$
  select r.niveau::text, r.pays, r.zone from roles r where r.utilisateur = auth.uid() and r.niveau in ('central', 'national', 'local');
$$;
grant execute on function perimetre_admin() to authenticated;

create or replace function admin_du_lieu(p_lieu uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    est_admin() or exists (
      select 1 from roles r join lieux l on l.id = p_lieu
      where r.utilisateur = auth.uid()
        and ((r.niveau = 'national' and (r.pays is null or lower(r.pays) = lower(l.pays)))
          or (r.niveau = 'local' and r.zone is not null and (r.pays is null or lower(r.pays) = lower(l.pays))
              and (lower(r.zone) = lower(coalesce(l.commune, '')) or lower(r.zone) = lower(l.ville))))
    )
  );
$$;
grant execute on function admin_du_lieu(uuid) to authenticated;

create or replace function regional_stats()
returns table (lieux_total int, verifies int, en_attente int, suspendus int, sans_position int, evenements_a_venir int, abonnes int, responsables int, demandes_responsable int, demandes_verification int)
language sql stable security definer set search_path = public as $$
  with l as (select * from lieux where admin_du_lieu(id))
  select (select count(*)::int from l),
         (select count(*)::int from l where statut = 'verifie'),
         (select count(*)::int from l where statut = 'en_attente'),
         (select count(*)::int from l where statut in ('suspendu', 'refuse')),
         (select count(*)::int from l where l.position is null),
         (select count(*)::int from evenements e where e.lieu_id in (select id from l) and e.debut >= now()),
         (select count(*)::int from abonnements a where a.lieu_id in (select id from l)),
         (select count(distinct r.utilisateur)::int from roles r where r.niveau = 'responsable' and r.lieu_id in (select id from l)),
         (select count(*)::int from demandes_responsable d where d.statut = 'en_attente' and d.lieu_id in (select id from l)),
         (select count(*)::int from demandes_verification d where d.statut in ('en_attente', 'a_completer') and d.lieu_id in (select id from l));
$$;
grant execute on function regional_stats() to authenticated;

create or replace function regional_lieux(p_statut text default null, p_texte text default null, p_limite int default 100)
returns table (id uuid, nom text, ville text, commune text, statut text, cree_le timestamptz, nb_responsables int, nb_abonnes int, a_position boolean)
language sql stable security definer set search_path = public as $$
  select l.id, l.nom, l.ville, l.commune, l.statut::text, l.cree_le,
         (select count(*)::int from roles r where r.niveau = 'responsable' and r.lieu_id = l.id),
         (select count(*)::int from abonnements a where a.lieu_id = l.id),
         l.position is not null
  from lieux l
  where admin_du_lieu(l.id)
    and (p_statut is null or l.statut::text = p_statut)
    and (p_texte is null or concat_ws(' ', l.nom, l.ville, l.commune) ilike '%' || p_texte || '%')
  order by (l.statut = 'en_attente') desc, l.cree_le desc
  limit least(greatest(p_limite, 1), 300);
$$;
grant execute on function regional_lieux(text, text, int) to authenticated;

create or replace function regional_changer_statut(p_lieu uuid, p_statut text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not admin_du_lieu(p_lieu) then raise exception 'Ce lieu est hors de votre périmètre.'; end if;
  if p_statut not in ('suspendu', 'en_attente') then raise exception 'Statut non autorisé.'; end if;
  update lieux set statut = p_statut::statut_verif, modifie_le = now() where id = p_lieu;
end $$;
grant execute on function regional_changer_statut(uuid, text) to authenticated;

create or replace function regional_demandes_responsable()
returns table (id uuid, nom text, email text, lieu_id uuid, lieu_nom text, ville text, fonction text, telephone text, justification text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, nom_public(d.utilisateur), u.email::text, d.lieu_id, l.nom, l.ville, d.fonction, d.telephone, d.justification, d.cree_le
  from demandes_responsable d join lieux l on l.id = d.lieu_id join auth.users u on u.id = d.utilisateur
  where d.statut = 'en_attente' and admin_du_lieu(d.lieu_id) order by d.cree_le;
$$;
grant execute on function regional_demandes_responsable() to authenticated;

create or replace function regional_decider_responsable(p_id uuid, p_ok boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare d demandes_responsable;
begin
  select * into d from demandes_responsable where id = p_id and statut = 'en_attente';
  if not found then raise exception 'Demande introuvable ou déjà traitée.'; end if;
  if not admin_du_lieu(d.lieu_id) then raise exception 'Cette demande est hors de votre périmètre.'; end if;
  if not p_ok and coalesce(trim(p_note), '') = '' then raise exception 'Indiquez la raison du refus.'; end if;
  update demandes_responsable set statut = case when p_ok then 'approuvee' else 'refusee' end, note_admin = nullif(trim(p_note), ''), decide_le = now() where id = p_id;
  if p_ok and not exists (select 1 from roles where utilisateur = d.utilisateur and niveau = 'responsable' and lieu_id = d.lieu_id) then
    insert into roles (utilisateur, niveau, lieu_id) values (d.utilisateur, 'responsable', d.lieu_id);
  end if;
end $$;
grant execute on function regional_decider_responsable(uuid, boolean, text) to authenticated;
