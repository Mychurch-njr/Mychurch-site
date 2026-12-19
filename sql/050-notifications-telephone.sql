-- 050 : notifications téléphone (Web Push gratuit). Envoi via la fonction Cloudflare /api/push.
create extension if not exists pg_net;

create table if not exists push_abonnements (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  cree_le     timestamptz not null default now()
);
create index if not exists push_abonnements_user_idx on push_abonnements (utilisateur);
alter table push_abonnements enable row level security;   -- aucune policy : tout passe par les fonctions

create table if not exists config_push (cle text primary key, valeur text not null);
alter table config_push enable row level security;         -- jamais lisible depuis l'application
insert into config_push (cle, valeur) values
  ('url', 'https://mychurch-site.pages.dev/api/push'),
  ('secret', '__PUSH_SECRET__')
on conflict (cle) do update set valeur = excluded.valeur;

create or replace function enregistrer_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then raise exception 'Abonnement invalide'; end if;
  insert into push_abonnements (utilisateur, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set utilisateur = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth;
  -- 5 appareils maximum par compte
  delete from push_abonnements where utilisateur = auth.uid() and id in (
    select id from push_abonnements where utilisateur = auth.uid() order by cree_le desc offset 5);
end $$;
grant execute on function enregistrer_push(text, text, text) to authenticated;

create or replace function retirer_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_abonnements where endpoint = p_endpoint and utilisateur = auth.uid();
$$;
grant execute on function retirer_push(text) to authenticated;

create or replace function push_actif(p_endpoint text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from push_abonnements where endpoint = p_endpoint and utilisateur = auth.uid());
$$;
grant execute on function push_actif(text) to authenticated;

-- Envoi (appelée seulement par les déclencheurs)
create or replace function envoyer_push(p_dest uuid, p_titre text, p_corps text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_subs jsonb; v_url text; v_secret text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::jsonb)
    into v_subs from push_abonnements where utilisateur = p_dest;
  if v_subs = '[]'::jsonb then return; end if;
  select valeur into v_url from config_push where cle = 'url';
  select valeur into v_secret from config_push where cle = 'secret';
  if v_url is null or v_secret is null or v_secret like '\_\_%' then return; end if;
  perform net.http_post(url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('subs', v_subs, 'titre', p_titre, 'corps', p_corps, 'url', p_url));
exception when others then null;
end $$;
revoke all on function envoyer_push(uuid, text, text, text) from public, anon, authenticated;

create or replace function texte_push(p_type text, p_nom text, p_detail text, p_nb int) returns text
language sql immutable as $$
  select case p_type
    when 'ami_demande' then coalesce(p_nom, 'Quelqu’un') || ' vous a envoyé une demande d’ami'
    when 'ami_accepte' then coalesce(p_nom, 'Quelqu’un') || ' a accepté votre demande d’ami'
    when 'commentaire' then coalesce(p_nom, 'Quelqu’un') || ' a commenté votre publication'
    when 'commentaire_aussi' then coalesce(p_nom, 'Quelqu’un') || ' a aussi commenté une publication'
    when 'jaime' then coalesce(p_nom, 'Quelqu’un') || ' a aimé votre publication'
    when 'abonne_eglise' then coalesce(p_nom, 'Quelqu’un') || ' suit maintenant ' || coalesce(p_detail, 'votre église')
    when 'eglise_publie' then coalesce(p_detail, 'Une église') || ' a publié'
    when 'eglise_evenement' then 'Nouvel événement : ' || coalesce(p_detail, '')
    when 'priere_soutien' then coalesce(p_nom, 'Quelqu’un') || ' prie pour votre sujet de prière'
    when 'candidature' then coalesce(p_nom, 'Quelqu’un') || ' a postulé : ' || coalesce(p_detail, '')
    when 'annonce_publiee' then 'Votre annonce est publiée : ' || coalesce(p_detail, '')
    when 'annonce_refusee' then 'Votre annonce a été refusée : ' || coalesce(p_detail, '')
    when 'publication_retiree' then 'Votre publication a été retirée par la modération'
    when 'responsable_ok' then 'Votre accès responsable est approuvé'
    when 'responsable_refuse' then 'Votre demande d’accès responsable a été refusée'
    when 'verification_approuvee' then 'Votre église est vérifiée'
    when 'verification_refusee' then 'Votre demande de vérification a été refusée'
    when 'verification_a_completer' then 'Votre dossier de vérification est à compléter'
    else 'Nouvelle notification' end;
$$;

-- Chaque nouvelle notification part aussi sur le téléphone
create or replace function push_sur_notification() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform envoyer_push(new.utilisateur, 'MYCHURCH Kongo', texte_push(new.type, new.acteur_nom, new.detail, new.nb), coalesce(new.lien, '/notifications'));
  return new;
end $$;
drop trigger if exists push_notification_ins on notifications_perso;
create trigger push_notification_ins after insert on notifications_perso for each row execute function push_sur_notification();

-- Nouveau message privé ou de groupe
create or replace function push_sur_message() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_nom text; v_corps text;
begin
  v_nom := nom_public(new.auteur);
  v_corps := case when new.texte is not null then left(new.texte, 120) when new.photo_url is not null then '📷 Photo' else 'Nouveau message' end;
  for r in select utilisateur from participants where conversation_id = new.conversation_id and utilisateur <> new.auteur limit 50 loop
    perform envoyer_push(r.utilisateur, coalesce(v_nom, 'Nouveau message'), v_corps, '/conversation?id=' || new.conversation_id::text);
  end loop;
  return new;
end $$;
drop trigger if exists push_message_ins on messages;
create trigger push_message_ins after insert on messages for each row execute function push_sur_message();
