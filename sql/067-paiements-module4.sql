-- MYCHURCH Kongo : Module 4 — paiements façon Facebook
-- À exécuter une fois dans Supabase > SQL Editor (après 066).
-- Contenu : promotion d'une publication (forfaits 3/7/14/30 jours OU budget libre 1 à 25 USD par jour, ville, objectif),
-- résultats de la promotion, codes promo créés par l'administrateur, rappel d'abonnement avant l'échéance.
-- Ne touche à aucun contenu existant ; les anciens tarifs « sponsor_* » restent en base mais ne sont plus utilisés.

-- ============ Forfaits de promotion (modifiables dans Table Editor) ============
create table if not exists forfaits_sponsor (
  jours   int primary key check (jours between 1 and 60),
  montant numeric not null check (montant >= 1)     -- en USD ; WezaPay refuse moins de 1 USD
);
alter table forfaits_sponsor enable row level security;
drop policy if exists "forfaits visibles" on forfaits_sponsor;
drop policy if exists "forfaits admin" on forfaits_sponsor;
create policy "forfaits visibles" on forfaits_sponsor for select using (true);
create policy "forfaits admin" on forfaits_sponsor for all to authenticated using (est_admin()) with check (est_admin());
insert into forfaits_sponsor (jours, montant) values (3, 1), (7, 1.5), (14, 2.5), (30, 4) on conflict (jours) do nothing;

-- ============ Codes promo (créés par l'administrateur) ============
create table if not exists codes_promo (
  code            text primary key check (code = upper(code) and char_length(code) between 3 and 30),
  pourcent        int not null check (pourcent between 1 and 100),
  jusqu           timestamptz,
  max_utilisations int check (max_utilisations is null or max_utilisations > 0),
  utilisations    int not null default 0,
  actif           boolean not null default true,
  cree_le         timestamptz not null default now()
);
alter table codes_promo enable row level security;
drop policy if exists "codes promo admin" on codes_promo;
create policy "codes promo admin" on codes_promo for all to authenticated using (est_admin()) with check (est_admin());

-- ============ Promotions et statistiques ============
create table if not exists sponsorisations (
  id          uuid primary key default gen_random_uuid(),
  publication uuid not null references publications(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  debut       timestamptz not null,
  fin         timestamptz not null,
  jours       int not null,
  budget_jour numeric not null default 0,   -- USD par jour (poids de diffusion)
  montant_usd numeric not null default 0,
  ville       text,
  objectif    text not null default 'vues' check (objectif in ('vues', 'clics', 'abonnes')),
  cree_le     timestamptz not null default now()
);
create index if not exists sponsorisations_pub_idx on sponsorisations (publication, fin desc);
alter table sponsorisations enable row level security;
drop policy if exists "sponsorisations personnelles" on sponsorisations;
create policy "sponsorisations personnelles" on sponsorisations for select to authenticated using (utilisateur = auth.uid() or est_admin());

create table if not exists sponsor_stats (
  sponsorisation uuid not null references sponsorisations(id) on delete cascade,
  jour  date not null default current_date,
  vues  int not null default 0,
  clics int not null default 0,
  primary key (sponsorisation, jour)
);
alter table sponsor_stats enable row level security;     -- aucune politique : accès uniquement par les fonctions ci-dessous
create table if not exists sponsor_vus (
  sponsorisation uuid not null references sponsorisations(id) on delete cascade,
  lecteur uuid not null references auth.users(id) on delete cascade,
  primary key (sponsorisation, lecteur)
);
alter table sponsor_vus enable row level security;

-- ============ Prix (une seule fonction, utilisée à l'aperçu ET à la commande) ============
create or replace function calculer_prix(p_type text, d jsonb, out p_montant numeric, out p_devise text, out p_remise int)
language plpgsql stable security definer set search_path = public as $$
declare base numeric; jours int; budget numeric; mode text; code text; c codes_promo; mini numeric;
begin
  p_remise := 0;
  if p_type = 'sponsor' then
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

create or replace function apercu_prix(p_type text, p_donnees jsonb)
returns table (montant numeric, devise text, remise int)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  return query select x.p_montant, x.p_devise, x.p_remise from calculer_prix(p_type, coalesce(p_donnees, '{}'::jsonb)) x;
end $$;
revoke all on function apercu_prix(text, jsonb) from public, anon;
grant execute on function apercu_prix(text, jsonb) to authenticated;

-- ============ Contrôle des données ============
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
  else raise exception 'Type inconnu'; end if;
end $$;
revoke all on function valider_paiement(text, jsonb) from public, anon, authenticated;

-- ============ Effet d'un paiement ============
create or replace function appliquer_paiement(p_user uuid, p_type text, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_debut timestamptz; v_jours int; v_prix numeric; v_budget numeric;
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
  end if;
  if coalesce(d->>'code', '') <> '' then
    update codes_promo set utilisations = utilisations + 1 where code = upper(btrim(d->>'code'));
  end if;
end $$;
revoke all on function appliquer_paiement(uuid, text, jsonb) from public, anon, authenticated;

-- ============ Création d'une commande ============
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
                     when 'abo_annuel' then 'Abonnement responsable (1 an)' else 'Publication sponsorisée' end;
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

-- ============ Diffusion ciblée et pondérée par le budget ============
drop function if exists publications_sponsorisees(int);
create or replace function publications_sponsorisees(p_limite int default 5)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int, lien text, source text, lien_auteur text,
  audience text, modifie_le timestamptz, commentaires_mode text, enregistre boolean,
  photos text[], humeur text, identifies jsonb, lieu_etiquette text, lieu_tag uuid, sondage jsonb, programme_le timestamptz,
  ma_reaction text, reactions jsonb, partage jsonb, nb_partages int
)
language sql stable security definer set search_path = public as $$
  select f.id, f.type, f.texte, f.photo_url, f.cree_le, f.auteur, f.auteur_nom, f.auteur_photo, f.lieu_id, f.lieu_nom, f.lieu_verifie,
         f.nb_jaimes, f.nb_commentaires, f.jaime, f.a_moi, f.video_url, f.video_poster, f.video_duree, f.fond, f.lien, f.source, f.lien_auteur,
         f.audience, f.modifie_le, f.commentaires_mode, f.enregistre, f.photos, f.humeur, f.identifies, f.lieu_etiquette, f.lieu_tag,
         f.sondage, f.programme_le, f.ma_reaction, f.reactions, f.partage, f.nb_partages
  from (
    select s.publication as pid, max(s.budget_jour) as poids
    from sponsorisations s join publications p on p.id = s.publication
    where s.debut <= now() and s.fin > now() and not p.retire
      and (s.ville is null
           or lower(s.ville) = lower(coalesce((select pr.ville from profils pr where pr.id = auth.uid()), '')))
    group by s.publication
    order by power(random(), 1.0 / greatest(max(s.budget_jour), 0.1)) desc
    limit least(greatest(coalesce(p_limite, 5), 1), 10)
  ) s
  cross join lateral fil_publications(1, null, null, null, false, s.pid) f;
$$;
grant execute on function publications_sponsorisees(int) to anon, authenticated;

-- Comptage des vues et des clics (un appel par affichage / par clic)
create or replace function compter_sponsor(p_publication uuid, p_evenement text) returns void
language plpgsql security definer set search_path = public as $$
declare s sponsorisations;
begin
  if p_evenement not in ('vue', 'clic') then return; end if;
  select * into s from sponsorisations where publication = p_publication and debut <= now() and fin > now() order by debut desc limit 1;
  if not found or s.utilisateur = auth.uid() then return; end if;
  insert into sponsor_stats (sponsorisation, jour, vues, clics)
  values (s.id, current_date, case when p_evenement = 'vue' then 1 else 0 end, case when p_evenement = 'clic' then 1 else 0 end)
  on conflict (sponsorisation, jour) do update
    set vues = sponsor_stats.vues + excluded.vues, clics = sponsor_stats.clics + excluded.clics;
  if p_evenement = 'vue' and auth.uid() is not null then
    insert into sponsor_vus (sponsorisation, lecteur) values (s.id, auth.uid()) on conflict do nothing;
  end if;
end $$;
revoke all on function compter_sponsor(uuid, text) from public;
grant execute on function compter_sponsor(uuid, text) to anon, authenticated;

-- Résultats d'une publication promue (auteur, responsable de l'église ou administrateur)
create or replace function resultats_sponsor(p_publication uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pub publications; debut0 timestamptz; v int; c int; t int; r int; cm int; ab int; mt numeric; obj text; res numeric;
begin
  select * into pub from publications where id = p_publication;
  if not found then return null; end if;
  if not (est_admin() or pub.auteur = auth.uid() or (pub.lieu_id is not null and gere_lieu(pub.lieu_id))) then raise exception 'Accès refusé'; end if;
  select min(debut), coalesce(sum(montant_usd), 0) into debut0, mt from sponsorisations where publication = p_publication;
  if debut0 is null then return null; end if;
  select coalesce(sum(st.vues), 0), coalesce(sum(st.clics), 0) into v, c
    from sponsor_stats st join sponsorisations s on s.id = st.sponsorisation where s.publication = p_publication;
  select count(distinct sv.lecteur) into t from sponsor_vus sv join sponsorisations s on s.id = sv.sponsorisation where s.publication = p_publication;
  select count(*) into r from jaimes where publication_id = p_publication and cree_le >= debut0;
  select count(*) into cm from commentaires where publication_id = p_publication and not retire and cree_le >= debut0;
  select count(*) into ab from abonnes_profils where suivi = pub.auteur and cree_le >= debut0;
  select objectif into obj from sponsorisations where publication = p_publication order by cree_le desc limit 1;
  res := case obj when 'clics' then c when 'abonnes' then ab else v end;
  return jsonb_build_object(
    'vues', v, 'clics', c, 'touchees', t, 'reactions', r, 'commentaires', cm, 'nouveaux_abonnes', ab,
    'depense_usd', mt, 'objectif', obj, 'resultat', res,
    'cout_par_resultat', case when res > 0 then round(mt / res, 3) end,
    'actif', exists (select 1 from sponsorisations where publication = p_publication and debut <= now() and fin > now()),
    'promotions', (select coalesce(jsonb_agg(jsonb_build_object('debut', s.debut, 'fin', s.fin, 'jours', s.jours, 'montant_usd', s.montant_usd, 'ville', s.ville, 'objectif', s.objectif) order by s.debut desc), '[]'::jsonb)
                   from sponsorisations s where s.publication = p_publication));
end $$;
revoke all on function resultats_sponsor(uuid) from public, anon;
grant execute on function resultats_sponsor(uuid) to authenticated;

-- Mes promotions (une ligne par publication promue)
create or replace function mes_promotions() returns table (publication uuid, extrait text, derniere_fin timestamptz, total_usd numeric, nb int, actif boolean)
language sql stable security definer set search_path = public as $$
  select s.publication, left(coalesce(p.texte, ''), 90), max(s.fin), sum(s.montant_usd), count(*)::int, bool_or(s.debut <= now() and s.fin > now())
  from sponsorisations s join publications p on p.id = s.publication
  where s.utilisateur = auth.uid()
  group by s.publication, p.texte
  order by max(s.fin) desc limit 50;
$$;
revoke all on function mes_promotions() from public, anon;
grant execute on function mes_promotions() to authenticated;

-- ============ Rappel d'abonnement (appelé à l'ouverture du compte ; 1 rappel maximum tous les 3 jours) ============
create or replace function rappel_abonnement() returns int
language plpgsql security definer set search_path = public as $$
declare fin_ts timestamptz; reste int;
begin
  if auth.uid() is null then return null; end if;
  select fin into fin_ts from souscriptions where utilisateur = auth.uid();
  if fin_ts is null then return null; end if;
  reste := ceil(extract(epoch from (fin_ts - now())) / 86400)::int;
  if reste <= 7 and reste > -15
     and not exists (select 1 from notifications_perso where utilisateur = auth.uid() and type = 'abo_rappel' and cree_le > now() - interval '3 days') then
    perform notifier(auth.uid(), 'abo_rappel', null, case when reste > 0 then 'Il reste ' || reste || ' jour(s)' else 'Abonnement terminé' end, '/abonnement');
  end if;
  return reste;
end $$;
revoke all on function rappel_abonnement() from public, anon;
grant execute on function rappel_abonnement() to authenticated;

-- RETRAIT : drop function if exists apercu_prix(text,jsonb), calculer_prix(text,jsonb), compter_sponsor(uuid,text), resultats_sponsor(uuid), mes_promotions(), rappel_abonnement();
--   drop table if exists sponsor_vus, sponsor_stats, sponsorisations, codes_promo, forfaits_sponsor;  (puis ré-exécuter 055 et 066 pour retrouver les anciennes fonctions)
