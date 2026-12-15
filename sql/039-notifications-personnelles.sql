-- 039 : Notifications personnelles (dans l'application)
-- Demandes d'amis, commentaires et « J'aime » sur vos publications, décisions sur vos demandes (responsable, vérification d'église).
-- Les notifications ne peuvent jamais bloquer l'action d'origine. Sans danger si exécuté plusieurs fois.

create table if not exists notifications_perso (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  type        text not null,
  acteur      uuid references auth.users(id) on delete set null,
  acteur_nom  text,
  detail      text,
  nb          int not null default 1,
  lien        text,
  lue         boolean not null default false,
  cree_le     timestamptz not null default now()
);
create index if not exists notifs_perso_idx on notifications_perso (utilisateur, lue, cree_le desc);
alter table notifications_perso enable row level security;
drop policy if exists "voir mes notifications" on notifications_perso;
create policy "voir mes notifications" on notifications_perso for select to authenticated using (utilisateur = auth.uid());
-- aucune écriture directe par les utilisateurs

create or replace function notifier(p_dest uuid, p_type text, p_acteur uuid, p_detail text, p_lien text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_dest is null or p_dest = p_acteur then return; end if;
  begin
    insert into notifications_perso (utilisateur, type, acteur, acteur_nom, detail, lien)
    values (p_dest, p_type, p_acteur, case when p_acteur is not null then nom_public(p_acteur) end, p_detail, p_lien);
    -- on garde les 200 dernières
    delete from notifications_perso where utilisateur = p_dest and id in (
      select id from notifications_perso where utilisateur = p_dest order by cree_le desc offset 200);
  exception when others then null;
  end;
end $$;
revoke all on function notifier(uuid, text, uuid, text, text) from public, anon, authenticated;

-- Amis
create or replace function notif_amitie() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform notifier(new.destinataire, 'ami_demande', new.demandeur, null, '/personne?id=' || new.demandeur::text);
  elsif new.statut = 'acceptee' and old.statut = 'en_attente' then
    perform notifier(new.demandeur, 'ami_accepte', new.destinataire, null, '/personne?id=' || new.destinataire::text);
  end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.amities') is not null then
    drop trigger if exists notif_amitie_ins on amities;
    create trigger notif_amitie_ins after insert or update on amities for each row execute function notif_amitie();
  end if;
end $$;

-- Commentaires
create or replace function notif_commentaire() returns trigger language plpgsql security definer set search_path = public as $$
declare v_auteur uuid;
begin
  select auteur into v_auteur from publications where id = new.publication_id;
  perform notifier(v_auteur, 'commentaire', new.auteur, null, '/publication?id=' || new.publication_id::text);
  return new;
end $$;
drop trigger if exists notif_commentaire_ins on commentaires;
create trigger notif_commentaire_ins after insert on commentaires for each row execute function notif_commentaire();

-- « J'aime » : une seule notification non lue par publication, avec le total
create or replace function notif_jaime() returns trigger language plpgsql security definer set search_path = public as $$
declare v_auteur uuid; v_lien text := '/publication?id=' || new.publication_id::text; v_id uuid;
begin
  select auteur into v_auteur from publications where id = new.publication_id;
  if v_auteur is null or v_auteur = new.utilisateur then return new; end if;
  begin
    select id into v_id from notifications_perso where utilisateur = v_auteur and type = 'jaime' and lien = v_lien and not lue limit 1;
    if v_id is not null then
      update notifications_perso set nb = nb + 1, cree_le = now(), acteur = new.utilisateur, acteur_nom = nom_public(new.utilisateur) where id = v_id;
    else
      perform notifier(v_auteur, 'jaime', new.utilisateur, null, v_lien);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists notif_jaime_ins on jaimes;
create trigger notif_jaime_ins after insert on jaimes for each row execute function notif_jaime();

-- Décision sur une demande d'accès responsable
create or replace function notif_demande_responsable() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.statut = 'en_attente' and new.statut in ('approuvee', 'refusee') then
    perform notifier(new.utilisateur, case when new.statut = 'approuvee' then 'responsable_ok' else 'responsable_refuse' end, null,
      (select l.nom from lieux l where l.id = new.lieu_id), case when new.statut = 'approuvee' then '/espace-responsable' else '/compte' end);
  end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.demandes_responsable') is not null then
    drop trigger if exists notif_demande_resp on demandes_responsable;
    create trigger notif_demande_resp after update on demandes_responsable for each row execute function notif_demande_responsable();
  end if;
end $$;

-- Décision sur une demande de vérification d'église
create or replace function notif_verification() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.statut is distinct from old.statut and new.statut in ('approuvee', 'refusee', 'a_completer') then
    perform notifier(new.demandeur, 'verification_' || new.statut, null, (select l.nom from lieux l where l.id = new.lieu_id), '/espace-responsable');
  end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.demandes_verification') is not null then
    drop trigger if exists notif_verif on demandes_verification;
    create trigger notif_verif after update on demandes_verification for each row execute function notif_verification();
  end if;
end $$;

-- Lecture
create or replace function mes_notifications(p_limite int default 40)
returns table (id uuid, type text, acteur uuid, acteur_nom text, detail text, nb int, lien text, lue boolean, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.type, n.acteur, n.acteur_nom, n.detail, n.nb, n.lien, n.lue, n.cree_le
  from notifications_perso n
  where n.utilisateur = auth.uid()
  order by n.cree_le desc
  limit least(greatest(p_limite, 1), 100);
$$;
grant execute on function mes_notifications(int) to authenticated;

create or replace function nb_notifications() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from notifications_perso where utilisateur = auth.uid() and not lue;
$$;
grant execute on function nb_notifications() to authenticated;

create or replace function marquer_notifications_lues() returns void
language sql security definer set search_path = public as $$
  update notifications_perso set lue = true where utilisateur = auth.uid() and not lue;
$$;
grant execute on function marquer_notifications_lues() to authenticated;
