-- 046 : notifications façon Facebook (suite de 039)
-- Nouveaux événements notifiés : commentaires sur une publication que vous avez commentée, nouveaux abonnés à votre église,
-- publications et événements des églises que vous suivez, prières soutenues, candidatures et décisions sur vos annonces,
-- publication retirée par la modération. Les notifications ne bloquent jamais l'action d'origine.
-- Sans danger si exécuté plusieurs fois. Nécessite le SQL 039.

-- Notification regroupée : une seule ligne non lue par (type, lien), avec le total
create or replace function notifier_groupe(p_dest uuid, p_type text, p_acteur uuid, p_detail text, p_lien text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_dest is null or p_dest = p_acteur then return; end if;
  begin
    select id into v_id from notifications_perso where utilisateur = p_dest and type = p_type and lien = p_lien and not lue limit 1;
    if v_id is not null then
      update notifications_perso set nb = nb + 1, cree_le = now(), acteur = p_acteur,
             acteur_nom = case when p_acteur is not null then nom_public(p_acteur) end where id = v_id;
    else
      perform notifier(p_dest, p_type, p_acteur, p_detail, p_lien);
    end if;
  exception when others then null;
  end;
end $$;
revoke all on function notifier_groupe(uuid, text, uuid, text, text) from public, anon, authenticated;

-- 1. Commentaire : prévient aussi les autres personnes qui ont déjà commenté la publication
create or replace function notif_commentaire() returns trigger language plpgsql security definer set search_path = public as $$
declare v_auteur uuid; v_lien text := '/publication?id=' || new.publication_id::text; r record;
begin
  select auteur into v_auteur from publications where id = new.publication_id;
  perform notifier_groupe(v_auteur, 'commentaire', new.auteur, null, v_lien);
  for r in select distinct c.auteur from commentaires c
           where c.publication_id = new.publication_id and c.auteur <> new.auteur and c.auteur is distinct from v_auteur and not c.retire
           limit 20 loop
    perform notifier_groupe(r.auteur, 'commentaire_aussi', new.auteur, null, v_lien);
  end loop;
  return new;
end $$;

-- 2. Nouvel abonné à votre église : prévient les responsables
create or replace function notif_abonne() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_nom text;
begin
  select nom into v_nom from lieux where id = new.lieu_id;
  for r in select distinct utilisateur from roles where niveau = 'responsable' and lieu_id = new.lieu_id loop
    perform notifier_groupe(r.utilisateur, 'abonne_eglise', new.utilisateur, v_nom, '/lieu?id=' || new.lieu_id::text);
  end loop;
  return new;
end $$;
drop trigger if exists notif_abonne_ins on abonnements;
create trigger notif_abonne_ins after insert on abonnements for each row execute function notif_abonne();

-- 3. Une église que vous suivez publie
create or replace function notif_publication_eglise() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_nom text;
begin
  if new.lieu_id is null then return new; end if;
  select nom into v_nom from lieux where id = new.lieu_id;
  for r in select a.utilisateur from abonnements a where a.lieu_id = new.lieu_id and a.utilisateur <> new.auteur limit 2000 loop
    perform notifier(r.utilisateur, 'eglise_publie', null, v_nom, '/publication?id=' || new.id::text);
  end loop;
  return new;
end $$;
drop trigger if exists notif_publication_eglise_ins on publications;
create trigger notif_publication_eglise_ins after insert on publications for each row execute function notif_publication_eglise();

-- 4. Une église que vous suivez crée un événement
create or replace function notif_evenement_eglise() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_nom text;
begin
  select nom into v_nom from lieux where id = new.lieu_id;
  for r in select a.utilisateur from abonnements a where a.lieu_id = new.lieu_id limit 2000 loop
    perform notifier(r.utilisateur, 'eglise_evenement', null, v_nom || ' · ' || new.titre, '/evenement?id=' || new.id::text);
  end loop;
  return new;
end $$;
drop trigger if exists notif_evenement_eglise_ins on evenements;
create trigger notif_evenement_eglise_ins after insert on evenements for each row execute function notif_evenement_eglise();

-- 5. Quelqu'un prie pour votre sujet de prière
create or replace function notif_priere_soutien() returns trigger language plpgsql security definer set search_path = public as $$
declare v_auteur uuid;
begin
  select auteur into v_auteur from prieres where id = new.priere_id;
  perform notifier_groupe(v_auteur, 'priere_soutien', new.utilisateur, null, '/priere');
  return new;
end $$;
do $$ begin
  if to_regclass('public.prieres_soutiens') is not null then
    drop trigger if exists notif_priere_soutien_ins on prieres_soutiens;
    create trigger notif_priere_soutien_ins after insert on prieres_soutiens for each row execute function notif_priere_soutien();
  end if;
end $$;

-- 6. Candidature reçue sur votre annonce
create or replace function notif_candidature() returns trigger language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select auteur, titre into o from opportunites where id = new.opportunite_id;
  perform notifier_groupe(o.auteur, 'candidature', new.utilisateur, o.titre, '/opportunite?id=' || new.opportunite_id::text);
  return new;
end $$;
do $$ begin
  if to_regclass('public.candidatures_opportunites') is not null then
    drop trigger if exists notif_candidature_ins on candidatures_opportunites;
    create trigger notif_candidature_ins after insert on candidatures_opportunites for each row execute function notif_candidature();
  end if;
end $$;

-- 7. Décision de l'administration sur votre annonce (opportunité)
create or replace function notif_opportunite_decision() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.statut is distinct from old.statut and old.statut = 'en_attente' and new.statut in ('publiee', 'refusee') then
    perform notifier(new.auteur, 'annonce_' || new.statut, null, new.titre, case when new.statut = 'publiee' then '/opportunite?id=' || new.id::text else '/mes-annonces' end);
  end if;
  return new;
end $$;
drop trigger if exists notif_opportunite_decision_upd on opportunites;
create trigger notif_opportunite_decision_upd after update on opportunites for each row execute function notif_opportunite_decision();

-- 8. Votre publication a été retirée par la modération
create or replace function notif_publication_retiree() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.retire and not old.retire then
    perform notifier(new.auteur, 'publication_retiree', null, left(new.texte, 60), '/communaute');
  end if;
  return new;
end $$;
drop trigger if exists notif_publication_retiree_upd on publications;
create trigger notif_publication_retiree_upd after update on publications for each row execute function notif_publication_retiree();

-- 9. Lecture enrichie : photo de la personne (si publique) ou de l'église
create or replace function mes_notifications_v2(p_limite int default 60)
returns table (id uuid, type text, acteur uuid, acteur_nom text, acteur_photo text, detail text, nb int, lien text, lue boolean, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.type, n.acteur, n.acteur_nom,
         (select pr.photo_url from profils pr where pr.id = n.acteur and pr.visibilite->>'photo' = 'public'),
         n.detail, n.nb, n.lien, n.lue, n.cree_le
  from notifications_perso n
  where n.utilisateur = auth.uid()
  order by n.cree_le desc
  limit least(greatest(p_limite, 1), 100);
$$;
grant execute on function mes_notifications_v2(int) to authenticated;

create or replace function marquer_notification_lue(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update notifications_perso set lue = true where id = p_id and utilisateur = auth.uid();
$$;
grant execute on function marquer_notification_lue(uuid) to authenticated;

create or replace function supprimer_notification(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from notifications_perso where id = p_id and utilisateur = auth.uid();
$$;
grant execute on function supprimer_notification(uuid) to authenticated;
