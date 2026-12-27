-- 090 — Espace média M7 : validation au début, badge de confiance sur demande, mise en avant.
-- À lancer APRÈS 085, 088 et 089.

-- 1) Validation au début : les 3 premiers articles d'un média non « de confiance » sont vérifiés par l'administration.
--    Ensuite (3 articles validés) ou dès le badge « de confiance » : publication libre.
create or replace function validation_debut_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_confiance boolean; v_valides int;
begin
  if est_admin() then return new; end if;
  select de_confiance into v_confiance from organes_media where id = new.media_id;
  if coalesce(v_confiance, false) then return new; end if;
  select count(*) into v_valides from articles where media_id = new.media_id and statut in ('publie', 'retire', 'programme');
  if v_valides < 3 then
    new.statut := 'en_attente'; new.publie_le := null;
  end if;
  return new;
end $$;
drop trigger if exists zz_validation_debut_media on articles;
create trigger zz_validation_debut_media before insert on articles for each row execute function validation_debut_media();

drop policy if exists "articles creation" on articles;
create policy "articles creation" on articles for insert to authenticated
  with check (gere_media(media_id) and exists (select 1 from organes_media m where m.id = media_id and m.statut = 'approuve') and statut in ('publie', 'programme', 'en_attente') and note_admin is null);

-- Les abonnés sont avertis aussi quand l'administration valide un article ; l'auteur est prévenu de la décision
create or replace function notifier_abonnes_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid; r record;
begin
  if new.statut <> 'publie' then return new; end if;
  if tg_op = 'UPDATE' and old.statut not in ('programme', 'en_attente') then return new; end if;
  select nom, proprietaire into v_nom, v_proprio from organes_media where id = new.media_id;
  for r in select utilisateur from media_abonnes where media_id = new.media_id limit 5000 loop
    perform notifier(r.utilisateur, 'media_article', v_proprio, v_nom, '/article?id=' || new.id);
  end loop;
  return new;
end $$;

create or replace function notifier_decision_article() returns trigger language plpgsql security definer set search_path = public as $$
declare v_proprio uuid;
begin
  if old.statut = 'en_attente' and new.statut in ('publie', 'refuse') then
    select proprietaire into v_proprio from organes_media where id = new.media_id;
    perform notifier(v_proprio, case when new.statut = 'publie' then 'media_article_valide' else 'media_article_refuse' end, null,
                     left(new.titre, 80) || case when new.statut = 'refuse' and new.note_admin is not null then ' — ' || left(new.note_admin, 120) else '' end,
                     '/espace-media');
  end if;
  return null;
end $$;
drop trigger if exists notif_decision_article on articles;
create trigger notif_decision_article after update of statut on articles for each row execute function notifier_decision_article();

-- 2) Badge « Média de confiance » sur demande, vérifié par l'administration
create table if not exists media_demandes_badge (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  motif text not null check (char_length(motif) between 10 and 800),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'accepte', 'refuse')),
  note_admin text check (note_admin is null or char_length(note_admin) <= 300),
  cree_le timestamptz not null default now(),
  traite_le timestamptz
);
create unique index if not exists media_demandes_badge_une on media_demandes_badge (media_id) where statut = 'en_attente';
alter table media_demandes_badge enable row level security;   -- accès par fonctions uniquement

create or replace function demander_badge_media(p_media uuid, p_motif text) returns void
language plpgsql security definer set search_path = public as $$
declare v_motif text := trim(coalesce(p_motif, ''));
begin
  if role_media(p_media) is distinct from 'proprietaire' then raise exception 'Action réservée au propriétaire'; end if;
  if char_length(v_motif) < 10 or char_length(v_motif) > 800 then raise exception 'Expliquez votre demande (10 à 800 caractères)'; end if;
  if exists (select 1 from organes_media where id = p_media and de_confiance) then raise exception 'Badge déjà obtenu'; end if;
  if (select count(*) from articles where media_id = p_media and statut = 'publie') < 3 then raise exception 'Publiez au moins 3 articles avant de demander le badge'; end if;
  insert into media_demandes_badge (media_id, motif) values (p_media, v_motif);
end $$;
grant execute on function demander_badge_media(uuid, text) to authenticated;

create or replace function mes_demandes_badge()
returns table (media_id uuid, statut text, note_admin text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select distinct on (d.media_id) d.media_id, d.statut, d.note_admin, d.cree_le
  from media_demandes_badge d join organes_media m on m.id = d.media_id
  where m.proprietaire = auth.uid() order by d.media_id, d.cree_le desc;
$$;
grant execute on function mes_demandes_badge() to authenticated;

create or replace function demandes_badge_admin()
returns table (id uuid, media_id uuid, nom text, motif text, nb_abonnes int, nb_articles int, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.media_id, m.nom, d.motif,
         (select count(*)::int from media_abonnes a where a.media_id = m.id),
         (select count(*)::int from articles x where x.media_id = m.id and x.statut = 'publie'), d.cree_le
  from media_demandes_badge d join organes_media m on m.id = d.media_id
  where d.statut = 'en_attente' and est_admin() order by d.cree_le;
$$;
grant execute on function demandes_badge_admin() to authenticated;

create or replace function traiter_badge_media(p_demande uuid, p_accepte boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_media uuid; v_nom text; v_proprio uuid; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not est_admin() then raise exception 'Action réservée à l''administration'; end if;
  if not p_accepte and v_note is null then raise exception 'Indiquez la raison du refus'; end if;
  update media_demandes_badge set statut = case when p_accepte then 'accepte' else 'refuse' end, note_admin = left(v_note, 300), traite_le = now()
  where id = p_demande and statut = 'en_attente' returning media_id into v_media;
  if v_media is null then return; end if;
  select nom, proprietaire into v_nom, v_proprio from organes_media where id = v_media;
  if p_accepte then update organes_media set de_confiance = true where id = v_media; end if;
  perform notifier(v_proprio, 'media_badge', null, v_nom || '|' || case when p_accepte then 'ok' else 'non' end, '/espace-media');
end $$;
grant execute on function traiter_badge_media(uuid, boolean, text) to authenticated;

-- 3) Mise en avant choisie par l'administration : Actualités, Accueil, Recherche, suggestions dans le fil
create table if not exists media_en_avant (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  emplacement text not null check (emplacement in ('actualites', 'accueil', 'recherche', 'fil')),
  debut timestamptz not null default now(),
  fin timestamptz not null,
  cree_le timestamptz not null default now()
);
create index if not exists media_en_avant_idx on media_en_avant (emplacement, fin);
alter table media_en_avant enable row level security;
drop policy if exists "en avant admin" on media_en_avant;
create policy "en avant admin" on media_en_avant for all to authenticated using (est_admin()) with check (est_admin());

create or replace function medias_en_avant(p_emplacement text, p_limite int default 8)
returns table (id uuid, nom text, type text, logo_url text, de_confiance boolean, nb_abonnes int, suis boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.nom, m.type, m.logo_url, m.de_confiance,
         (select count(*)::int from media_abonnes a where a.media_id = m.id),
         exists (select 1 from media_abonnes a where a.media_id = m.id and a.utilisateur = auth.uid())
  from organes_media m
  where m.statut = 'approuve'
    and exists (select 1 from media_en_avant e where e.media_id = m.id and e.emplacement = p_emplacement and e.debut <= now() and e.fin > now())
  order by random() limit least(greatest(coalesce(p_limite, 8), 1), 20);
$$;
grant execute on function medias_en_avant(text, int) to anon, authenticated;

create or replace function en_avant_admin()
returns table (id uuid, media_id uuid, nom text, emplacement text, debut timestamptz, fin timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.media_id, m.nom, e.emplacement, e.debut, e.fin
  from media_en_avant e join organes_media m on m.id = e.media_id where est_admin() and e.fin > now() order by e.fin;
$$;
grant execute on function en_avant_admin() to authenticated;

create or replace function mettre_media_en_avant(p_media uuid, p_emplacements text[], p_jours int) returns void
language plpgsql security definer set search_path = public as $$
declare e text; v_proprio uuid; v_nom text;
begin
  if not est_admin() then raise exception 'Action réservée à l''administration'; end if;
  if p_jours is null or p_jours < 1 or p_jours > 365 then raise exception 'Durée de 1 à 365 jours'; end if;
  select proprietaire, nom into v_proprio, v_nom from organes_media where id = p_media and statut = 'approuve';
  if v_nom is null then raise exception 'Média introuvable'; end if;
  foreach e in array coalesce(p_emplacements, '{}') loop
    if e in ('actualites', 'accueil', 'recherche', 'fil') then
      delete from media_en_avant where media_id = p_media and emplacement = e;
      insert into media_en_avant (media_id, emplacement, fin) values (p_media, e, now() + make_interval(days => p_jours));
    end if;
  end loop;
  perform notifier(v_proprio, 'media_en_avant', null, v_nom, '/media?id=' || p_media::text);
end $$;
grant execute on function mettre_media_en_avant(uuid, text[], int) to authenticated;

create or replace function retirer_media_en_avant(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if est_admin() then delete from media_en_avant where id = p_id; end if;
end $$;
grant execute on function retirer_media_en_avant(uuid) to authenticated;
