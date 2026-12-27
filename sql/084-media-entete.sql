-- 084 — Espace média façon page Facebook (M1) : publications épinglées (3 max), contenu en vedette, onglets visibles.
-- À exécuter une fois dans Supabase > SQL Editor.

alter table organes_media add column if not exists epingles uuid[] not null default '{}';
alter table organes_media add column if not exists vedette_id uuid references articles(id) on delete set null;
alter table organes_media add column if not exists onglets_masques text[] not null default '{}';

-- Contrôles : 3 épinglées au maximum, uniquement des articles publiés de ce média ; onglets connus seulement
create or replace function valider_page_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  new.epingles := coalesce(new.epingles, '{}');
  new.onglets_masques := coalesce(new.onglets_masques, '{}');
  if cardinality(new.epingles) > 3 then raise exception 'Trois publications épinglées au maximum'; end if;
  foreach v_id in array new.epingles loop
    if not exists (select 1 from articles a where a.id = v_id and a.media_id = new.id and a.statut = 'publie') then
      raise exception 'Publication épinglée invalide';
    end if;
  end loop;
  if new.vedette_id is not null and not exists (select 1 from articles a where a.id = new.vedette_id and a.media_id = new.id and a.statut = 'publie') then
    raise exception 'Contenu en vedette invalide';
  end if;
  if exists (select 1 from unnest(new.onglets_masques) o where o not in ('photos', 'videos', 'audio', 'direct', 'evenements', 'avis', 'apropos')) then
    raise exception 'Onglet inconnu';
  end if;
  return new;
end $$;
drop trigger if exists valider_page_media on organes_media;
create trigger valider_page_media before update of epingles, vedette_id, onglets_masques on organes_media
  for each row execute function valider_page_media();

-- Données publiques d'une page média (ajout : épinglées, vedette, onglets masqués)
drop function if exists page_media(uuid);
create or replace function page_media(p_id uuid)
returns table (id uuid, nom text, type text, description text, site_url text, de_confiance boolean, logo_url text, couverture_url text,
               ville text, langues text, telephone text, cree_le timestamptz, proprietaire uuid, nb_abonnes int, nb_articles int, suis boolean,
               epingles uuid[], vedette_id uuid, onglets_masques text[])
language sql stable security definer set search_path = public as $$
  select m.id, m.nom, m.type, m.description, m.site_url, m.de_confiance, m.logo_url, m.couverture_url, m.ville, m.langues, m.telephone, m.cree_le, m.proprietaire,
         (select count(*)::int from media_abonnes a where a.media_id = m.id),
         (select count(*)::int from articles x where x.media_id = m.id and x.statut = 'publie'),
         exists (select 1 from media_abonnes a where a.media_id = m.id and a.utilisateur = auth.uid()),
         m.epingles, m.vedette_id, m.onglets_masques
  from organes_media m
  where m.id = p_id and (m.statut = 'approuve' or m.proprietaire = auth.uid() or est_admin());
$$;
grant execute on function page_media(uuid) to anon, authenticated;

-- RETRAIT : drop trigger valider_page_media on organes_media; drop function valider_page_media();
--   alter table organes_media drop column epingles, drop column vedette_id, drop column onglets_masques;
--   puis recréer page_media comme dans sql/059-pages-media.sql.
