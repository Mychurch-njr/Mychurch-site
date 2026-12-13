-- MYCHURCH : module 16, actualités et médias chrétiens (espaces médias, articles modérés, signalement)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 022). Peut être relancé sans risque.
-- Politique de vérification : un espace média doit être approuvé par l'administration ; ses articles sont modérés
-- avant publication, sauf si l'administration l'a marqué « de confiance ».

-- Nettoyage d'une première tentative (tables vides de ce module uniquement)
drop table if exists articles_signalements cascade;
drop table if exists articles cascade;

create table if not exists organes_media (
  id          uuid primary key default gen_random_uuid(),
  proprietaire uuid not null references auth.users(id) on delete cascade,
  nom         text not null check (char_length(nom) between 2 and 100),
  type        text not null default 'journal' check (type in ('journal', 'magazine', 'webtv', 'webradio', 'producteur', 'autre')),
  description text check (description is null or char_length(description) <= 800),
  site_url    text,
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'approuve', 'suspendu')),
  de_confiance boolean not null default false,
  note_admin  text,
  cree_le     timestamptz not null default now()
);

create table if not exists articles (
  id         uuid primary key default gen_random_uuid(),
  media_id   uuid not null references organes_media(id) on delete cascade,
  titre      text not null check (char_length(titre) between 5 and 160),
  resume     text check (resume is null or char_length(resume) <= 400),
  contenu    text check (contenu is null or char_length(contenu) <= 20000),
  categorie  text not null default 'national' check (categorie in ('national', 'international', 'reportage', 'documentaire', 'interview', 'debat', 'conference', 'webtv', 'webradio', 'magazine', 'autre')),
  photo_url  text,
  media_url  text,
  source_url text,
  statut     text not null default 'en_attente' check (statut in ('en_attente', 'publie', 'refuse', 'retire')),
  note_admin text,
  publie_le  timestamptz,
  cree_le    timestamptz not null default now()
);
create index if not exists articles_fil_idx on articles (statut, publie_le desc);

create table if not exists articles_signalements (
  article_id  uuid not null references articles(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  motif       text check (motif is null or char_length(motif) <= 300),
  cree_le     timestamptz not null default now(),
  primary key (article_id, utilisateur)
);

alter table organes_media enable row level security;
alter table articles enable row level security;
alter table articles_signalements enable row level security;

drop policy if exists "organes media lecture" on organes_media;
drop policy if exists "organes_media creation" on organes_media;
drop policy if exists "organes_media modification" on organes_media;
drop policy if exists "organes_media admin" on organes_media;
create policy "organes media lecture" on organes_media for select using (statut = 'approuve' or proprietaire = auth.uid() or est_admin());
create policy "organes_media creation" on organes_media for insert to authenticated
  with check (proprietaire = auth.uid() and statut = 'en_attente' and de_confiance = false and note_admin is null);
create policy "organes_media modification" on organes_media for update to authenticated
  using (proprietaire = auth.uid() and statut <> 'suspendu')
  with check (proprietaire = auth.uid() and statut = (select m.statut from organes_media m where m.id = organes_media.id) and de_confiance = (select m.de_confiance from organes_media m where m.id = organes_media.id));
create policy "organes_media admin" on organes_media for all to authenticated using (est_admin()) with check (est_admin());

drop policy if exists "articles lecture" on articles;
drop policy if exists "articles creation" on articles;
drop policy if exists "articles modification" on articles;
drop policy if exists "articles suppression" on articles;
drop policy if exists "articles admin" on articles;
create policy "articles lecture" on articles for select
  using (statut = 'publie' or est_admin() or exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid()));
create policy "articles creation" on articles for insert to authenticated
  with check (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid() and m.statut = 'approuve') and statut = 'en_attente' and note_admin is null);
create policy "articles modification" on articles for update to authenticated
  using (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid()) and statut in ('en_attente', 'refuse'))
  with check (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid()) and statut = 'en_attente');
create policy "articles suppression" on articles for delete to authenticated
  using (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid()));
create policy "articles admin" on articles for all to authenticated using (est_admin()) with check (est_admin());

drop policy if exists "signaler article" on articles_signalements;
create policy "signaler article" on articles_signalements for insert to authenticated with check (utilisateur = auth.uid());

-- Publication automatique pour les médias de confiance
create or replace function publier_si_confiance() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.statut = 'en_attente' and exists (select 1 from organes_media m where m.id = new.media_id and m.de_confiance and m.statut = 'approuve') then
    new.statut := 'publie'; new.publie_le := now();
  end if;
  return new;
end $$;
drop trigger if exists publier_si_confiance on articles;
create trigger publier_si_confiance before insert on articles for each row execute function publier_si_confiance();

-- 3 signalements = article retiré en attendant la modération
create or replace function retirer_article_signale() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from articles_signalements where article_id = new.article_id) >= 3 then
    update articles set statut = 'en_attente', note_admin = 'Signalé par des lecteurs : en attente de vérification.' where id = new.article_id and statut = 'publie';
  end if;
  return new;
end $$;
drop trigger if exists retirer_article_signale on articles_signalements;
create trigger retirer_article_signale after insert on articles_signalements for each row execute function retirer_article_signale();

-- Limite : 10 articles par jour et par média
create or replace function limiter_articles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from articles where media_id = new.media_id and cree_le > now() - interval '1 day') >= 10 then
    raise exception 'Limite atteinte : 10 articles par jour.';
  end if;
  return new;
end $$;
drop trigger if exists limiter_articles on articles;
create trigger limiter_articles before insert on articles for each row execute function limiter_articles();

create or replace function fil_actualites(p_categorie text default null, p_limite int default 20, p_avant timestamptz default null)
returns table (id uuid, titre text, resume text, categorie text, photo_url text, media_nom text, media_type text, de_confiance boolean, publie_le timestamptz, a_media boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.titre, a.resume, a.categorie, a.photo_url, m.nom, m.type, m.de_confiance, a.publie_le, a.media_url is not null
  from articles a join organes_media m on m.id = a.media_id
  where a.statut = 'publie' and m.statut = 'approuve'
    and (p_categorie is null or a.categorie = p_categorie)
    and (p_avant is null or a.publie_le < p_avant)
  order by a.publie_le desc
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_actualites(text, int, timestamptz) to anon, authenticated;

-- Photos d'articles : même seau que les publications (dossier au nom de l'auteur)
