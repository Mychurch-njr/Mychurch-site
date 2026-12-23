-- 060 — Tout ce qui est publié dans MYCHURCH Kongo apparaît aussi dans Communauté, automatiquement.
-- Articles de médias, annonces d'églises, événements, opportunités, produits de boutique, publicités :
-- chacun crée une publication « miroir » (avec un lien « Voir ») ; retrait ou suppression de l'original = retrait du miroir.

alter table publications add column if not exists lien text;
alter table publications add column if not exists source text;
alter table publications add column if not exists source_id uuid;
create index if not exists publications_source_idx on publications (source, source_id);
alter table publications drop constraint if exists publications_type_check;
alter table publications add constraint publications_type_check
  check (type in ('publication', 'temoignage', 'annonce', 'article', 'opportunite', 'produit', 'evenement', 'pub'));

-- Les copies automatiques ne comptent pas dans la limite quotidienne de l'auteur
create or replace function limiter_publications() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source is null and (select count(*) from publications where auteur = new.auteur and source is null and cree_le > now() - interval '1 day') >= 20 then
    raise exception 'Limite de 20 publications par jour atteinte';
  end if;
  return new;
end $$;

-- Le fil renvoie aussi le lien
drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int, lien text
)
language sql stable security definer set search_path = public as $$
  select p.id, p.type, p.texte, p.photo_url, p.cree_le, p.auteur,
         case when p.lieu_id is not null then l.nom
              else coalesce(nullif(trim(concat_ws(' ',
                     case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
                     case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle') end,
         case when p.lieu_id is not null then l.photo_url
              when pr.visibilite->>'photo' = 'public' then pr.photo_url end,
         p.lieu_id, l.nom, coalesce(l.statut = 'verifie', false),
         (select count(*)::int from jaimes j where j.publication_id = p.id),
         (select count(*)::int from commentaires c where c.publication_id = p.id and not c.retire),
         exists (select 1 from jaimes j where j.publication_id = p.id and j.utilisateur = auth.uid()),
         p.auteur = auth.uid(),
         p.video_url, p.video_poster, p.video_duree, p.fond::int, p.lien
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p_id is null or p.id = p_id)
    and (p_avant is null or p.cree_le < p_avant)
    and (p_lieu is null or p.lieu_id = p_lieu)
    and (p_auteur is null or p.auteur = p_auteur)
    and (not p_suivis or p.lieu_id in (select a.lieu_id from abonnements a where a.utilisateur = auth.uid()))
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = p.auteur)
    and not exists (select 1 from masques m where m.utilisateur = auth.uid() and m.publication_id = p.id)
  order by p.cree_le desc
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_publications(int, timestamptz, uuid, uuid, boolean, uuid) to anon, authenticated;


-- Création d'un miroir (ne bloque jamais l'original)
create or replace function creer_miroir(p_source text, p_id uuid, p_type text, p_auteur uuid, p_lieu uuid, p_texte text, p_photo text, p_lien text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_auteur is null or coalesce(btrim(p_texte), '') = '' then return; end if;
  if exists (select 1 from publications where source = p_source and source_id = p_id) then return; end if;
  begin
    insert into publications (auteur, lieu_id, type, texte, photo_url, lien, source, source_id)
    values (p_auteur, p_lieu, p_type, left(btrim(p_texte), 2000), p_photo, p_lien, p_source, p_id);
  exception when others then null;
  end;
end $$;
revoke all on function creer_miroir(text, uuid, text, uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function auteur_lieu(p_lieu uuid) returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(auth.uid(), (select r.utilisateur from roles r where r.lieu_id = p_lieu and r.niveau = 'responsable' order by r.utilisateur limit 1));
$$;
revoke all on function auteur_lieu(uuid) from public, anon, authenticated;

-- Articles de médias
create or replace function miroir_article() returns trigger language plpgsql security definer set search_path = public as $$
declare v_m record;
begin
  if tg_op = 'UPDATE' then
    update publications set retire = (new.statut <> 'publie') where source = 'article' and source_id = new.id;
  end if;
  if new.statut = 'publie' then
    select nom, proprietaire into v_m from organes_media where id = new.media_id;
    perform creer_miroir('article', new.id, 'article', v_m.proprietaire, null,
      v_m.nom || E' — ' || new.titre || coalesce(E'\n' || new.resume, ''), new.photo_url, '/article?id=' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists miroir_article_trg on articles;
create trigger miroir_article_trg after insert or update of statut on articles for each row execute function miroir_article();

-- Opportunités
create or replace function miroir_opportunite() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    update publications set retire = (new.statut not in ('publiee', 'fermee')) where source = 'opportunite' and source_id = new.id;
  end if;
  if new.statut = 'publiee' then
    perform creer_miroir('opportunite', new.id, 'opportunite', new.auteur, null,
      new.organisation || E' — ' || new.titre || coalesce(E'\n' || left(new.description, 400), ''), null, '/opportunite?id=' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists miroir_opportunite_trg on opportunites;
create trigger miroir_opportunite_trg after insert or update of statut on opportunites for each row execute function miroir_opportunite();

-- Produits de boutique
create or replace function miroir_produit() returns trigger language plpgsql security definer set search_path = public as $$
declare v_b record;
begin
  if tg_op = 'UPDATE' then
    update publications set retire = (new.statut <> 'publie') where source = 'produit' and source_id = new.id;
  end if;
  if new.statut = 'publie' then
    select nom, proprietaire into v_b from boutiques where id = new.boutique;
    perform creer_miroir('produit', new.id, 'produit', v_b.proprietaire, null,
      v_b.nom || E' — ' || new.titre || coalesce(E'\n' || left(new.description, 400), '')
        || case when new.prix is not null then E'\n' || new.prix || ' ' || new.devise else '' end, new.photo_url, '/produit?id=' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists miroir_produit_trg on produits;
create trigger miroir_produit_trg after insert or update of statut on produits for each row execute function miroir_produit();

-- Annonces d'églises
create or replace function miroir_annonce() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform creer_miroir('annonce', new.id, 'annonce', auteur_lieu(new.lieu_id), new.lieu_id,
    new.titre || coalesce(E'\n' || new.texte, ''), null, '/lieu?id=' || new.lieu_id);
  return new;
end $$;
drop trigger if exists miroir_annonce_trg on annonces;
create trigger miroir_annonce_trg after insert on annonces for each row execute function miroir_annonce();

-- Événements d'églises
create or replace function miroir_evenement() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform creer_miroir('evenement', new.id, 'evenement', auteur_lieu(new.lieu_id), new.lieu_id,
    new.titre || E'\n' || to_char(new.debut at time zone 'Africa/Kinshasa', 'DD/MM/YYYY HH24:MI') || coalesce(E'\n' || left(new.description, 400), ''), null, '/evenement?id=' || new.id);
  return new;
end $$;
drop trigger if exists miroir_evenement_trg on evenements;
create trigger miroir_evenement_trg after insert on evenements for each row execute function miroir_evenement();

-- Publicités
create or replace function miroir_pub() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    update publications set retire = (new.statut <> 'active') where source = 'pub' and source_id = new.id;
  end if;
  if new.statut = 'active' then
    perform creer_miroir('pub', new.id, 'pub', new.annonceur, null,
      new.entreprise || E' — ' || new.titre || coalesce(E'\n' || new.texte, ''), new.image_url, new.lien);
  end if;
  return new;
end $$;
drop trigger if exists miroir_pub_trg on pubs;
create trigger miroir_pub_trg after insert or update of statut on pubs for each row execute function miroir_pub();

-- Suppression de l'original = suppression du miroir
create or replace function effacer_miroir() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from publications where source = tg_argv[0] and source_id = old.id;
  return old;
end $$;
drop trigger if exists effacer_miroir_article on articles;
create trigger effacer_miroir_article after delete on articles for each row execute function effacer_miroir('article');
drop trigger if exists effacer_miroir_opp on opportunites;
create trigger effacer_miroir_opp after delete on opportunites for each row execute function effacer_miroir('opportunite');
drop trigger if exists effacer_miroir_produit on produits;
create trigger effacer_miroir_produit after delete on produits for each row execute function effacer_miroir('produit');
drop trigger if exists effacer_miroir_annonce on annonces;
create trigger effacer_miroir_annonce after delete on annonces for each row execute function effacer_miroir('annonce');
drop trigger if exists effacer_miroir_evenement on evenements;
create trigger effacer_miroir_evenement after delete on evenements for each row execute function effacer_miroir('evenement');
drop trigger if exists effacer_miroir_pub on pubs;
create trigger effacer_miroir_pub after delete on pubs for each row execute function effacer_miroir('pub');

-- Rattrapage : ce qui existe déjà
select creer_miroir('article', a.id, 'article', m.proprietaire, null, m.nom || E' — ' || a.titre || coalesce(E'\n' || a.resume, ''), a.photo_url, '/article?id=' || a.id)
  from articles a join organes_media m on m.id = a.media_id where a.statut = 'publie';
select creer_miroir('opportunite', o.id, 'opportunite', o.auteur, null, o.organisation || E' — ' || o.titre || coalesce(E'\n' || left(o.description, 400), ''), null, '/opportunite?id=' || o.id)
  from opportunites o where o.statut = 'publiee';
select creer_miroir('produit', p.id, 'produit', b.proprietaire, null, b.nom || E' — ' || p.titre || coalesce(E'\n' || left(p.description, 400), ''), p.photo_url, '/produit?id=' || p.id)
  from produits p join boutiques b on b.id = p.boutique where p.statut = 'publie';
select creer_miroir('annonce', n.id, 'annonce', auteur_lieu(n.lieu_id), n.lieu_id, n.titre || coalesce(E'\n' || n.texte, ''), null, '/lieu?id=' || n.lieu_id)
  from annonces n;
select creer_miroir('pub', u.id, 'pub', u.annonceur, null, u.entreprise || E' — ' || u.titre || coalesce(E'\n' || u.texte, ''), u.image_url, u.lien)
  from pubs u where u.statut = 'active';
