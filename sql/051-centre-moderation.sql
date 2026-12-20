-- 051 : centre de modération (publications, commentaires, stories, profils, messages signalés) + sanctions
-- 1. Signalements : stories et profils en plus
alter table signalements drop constraint if exists signalements_cible_type_check;
alter table signalements add constraint signalements_cible_type_check
  check (cible_type in ('publication', 'commentaire', 'story', 'profil'));
alter table stories add column if not exists retire boolean not null default false;

create or replace function story_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from stories s
    where s.id = p_id and s.expire_le > now() and not s.retire
      and (
        (s.lieu_id is not null and exists (select 1 from lieux l where l.id = s.lieu_id and l.statut = 'verifie'))
        or (auth.uid() is not null and (s.auteur = auth.uid() or (s.lieu_id is null and sont_amis(s.auteur, auth.uid()))))
      )
      and not exists (select 1 from blocages b
                      where (b.bloqueur = auth.uid() and b.bloque = s.auteur) or (b.bloque = auth.uid() and b.bloqueur = s.auteur))
  );
$$;
grant execute on function story_visible(uuid) to anon, authenticated;

-- Masquage automatique : 3 personnes différentes (publications, commentaires, stories)
create or replace function masquer_si_signale() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from signalements where cible_type = new.cible_type and cible_id = new.cible_id and not traite) >= 3 then
    if new.cible_type = 'publication' then update publications set retire = true where id = new.cible_id;
    elsif new.cible_type = 'commentaire' then update commentaires set retire = true where id = new.cible_id;
    elsif new.cible_type = 'story' then update stories set retire = true where id = new.cible_id;
    end if;
  end if;
  return new;
end $$;

-- 2. Sanctions
create table if not exists sanctions (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  type        text not null check (type in ('avertissement', 'suspension', 'bannissement')),
  motif       text,
  jusqu_a     timestamptz,
  levee       boolean not null default false,
  par         uuid references auth.users(id) on delete set null,
  cree_le     timestamptz not null default now()
);
create index if not exists sanctions_user_idx on sanctions (utilisateur, cree_le desc);
alter table sanctions enable row level security;

create table if not exists moderation_journal (
  id          uuid primary key default gen_random_uuid(),
  admin       uuid references auth.users(id) on delete set null,
  action      text not null,
  cible_type  text,
  cible_id    uuid,
  auteur      uuid,
  motif       text,
  cree_le     timestamptz not null default now()
);
alter table moderation_journal enable row level security;

create or replace function sanction_active(p_user uuid) returns sanctions
language sql stable security definer set search_path = public as $$
  select s from sanctions s
  where s.utilisateur = p_user and not s.levee and s.type in ('suspension', 'bannissement')
    and (s.jusqu_a is null or s.jusqu_a > now())
  order by s.cree_le desc limit 1;
$$;
revoke all on function sanction_active(uuid) from public, anon, authenticated;

create or replace function interdire_si_sanctionne() returns trigger language plpgsql security definer set search_path = public as $$
declare v_u uuid; v_s sanctions;
begin
  v_u := new.auteur;
  select * into v_s from sanction_active(v_u);
  if v_s.id is not null then
    if v_s.type = 'bannissement' then raise exception 'Votre compte a été banni par la modération.'; end if;
    raise exception 'Votre compte est suspendu jusqu’au %.', to_char(v_s.jusqu_a at time zone 'Africa/Kinshasa', 'DD/MM/YYYY HH24:MI');
  end if;
  return new;
end $$;
drop trigger if exists interdire_publications on publications;
create trigger interdire_publications before insert on publications for each row execute function interdire_si_sanctionne();
drop trigger if exists interdire_commentaires on commentaires;
create trigger interdire_commentaires before insert on commentaires for each row execute function interdire_si_sanctionne();
drop trigger if exists interdire_messages on messages;
create trigger interdire_messages before insert on messages for each row execute function interdire_si_sanctionne();
drop trigger if exists interdire_stories on stories;
create trigger interdire_stories before insert on stories for each row execute function interdire_si_sanctionne();

-- Ce que l'utilisateur voit de sa propre sanction
create or replace function ma_sanction() returns table (type text, motif text, jusqu_a timestamptz)
language sql stable security definer set search_path = public as $$
  select s.type, s.motif, s.jusqu_a from sanction_active(auth.uid()) s where s.id is not null;
$$;
grant execute on function ma_sanction() to authenticated;

-- 3. File de modération (administrateur central)
create or replace function moderation_a_traiter()
returns table (cible_type text, cible_id uuid, nb int, motifs text, extrait text, media text, auteur uuid, auteur_nom text, nb_sanctions int, dernier timestamptz, deja_masque boolean)
language sql stable security definer set search_path = public as $$
  with g as (
    select s.cible_type, s.cible_id, count(*)::int as nb,
           string_agg(distinct nullif(trim(s.motif), ''), ' · ') as motifs, max(s.cree_le) as dernier
    from signalements s where est_admin() and not s.traite group by s.cible_type, s.cible_id
    union all
    select 'message', m.message_id, count(*)::int, null, max(m.cree_le)
    from messages_signalements m where est_admin() group by m.message_id
  ), d as (
    select g.*,
      case g.cible_type
        when 'publication' then (select left(coalesce(p.texte, ''), 300) from publications p where p.id = g.cible_id)
        when 'commentaire' then (select left(c.texte, 300) from commentaires c where c.id = g.cible_id)
        when 'story' then (select coalesce(st.legende, 'Story') from stories st where st.id = g.cible_id)
        when 'message' then (select left(coalesce(me.texte, '(photo)'), 300) from messages me where me.id = g.cible_id)
        else 'Profil signalé' end as extrait,
      case g.cible_type
        when 'publication' then (select coalesce(p.photo_url, p.video_poster) from publications p where p.id = g.cible_id)
        when 'story' then (select st.url from stories st where st.id = g.cible_id)
        when 'message' then (select me.photo_url from messages me where me.id = g.cible_id)
        else null end as media,
      case g.cible_type
        when 'publication' then (select p.auteur from publications p where p.id = g.cible_id)
        when 'commentaire' then (select c.auteur from commentaires c where c.id = g.cible_id)
        when 'story' then (select st.auteur from stories st where st.id = g.cible_id)
        when 'message' then (select me.auteur from messages me where me.id = g.cible_id)
        else g.cible_id end as auteur,
      case g.cible_type
        when 'publication' then (select p.retire from publications p where p.id = g.cible_id)
        when 'commentaire' then (select c.retire from commentaires c where c.id = g.cible_id)
        when 'story' then (select st.retire from stories st where st.id = g.cible_id)
        when 'message' then (select me.retire from messages me where me.id = g.cible_id)
        else false end as masque
    from g
  )
  select d.cible_type, d.cible_id, d.nb, d.motifs, d.extrait, d.media, d.auteur,
         coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Compte sans nom'),
         (select count(*)::int from sanctions sa where sa.utilisateur = d.auteur),
         d.dernier, coalesce(d.masque, false)
  from d left join profils pr on pr.id = d.auteur
  where est_admin()
  order by d.dernier desc
  limit 100;
$$;
grant execute on function moderation_a_traiter() to authenticated;

-- 4. Décision : retirer / garder, avec sanction facultative sur l'auteur
create or replace function moderer(p_type text, p_cible uuid, p_decision text, p_sanction text default null, p_jours int default null, p_motif text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_auteur uuid; v_retirer boolean := (p_decision = 'retirer'); v_fin timestamptz; v_motif text := nullif(trim(coalesce(p_motif, '')), '');
begin
  if not est_admin() then raise exception 'Action non autorisée'; end if;
  if p_type not in ('publication', 'commentaire', 'story', 'profil', 'message') then raise exception 'Type inconnu'; end if;
  if p_decision not in ('retirer', 'garder') then raise exception 'Décision inconnue'; end if;

  if p_type = 'publication' then select auteur into v_auteur from publications where id = p_cible; update publications set retire = v_retirer where id = p_cible;
  elsif p_type = 'commentaire' then select auteur into v_auteur from commentaires where id = p_cible; update commentaires set retire = v_retirer where id = p_cible;
  elsif p_type = 'story' then select auteur into v_auteur from stories where id = p_cible; update stories set retire = v_retirer where id = p_cible;
  elsif p_type = 'message' then select auteur into v_auteur from messages where id = p_cible; update messages set retire = v_retirer where id = p_cible;
  else v_auteur := p_cible; end if;

  update signalements set traite = true where cible_type = p_type and cible_id = p_cible;
  if p_type = 'message' then delete from messages_signalements where message_id = p_cible; end if;

  if v_retirer and p_type <> 'profil' and v_auteur is not null then
    perform notifier(v_auteur, 'contenu_retire', null, coalesce(v_motif, 'contenu non conforme aux règles'), null);
  end if;

  if p_sanction is not null and v_auteur is not null then
    if p_sanction not in ('avertissement', 'suspension', 'bannissement') then raise exception 'Sanction inconnue'; end if;
    if v_auteur = auth.uid() then raise exception 'Vous ne pouvez pas vous sanctionner'; end if;
    if p_sanction = 'suspension' then v_fin := now() + make_interval(days => greatest(coalesce(p_jours, 1), 1)); end if;
    insert into sanctions (utilisateur, type, motif, jusqu_a, par) values (v_auteur, p_sanction, v_motif, v_fin, auth.uid());
    perform notifier(v_auteur, 'sanction_' || p_sanction, null, coalesce(v_motif, 'non-respect des règles'), null);
  end if;

  insert into moderation_journal (admin, action, cible_type, cible_id, auteur, motif)
  values (auth.uid(), p_decision || coalesce(' + ' || p_sanction || coalesce(' ' || p_jours::text || ' j', ''), ''), p_type, p_cible, v_auteur, v_motif);
end $$;
grant execute on function moderer(text, uuid, text, text, int, text) to authenticated;

create or replace function sanctions_en_cours()
returns table (id uuid, utilisateur uuid, nom text, type text, motif text, jusqu_a timestamptz, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.utilisateur, coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Compte sans nom'), s.type, s.motif, s.jusqu_a, s.cree_le
  from sanctions s left join profils pr on pr.id = s.utilisateur
  where est_admin() and not s.levee and s.type in ('suspension', 'bannissement') and (s.jusqu_a is null or s.jusqu_a > now())
  order by s.cree_le desc;
$$;
grant execute on function sanctions_en_cours() to authenticated;

create or replace function lever_sanction(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare v_u uuid;
begin
  if not est_admin() then raise exception 'Action non autorisée'; end if;
  update sanctions set levee = true where id = p_id returning utilisateur into v_u;
  insert into moderation_journal (admin, action, cible_type, cible_id, auteur) values (auth.uid(), 'sanction levée', 'profil', v_u, v_u);
end $$;
grant execute on function lever_sanction(uuid) to authenticated;

create or replace function moderation_historique(p_limite int default 50)
returns table (action text, cible_type text, auteur_nom text, admin_nom text, motif text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select j.action, j.cible_type,
         coalesce(nullif(trim(concat_ws(' ', pa.prenom, pa.nom)), ''), '—'),
         coalesce(nullif(trim(concat_ws(' ', pb.prenom, pb.nom)), ''), '—'), j.motif, j.cree_le
  from moderation_journal j
  left join profils pa on pa.id = j.auteur left join profils pb on pb.id = j.admin
  where est_admin() order by j.cree_le desc limit least(greatest(p_limite, 1), 200);
$$;
grant execute on function moderation_historique(int) to authenticated;

-- 5. Textes des notifications téléphone (nouveaux types)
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
    when 'contenu_retire' then 'Un de vos contenus a été retiré par la modération : ' || coalesce(p_detail, '')
    when 'sanction_avertissement' then 'Avertissement de la modération : ' || coalesce(p_detail, '')
    when 'sanction_suspension' then 'Votre compte est suspendu : ' || coalesce(p_detail, '')
    when 'sanction_bannissement' then 'Votre compte a été banni : ' || coalesce(p_detail, '')
    when 'publication_retiree' then 'Votre publication a été retirée par la modération'
    when 'responsable_ok' then 'Votre accès responsable est approuvé'
    when 'responsable_refuse' then 'Votre demande d’accès responsable a été refusée'
    when 'verification_approuvee' then 'Votre église est vérifiée'
    when 'verification_refusee' then 'Votre demande de vérification a été refusée'
    when 'verification_a_completer' then 'Votre dossier de vérification est à compléter'
    else 'Nouvelle notification' end;
$$;

