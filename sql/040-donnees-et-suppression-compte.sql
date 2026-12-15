-- 040 : Export de ses données et suppression de compte (30 jours pour changer d'avis)
-- Sans danger si exécuté plusieurs fois.

create table if not exists suppressions_compte (
  utilisateur    uuid primary key references auth.users(id) on delete cascade,
  demande_le     timestamptz not null default now(),
  execution_le   timestamptz not null,
  visibilite_avant jsonb
);
alter table suppressions_compte enable row level security;
drop policy if exists "voir ma suppression" on suppressions_compte;
create policy "voir ma suppression" on suppressions_compte for select to authenticated using (utilisateur = auth.uid());

-- Export complet : toutes les lignes des tables qui appartiennent à l'utilisateur (détection automatique)
create or replace function exporter_mes_donnees() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record; v jsonb; resultat jsonb := '{}'::jsonb; v_email text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select email::text into v_email from auth.users where id = auth.uid();
  for r in
    select distinct c.conrelid::regclass::text as t, a.attname::text as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.connamespace = 'public'::regnamespace
      and array_length(c.conkey, 1) = 1
      and a.attname not in ('bloque', 'acteur')
  loop
    begin
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from %s x where %I = $1', r.t, r.col) into v using auth.uid();
      if jsonb_array_length(v) > 0 then
        resultat := jsonb_set(resultat, array[r.t || '.' || r.col], v, true);
      end if;
    exception when others then null;
    end;
  end loop;
  return jsonb_build_object('genere_le', now(), 'compte', jsonb_build_object('id', auth.uid(), 'email', v_email), 'donnees', resultat);
end $$;
grant execute on function exporter_mes_donnees() to authenticated;

-- Données de l'utilisateur qui empêchent une suppression automatique (ex. écritures comptables d'une église)
create or replace function obstacles_suppression(p_uid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r record; n bigint;
begin
  for r in
    select c.conrelid::regclass::text as t, a.attname::text as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.connamespace = 'public'::regnamespace
      and array_length(c.conkey, 1) = 1 and c.confdeltype in ('a', 'r') and a.attnotnull
  loop
    execute format('select count(*) from %s where %I = $1', r.t, r.col) into n using p_uid;
    if n > 0 then return r.t; end if;
  end loop;
  return null;
end $$;
revoke all on function obstacles_suppression(uuid) from public, anon, authenticated;

create or replace function demander_suppression_compte() returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_obst text; v_vis jsonb; v_date timestamptz := now() + interval '30 days';
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if est_admin() and (select count(*) from roles where niveau = 'central') <= 1 then
    raise exception 'Vous êtes le seul administrateur central : nommez-en un autre avant de supprimer ce compte.';
  end if;
  v_obst := obstacles_suppression(auth.uid());
  if v_obst is not null then
    raise exception 'Votre compte est lié à des données d’église (%). Contactez l’administration pour les transférer avant la suppression.', v_obst;
  end if;
  if exists (select 1 from suppressions_compte where utilisateur = auth.uid()) then
    return (select execution_le from suppressions_compte where utilisateur = auth.uid());
  end if;
  select visibilite into v_vis from profils where id = auth.uid();
  insert into suppressions_compte (utilisateur, execution_le, visibilite_avant) values (auth.uid(), v_date, v_vis);
  -- pendant les 30 jours : profil masqué partout
  update profils set visibilite = '{"nom":"prive","photo":"prive","ville":"prive","eglise":"prive","fonction":"prive","naissance":"prive","sexe":"prive"}'::jsonb where id = auth.uid();
  return v_date;
end $$;
grant execute on function demander_suppression_compte() to authenticated;

create or replace function annuler_suppression_compte() returns void
language plpgsql security definer set search_path = public as $$
declare v_vis jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select visibilite_avant into v_vis from suppressions_compte where utilisateur = auth.uid();
  if not found then return; end if;
  if v_vis is not null then update profils set visibilite = v_vis where id = auth.uid(); end if;
  delete from suppressions_compte where utilisateur = auth.uid();
end $$;
grant execute on function annuler_suppression_compte() to authenticated;

create or replace function statut_suppression_compte() returns timestamptz
language sql stable security definer set search_path = public as $$
  select execution_le from suppressions_compte where utilisateur = auth.uid();
$$;
grant execute on function statut_suppression_compte() to authenticated;

-- Suppression définitive d'un compte (interne)
create or replace function supprimer_compte_definitivement(p_uid uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if obstacles_suppression(p_uid) is not null then return false; end if;
  -- colonnes « créé par » sans suppression en cascade : on détache la personne
  for r in
    select c.conrelid::regclass::text as t, a.attname::text as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.connamespace = 'public'::regnamespace
      and array_length(c.conkey, 1) = 1 and c.confdeltype in ('a', 'r') and not a.attnotnull
  loop
    execute format('update %s set %I = null where %I = $1', r.t, r.col, r.col) using p_uid;
  end loop;
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where (storage.foldername(name))[1] = p_uid::text;
  exception when others then null;
  end;
  delete from auth.users where id = p_uid;
  return true;
end $$;
revoke all on function supprimer_compte_definitivement(uuid) from public, anon, authenticated;

-- Traite les comptes dont les 30 jours sont écoulés (appelée par la planification ou à l'ouverture de « Mon compte »)
create or replace function purger_comptes_echus() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select utilisateur from suppressions_compte where execution_le <= now() order by execution_le limit 10 loop
    begin
      if supprimer_compte_definitivement(r.utilisateur) then n := n + 1; end if;
    exception when others then null;
    end;
  end loop;
  return n;
end $$;
grant execute on function purger_comptes_echus() to authenticated;

-- Planification quotidienne si l'extension pg_cron est activée (Database > Extensions). Sinon, la purge se fait à l'ouverture de « Mon compte ».
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('purge-comptes-echus', '0 3 * * *', 'select public.purger_comptes_echus()');
  end if;
exception when others then null;
end $$;
