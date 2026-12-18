-- 048 : publications texte sur fond coloré (façon Facebook)
alter table publications add column if not exists fond smallint;
alter table publications drop constraint if exists publications_fond_valide;
alter table publications add constraint publications_fond_valide
  check (fond is null or (fond between 1 and 11 and photo_url is null and video_url is null and char_length(texte) <= 250));

-- Le fil renvoie aussi le fond coloré
drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int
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
         p.video_url, p.video_poster, p.video_duree, p.fond::int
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
