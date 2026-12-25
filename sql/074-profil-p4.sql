-- MYCHURCH Kongo : profil P4 — statistiques des responsables, « À la une » (photos choisies, souvenirs de stories, témoignage), visites
-- À exécuter une fois dans Supabase > SQL Editor (après 073).
alter table profils add column if not exists temoignage text check (temoignage is null or char_length(temoignage) <= 300);
alter table profils add column if not exists photos_une text[] not null default '{}';

-- Souvenirs : stories gardées sur le profil (copie permanente de la photo)
create table if not exists souvenirs (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  url         text not null check (url ~* '^https://'),
  chemin      text not null,
  legende     text check (legende is null or char_length(legende) <= 200),
  cree_le     timestamptz not null default now()
);
create index if not exists souvenirs_user_idx on souvenirs (utilisateur, cree_le desc);
alter table souvenirs enable row level security;   -- accès uniquement par les fonctions

create table if not exists visites_profil (
  profil uuid not null references auth.users(id) on delete cascade,
  jour   date not null default current_date,
  nb     int not null default 0,
  primary key (profil, jour)
);
alter table visites_profil enable row level security;

create or replace function mes_stories_actives() returns table (id uuid, url text, legende text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.url, s.legende, s.cree_le from stories s
  where s.auteur = auth.uid() and s.lieu_id is null and s.expire_le > now() order by s.cree_le desc;
$$;
revoke all on function mes_stories_actives() from public, anon;
grant execute on function mes_stories_actives() to authenticated;

create or replace function garder_souvenir(p_url text, p_chemin text, p_legende text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' then raise exception 'Fichier invalide'; end if;
  if est_mineur(auth.uid()) then raise exception 'Non disponible pour un compte mineur'; end if;
  if (select count(*) from souvenirs where utilisateur = auth.uid()) >= 12 then raise exception 'Limite de 12 souvenirs atteinte'; end if;
  insert into souvenirs (utilisateur, url, chemin, legende) values (auth.uid(), p_url, p_chemin, left(nullif(btrim(coalesce(p_legende, '')), ''), 200)) returning id into v;
  return v;
end $$;
revoke all on function garder_souvenir(text, text, text) from public, anon;
grant execute on function garder_souvenir(text, text, text) to authenticated;

create or replace function retirer_souvenir(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r souvenirs;
begin
  select * into r from souvenirs where id = p_id and utilisateur = auth.uid();
  if not found then return; end if;
  delete from storage.objects where bucket_id = 'photos-profils' and name = r.chemin;
  delete from souvenirs where id = p_id;
end $$;
revoke all on function retirer_souvenir(uuid) from public, anon;
grant execute on function retirer_souvenir(uuid) to authenticated;

-- Photos choisies et témoignage (le profil de la personne)
create or replace function definir_une(p_temoignage text, p_photos text[]) returns void
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if cardinality(coalesce(p_photos, '{}')) > 6 then raise exception '6 photos au maximum'; end if;
  foreach u in array coalesce(p_photos, '{}') loop
    if u !~* '^https://' or position('/' || auth.uid()::text || '/' in u) = 0 then raise exception 'Photo invalide'; end if;
  end loop;
  update profils set temoignage = left(nullif(btrim(coalesce(p_temoignage, '')), ''), 300), photos_une = coalesce(p_photos, '{}') where id = auth.uid();
end $$;
revoke all on function definir_une(text, text[]) from public, anon;
grant execute on function definir_une(text, text[]) to authenticated;

-- Ce que montre « À la une » (visible par les personnes connectées ; souvenirs : la personne et ses amis)
create or replace function une_de(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); pr profils; v_ok boolean;
begin
  if v_moi is null then return null; end if;
  if p_id <> v_moi then
    if est_mineur(p_id) then return null; end if;
    if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then return null; end if;
  end if;
  select * into pr from profils where id = p_id;
  if not found then return null; end if;
  v_ok := p_id = v_moi or sont_amis(p_id, v_moi);
  return jsonb_build_object(
    'temoignage', pr.temoignage, 'photos', to_jsonb(pr.photos_une),
    'souvenirs', case when v_ok then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'url', s.url, 'legende', s.legende) order by s.cree_le desc), '[]'::jsonb) from souvenirs s where s.utilisateur = p_id) else '[]'::jsonb end);
end $$;
revoke all on function une_de(uuid) from public, anon;
grant execute on function une_de(uuid) to authenticated;

-- Visites du profil (comptées une fois par session côté application)
create or replace function compter_visite_profil(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or auth.uid() = p_id or est_mineur(p_id) then return; end if;
  insert into visites_profil (profil, jour, nb) values (p_id, current_date, 1)
  on conflict (profil, jour) do update set nb = visites_profil.nb + 1;
end $$;
revoke all on function compter_visite_profil(uuid) from public, anon;
grant execute on function compter_visite_profil(uuid) to authenticated;

-- Statistiques simples, réservées aux responsables d'église (et à l'administration centrale)
create or replace function stats_profil() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau in ('responsable', 'central')) then return null; end if;
  return jsonb_build_object(
    'visites_7',  (select coalesce(sum(nb), 0) from visites_profil where profil = auth.uid() and jour > current_date - 7),
    'visites_30', (select coalesce(sum(nb), 0) from visites_profil where profil = auth.uid() and jour > current_date - 30),
    'abonnes',    (select count(*) from abonnes_profils where suivi = auth.uid()),
    'abonnes_30', (select count(*) from abonnes_profils where suivi = auth.uid() and cree_le > now() - interval '30 days'),
    'publications',    (select count(*) from publications where auteur = auth.uid() and not retire),
    'publications_30', (select count(*) from publications where auteur = auth.uid() and not retire and cree_le > now() - interval '30 days'));
end $$;
revoke all on function stats_profil() from public, anon;
grant execute on function stats_profil() to authenticated;
-- RETRAIT : drop function if exists mes_stories_actives(), garder_souvenir(text,text,text), retirer_souvenir(uuid), definir_une(text,text[]), une_de(uuid), compter_visite_profil(uuid), stats_profil();
--   drop table if exists souvenirs, visites_profil; alter table profils drop column if exists temoignage, drop column if exists photos_une;
