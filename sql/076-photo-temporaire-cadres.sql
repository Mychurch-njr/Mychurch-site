-- MYCHURCH Kongo : photo de profil S2 — photos temporaires et cadres chrétiens
-- À exécuter une fois dans Supabase > SQL Editor (après 075).
alter table profils add column if not exists photo_expire_le timestamptz;
alter table profils add column if not exists photo_avant text;
alter table profils add column if not exists cadre text;
alter table profils drop constraint if exists profils_cadre_ok;
alter table profils add constraint profils_cadre_ok check (cadre is null or cadre in ('croix','priere','bible','louange','bapteme','noel','paques','pentecote'));

-- Remplace la version à 2 paramètres (sinon deux versions entrent en conflit)
drop function if exists definir_photo_profil(text, text);
create or replace function definir_photo_profil(p_url text, p_chemin text, p_heures int default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_ancienne text; v_chemin_anc text; v_avant text; v_exp timestamptz; r record;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' or p_url !~* '^https://' then raise exception 'Fichier invalide'; end if;
  if p_heures is not null and p_heures not in (24, 168, 720) then raise exception 'Durée invalide'; end if;
  select photo_url, photo_avant, photo_expire_le into v_ancienne, v_avant, v_exp from profils where id = auth.uid();
  if v_ancienne is not null and position('/photos-profils/' in v_ancienne) > 0 then
    v_chemin_anc := split_part(split_part(v_ancienne, '/photos-profils/', 2), '?', 1);
    if v_chemin_anc like auth.uid()::text || '/%' and not exists (select 1 from photos_profil_hist where utilisateur = auth.uid() and chemin = v_chemin_anc) then
      insert into photos_profil_hist (utilisateur, url, chemin) values (auth.uid(), v_ancienne, v_chemin_anc);
    end if;
  end if;
  insert into photos_profil_hist (utilisateur, url, chemin) values (auth.uid(), p_url, p_chemin);
  if p_heures is null then
    insert into profils (id, photo_url, photo_avant, photo_expire_le, maj_le) values (auth.uid(), p_url, null, null, now())
    on conflict (id) do update set photo_url = excluded.photo_url, photo_avant = null, photo_expire_le = null, maj_le = now();
  else
    -- si la photo actuelle est déjà temporaire, on garde la photo d'origine à retrouver
    insert into profils (id, photo_url, photo_avant, photo_expire_le, maj_le)
      values (auth.uid(), p_url, case when v_exp is not null and v_exp > now() then v_avant else v_ancienne end, now() + make_interval(hours => p_heures), now())
    on conflict (id) do update set photo_url = excluded.photo_url,
      photo_avant = case when v_exp is not null and v_exp > now() then v_avant else v_ancienne end,
      photo_expire_le = now() + make_interval(hours => p_heures), maj_le = now();
  end if;
  for r in select id, chemin from photos_profil_hist where utilisateur = auth.uid() and url <> p_url and url is distinct from (select photo_avant from profils where id = auth.uid()) order by cree_le desc offset 29 loop
    delete from storage.objects where bucket_id = 'photos-profils' and name = r.chemin;
    delete from photos_profil_hist where id = r.id;
  end loop;
end $$;
revoke all on function definir_photo_profil(text, text, int) from public, anon;
grant execute on function definir_photo_profil(text, text, int) to authenticated;

-- Reprendre une ancienne photo la rend permanente
create or replace function choisir_photo_profil(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_url text;
begin
  select url into v_url from photos_profil_hist where id = p_id and utilisateur = auth.uid();
  if v_url is null then raise exception 'Photo introuvable'; end if;
  update profils set photo_url = v_url, photo_avant = null, photo_expire_le = null, maj_le = now() where id = auth.uid();
  return v_url;
end $$;
revoke all on function choisir_photo_profil(uuid) from public, anon;
grant execute on function choisir_photo_profil(uuid) to authenticated;

-- Retour automatique à l'ancienne photo quand la durée est écoulée (appelée à l'ouverture d'un profil)
create or replace function restaurer_photo_si_expiree(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update profils set photo_url = photo_avant, photo_avant = null, photo_expire_le = null, maj_le = now()
  where id = p_id and photo_expire_le is not null and photo_expire_le < now();
  get diagnostics n = row_count;
  return n > 0;
end $$;
grant execute on function restaurer_photo_si_expiree(uuid) to anon, authenticated;

create or replace function definir_cadre(p_cadre text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_cadre is not null and p_cadre not in ('croix','priere','bible','louange','bapteme','noel','paques','pentecote') then raise exception 'Cadre inconnu'; end if;
  insert into profils (id, cadre, maj_le) values (auth.uid(), p_cadre, now()) on conflict (id) do update set cadre = excluded.cadre, maj_le = now();
end $$;
revoke all on function definir_cadre(text) from public, anon;
grant execute on function definir_cadre(text) to authenticated;

create or replace function cadre_profil(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select cadre from profils where id = p_id;
$$;
grant execute on function cadre_profil(uuid) to anon, authenticated;
-- RETRAIT : alter table profils drop column if exists photo_expire_le, drop column if exists photo_avant, drop column if exists cadre; drop function if exists definir_cadre(text), cadre_profil(uuid), restaurer_photo_si_expiree(uuid);
