-- 061 — Affichage autonome : un article s'affiche au nom de l'espace média, une publicité s'affiche sous la mention « Publicité »
-- (jamais le compte qui publie) ; publicités de l'accueil en défilement.

-- Textes des copies sans nom de l'auteur/entreprise (le nom est affiché par l'en-tête)
create or replace function miroir_article() returns trigger language plpgsql security definer set search_path = public as $$
declare v_m record;
begin
  if tg_op = 'UPDATE' then
    update publications set retire = (new.statut <> 'publie') where source = 'article' and source_id = new.id;
  end if;
  if new.statut = 'publie' then
    select nom, proprietaire into v_m from organes_media where id = new.media_id;
    perform creer_miroir('article', new.id, 'article', v_m.proprietaire, null,
      new.titre || coalesce(E'\n' || new.resume, ''), new.photo_url, '/article?id=' || new.id);
  end if;
  return new;
end $$;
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
-- (le nom de l'entreprise reste dans le texte d'une publicité : c'est la marque annoncée, pas le compte)
update publications p set texte = left(a.titre || coalesce(E'\n' || a.resume, ''), 2000)
  from articles a where p.source = 'article' and p.source_id = a.id;

drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int, lien text, source text, lien_auteur text
)
language sql stable security definer set search_path = public as $$
  select p.id, p.type, p.texte, p.photo_url, p.cree_le, p.auteur,
         case when p.source = 'article' then om.nom
              when p.source = 'pub' then 'Publicité'
              when p.lieu_id is not null then l.nom
              else coalesce(nullif(trim(concat_ws(' ',
                     case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
                     case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle') end,
         case when p.source = 'article' then om.logo_url
              when p.source = 'pub' then null
              when p.lieu_id is not null then l.photo_url
              when pr.visibilite->>'photo' = 'public' then pr.photo_url end,
         p.lieu_id, l.nom, coalesce(l.statut = 'verifie', false),
         (select count(*)::int from jaimes j where j.publication_id = p.id),
         (select count(*)::int from commentaires c where c.publication_id = p.id and not c.retire),
         exists (select 1 from jaimes j where j.publication_id = p.id and j.utilisateur = auth.uid()),
         p.auteur = auth.uid(),
         p.video_url, p.video_poster, p.video_duree, p.fond::int, p.lien, p.source,
         case when p.source = 'article' then '/media?id=' || om.id end
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join articles ar on p.source = 'article' and ar.id = p.source_id
  left join organes_media om on om.id = ar.media_id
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

-- Publicités en défilement (accueil)
create or replace function pubs_a_afficher(p_ville text default null, p_limite int default 10)
returns table (id uuid, entreprise text, titre text, texte text, image_url text, lien text)
language sql stable security definer set search_path = public as $$
  select p.id, p.entreprise, p.titre, p.texte, p.image_url, p.lien
  from pubs p
  where p.statut = 'active' and current_date between p.debut and p.fin
    and (p.ville is null or p_ville is null or lower(p.ville) = lower(p_ville))
  order by random() limit least(greatest(coalesce(p_limite, 10), 1), 20);
$$;
grant execute on function pubs_a_afficher(text, int) to anon, authenticated;
