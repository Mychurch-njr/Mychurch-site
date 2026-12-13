-- MYCHURCH module 19 : billets gratuits avec QR pour les événements
-- À exécuter une fois dans Supabase > SQL Editor (après 026). Aucun paiement : billets d'inscription gratuits.

alter table inscriptions_evenements add column if not exists code text;
update inscriptions_evenements set code = upper(substr(md5(random()::text || clock_timestamp()::text || utilisateur::text), 1, 12)) where code is null;
alter table inscriptions_evenements alter column code set default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 12));
alter table inscriptions_evenements alter column code set not null;
create unique index if not exists inscriptions_code_idx on inscriptions_evenements (code);

-- Mon billet pour un événement
create or replace function mon_billet(p_evenement uuid)
returns table (code text, titre text, debut timestamptz, lieu text, present boolean)
language sql stable security definer set search_path = public as $$
  select i.code, e.titre, e.debut, l.nom, i.present
  from inscriptions_evenements i
  join evenements e on e.id = i.evenement_id
  join lieux l on l.id = e.lieu_id
  where i.evenement_id = p_evenement and i.utilisateur = auth.uid();
$$;
grant execute on function mon_billet(uuid) to authenticated;

-- Contrôle d'un billet par un responsable de l'église (valide = marque présent)
create or replace function controler_billet(p_code text, p_valider boolean default false)
returns table (statut text, titre text, debut timestamptz, prenom text, nom text)
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select i.evenement_id, i.utilisateur, i.present, e.titre, e.debut, e.lieu_id into r
  from inscriptions_evenements i join evenements e on e.id = i.evenement_id
  where i.code = upper(trim(p_code));
  if not found then return query select 'introuvable'::text, null::text, null::timestamptz, null::text, null::text; return; end if;
  if auth.uid() is null or not gere_lieu(r.lieu_id) then
    return query select 'non_autorise'::text, null::text, null::timestamptz, null::text, null::text; return;
  end if;
  if r.present then
    return query select 'deja_utilise'::text, r.titre, r.debut, p.prenom, p.nom from profils p where p.id = r.utilisateur;
    if not found then return query select 'deja_utilise'::text, r.titre, r.debut, null::text, null::text; end if;
    return;
  end if;
  if p_valider then update inscriptions_evenements set present = true where code = upper(trim(p_code)); end if;
  return query select case when p_valider then 'valide' else 'a_valider' end, r.titre, r.debut, p.prenom, p.nom from profils p where p.id = r.utilisateur;
  if not found then return query select case when p_valider then 'valide' else 'a_valider' end, r.titre, r.debut, null::text, null::text; end if;
end $$;
grant execute on function controler_billet(text, boolean) to authenticated;
