-- MYCHURCH Kongo : photo de profil S1 — historique des photos de profil
-- À exécuter une fois dans Supabase > SQL Editor (après 074).
create table if not exists photos_profil_hist (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  url         text not null check (url ~* '^https://'),
  chemin      text not null,
  cree_le     timestamptz not null default now()
);
create index if not exists photos_profil_hist_user_idx on photos_profil_hist (utilisateur, cree_le desc);
alter table photos_profil_hist enable row level security;   -- accès uniquement par les fonctions

-- Nouvelle photo (fichier déjà envoyé dans photos-profils/<mon id>/…)
create or replace function definir_photo_profil(p_url text, p_chemin text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ancienne text; v_chemin_anc text; r record;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' or p_url !~* '^https://' then raise exception 'Fichier invalide'; end if;
  select photo_url into v_ancienne from profils where id = auth.uid();
  if v_ancienne is not null and position('/photos-profils/' in v_ancienne) > 0 then
    v_chemin_anc := split_part(split_part(v_ancienne, '/photos-profils/', 2), '?', 1);
    if v_chemin_anc like auth.uid()::text || '/%' and not exists (select 1 from photos_profil_hist where utilisateur = auth.uid() and chemin = v_chemin_anc) then
      insert into photos_profil_hist (utilisateur, url, chemin) values (auth.uid(), v_ancienne, v_chemin_anc);
    end if;
  end if;
  insert into photos_profil_hist (utilisateur, url, chemin) values (auth.uid(), p_url, p_chemin);
  insert into profils (id, photo_url, maj_le) values (auth.uid(), p_url, now())
  on conflict (id) do update set photo_url = excluded.photo_url, maj_le = now();
  -- on garde 30 photos au plus (les plus anciennes sont supprimées, jamais la photo actuelle)
  for r in select id, chemin from photos_profil_hist where utilisateur = auth.uid() and url <> p_url order by cree_le desc offset 29 loop
    delete from storage.objects where bucket_id = 'photos-profils' and name = r.chemin;
    delete from photos_profil_hist where id = r.id;
  end loop;
end $$;
revoke all on function definir_photo_profil(text, text) from public, anon;
grant execute on function definir_photo_profil(text, text) to authenticated;

create or replace function anciennes_photos_profil() returns table (id uuid, url text, cree_le timestamptz, actuelle boolean)
language sql stable security definer set search_path = public as $$
  select h.id, h.url, h.cree_le, h.url = coalesce((select photo_url from profils where id = auth.uid()), '')
  from photos_profil_hist h where h.utilisateur = auth.uid() order by h.cree_le desc limit 30;
$$;
revoke all on function anciennes_photos_profil() from public, anon;
grant execute on function anciennes_photos_profil() to authenticated;

create or replace function choisir_photo_profil(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_url text;
begin
  select url into v_url from photos_profil_hist where id = p_id and utilisateur = auth.uid();
  if v_url is null then raise exception 'Photo introuvable'; end if;
  update profils set photo_url = v_url, maj_le = now() where id = auth.uid();
  return v_url;
end $$;
revoke all on function choisir_photo_profil(uuid) from public, anon;
grant execute on function choisir_photo_profil(uuid) to authenticated;

create or replace function retirer_ancienne_photo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r photos_profil_hist; v_actuelle text;
begin
  select * into r from photos_profil_hist where id = p_id and utilisateur = auth.uid();
  if not found then return; end if;
  select photo_url into v_actuelle from profils where id = auth.uid();
  if v_actuelle = r.url then raise exception 'C’est votre photo actuelle'; end if;
  delete from storage.objects where bucket_id = 'photos-profils' and name = r.chemin;
  delete from photos_profil_hist where id = p_id;
end $$;
revoke all on function retirer_ancienne_photo(uuid) from public, anon;
grant execute on function retirer_ancienne_photo(uuid) to authenticated;
-- RETRAIT : drop function if exists definir_photo_profil(text,text), anciennes_photos_profil(), choisir_photo_profil(uuid), retirer_ancienne_photo(uuid); drop table if exists photos_profil_hist;
