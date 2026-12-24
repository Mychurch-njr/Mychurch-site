-- MYCHURCH Kongo : onglet Vidéos à défilement vertical (affichage C)
-- À exécuter une fois dans Supabase > SQL Editor (après 068).
-- Renvoie les publications publiques contenant une vidéo, de la plus récente à la plus ancienne (mêmes règles de visibilité que le fil).
create or replace function fil_videos(p_limite int default 8, p_decalage int default 0)
returns table (
  id uuid, texte text, cree_le timestamptz, auteur uuid, auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text,
  video_url text, video_poster text, video_duree int, nb_jaimes int, nb_commentaires int, jaime boolean, lien_auteur text
)
language sql stable security definer set search_path = public as $$
  select f.id, f.texte, f.cree_le, f.auteur, f.auteur_nom, f.auteur_photo, f.lieu_id, f.lieu_nom,
         f.video_url, f.video_poster, f.video_duree, f.nb_jaimes, f.nb_commentaires, f.jaime, f.lien_auteur
  from (
    select p.id as pid from publications p
    where p.video_url is not null and not p.retire and p.audience = 'public'
      and (p.programme_le is null or p.programme_le <= now())
    order by p.cree_le desc
    offset greatest(coalesce(p_decalage, 0), 0) limit least(greatest(coalesce(p_limite, 8), 1), 20)
  ) s
  cross join lateral fil_publications(1, null, null, null, false, s.pid) f
  order by f.cree_le desc;
$$;
grant execute on function fil_videos(int, int) to anon, authenticated;
-- RETRAIT : drop function if exists fil_videos(int, int);
