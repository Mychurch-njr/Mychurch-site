-- 089 — Espace média M6 : statistiques de la page + programmation des articles.
-- À lancer APRÈS 085 et 088.

-- 1) Programmation : nouveau statut « programme » (invisible partout tant que l'heure n'est pas venue)
alter table articles drop constraint if exists articles_statut_check;
alter table articles add constraint articles_statut_check check (statut in ('en_attente', 'publie', 'refuse', 'retire', 'programme'));

create or replace function valider_programme_article() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.statut = 'programme' then
    if new.publie_le is null or new.publie_le < now() + interval '1 minute' or new.publie_le > now() + interval '90 days' then
      raise exception 'Date de programmation : entre 1 minute et 90 jours';
    end if;
  elsif new.statut = 'publie' and tg_op = 'UPDATE' and old.statut = 'programme' and new.publie_le is not null and new.publie_le > now() then
    new.publie_le := now();   -- « publier maintenant »
  end if;
  return new;
end $$;
drop trigger if exists valider_programme_article_t on articles;
create trigger valider_programme_article_t before insert or update on articles for each row execute function valider_programme_article();

-- les membres de l'équipe qui gèrent les contenus voient les articles programmés
drop policy if exists "articles lecture" on articles;
create policy "articles lecture" on articles for select
  using (statut = 'publie' or est_admin() or gere_media(media_id));
drop policy if exists "articles creation" on articles;
create policy "articles creation" on articles for insert to authenticated
  with check (gere_media(media_id) and exists (select 1 from organes_media m where m.id = media_id and m.statut = 'approuve') and statut in ('publie', 'programme') and note_admin is null);
drop policy if exists "articles modification" on articles;
create policy "articles modification" on articles for update to authenticated
  using (gere_media(media_id) and statut in ('publie', 'programme')) with check (gere_media(media_id) and statut in ('publie', 'programme'));

-- Les abonnés sont avertis quand l'article devient visible (création directe ou fin de programmation)
create or replace function notifier_abonnes_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid; r record;
begin
  if new.statut <> 'publie' then return new; end if;
  if tg_op = 'UPDATE' and old.statut <> 'programme' then return new; end if;
  select nom, proprietaire into v_nom, v_proprio from organes_media where id = new.media_id;
  for r in select utilisateur from media_abonnes where media_id = new.media_id limit 5000 loop
    perform notifier(r.utilisateur, 'media_article', v_proprio, v_nom, '/article?id=' || new.id);
  end loop;
  return new;
end $$;
drop trigger if exists notif_media_article_maj on articles;
create trigger notif_media_article_maj after update of statut on articles for each row execute function notifier_abonnes_media();

-- Publie les articles dont l'heure est venue (appelée par l'appli à chaque visite, et par pg_cron si disponible)
create or replace function activer_articles_programmes() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with m as (update articles set statut = 'publie' where statut = 'programme' and publie_le <= now() returning 1)
  select count(*) into n from m;
  return n;
end $$;
grant execute on function activer_articles_programmes() to anon, authenticated;

do $$ begin
  begin
    create extension if not exists pg_cron;
    perform cron.schedule('articles-programmes', '* * * * *', 'select public.activer_articles_programmes()');
  exception when others then
    raise notice 'pg_cron indisponible : les articles programmés seront publiés à la première visite après l''heure.';
  end;
end $$;

-- 2) Statistiques ------------------------------------------------------------
create table if not exists articles_vues (
  article_id uuid not null references articles(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  jour date not null default current_date,
  cree_le timestamptz not null default now(),
  primary key (article_id, utilisateur, jour)
);
create index if not exists articles_vues_date_idx on articles_vues (cree_le);
alter table articles_vues enable row level security;   -- accès par fonctions uniquement

-- Une vue par personne et par jour ; l'équipe de la page n'est pas comptée
create or replace function compter_vue_article(p_article uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_media uuid;
begin
  if auth.uid() is null then return; end if;
  select media_id into v_media from articles where id = p_article and statut = 'publie';
  if v_media is null or role_media(v_media) is not null then return; end if;
  insert into articles_vues (article_id, utilisateur) values (p_article, auth.uid()) on conflict do nothing;
end $$;
grant execute on function compter_vue_article(uuid) to authenticated;

create or replace function stats_media(p_media uuid, p_jours int default 28) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_j int := least(greatest(coalesce(p_jours, 28), 7), 90);
  v_debut timestamptz;
  res jsonb;
begin
  if role_media(p_media) not in ('proprietaire', 'analyste') then raise exception 'Accès réservé'; end if;
  v_debut := now() - make_interval(days => v_j);
  select jsonb_build_object(
    'jours', v_j,
    'vues', (select count(*) from articles_vues v join articles a on a.id = v.article_id where a.media_id = p_media and v.cree_le >= v_debut),
    'portee', (select count(distinct v.utilisateur) from articles_vues v join articles a on a.id = v.article_id where a.media_id = p_media and v.cree_le >= v_debut),
    'abonnes', (select count(*) from media_abonnes where media_id = p_media),
    'abonnes_semaine', (select count(*) from media_abonnes where media_id = p_media and cree_le >= now() - interval '7 days'),
    'abonnes_par_semaine', (
      select coalesce(jsonb_agg(n order by s desc), '[]'::jsonb) from (
        select g.s, (select count(*) from media_abonnes x where x.media_id = p_media
                     and x.cree_le >= now() - make_interval(days => 7 * (g.s + 1)) and x.cree_le < now() - make_interval(days => 7 * g.s)) as n
        from generate_series(0, 3) as g(s)) q),
    'meilleurs', (
      select coalesce(jsonb_agg(t order by (t->>'vues')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('id', a.id, 'titre', a.titre,
          'vues', (select count(*) from articles_vues v where v.article_id = a.id and v.cree_le >= v_debut),
          'portee', (select count(distinct v.utilisateur) from articles_vues v where v.article_id = a.id and v.cree_le >= v_debut),
          'reactions', (select count(*) from articles_reactions r where r.article_id = a.id),
          'commentaires', (select count(*) from articles_commentaires c where c.article_id = a.id and not c.retire)) as t
        from articles a where a.media_id = p_media and a.statut = 'publie'
        order by (select count(*) from articles_vues v where v.article_id = a.id and v.cree_le >= v_debut) desc, a.publie_le desc limit 5) q),
    'villes', (
      select coalesce(jsonb_agg(jsonb_build_object('ville', ville, 'n', n) order by n desc), '[]'::jsonb) from (
        select initcap(trim(pr.ville)) as ville, count(*) as n
        from articles_vues v join articles a on a.id = v.article_id join profils pr on pr.id = v.utilisateur
        where a.media_id = p_media and v.cree_le >= v_debut and nullif(trim(pr.ville), '') is not null
        group by 1 order by 2 desc limit 5) q),
    'heures', (
      select coalesce(jsonb_agg(coalesce(c.n, 0) order by h.h), '[]'::jsonb)
      from generate_series(0, 23) as h(h)
      left join (select extract(hour from v.cree_le at time zone 'Africa/Kinshasa')::int as h, count(*) as n
                 from articles_vues v join articles a on a.id = v.article_id where a.media_id = p_media and v.cree_le >= v_debut group by 1) c on c.h = h.h)
  ) into res;
  return res;
end $$;
grant execute on function stats_media(uuid, int) to authenticated;
