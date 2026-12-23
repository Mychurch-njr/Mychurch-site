-- 059 — Espace média façon page Facebook : logo, couverture, abonnés, infos, notification des abonnés.
alter table organes_media add column if not exists logo_url text;
alter table organes_media add column if not exists couverture_url text;
alter table organes_media add column if not exists ville text check (ville is null or char_length(ville) <= 80);
alter table organes_media add column if not exists langues text check (langues is null or char_length(langues) <= 80);
alter table organes_media add column if not exists telephone text check (telephone is null or char_length(telephone) <= 40);

create table if not exists media_abonnes (
  media_id    uuid not null references organes_media(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (media_id, utilisateur)
);
alter table media_abonnes enable row level security;
drop policy if exists "media abonnes lecture" on media_abonnes;
drop policy if exists "media abonnes ajout" on media_abonnes;
drop policy if exists "media abonnes retrait" on media_abonnes;
create policy "media abonnes lecture" on media_abonnes for select to authenticated using (utilisateur = auth.uid());
create policy "media abonnes ajout" on media_abonnes for insert to authenticated with check (utilisateur = auth.uid());
create policy "media abonnes retrait" on media_abonnes for delete to authenticated using (utilisateur = auth.uid());

-- Données publiques d'une page média
create or replace function page_media(p_id uuid)
returns table (id uuid, nom text, type text, description text, site_url text, de_confiance boolean, logo_url text, couverture_url text,
               ville text, langues text, telephone text, cree_le timestamptz, proprietaire uuid, nb_abonnes int, nb_articles int, suis boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.nom, m.type, m.description, m.site_url, m.de_confiance, m.logo_url, m.couverture_url, m.ville, m.langues, m.telephone, m.cree_le, m.proprietaire,
         (select count(*)::int from media_abonnes a where a.media_id = m.id),
         (select count(*)::int from articles x where x.media_id = m.id and x.statut = 'publie'),
         exists (select 1 from media_abonnes a where a.media_id = m.id and a.utilisateur = auth.uid())
  from organes_media m
  where m.id = p_id and (m.statut = 'approuve' or m.proprietaire = auth.uid() or est_admin());
$$;
grant execute on function page_media(uuid) to anon, authenticated;

-- Pages à découvrir
create or replace function medias_a_decouvrir(p_limite int default 12)
returns table (id uuid, nom text, type text, logo_url text, de_confiance boolean, nb_abonnes int)
language sql stable security definer set search_path = public as $$
  select m.id, m.nom, m.type, m.logo_url, m.de_confiance, (select count(*)::int from media_abonnes a where a.media_id = m.id) as nb
  from organes_media m where m.statut = 'approuve'
  order by nb desc, m.cree_le desc limit least(coalesce(p_limite, 12), 30);
$$;
grant execute on function medias_a_decouvrir(int) to anon, authenticated;

-- Avertir automatiquement les abonnés d'un nouvel article
create or replace function notifier_abonnes_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid; r record;
begin
  if new.statut <> 'publie' then return new; end if;
  select nom, proprietaire into v_nom, v_proprio from organes_media where id = new.media_id;
  for r in select utilisateur from media_abonnes where media_id = new.media_id limit 5000 loop
    perform notifier(r.utilisateur, 'media_article', v_proprio, v_nom, '/article?id=' || new.id);
  end loop;
  return new;
end $$;
drop trigger if exists notif_media_article on articles;
create trigger notif_media_article after insert on articles for each row execute function notifier_abonnes_media();
