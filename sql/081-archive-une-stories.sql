-- MYCHURCH Kongo : archive privée des stories et « stories à la une » nommées — S7
-- À exécuter une fois dans Supabase > SQL Editor (après 080).
alter table profils add column if not exists archive_stories boolean not null default true;

create table if not exists stories_une (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  titre       text not null check (char_length(titre) between 1 and 24),
  audience    text not null default 'amis' check (audience in ('public', 'amis')),
  cree_le     timestamptz not null default now()
);
create index if not exists stories_une_user_idx on stories_une (utilisateur, cree_le);
create table if not exists stories_une_items (
  une_id   uuid not null references stories_une(id) on delete cascade,
  story_id uuid not null references stories(id) on delete cascade,
  position int not null default 0,
  primary key (une_id, story_id)
);
alter table stories_une enable row level security;         -- accès uniquement par les fonctions
alter table stories_une_items enable row level security;

-- Nettoyage : les stories de personnes expirées restent dans l'archive privée (sauf archive désactivée) ;
-- celles mises à la une sont gardées ; l'archive est limitée aux 200 plus récentes par personne.
create or replace function purger_stories() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select s.id, s.chemin from stories s
    where s.expire_le < now()
      and not exists (select 1 from stories_une_items i where i.story_id = s.id)
      and (s.lieu_id is not null or not coalesce((select pr.archive_stories from profils pr where pr.id = s.auteur), true))
    limit 200
  loop
    begin
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'stories' and name = r.chemin;
    exception when others then null;
    end;
    delete from stories where id = r.id; n := n + 1;
  end loop;
  for r in
    select x.id, x.chemin from (
      select s.id, s.chemin, row_number() over (partition by s.auteur order by s.cree_le desc) rn
      from stories s where s.lieu_id is null and s.expire_le < now()
        and not exists (select 1 from stories_une_items i where i.story_id = s.id)
    ) x where x.rn > 200 limit 200
  loop
    begin
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'stories' and name = r.chemin;
    exception when others then null;
    end;
    delete from stories where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function purger_stories() to anon, authenticated;

create or replace function definir_archive_stories(p_actif boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  insert into profils (id, archive_stories, maj_le) values (auth.uid(), coalesce(p_actif, true), now())
  on conflict (id) do update set archive_stories = excluded.archive_stories, maj_le = now();
end $$;
revoke all on function definir_archive_stories(boolean) from public, anon;
grant execute on function definir_archive_stories(boolean) to authenticated;

create or replace function archive_stories_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select archive_stories from profils where id = auth.uid()), true);
$$;
revoke all on function archive_stories_active() from public, anon;
grant execute on function archive_stories_active() to authenticated;

-- Mes stories : en cours et archivées
create or replace function mes_stories_toutes()
returns table (id uuid, url text, legende text, cree_le timestamptz, expiree boolean, a_la_une boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.url, s.legende, s.cree_le, s.expire_le <= now(),
         exists (select 1 from stories_une_items i where i.story_id = s.id)
  from stories s where s.auteur = auth.uid() and s.lieu_id is null and not s.retire
  order by s.cree_le desc limit 200;
$$;
revoke all on function mes_stories_toutes() from public, anon;
grant execute on function mes_stories_toutes() to authenticated;

create or replace function une_stories_visible(p_une uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from stories_une u
    where u.id = p_une and (
      (auth.uid() is not null and u.utilisateur = auth.uid())
      or (not est_mineur(u.utilisateur)
          and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = u.utilisateur) or (b.bloque = auth.uid() and b.bloqueur = u.utilisateur))
          and (u.audience = 'public' or (auth.uid() is not null and sont_amis(u.utilisateur, auth.uid()))))));
$$;
revoke all on function une_stories_visible(uuid) from public, anon;
grant execute on function une_stories_visible(uuid) to authenticated;

-- Les « à la une » d'un profil (ronds nommés)
create or replace function unes_stories_de(p_id uuid)
returns table (id uuid, titre text, audience text, couverture text, nb int)
language sql stable security definer set search_path = public as $$
  select u.id, u.titre, u.audience,
         (select s.url from stories_une_items i join stories s on s.id = i.story_id where i.une_id = u.id order by i.position limit 1),
         (select count(*)::int from stories_une_items i where i.une_id = u.id)
  from stories_une u
  where u.utilisateur = p_id and une_stories_visible(u.id)
    and exists (select 1 from stories_une_items i where i.une_id = u.id)
  order by u.cree_le;
$$;
revoke all on function unes_stories_de(uuid) from public, anon;
grant execute on function unes_stories_de(uuid) to authenticated;

create or replace function une_stories_ids(p_une uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(i.story_id order by i.position), '{}') from stories_une_items i join stories_une u on u.id = i.une_id
  where i.une_id = p_une and u.utilisateur = auth.uid();
$$;
revoke all on function une_stories_ids(uuid) from public, anon;
grant execute on function une_stories_ids(uuid) to authenticated;

-- Créer ou modifier une « à la une » (p_id null = créer)
create or replace function enregistrer_une_stories(p_id uuid, p_titre text, p_audience text, p_stories uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id; v_titre text := left(btrim(coalesce(p_titre, '')), 24); n int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if v_titre = '' then raise exception 'Donnez un nom'; end if;
  if p_audience not in ('public', 'amis') then raise exception 'Public invalide'; end if;
  if cardinality(coalesce(p_stories, '{}')) > 50 then raise exception '50 stories au maximum'; end if;
  if v_id is null then
    if (select count(*) from stories_une where utilisateur = auth.uid()) >= 10 then raise exception '10 « à la une » au maximum'; end if;
    insert into stories_une (utilisateur, titre, audience) values (auth.uid(), v_titre, p_audience) returning id into v_id;
  else
    update stories_une set titre = v_titre, audience = p_audience where id = v_id and utilisateur = auth.uid();
    if not found then raise exception 'Introuvable'; end if;
    delete from stories_une_items where une_id = v_id;
  end if;
  insert into stories_une_items (une_id, story_id, position)
  select v_id, t.s, t.ord from unnest(coalesce(p_stories, '{}')) with ordinality as t(s, ord)
  where exists (select 1 from stories st where st.id = t.s and st.auteur = auth.uid() and st.lieu_id is null);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Choisissez au moins une story'; end if;
  return v_id;
end $$;
revoke all on function enregistrer_une_stories(uuid, text, text, uuid[]) from public, anon;
grant execute on function enregistrer_une_stories(uuid, text, text, uuid[]) to authenticated;

create or replace function supprimer_une_stories(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from stories_une where id = p_id and utilisateur = auth.uid();
$$;
revoke all on function supprimer_une_stories(uuid) from public, anon;
grant execute on function supprimer_une_stories(uuid) to authenticated;

-- Lecteur : une clé « h:<id> » lit une « à la une »
drop function if exists stories_groupe(text);
create or replace function stories_groupe(p_cle text)
returns table (id uuid, url text, legende text, cree_le timestamptz, expire_le timestamptz, vu boolean, peut_gerer boolean, nb_vues int, musique jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_cle like 'h:%' then
    if not une_stories_visible(substr(p_cle, 3)::uuid) then return; end if;
    return query
      select s.id, s.url, s.legende, s.cree_le, s.expire_le, true, false, null::int, s.musique
      from stories_une_items i join stories s on s.id = i.story_id
      where i.une_id = substr(p_cle, 3)::uuid and not s.retire order by i.position;
  else
    return query
      select s.id, s.url, s.legende, s.cree_le, s.expire_le,
             (s.auteur = auth.uid() or exists (select 1 from stories_vues sv where sv.story_id = s.id and sv.utilisateur = auth.uid())),
             (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))),
             case when s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))
                  then (select count(*)::int from stories_vues sv where sv.story_id = s.id) end,
             s.musique
      from stories s
      where story_visible(s.id)
        and (case when s.lieu_id is not null then 'l:' || s.lieu_id::text else 'u:' || s.auteur::text end) = p_cle
      order by s.cree_le asc;
  end if;
end $$;
grant execute on function stories_groupe(text) to anon, authenticated;
-- RETRAIT : restaurer purger_stories (sql/044) et stories_groupe (sql/080) ; drop function if exists definir_archive_stories(boolean), archive_stories_active(), mes_stories_toutes(), une_stories_visible(uuid), unes_stories_de(uuid), une_stories_ids(uuid), enregistrer_une_stories(uuid,text,text,uuid[]), supprimer_une_stories(uuid); drop table if exists stories_une_items, stories_une; alter table profils drop column if exists archive_stories;
