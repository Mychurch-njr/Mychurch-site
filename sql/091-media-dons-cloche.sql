-- 091 — Espace média M8 : dons par mobile money (WezaPay), cloche d'abonné.
-- À lancer APRÈS 085, 086 et 090. Réutilise le circuit de paiement existant (type « don_media »).
-- IMPORTANT : l'argent des dons est encaissé par MYCHURCH (compte WezaPay de la plateforme) ; l'administration reverse ensuite
-- les dons aux médias (écran « Dons à reverser » dans l'administration).

-- 1) Cloche d'abonné : Tous (articles + directs), Principaux (directs + contenu mis en vedette), Aucun
alter table media_abonnes add column if not exists cloche text not null default 'tous' check (cloche in ('tous', 'principaux', 'aucun'));

create or replace function ma_cloche_media(p_media uuid) returns text
language sql stable security definer set search_path = public as $$
  select cloche from media_abonnes where media_id = p_media and utilisateur = auth.uid();
$$;
grant execute on function ma_cloche_media(uuid) to authenticated;

create or replace function regler_cloche_media(p_media uuid, p_mode text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_mode not in ('tous', 'principaux', 'aucun') then raise exception 'Réglage inconnu'; end if;
  update media_abonnes set cloche = p_mode where media_id = p_media and utilisateur = auth.uid();
end $$;
grant execute on function regler_cloche_media(uuid, text) to authenticated;

create or replace function notifier_abonnes_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid; r record;
begin
  if new.statut <> 'publie' then return new; end if;
  if tg_op = 'UPDATE' and old.statut not in ('programme', 'en_attente') then return new; end if;
  select nom, proprietaire into v_nom, v_proprio from organes_media where id = new.media_id;
  for r in select utilisateur from media_abonnes where media_id = new.media_id and cloche = 'tous' limit 5000 loop
    perform notifier(r.utilisateur, 'media_article', v_proprio, v_nom, '/article?id=' || new.id);
  end loop;
  return new;
end $$;

create or replace function notifier_direct_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid; r record;
begin
  if new.statut = 'en_cours' and not new.notifie then
    select nom, proprietaire into v_nom, v_proprio from organes_media where id = new.media_id;
    for r in select utilisateur from media_abonnes where media_id = new.media_id and cloche in ('tous', 'principaux') limit 5000 loop
      perform notifier(r.utilisateur, 'media_direct', v_proprio, v_nom, '/media?id=' || new.media_id::text || '&onglet=direct');
    end loop;
    update media_directs set notifie = true where id = new.id;
  end if;
  return null;
end $$;

create or replace function notifier_vedette_media() returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.vedette_id is not null and new.vedette_id is distinct from old.vedette_id then
    for r in select utilisateur from media_abonnes where media_id = new.id and cloche in ('tous', 'principaux') limit 5000 loop
      perform notifier(r.utilisateur, 'media_vedette', new.proprietaire, new.nom, '/article?id=' || new.vedette_id::text);
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists notif_vedette_media on organes_media;
create trigger notif_vedette_media after update of vedette_id on organes_media for each row execute function notifier_vedette_media();

-- 2) Dons
create table if not exists media_versement (
  media_id uuid primary key references organes_media(id) on delete cascade,
  actif boolean not null default false,
  numero text check (numero is null or numero ~ '^\+?[0-9 ]{8,16}$'),
  operateur text check (operateur is null or operateur in ('mpesa', 'orange', 'airtel', 'africell', 'autre')),
  maj timestamptz not null default now()
);
alter table media_versement enable row level security;   -- le numéro ne doit jamais être public : accès par fonctions

create table if not exists dons_media (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  donateur uuid references auth.users(id) on delete set null,
  montant numeric not null check (montant > 0),
  devise text not null check (devise in ('USD', 'CDF')),
  message text check (message is null or char_length(message) <= 200),
  anonyme boolean not null default false,
  verse_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists dons_media_idx on dons_media (media_id, cree_le desc);
alter table dons_media enable row level security;

alter table paiements drop constraint if exists paiements_type_check;
alter table paiements add constraint paiements_type_check check (type in ('annonce', 'pub', 'abo_mensuel', 'abo_annuel', 'sponsor', 'don_media'));


create or replace function dons_actifs_media(p_media uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select v.actif from media_versement v join organes_media m on m.id = v.media_id where v.media_id = p_media and m.statut = 'approuve'), false);
$$;
grant execute on function dons_actifs_media(uuid) to anon, authenticated;

create or replace function reglages_dons_media(p_media uuid)
returns table (actif boolean, numero text, operateur text)
language sql stable security definer set search_path = public as $$
  select v.actif, v.numero, v.operateur from media_versement v where v.media_id = p_media and role_media(p_media) = 'proprietaire';
$$;
grant execute on function reglages_dons_media(uuid) to authenticated;

create or replace function regler_dons_media(p_media uuid, p_actif boolean, p_numero text, p_operateur text) returns void
language plpgsql security definer set search_path = public as $$
declare v_num text := nullif(btrim(coalesce(p_numero, '')), '');
begin
  if role_media(p_media) is distinct from 'proprietaire' then raise exception 'Action réservée au propriétaire'; end if;
  if p_actif and (v_num is null or v_num !~ '^\+?[0-9 ]{8,16}$') then raise exception 'Indiquez le numéro mobile money qui recevra les dons'; end if;
  insert into media_versement (media_id, actif, numero, operateur) values (p_media, coalesce(p_actif, false), v_num, nullif(p_operateur, ''))
  on conflict (media_id) do update set actif = excluded.actif, numero = excluded.numero, operateur = excluded.operateur, maj = now();
end $$;
grant execute on function regler_dons_media(uuid, boolean, text, text) to authenticated;

-- Résumé pour le propriétaire (ou l'administrateur) : totaux par devise, reste à recevoir, derniers dons
create or replace function dons_media_resume(p_media uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if role_media(p_media) is distinct from 'proprietaire' then raise exception 'Accès réservé'; end if;
  return jsonb_build_object(
    'par_devise', (select coalesce(jsonb_agg(jsonb_build_object('devise', devise, 'nb', nb, 'total', total, 'a_recevoir', a_recevoir)), '[]'::jsonb) from (
      select devise, count(*) as nb, sum(montant) as total, coalesce(sum(montant) filter (where verse_le is null), 0) as a_recevoir
      from dons_media where media_id = p_media group by devise) q),
    'derniers', (select coalesce(jsonb_agg(jsonb_build_object('nom', case when anonyme then null else nom_public(donateur) end, 'montant', montant, 'devise', devise, 'message', message, 'cree_le', cree_le) order by cree_le desc), '[]'::jsonb) from (
      select * from dons_media where media_id = p_media order by cree_le desc limit 20) q2));
end $$;
grant execute on function dons_media_resume(uuid) to authenticated;

-- Administration : dons à reverser aux médias
create or replace function dons_a_reverser_admin()
returns table (media_id uuid, nom text, devise text, total numeric, nb int, numero text, operateur text)
language sql stable security definer set search_path = public as $$
  select d.media_id, m.nom, d.devise, sum(d.montant), count(*)::int, v.numero, v.operateur
  from dons_media d join organes_media m on m.id = d.media_id left join media_versement v on v.media_id = d.media_id
  where d.verse_le is null and est_admin() group by d.media_id, m.nom, d.devise, v.numero, v.operateur order by m.nom;
$$;
grant execute on function dons_a_reverser_admin() to authenticated;

create or replace function marquer_dons_verses(p_media uuid, p_devise text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'Action réservée à l''administration'; end if;
  update dons_media set verse_le = now() where media_id = p_media and devise = p_devise and verse_le is null;
end $$;
grant execute on function marquer_dons_verses(uuid, text) to authenticated;

-- 3) Circuit de paiement : nouveau type « don_media »

create or replace function calculer_prix(p_type text, d jsonb, out p_montant numeric, out p_devise text, out p_remise int)
language plpgsql stable security definer set search_path = public as $$
declare base numeric; jours int; budget numeric; mode text; code text; c codes_promo; mini numeric;
begin
  p_remise := 0;
  if p_type = 'don_media' then
    p_devise := coalesce(d->>'devise', 'USD');
    if p_devise not in ('USD', 'CDF') then raise exception 'Devise inconnue'; end if;
    p_montant := (d->>'montant')::numeric;
    if p_devise = 'USD' and (p_montant is null or p_montant < 1 or p_montant > 500) then raise exception 'Don : de 1 à 500 USD'; end if;
    if p_devise = 'CDF' and (p_montant is null or p_montant < (select taux_cdf_usd from config_paiement where id = 1) or p_montant > 1500000) then
      raise exception 'Don : minimum environ 1 USD (en FC), maximum 1 500 000 FC';
    end if;
    p_montant := case when p_devise = 'CDF' then round(p_montant) else round(p_montant, 2) end;
    return;
  elsif p_type = 'sponsor' then
    p_devise := 'USD';
    if est_admin() then p_montant := 0; return; end if;
    mode := coalesce(d->>'mode', 'forfait');
    jours := coalesce(nullif(d->>'jours', '')::int, (select jours_sponsor from config_paiement where id = 1));
    if mode = 'libre' then
      budget := (d->>'budget_jour')::numeric;
      if budget is null or budget < 1 or budget > 25 then raise exception 'Budget par jour : de 1 à 25 USD'; end if;
      if jours < 1 or jours > 30 then raise exception 'Durée : de 1 à 30 jours'; end if;
      base := round(budget * jours, 2);
    else
      select montant into base from forfaits_sponsor where forfaits_sponsor.jours = calculer_prix.jours;
      if base is null then raise exception 'Durée non proposée'; end if;
    end if;
    if abonne_actif(auth.uid()) then base := greatest(round(base * 0.6, 2), 1); end if;   -- abonné : -40 %
    p_montant := base;
  else
    select t.p_montant, t.p_devise into p_montant, p_devise from tarif_pour(p_type) t;
  end if;
  code := upper(btrim(coalesce(d->>'code', '')));
  if code <> '' and p_montant > 0 then
    select * into c from codes_promo where codes_promo.code = calculer_prix.code;
    if not found or not c.actif or (c.jusqu is not null and c.jusqu < now()) or (c.max_utilisations is not null and c.utilisations >= c.max_utilisations) then
      raise exception 'Code promo invalide ou expiré';
    end if;
    p_remise := c.pourcent;
    if c.pourcent >= 100 then p_montant := 0;
    else
      p_montant := p_montant * (100 - c.pourcent) / 100;
      mini := case when p_devise = 'CDF' then (select taux_cdf_usd from config_paiement where id = 1) else 1 end;  -- minimum WezaPay : 1 USD
      p_montant := case when p_devise = 'CDF' then round(greatest(p_montant, mini)) else round(greatest(p_montant, mini), 2) end;
    end if;
  end if;
end $$;
revoke all on function calculer_prix(text, jsonb) from public, anon, authenticated;

create or replace function valider_paiement(p_type text, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare pub publications; deb date; fin date;
begin
  if p_type = 'annonce' then
    if not gere_lieu((d->>'lieu')::uuid) then raise exception 'Vous ne gérez pas cette église'; end if;
    if char_length(btrim(coalesce(d->>'titre', ''))) not between 1 and 100 then raise exception 'Titre de l’annonce : 1 à 100 caractères'; end if;
    if char_length(coalesce(d->>'texte', '')) > 1000 then raise exception 'Message trop long (1000 caractères maximum)'; end if;
  elsif p_type = 'pub' then
    if char_length(btrim(coalesce(d->>'entreprise', ''))) not between 2 and 100 then raise exception 'Nom d’entreprise : 2 à 100 caractères'; end if;
    if char_length(btrim(coalesce(d->>'titre', ''))) not between 3 and 80 then raise exception 'Titre : 3 à 80 caractères'; end if;
    if char_length(coalesce(d->>'texte', '')) > 300 then raise exception 'Texte trop long (300 caractères maximum)'; end if;
    if coalesce(d->>'lien', '') !~* '^https://' then raise exception 'Le lien doit commencer par https://'; end if;
    if coalesce(d->>'categorie', 'produit') not in ('produit', 'evenement', 'formation', 'partenaire', 'autre') then raise exception 'Catégorie inconnue'; end if;
    deb := (d->>'debut')::date; fin := (d->>'fin')::date;
    if deb is null or fin is null or fin < deb then raise exception 'Dates invalides'; end if;
    if (select count(*) from pubs where annonceur = auth.uid() and statut in ('en_attente', 'active')) >= 10 then raise exception 'Limite de 10 campagnes en cours atteinte.'; end if;
  elsif p_type in ('abo_mensuel', 'abo_annuel') then
    if not exists (select 1 from roles where utilisateur = auth.uid() and niveau in ('responsable', 'central')) then
      raise exception 'L’abonnement est réservé aux comptes responsables d’église';
    end if;
  elsif p_type = 'sponsor' then
    if est_mineur(auth.uid()) then raise exception 'Non disponible pour un compte mineur'; end if;
    select * into pub from publications where id = (d->>'publication')::uuid;
    if not found or pub.retire then raise exception 'Publication introuvable'; end if;
    if pub.auteur <> auth.uid() and not (pub.lieu_id is not null and gere_lieu(pub.lieu_id)) then raise exception 'Ce n’est pas votre publication'; end if;
    if pub.sponsorise_jusqu is not null and pub.sponsorise_jusqu > now() + interval '30 days' then raise exception 'Cette publication est déjà sponsorisée pour plus de 30 jours'; end if;
    if coalesce(d->>'mode', 'forfait') not in ('forfait', 'libre') then raise exception 'Mode inconnu'; end if;
    if coalesce(d->>'objectif', 'vues') not in ('vues', 'clics', 'abonnes') then raise exception 'Objectif inconnu'; end if;
    if char_length(coalesce(d->>'ville', '')) > 60 then raise exception 'Nom de ville trop long'; end if;
  elsif p_type = 'don_media' then
    if est_mineur(auth.uid()) then raise exception 'Non disponible pour un compte mineur'; end if;
    if not exists (select 1 from organes_media m join media_versement v on v.media_id = m.id
                   where m.id = (d->>'media')::uuid and m.statut = 'approuve' and v.actif) then raise exception 'Ce média ne reçoit pas de dons'; end if;
    if exists (select 1 from organes_media where id = (d->>'media')::uuid and proprietaire = auth.uid()) then raise exception 'Vous ne pouvez pas vous faire un don'; end if;
    if char_length(coalesce(d->>'message', '')) > 200 then raise exception 'Message trop long (200 caractères maximum)'; end if;
  else raise exception 'Type inconnu'; end if;
end $$;
revoke all on function valider_paiement(text, jsonb) from public, anon, authenticated;

create or replace function appliquer_paiement(p_user uuid, p_type text, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_debut timestamptz; v_jours int; v_prix numeric; v_budget numeric; v_proprio uuid; v_nom text;
begin
  if p_type = 'annonce' then
    insert into annonces (lieu_id, titre, texte) values ((d->>'lieu')::uuid, btrim(d->>'titre'), nullif(btrim(coalesce(d->>'texte', '')), ''));
  elsif p_type = 'pub' then
    insert into pubs (annonceur, entreprise, titre, texte, image_url, lien, categorie, ville, debut, fin)
    values (p_user, btrim(d->>'entreprise'), btrim(d->>'titre'), nullif(btrim(coalesce(d->>'texte', '')), ''), nullif(d->>'image_url', ''),
            btrim(d->>'lien'), coalesce(d->>'categorie', 'produit'), nullif(btrim(coalesce(d->>'ville', '')), ''), (d->>'debut')::date, (d->>'fin')::date);
  elsif p_type in ('abo_mensuel', 'abo_annuel') then
    insert into souscriptions (utilisateur, fin) values (p_user, now() + case when p_type = 'abo_annuel' then interval '365 days' else interval '30 days' end)
    on conflict (utilisateur) do update
      set fin = greatest(souscriptions.fin, now()) + case when p_type = 'abo_annuel' then interval '365 days' else interval '30 days' end, maj = now();
  elsif p_type = 'sponsor' then
    v_jours := coalesce(nullif(d->>'jours', '')::int, (select jours_sponsor from config_paiement where id = 1));
    v_prix := coalesce(nullif(d->>'prix_usd', '')::numeric, 0);
    v_budget := case when d->>'mode' = 'libre' then coalesce(nullif(d->>'budget_jour', '')::numeric, 1) else greatest(v_prix / greatest(v_jours, 1), 0.1) end;
    select greatest(coalesce(sponsorise_jusqu, now()), now()) into v_debut from publications where id = (d->>'publication')::uuid;
    if v_debut is null then return; end if;
    insert into sponsorisations (publication, utilisateur, debut, fin, jours, budget_jour, montant_usd, ville, objectif)
    values ((d->>'publication')::uuid, p_user, v_debut, v_debut + (v_jours || ' days')::interval, v_jours, v_budget, v_prix,
            nullif(btrim(coalesce(d->>'ville', '')), ''), coalesce(d->>'objectif', 'vues'));
    update publications set sponsorise_jusqu = v_debut + (v_jours || ' days')::interval where id = (d->>'publication')::uuid;
  elsif p_type = 'don_media' then
    insert into dons_media (media_id, donateur, montant, devise, message, anonyme)
    values ((d->>'media')::uuid, p_user, (d->>'montant')::numeric, coalesce(d->>'devise', 'USD'), nullif(btrim(coalesce(d->>'message', '')), ''), coalesce((d->>'anonyme')::boolean, false));
    select proprietaire, nom into v_proprio, v_nom from organes_media where id = (d->>'media')::uuid;
    perform notifier(v_proprio, 'media_don', case when coalesce((d->>'anonyme')::boolean, false) then null else p_user end,
                     (d->>'montant') || ' ' || coalesce(d->>'devise', 'USD'), '/equipe-media?id=' || (d->>'media'));
  end if;
  if coalesce(d->>'code', '') <> '' then
    update codes_promo set utilisations = utilisations + 1 where code = upper(btrim(d->>'code'));
  end if;
end $$;
revoke all on function appliquer_paiement(uuid, text, jsonb) from public, anon, authenticated;

create or replace function creer_paiement(p_type text, p_donnees jsonb)
returns table (reference text, montant numeric, devise text, description text, gratuit boolean, montant_affiche numeric, devise_affichee text)
language plpgsql security definer set search_path = public as $$
declare m numeric; dv text; rem int; dest text; ref text; charge numeric; lib text; d jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  perform valider_paiement(p_type, p_donnees);
  select x.p_montant, x.p_devise, x.p_remise into m, dv, rem from calculer_prix(p_type, p_donnees) x;
  d := p_donnees;
  if p_type = 'sponsor' then d := d || jsonb_build_object('prix_usd', m); end if;
  ref := 'PY-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  lib := case p_type when 'annonce' then 'Annonce d’église' when 'pub' then 'Publicité' when 'abo_mensuel' then 'Abonnement responsable (1 mois)'
                     when 'abo_annuel' then 'Abonnement responsable (1 an)' when 'don_media' then 'Don à un média' else 'Publication sponsorisée' end;
  if m = 0 then
    perform appliquer_paiement(auth.uid(), p_type, d);
    insert into paiements (reference, utilisateur, type, donnees, montant, devise, statut, payee_le) values (ref, auth.uid(), p_type, d, 0, dv, 'payee', now());
    return query select ref, 0::numeric, dv, lib, true, 0::numeric, dv;
    return;
  end if;
  if (select count(*) from paiements where utilisateur = auth.uid() and statut = 'en_attente' and cree_le > now() - interval '1 day') >= 20 then
    raise exception 'Trop de paiements en attente. Réessayez demain.';
  end if;
  select devise_encaissement into dest from config_paiement where id = 1;
  charge := convertir_montant(m, dv, dest);
  insert into paiements (reference, utilisateur, type, donnees, montant, devise) values (ref, auth.uid(), p_type, d, charge, dest);
  return query select ref, charge, dest, lib, false, m, dv;
end $$;
revoke all on function creer_paiement(text, jsonb) from public, anon;
grant execute on function creer_paiement(text, jsonb) to authenticated;
