-- Vidéos sans compression : 50 Mo maximum, plus de limite de durée (stories et publications)
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg']
where id = 'videos-publications';

-- Publications : la durée n'est plus plafonnée à 125 s
alter table publications drop constraint if exists publications_video_check;
alter table publications add constraint publications_video_check check (
  (video_url is null or (video_url ~* '^https://' and video_duree between 1 and 86400))
  and (video_poster is null or video_poster ~* '^https://'));

-- Stories : la durée n'est plus plafonnée à 60 s
alter table stories drop constraint if exists stories_duree_ok;
alter table stories add constraint stories_duree_ok check (duree is null or (duree between 1 and 86400));

-- Fonction de publication d'une story vidéo (sans plafond de 60 s)
create or replace function publier_story_video(p_chemin text, p_url text, p_video_url text, p_video_chemin text, p_duree int,
  p_legende text default null, p_lieu uuid default null, p_audience text default 'amis', p_liste uuid[] default '{}', p_cacher uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_aud text := coalesce(p_audience, 'amis');
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' or p_video_chemin is null or p_video_chemin not like auth.uid()::text || '/%' then raise exception 'Fichier invalide'; end if;
  if p_url !~* '^https://' or p_video_url !~* '^https://' then raise exception 'Fichier invalide'; end if;
  if p_duree is null or p_duree < 1 or p_duree > 86400 then raise exception 'Durée invalide'; end if;
  if v_aud not in ('public', 'amis', 'perso') then raise exception 'Public invalide'; end if;
  if p_lieu is not null then
    if not gere_lieu(p_lieu) then raise exception 'Vous ne gérez pas cette église'; end if;
    v_aud := 'public';
  else
    if est_mineur(auth.uid()) then raise exception 'Les stories ne sont pas disponibles pour les comptes de moins de 18 ans'; end if;
    if v_aud = 'perso' and cardinality(coalesce(p_liste, '{}')) = 0 then raise exception 'Choisissez au moins une personne'; end if;
  end if;
  if cardinality(coalesce(p_liste, '{}')) > 500 or cardinality(coalesce(p_cacher, '{}')) > 500 then raise exception 'Liste trop longue'; end if;
  if (select count(*) from stories where auteur = auth.uid() and cree_le > now() - interval '24 hours') >= 15 then
    raise exception 'Limite de 15 stories par 24 h atteinte';
  end if;
  insert into stories (auteur, lieu_id, chemin, url, legende, audience, liste, cacher, video_url, video_chemin, duree)
  values (auth.uid(), p_lieu, p_chemin, p_url, nullif(trim(p_legende), ''), v_aud,
          case when v_aud = 'perso' then coalesce(p_liste, '{}') else '{}' end, coalesce(p_cacher, '{}'), p_video_url, p_video_chemin, p_duree)
  returning id into v_id;
  return v_id;
end $$;
