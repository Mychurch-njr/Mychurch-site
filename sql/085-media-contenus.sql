-- 085 — Espace média (M2) : émissions (séries), albums photo, réactions / commentaires / enregistrement des contenus, fichiers audio.
-- À exécuter une fois dans Supabase > SQL Editor (après 084). Peut être relancé sans risque.

-- Qui gère un média (propriétaire ou administrateur). Les rôles d'équipe viendront au module M5.
create or replace function gere_media(p_media uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (est_admin() or exists (select 1 from organes_media m where m.id = p_media and m.proprietaire = auth.uid()));
$$;
grant execute on function gere_media(uuid) to anon, authenticated;

-- Lecture publique d'un média approuvé (ou de son propriétaire / de l'administration)
create or replace function media_visible(p_media uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organes_media m where m.id = p_media and (m.statut = 'approuve' or m.proprietaire = auth.uid() or est_admin()));
$$;
grant execute on function media_visible(uuid) to anon, authenticated;

-- Émissions (séries) ---------------------------------------------------------------------------------------------
create table if not exists media_series (
  id          uuid primary key default gen_random_uuid(),
  media_id    uuid not null references organes_media(id) on delete cascade,
  titre       text not null check (char_length(titre) between 2 and 80),
  description text check (description is null or char_length(description) <= 300),
  cree_le     timestamptz not null default now()
);
create index if not exists media_series_media_idx on media_series (media_id);
alter table media_series enable row level security;
drop policy if exists "series lecture" on media_series;
drop policy if exists "series ecriture" on media_series;
create policy "series lecture" on media_series for select using (media_visible(media_id));
create policy "series ecriture" on media_series for all to authenticated using (gere_media(media_id)) with check (gere_media(media_id));

alter table articles add column if not exists serie_id uuid references media_series(id) on delete set null;
create or replace function valider_serie_article() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.serie_id is not null and not exists (select 1 from media_series s where s.id = new.serie_id and s.media_id = new.media_id) then
    raise exception 'Émission invalide';
  end if;
  return new;
end $$;
drop trigger if exists valider_serie_article on articles;
create trigger valider_serie_article before insert or update of serie_id on articles for each row execute function valider_serie_article();

-- Albums photo ---------------------------------------------------------------------------------------------------
create table if not exists media_albums (
  id       uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  titre    text not null check (char_length(titre) between 2 and 80),
  cree_le  timestamptz not null default now()
);
create index if not exists media_albums_media_idx on media_albums (media_id, cree_le desc);
create table if not exists media_photos (
  id       uuid primary key default gen_random_uuid(),
  album_id uuid not null references media_albums(id) on delete cascade,
  media_id uuid not null references organes_media(id) on delete cascade,
  url      text not null check (url ~* '^https://'),
  chemin   text,
  legende  text check (legende is null or char_length(legende) <= 200),
  cree_le  timestamptz not null default now()
);
create index if not exists media_photos_album_idx on media_photos (album_id, cree_le);
alter table media_albums enable row level security;
alter table media_photos enable row level security;
drop policy if exists "albums lecture" on media_albums;
drop policy if exists "albums ecriture" on media_albums;
drop policy if exists "photos media lecture" on media_photos;
drop policy if exists "photos media ecriture" on media_photos;
create policy "albums lecture" on media_albums for select using (media_visible(media_id));
create policy "albums ecriture" on media_albums for all to authenticated using (gere_media(media_id)) with check (gere_media(media_id));
create policy "photos media lecture" on media_photos for select using (media_visible(media_id));
create policy "photos media ecriture" on media_photos for all to authenticated using (gere_media(media_id)) with check (gere_media(media_id));

create or replace function limiter_albums() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'media_albums' and (select count(*) from media_albums where media_id = new.media_id) >= 100 then raise exception 'Limite de 100 albums atteinte'; end if;
  if tg_table_name = 'media_photos' then
    if not exists (select 1 from media_albums a where a.id = new.album_id and a.media_id = new.media_id) then raise exception 'Album invalide'; end if;
    if (select count(*) from media_photos where album_id = new.album_id) >= 200 then raise exception 'Limite de 200 photos par album atteinte'; end if;
  end if;
  return new;
end $$;
drop trigger if exists limiter_albums on media_albums;
create trigger limiter_albums before insert on media_albums for each row execute function limiter_albums();
drop trigger if exists limiter_photos_album on media_photos;
create trigger limiter_photos_album before insert on media_photos for each row execute function limiter_albums();

-- Réactions, commentaires, enregistrement des contenus (articles) ---------------------------------------------------
create table if not exists articles_reactions (
  article_id  uuid not null references articles(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  type        text not null check (type in ('jaime', 'adore', 'haha', 'wow', 'triste', 'grr')),
  cree_le     timestamptz not null default now(),
  primary key (article_id, utilisateur)
);
create table if not exists articles_commentaires (
  id         uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles(id) on delete cascade,
  auteur     uuid not null references auth.users(id) on delete cascade,
  texte      text not null check (char_length(texte) between 1 and 1000),
  retire     boolean not null default false,
  cree_le    timestamptz not null default now()
);
create index if not exists articles_commentaires_idx on articles_commentaires (article_id, cree_le);
create table if not exists articles_enregistres (
  article_id  uuid not null references articles(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (article_id, utilisateur)
);
-- Accès uniquement par les fonctions ci-dessous
alter table articles_reactions enable row level security;
alter table articles_commentaires enable row level security;
alter table articles_enregistres enable row level security;

create or replace function reagir_article(p_article uuid, p_type text) returns void
language plpgsql security definer set search_path = public as $$
declare v_actuel text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_type not in ('jaime', 'adore', 'haha', 'wow', 'triste', 'grr') then raise exception 'Réaction invalide'; end if;
  if not exists (select 1 from articles a where a.id = p_article and a.statut = 'publie') then raise exception 'Contenu introuvable'; end if;
  select type into v_actuel from articles_reactions where article_id = p_article and utilisateur = auth.uid();
  if v_actuel = p_type then
    delete from articles_reactions where article_id = p_article and utilisateur = auth.uid();
  else
    insert into articles_reactions (article_id, utilisateur, type) values (p_article, auth.uid(), p_type)
    on conflict (article_id, utilisateur) do update set type = excluded.type, cree_le = now();
  end if;
end $$;
grant execute on function reagir_article(uuid, text) to authenticated;

create or replace function basculer_enregistrement_article(p_article uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if exists (select 1 from articles_enregistres where article_id = p_article and utilisateur = auth.uid()) then
    delete from articles_enregistres where article_id = p_article and utilisateur = auth.uid();
    return false;
  end if;
  if not exists (select 1 from articles a where a.id = p_article and a.statut = 'publie') then raise exception 'Contenu introuvable'; end if;
  insert into articles_enregistres (article_id, utilisateur) values (p_article, auth.uid());
  return true;
end $$;
grant execute on function basculer_enregistrement_article(uuid) to authenticated;

drop function if exists articles_stats(uuid[]);
create or replace function articles_stats(p_ids uuid[])
returns table (article_id uuid, reactions jsonb, nb_reactions int, nb_commentaires int, ma_reaction text, enregistre boolean)
language sql stable security definer set search_path = public as $$
  select a.id,
         coalesce((select jsonb_object_agg(t.type, t.n) from (select r.type, count(*)::int as n from articles_reactions r where r.article_id = a.id group by r.type) t), '{}'::jsonb),
         (select count(*)::int from articles_reactions r where r.article_id = a.id),
         (select count(*)::int from articles_commentaires c where c.article_id = a.id and not c.retire),
         (select r.type from articles_reactions r where r.article_id = a.id and r.utilisateur = auth.uid()),
         exists (select 1 from articles_enregistres e where e.article_id = a.id and e.utilisateur = auth.uid())
  from articles a where a.id = any (coalesce(p_ids, '{}')) and a.statut = 'publie'
  limit 100;
$$;
grant execute on function articles_stats(uuid[]) to anon, authenticated;

drop function if exists commentaires_article(uuid);
create or replace function commentaires_article(p_article uuid)
returns table (id uuid, auteur uuid, nom text, photo_url text, texte text, cree_le timestamptz, peut_retirer boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.auteur, nom_public(c.auteur),
         (select case when pr.visibilite->>'photo' = 'public' then pr.photo_url end from profils pr where pr.id = c.auteur),
         c.texte, c.cree_le,
         (c.auteur = auth.uid() or est_admin() or exists (select 1 from articles a join organes_media m on m.id = a.media_id where a.id = c.article_id and m.proprietaire = auth.uid()))
  from articles_commentaires c
  where c.article_id = p_article and not c.retire
    and exists (select 1 from articles a where a.id = c.article_id and a.statut = 'publie')
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = c.auteur) or (b.bloqueur = c.auteur and b.bloque = auth.uid()))
  order by c.cree_le limit 200;
$$;
grant execute on function commentaires_article(uuid) to anon, authenticated;

create or replace function commenter_article(p_article uuid, p_texte text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_texte text := trim(coalesce(p_texte, ''));
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if char_length(v_texte) < 1 or char_length(v_texte) > 1000 then raise exception 'Commentaire de 1 à 1000 caractères'; end if;
  if not exists (select 1 from articles a where a.id = p_article and a.statut = 'publie') then raise exception 'Contenu introuvable'; end if;
  if (select count(*) from articles_commentaires where auteur = auth.uid() and cree_le > now() - interval '1 hour') >= 30 then
    raise exception 'Trop de commentaires, réessayez plus tard';
  end if;
  insert into articles_commentaires (article_id, auteur, texte) values (p_article, auth.uid(), v_texte) returning id into v_id;
  return v_id;
end $$;
grant execute on function commenter_article(uuid, text) to authenticated;

create or replace function retirer_commentaire_article(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update articles_commentaires c set retire = true
  where c.id = p_id and (c.auteur = auth.uid() or est_admin()
        or exists (select 1 from articles a join organes_media m on m.id = a.media_id where a.id = c.article_id and m.proprietaire = auth.uid()));
end $$;
grant execute on function retirer_commentaire_article(uuid) to authenticated;

create or replace function mes_articles_enregistres()
returns table (id uuid, titre text, photo_url text, media_nom text, media_id uuid, publie_le timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.titre, a.photo_url, m.nom, a.media_id, a.publie_le
  from articles_enregistres e join articles a on a.id = e.article_id and a.statut = 'publie' join organes_media m on m.id = a.media_id
  where e.utilisateur = auth.uid() order by e.cree_le desc limit 200;
$$;
grant execute on function mes_articles_enregistres() to authenticated;

-- Fichiers audio acceptés (en plus des vidéos), 50 Mo maximum
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/webm', 'audio/wav', 'audio/x-wav']
where id = 'videos-publications';

-- RETRAIT : drop function reagir_article(uuid,text), basculer_enregistrement_article(uuid), articles_stats(uuid[]), commentaires_article(uuid),
--   commenter_article(uuid,text), retirer_commentaire_article(uuid), mes_articles_enregistres(); drop table articles_reactions, articles_commentaires,
--   articles_enregistres, media_photos, media_albums cascade; alter table articles drop column serie_id; drop table media_series cascade.
