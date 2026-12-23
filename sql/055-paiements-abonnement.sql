-- MYCHURCH Kongo : paiements Mobile Money (WezaPay) — annonces, publicités, abonnement responsable, publications sponsorisées
-- À exécuter une fois dans Supabase > SQL Editor (après 054).
-- Principe : le contenu payant n'est créé QUE par ces fonctions (après paiement vérifié, ou gratuitement pour un abonné actif).

-- ============ Tarifs (modifiables dans Table Editor) ============
create table if not exists tarifs_paiement (
  id      text primary key,
  libelle text not null,
  montant numeric not null check (montant >= 0),
  devise  text not null check (devise in ('USD', 'CDF'))
);
alter table tarifs_paiement enable row level security;
drop policy if exists "tarifs visibles" on tarifs_paiement;
drop policy if exists "tarifs admin" on tarifs_paiement;
create policy "tarifs visibles" on tarifs_paiement for select using (true);
create policy "tarifs admin" on tarifs_paiement for all to authenticated using (est_admin()) with check (est_admin());
insert into tarifs_paiement (id, libelle, montant, devise) values
  ('annonce', 'Annonce d’église', 3000, 'CDF'),
  ('pub', 'Publicité (campagne)', 1.5, 'USD'),
  ('abo_mensuel', 'Abonnement responsable – mensuel', 5, 'USD'),
  ('abo_annuel', 'Abonnement responsable – annuel', 25, 'USD'),
  ('sponsor_fidele', 'Publication sponsorisée – fidèle', 3000, 'CDF'),
  ('sponsor_responsable', 'Publication sponsorisée – responsable', 2.5, 'USD'),
  ('sponsor_abonne', 'Publication sponsorisée – responsable abonné', 1.5, 'USD')
on conflict (id) do update set libelle = excluded.libelle, montant = excluded.montant, devise = excluded.devise
  where tarifs_paiement.id in ('abo_mensuel', 'abo_annuel');  -- les tarifs d'abonnement sont fixés par cette version ; les autres, déjà modifiés par vous, restent

-- Devise réellement encaissée par WezaPay (celle de votre compte) et taux de conversion ; durée d'un sponsoring
alter table config_paiement add column if not exists devise_encaissement text not null default 'USD' check (devise_encaissement in ('USD', 'CDF'));
alter table config_paiement add column if not exists taux_cdf_usd numeric not null default 2800 check (taux_cdf_usd > 0);
alter table config_paiement add column if not exists jours_sponsor int not null default 7 check (jours_sponsor between 1 and 60);

-- ============ Abonnement des comptes responsables ============
create table if not exists souscriptions (
  utilisateur uuid primary key references auth.users(id) on delete cascade,
  fin         timestamptz not null,
  maj         timestamptz not null default now()
);
alter table souscriptions enable row level security;
drop policy if exists "souscription personnelle" on souscriptions;
create policy "souscription personnelle" on souscriptions for select to authenticated using (utilisateur = auth.uid() or est_admin());

create or replace function abonne_actif(p_id uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from souscriptions where utilisateur = p_id and fin > now());
$$;
grant execute on function abonne_actif(uuid) to authenticated;

-- ============ Commandes de paiement ============
alter table publications add column if not exists sponsorise_jusqu timestamptz;
create index if not exists publications_sponsor_idx on publications (sponsorise_jusqu) where sponsorise_jusqu is not null;

create table if not exists paiements (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  type        text not null check (type in ('annonce', 'pub', 'abo_mensuel', 'abo_annuel', 'sponsor')),
  donnees     jsonb not null default '{}',
  montant     numeric not null,           -- montant encaissé (devise d'encaissement)
  devise      text not null,
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'payee', 'a_traiter')),
  paiement    text,
  erreur      text,
  cree_le     timestamptz not null default now(),
  payee_le    timestamptz
);
create index if not exists paiements_utilisateur_idx on paiements (utilisateur, cree_le desc);
alter table paiements enable row level security;
drop policy if exists "paiements personnels" on paiements;
create policy "paiements personnels" on paiements for select to authenticated using (utilisateur = auth.uid() or est_admin());

-- ============ Prix applicable à l'utilisateur connecté ============
create or replace function tarif_pour(p_type text, out p_montant numeric, out p_devise text)
language plpgsql stable security definer set search_path = public as $$
declare cle text;
begin
  if p_type in ('annonce', 'pub') then
    if est_admin() or abonne_actif(auth.uid()) then p_montant := 0; p_devise := 'USD'; return; end if;
    cle := p_type;
  elsif p_type in ('abo_mensuel', 'abo_annuel') then
    cle := p_type;
  elsif p_type = 'sponsor' then
    if est_admin() then p_montant := 0; p_devise := 'USD'; return; end if;
    if exists (select 1 from roles where utilisateur = auth.uid() and niveau = 'responsable') then
      cle := case when abonne_actif(auth.uid()) then 'sponsor_abonne' else 'sponsor_responsable' end;
    else cle := 'sponsor_fidele'; end if;
  else raise exception 'Type inconnu'; end if;
  select montant, devise into p_montant, p_devise from tarifs_paiement where id = cle;
  if p_montant is null then raise exception 'Tarif introuvable'; end if;
end $$;
grant execute on function tarif_pour(text) to authenticated;

create or replace function mes_prix() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '{}'; t text; x record;
begin
  foreach t in array array['annonce', 'pub', 'sponsor', 'abo_mensuel', 'abo_annuel'] loop
    select * into x from tarif_pour(t);
    r := r || jsonb_build_object(t, jsonb_build_object('montant', x.p_montant, 'devise', x.p_devise));
  end loop;
  return r || jsonb_build_object(
    'abonne', coalesce(abonne_actif(auth.uid()), false),
    'abonne_jusqu', (select fin from souscriptions where utilisateur = auth.uid() and fin > now()),
    'jours_sponsor', (select jours_sponsor from config_paiement where id = 1),
    'responsable', exists (select 1 from roles where utilisateur = auth.uid() and niveau in ('responsable', 'central')));
end $$;
grant execute on function mes_prix() to authenticated;

create or replace function convertir_montant(p_montant numeric, p_de text, p_vers text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare taux numeric;
begin
  if p_de = p_vers then return p_montant; end if;
  select taux_cdf_usd into taux from config_paiement where id = 1;
  if p_de = 'USD' then return round(p_montant * taux); end if;
  return greatest(round(p_montant / taux, 2), 0.01);
end $$;
revoke all on function convertir_montant(numeric, text, text) from public, anon, authenticated;

-- ============ Contrôle des données avant paiement ============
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
  else raise exception 'Type inconnu'; end if;
end $$;
revoke all on function valider_paiement(text, jsonb) from public, anon, authenticated;

-- ============ Effet d'un paiement (ou d'un usage gratuit d'abonné) ============
create or replace function appliquer_paiement(p_user uuid, p_type text, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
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
    update publications set sponsorise_jusqu = greatest(coalesce(sponsorise_jusqu, now()), now()) + ((select jours_sponsor from config_paiement where id = 1) || ' days')::interval
    where id = (d->>'publication')::uuid;
  end if;
end $$;
revoke all on function appliquer_paiement(uuid, text, jsonb) from public, anon, authenticated;

-- ============ Création d'une commande (appelée par la fonction Cloudflare au nom de l'utilisateur) ============
create or replace function creer_paiement(p_type text, p_donnees jsonb)
returns table (reference text, montant numeric, devise text, description text, gratuit boolean, montant_affiche numeric, devise_affichee text)
language plpgsql security definer set search_path = public as $$
declare m numeric; dv text; dest text; ref text; charge numeric; lib text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  perform valider_paiement(p_type, p_donnees);
  select t.p_montant, t.p_devise into m, dv from tarif_pour(p_type) t;
  ref := 'PY-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  lib := case p_type when 'annonce' then 'Annonce d’église' when 'pub' then 'Publicité' when 'abo_mensuel' then 'Abonnement responsable (1 mois)'
                     when 'abo_annuel' then 'Abonnement responsable (1 an)' else 'Publication sponsorisée' end;
  if m = 0 then
    perform appliquer_paiement(auth.uid(), p_type, p_donnees);
    insert into paiements (reference, utilisateur, type, donnees, montant, devise, statut, payee_le) values (ref, auth.uid(), p_type, p_donnees, 0, dv, 'payee', now());
    return query select ref, 0::numeric, dv, lib, true, 0::numeric, dv;
    return;
  end if;
  if (select count(*) from paiements where utilisateur = auth.uid() and statut = 'en_attente' and cree_le > now() - interval '1 day') >= 20 then
    raise exception 'Trop de paiements en attente. Réessayez demain.';
  end if;
  select devise_encaissement into dest from config_paiement where id = 1;
  charge := convertir_montant(m, dv, dest);
  insert into paiements (reference, utilisateur, type, donnees, montant, devise) values (ref, auth.uid(), p_type, p_donnees, charge, dest);
  return query select ref, charge, dest, lib, false, m, dv;
end $$;
revoke all on function creer_paiement(text, jsonb) from public, anon;
grant execute on function creer_paiement(text, jsonb) to authenticated;

-- ============ Confirmation après paiement vérifié (appelée par la fonction Cloudflare) ============
create or replace function confirmer_paiement(p_reference text, p_secret text, p_montant numeric, p_devise text, p_paiement text)
returns text language plpgsql security definer set search_path = public as $$
declare c paiements;
begin
  if p_secret is null or p_secret <> (select secret from config_paiement where id = 1) then raise exception 'Refusé'; end if;
  select * into c from paiements where reference = p_reference for update;
  if not found then raise exception 'Commande inconnue'; end if;
  if c.statut <> 'en_attente' then return 'deja'; end if;
  if c.montant <> p_montant or upper(c.devise) <> upper(p_devise) then raise exception 'Montant ou devise différent de la commande'; end if;
  begin
    perform appliquer_paiement(c.utilisateur, c.type, c.donnees);
  exception when others then
    update paiements set statut = 'a_traiter', paiement = p_paiement, erreur = sqlerrm, payee_le = now() where id = c.id;
    return 'a_traiter';
  end;
  update paiements set statut = 'payee', paiement = p_paiement, payee_le = now() where id = c.id;
  return 'ok';
end $$;
revoke all on function confirmer_paiement(text, text, numeric, text, text) from public;
grant execute on function confirmer_paiement(text, text, numeric, text, text) to anon, authenticated;

-- ============ Le contenu payant ne peut plus être créé directement ============
drop policy if exists "responsable publie annonce" on annonces;
drop policy if exists "pubs ajout" on pubs;

-- ============ Visibilité pour tous les comptes ============
-- Publications sponsorisées : épinglées en tête de Communauté et dans À la une pour tout le monde
-- (hors personnes bloquées par le lecteur, publications masquées par lui, contenus retirés par la modération)
create or replace function publications_sponsorisees(p_limite int default 5)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int
)
language sql stable security definer set search_path = public as $$
  select f.id, f.type, f.texte, f.photo_url, f.cree_le, f.auteur, f.auteur_nom, f.auteur_photo, f.lieu_id, f.lieu_nom, f.lieu_verifie,
         f.nb_jaimes, f.nb_commentaires, f.jaime, f.a_moi, f.video_url, f.video_poster, f.video_duree, f.fond
  from (select p.id as pid from publications p where p.sponsorise_jusqu > now() and not p.retire order by random() limit least(greatest(coalesce(p_limite, 5), 1), 10)) s
  cross join lateral fil_publications(1, null, null, null, false, s.pid) f;
$$;
grant execute on function publications_sponsorisees(int) to anon, authenticated;

-- Églises à la une : mises en avant (054) ET églises d'un responsable abonné
create or replace function eglises_en_avant(p_limite int default 6)
returns table (id uuid, nom text, ville text, commune text, denomination text)
language sql stable security definer set search_path = public as $$
  select l.id, l.nom, l.ville, l.commune, l.denomination from lieux l
  where l.en_avant_jusqu > now()
     or exists (select 1 from roles r join souscriptions s on s.utilisateur = r.utilisateur
                where r.lieu_id = l.id and r.niveau = 'responsable' and s.fin > now())
  order by random() limit least(coalesce(p_limite, 6), 20);
$$;
grant execute on function eglises_en_avant(int) to anon, authenticated;
create or replace function lieu_en_avant(p_lieu uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select nullif(greatest(
    case when l.en_avant_jusqu > now() then l.en_avant_jusqu end,
    (select max(s.fin) from roles r join souscriptions s on s.utilisateur = r.utilisateur where r.lieu_id = l.id and r.niveau = 'responsable' and s.fin > now())
  ), null) from lieux l where l.id = p_lieu;
$$;
grant execute on function lieu_en_avant(uuid) to anon, authenticated;

-- RETRAIT : drop function if exists publications_sponsorisees(int), confirmer_paiement(text,text,numeric,text,text), creer_paiement(text,jsonb),
--   valider_paiement(text,jsonb), appliquer_paiement(uuid,text,jsonb), mes_prix(), tarif_pour(text), convertir_montant(numeric,text,text), abonne_actif(uuid);
--   drop table if exists paiements, souscriptions, tarifs_paiement;  puis recréer les politiques « responsable publie annonce » et « pubs ajout » (voir 004 et 028).
