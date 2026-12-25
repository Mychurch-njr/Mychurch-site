-- MYCHURCH Kongo : profil P3 — vue visiteur, nom d'utilisateur court
-- À exécuter une fois dans Supabase > SQL Editor (après 072).
alter table profils add column if not exists pseudo text;
alter table profils add column if not exists pseudo_change_le timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profils_pseudo_format') then
    alter table profils add constraint profils_pseudo_format check (pseudo is null or pseudo ~ '^[a-z0-9_.]{3,30}$');
  end if;
end $$;
create unique index if not exists profils_pseudo_unique on profils (lower(pseudo)) where pseudo is not null;

create or replace function definir_pseudo(p_pseudo text) returns text
language plpgsql security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_pseudo, ''))); v_dernier timestamptz; v_actuel text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if v !~ '^[a-z0-9_.]{3,30}$' then raise exception 'Nom d’utilisateur : 3 à 30 caractères (lettres sans accent, chiffres, point, tiret bas)'; end if;
  if v in ('admin', 'administrateur', 'mychurch', 'mychurchkongo', 'support', 'contact', 'moderation', 'officiel', 'eglise', 'pasteur') then raise exception 'Ce nom n’est pas disponible'; end if;
  select pseudo, pseudo_change_le into v_actuel, v_dernier from profils where id = auth.uid();
  if v_actuel = v then return v; end if;
  if v_dernier is not null and v_dernier > now() - interval '30 days' then raise exception 'Vous pouvez changer votre nom d’utilisateur une fois par mois'; end if;
  if exists (select 1 from profils where lower(pseudo) = v and id <> auth.uid()) then raise exception 'Ce nom d’utilisateur est déjà pris'; end if;
  insert into profils (id, pseudo, pseudo_change_le) values (auth.uid(), v, now())
  on conflict (id) do update set pseudo = excluded.pseudo, pseudo_change_le = excluded.pseudo_change_le;
  return v;
end $$;
revoke all on function definir_pseudo(text) from public, anon;
grant execute on function definir_pseudo(text) to authenticated;

create or replace function pseudo_de(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select pseudo from profils where id = p_id and not est_mineur(p_id);
$$;
grant execute on function pseudo_de(uuid) to anon, authenticated;

create or replace function id_par_pseudo(p_pseudo text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from profils where lower(pseudo) = lower(btrim(p_pseudo)) and not est_mineur(id) limit 1;
$$;
grant execute on function id_par_pseudo(text) to anon, authenticated;

-- Ce que voit un inconnu (visiteur non connecté ou « Voir comme un visiteur ») : photo et couverture toujours publiques, nom et bio
create or replace function profil_inconnu(p_id uuid)
returns table (id uuid, nom text, photo_url text, couverture_url text, bio text, pseudo text)
language sql stable security definer set search_path = public as $$
  select pr.id,
         case when pr.visibilite->>'nom' = 'public' then coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Un fidèle') else 'Un fidèle' end,
         pr.photo_url, pr.couverture_url, pr.bio, pr.pseudo
  from profils pr where pr.id = p_id and not est_mineur(pr.id);
$$;
grant execute on function profil_inconnu(uuid) to anon, authenticated;
-- RETRAIT : drop function if exists definir_pseudo(text), pseudo_de(uuid), id_par_pseudo(text), profil_inconnu(uuid);
--   alter table profils drop column if exists pseudo, drop column if exists pseudo_change_le;
