-- MYCHURCH Kongo : story vidéo (60 s) — S6b
-- À exécuter une fois dans Supabase > SQL Editor (après 081). Les vidéos sont envoyées dans le stockage « videos-publications » (déjà créé par sql/045).
alter table stories add column if not exists video_url text;
alter table stories add column if not exists video_chemin text;
alter table stories add column if not exists duree int;
alter table stories drop constraint if exists stories_duree_ok;
alter table stories add constraint stories_duree_ok check (duree is null or (duree between 1 and 60));

-- Publier une story vidéo : « url/chemin » = image d'aperçu (stockage stories) ; la vidéo est dans videos-publications
create or replace function publier_story_video(p_chemin text, p_url text, p_video_url text, p_video_chemin text, p_duree int,
  p_legende text default null, p_lieu uuid default null, p_audience text default 'amis', p_liste uuid[] default '{}', p_cacher uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_aud text := coalesce(p_audience, 'amis');
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' or p_video_chemin is null or p_video_chemin not like auth.uid()::text || '/%' then raise exception 'Fichier invalide'; end if;
  if p_url !~* '^https://' or p_video_url !~* '^https://' then raise exception 'Fichier invalide'; end if;
  if p_duree is null or p_duree < 1 or p_duree > 60 then raise exception 'Durée invalide (60 secondes maximum)'; end if;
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
revoke all on function publier_story_video(text, text, text, text, int, text, uuid, text, uuid[], uuid[]) from public, anon;
grant execute on function publier_story_video(text, text, text, text, int, text, uuid, text, uuid[], uuid[]) to authenticated;

-- Supprimer les fichiers d'une story (image + vidéo)
create or replace function _supprimer_fichiers_story(p_chemin text, p_video_chemin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'stories' and name = p_chemin;
    if p_video_chemin is not null then delete from storage.objects where bucket_id = 'videos-publications' and name = p_video_chemin; end if;
  exception when others then null;
  end;
end $$;
revoke all on function _supprimer_fichiers_story(text, text) from public, anon, authenticated;

create or replace function supprimer_story(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s stories%rowtype;
begin
  select * into s from stories where id = p_id;
  if s.id is null then return; end if;
  if not (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))) then raise exception 'Non autorisé'; end if;
  perform _supprimer_fichiers_story(s.chemin, s.video_chemin);
  delete from stories where id = p_id;
end $$;
grant execute on function supprimer_story(uuid) to authenticated;

-- Nettoyage : comme sql/081, et les vidéos expirées sont supprimées de l'archive (l'image d'aperçu reste), sauf celles mises à la une
create or replace function purger_stories() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select s.id, s.chemin, s.video_chemin from stories s
    where s.expire_le < now()
      and not exists (select 1 from stories_une_items i where i.story_id = s.id)
      and (s.lieu_id is not null or not coalesce((select pr.archive_stories from profils pr where pr.id = s.auteur), true))
    limit 200
  loop
    perform _supprimer_fichiers_story(r.chemin, r.video_chemin);
    delete from stories where id = r.id; n := n + 1;
  end loop;
  for r in
    select x.id, x.chemin, x.video_chemin from (
      select s.id, s.chemin, s.video_chemin, row_number() over (partition by s.auteur order by s.cree_le desc) rn
      from stories s where s.lieu_id is null and s.expire_le < now()
        and not exists (select 1 from stories_une_items i where i.story_id = s.id)
    ) x where x.rn > 200 limit 200
  loop
    perform _supprimer_fichiers_story(r.chemin, r.video_chemin);
    delete from stories where id = r.id; n := n + 1;
  end loop;
  for r in
    select s.id, s.video_chemin from stories s
    where s.expire_le < now() and s.video_chemin is not null
      and not exists (select 1 from stories_une_items i where i.story_id = s.id)
    limit 200
  loop
    perform _supprimer_fichiers_story('', r.video_chemin);
    update stories set video_url = null, video_chemin = null where id = r.id;
  end loop;
  return n;
end $$;
grant execute on function purger_stories() to anon, authenticated;

-- Lecteur : ajoute l'adresse de la vidéo et sa durée
drop function if exists stories_groupe(text);
create or replace function stories_groupe(p_cle text)
returns table (id uuid, url text, legende text, cree_le timestamptz, expire_le timestamptz, vu boolean, peut_gerer boolean, nb_vues int, musique jsonb, video_url text, duree int)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_cle like 'h:%' then
    if not une_stories_visible(substr(p_cle, 3)::uuid) then return; end if;
    return query
      select s.id, s.url, s.legende, s.cree_le, s.expire_le, true, false, null::int, s.musique, s.video_url, s.duree
      from stories_une_items i join stories s on s.id = i.story_id
      where i.une_id = substr(p_cle, 3)::uuid and not s.retire order by i.position;
  else
    return query
      select s.id, s.url, s.legende, s.cree_le, s.expire_le,
             (s.auteur = auth.uid() or exists (select 1 from stories_vues sv where sv.story_id = s.id and sv.utilisateur = auth.uid())),
             (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))),
             case when s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))
                  then (select count(*)::int from stories_vues sv where sv.story_id = s.id) end,
             s.musique, s.video_url, s.duree
      from stories s
      where story_visible(s.id)
        and (case when s.lieu_id is not null then 'l:' || s.lieu_id::text else 'u:' || s.auteur::text end) = p_cle
      order by s.cree_le asc;
  end if;
end $$;
grant execute on function stories_groupe(text) to anon, authenticated;
-- RETRAIT : restaurer supprimer_story (sql/081 base 044), purger_stories (sql/081) et stories_groupe (sql/081) ; drop function if exists publier_story_video(text,text,text,text,int,text,uuid,text,uuid[],uuid[]), _supprimer_fichiers_story(text,text); alter table stories drop column if exists video_url, drop column if exists video_chemin, drop column if exists duree;
