-- 045 : vidéos dans les publications (compressées par l'application avant l'envoi)
-- À exécuter une fois dans Supabase > SQL Editor.

alter table publications add column if not exists video_url    text;
alter table publications add column if not exists video_poster text;
alter table publications add column if not exists video_chemin text;
alter table publications add column if not exists video_duree  int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'publications_video_check') then
    alter table publications add constraint publications_video_check check (
      (video_url is null or (video_url ~* '^https://' and video_duree between 1 and 125))
      and (video_poster is null or video_poster ~* '^https://'));
  end if;
end $$;

-- Stockage : 15 Mo maximum par fichier (une vidéo compressée de 2 min fait environ 11 Mo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos-publications', 'videos-publications', true, 15728640, array['video/mp4', 'video/webm', 'image/jpeg'])
on conflict (id) do update set file_size_limit = 15728640, allowed_mime_types = array['video/mp4', 'video/webm', 'image/jpeg'];
drop policy if exists "videos lecture" on storage.objects;
drop policy if exists "videos ajout" on storage.objects;
create policy "videos lecture" on storage.objects for select using (bucket_id = 'videos-publications');
create policy "videos ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos-publications' and (storage.foldername(name))[1] = auth.uid()::text);

-- Limite : 5 vidéos par 24 h et par compte
create or replace function publications_verifier_video() returns trigger language plpgsql as $$
begin
  if new.video_url is not null then
    if new.video_chemin is null or new.video_chemin not like new.auteur::text || '/%' then raise exception 'Fichier vidéo invalide'; end if;
    if (select count(*) from publications where auteur = new.auteur and video_url is not null and cree_le > now() - interval '24 hours') >= 5 then
      raise exception 'Limite de 5 vidéos par 24 h atteinte';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists publications_verifier_video on publications;
create trigger publications_verifier_video before insert on publications for each row execute function publications_verifier_video();

-- Quand une publication est supprimée, ses fichiers vidéo sont effacés aussi
create or replace function publications_effacer_video() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.video_chemin is not null then
    begin
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'videos-publications' and name in (old.video_chemin, old.video_chemin || '.jpg');
    exception when others then null;
    end;
  end if;
  return old;
end $$;
drop trigger if exists publications_effacer_video on publications;
create trigger publications_effacer_video before delete on publications for each row execute function publications_effacer_video();

-- Le fil renvoie aussi la vidéo
drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int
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
         p.video_url, p.video_poster, p.video_duree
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
