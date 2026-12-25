-- MYCHURCH Kongo : couverture S3 — historique, images MYCHURCH, détails (j'aime / commentaires) via une publication
-- À exécuter une fois dans Supabase > SQL Editor (après 076).
alter table profils add column if not exists couverture_pub uuid;
create table if not exists couvertures_hist (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  url         text not null,
  chemin      text not null,
  publication uuid,
  cree_le     timestamptz not null default now()
);
create index if not exists couvertures_hist_user_idx on couvertures_hist (utilisateur, cree_le desc);
alter table couvertures_hist enable row level security;   -- accès uniquement par les fonctions

-- range l'ancienne couverture (fichier de l'utilisateur) dans l'historique
create or replace function _garder_couverture_actuelle() returns void
language plpgsql security definer set search_path = public as $$
declare v_url text; v_pub uuid; v_chemin text;
begin
  select couverture_url, couverture_pub into v_url, v_pub from profils where id = auth.uid();
  if v_url is null or position('/photos-profils/' in v_url) = 0 then return; end if;
  v_chemin := split_part(split_part(v_url, '/photos-profils/', 2), '?', 1);
  if v_chemin like auth.uid()::text || '/%' and not exists (select 1 from couvertures_hist where utilisateur = auth.uid() and chemin = v_chemin) then
    insert into couvertures_hist (utilisateur, url, chemin, publication) values (auth.uid(), v_url, v_chemin, v_pub);
  end if;
end $$;
revoke all on function _garder_couverture_actuelle() from public, anon, authenticated;

create or replace function definir_couverture_profil(p_url text, p_chemin text, p_publication uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' or p_url !~* '^https://' then raise exception 'Fichier invalide'; end if;
  if p_publication is not null and not exists (select 1 from publications where id = p_publication and auteur = auth.uid()) then p_publication := null; end if;
  perform _garder_couverture_actuelle();
  insert into couvertures_hist (utilisateur, url, chemin, publication) values (auth.uid(), p_url, p_chemin, p_publication);
  insert into profils (id, couverture_url, couverture_pub, maj_le) values (auth.uid(), p_url, p_publication, now())
  on conflict (id) do update set couverture_url = excluded.couverture_url, couverture_pub = excluded.couverture_pub, maj_le = now();
  for r in select id, chemin from couvertures_hist where utilisateur = auth.uid() and url <> p_url order by cree_le desc offset 29 loop
    delete from storage.objects where bucket_id = 'photos-profils' and name = r.chemin;
    delete from couvertures_hist where id = r.id;
  end loop;
end $$;
revoke all on function definir_couverture_profil(text, text, uuid) from public, anon;
grant execute on function definir_couverture_profil(text, text, uuid) to authenticated;

-- Images fournies par MYCHURCH (fichiers /couvertures/<nom>.svg du site)
create or replace function choisir_couverture_predefinie(p_nom text) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_nom not in ('lumiere','croix','colombe','nuit','montagne','parole','eau','or') then raise exception 'Image inconnue'; end if;
  perform _garder_couverture_actuelle();
  v := '/couvertures/' || p_nom || '.svg';
  insert into profils (id, couverture_url, couverture_pub, maj_le) values (auth.uid(), v, null, now())
  on conflict (id) do update set couverture_url = v, couverture_pub = null, maj_le = now();
  return v;
end $$;
revoke all on function choisir_couverture_predefinie(text) from public, anon;
grant execute on function choisir_couverture_predefinie(text) to authenticated;

create or replace function anciennes_couvertures() returns table (id uuid, url text, cree_le timestamptz, actuelle boolean)
language sql stable security definer set search_path = public as $$
  select h.id, h.url, h.cree_le, h.url = coalesce((select couverture_url from profils where id = auth.uid()), '')
  from couvertures_hist h where h.utilisateur = auth.uid() order by h.cree_le desc limit 30;
$$;
revoke all on function anciennes_couvertures() from public, anon;
grant execute on function anciennes_couvertures() to authenticated;

create or replace function choisir_couverture(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r couvertures_hist;
begin
  select * into r from couvertures_hist where id = p_id and utilisateur = auth.uid();
  if not found then raise exception 'Couverture introuvable'; end if;
  perform _garder_couverture_actuelle();
  update profils set couverture_url = r.url, couverture_pub = r.publication, maj_le = now() where id = auth.uid();
  return r.url;
end $$;
revoke all on function choisir_couverture(uuid) from public, anon;
grant execute on function choisir_couverture(uuid) to authenticated;

create or replace function retirer_ancienne_couverture(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r couvertures_hist; v_actuelle text;
begin
  select * into r from couvertures_hist where id = p_id and utilisateur = auth.uid();
  if not found then return; end if;
  select couverture_url into v_actuelle from profils where id = auth.uid();
  if v_actuelle = r.url then raise exception 'C’est votre couverture actuelle'; end if;
  delete from storage.objects where bucket_id = 'photos-profils' and name = r.chemin;
  delete from couvertures_hist where id = p_id;
end $$;
revoke all on function retirer_ancienne_couverture(uuid) from public, anon;
grant execute on function retirer_ancienne_couverture(uuid) to authenticated;

-- Publication liée à la couverture (pour j'aime / commentaires / partage), seulement si la personne qui regarde peut la voir
create or replace function couverture_info(p_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from profils pr join publications p on p.id = pr.couverture_pub
  where pr.id = p_id and not p.retire
    and (p.audience = 'public' or p.auteur = auth.uid() or (p.audience = 'amis' and auth.uid() is not null and sont_amis(p.auteur, auth.uid())));
$$;
grant execute on function couverture_info(uuid) to anon, authenticated;
-- RETRAIT : drop function if exists _garder_couverture_actuelle(), definir_couverture_profil(text,text,uuid), choisir_couverture_predefinie(text), anciennes_couvertures(), choisir_couverture(uuid), retirer_ancienne_couverture(uuid), couverture_info(uuid); drop table if exists couvertures_hist; alter table profils drop column if exists couverture_pub;
