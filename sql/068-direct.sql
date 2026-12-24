-- MYCHURCH Kongo : « En direct » des églises (affichage B)
-- À exécuter une fois dans Supabase > SQL Editor (après 067).
-- Le responsable colle le lien de son direct (YouTube, Facebook…) ; le direct s'affiche en bandeau sur l'accueil et dans les stories,
-- et les abonnés de l'église sont prévenus. Il s'arrête à la main ou automatiquement après 6 h.

create table if not exists directs (
  id      uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references lieux(id) on delete cascade,
  auteur  uuid not null references auth.users(id) on delete cascade,
  titre   text not null check (char_length(titre) between 3 and 100),
  url     text not null check (url ~* '^https://' and char_length(url) <= 500),
  debut   timestamptz not null default now(),
  fin     timestamptz not null default now() + interval '6 hours',
  termine boolean not null default false
);
create index if not exists directs_lieu_idx on directs (lieu_id, debut desc);
alter table directs enable row level security;   -- aucun accès direct : tout passe par les fonctions

create or replace function demarrer_direct(p_lieu uuid, p_titre text, p_url text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; r record; v_nom text;
begin
  if auth.uid() is null or not gere_lieu(p_lieu) then raise exception 'Vous ne gérez pas cette église'; end if;
  if est_mineur(auth.uid()) then raise exception 'Non disponible pour un compte mineur'; end if;
  if char_length(btrim(coalesce(p_titre, ''))) not between 3 and 100 then raise exception 'Titre : 3 à 100 caractères'; end if;
  if coalesce(p_url, '') !~* '^https://' then raise exception 'Le lien doit commencer par https://'; end if;
  if (select count(*) from directs where lieu_id = p_lieu and debut > now() - interval '1 day') >= 5 then raise exception 'Limite de 5 directs par jour atteinte'; end if;
  update directs set termine = true where lieu_id = p_lieu and not termine and fin > now();
  insert into directs (lieu_id, auteur, titre, url) values (p_lieu, auth.uid(), btrim(p_titre), btrim(p_url)) returning id into v_id;
  select nom into v_nom from lieux where id = p_lieu;
  for r in select a.utilisateur from abonnements a where a.lieu_id = p_lieu and a.utilisateur <> auth.uid() limit 2000 loop
    perform notifier(r.utilisateur, 'eglise_direct', null, v_nom, '/direct?id=' || v_id::text);
  end loop;
  return v_id;
end $$;
revoke all on function demarrer_direct(uuid, text, text) from public, anon;
grant execute on function demarrer_direct(uuid, text, text) to authenticated;

create or replace function terminer_direct(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update directs set termine = true where id = p_id and gere_lieu(lieu_id);
end $$;
revoke all on function terminer_direct(uuid) from public, anon;
grant execute on function terminer_direct(uuid) to authenticated;

create or replace function directs_actifs()
returns table (id uuid, lieu_id uuid, lieu_nom text, lieu_photo text, titre text, debut timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.lieu_id, l.nom, l.photo_url, d.titre, d.debut
  from directs d join lieux l on l.id = d.lieu_id
  where not d.termine and d.fin > now()
  order by d.debut desc limit 20;
$$;
grant execute on function directs_actifs() to anon, authenticated;

create or replace function direct_detail(p_id uuid)
returns table (id uuid, lieu_id uuid, lieu_nom text, titre text, url text, debut timestamptz, en_cours boolean, gere boolean)
language sql stable security definer set search_path = public as $$
  select d.id, d.lieu_id, l.nom, d.titre, d.url, d.debut, (not d.termine and d.fin > now()), coalesce(gere_lieu(d.lieu_id), false)
  from directs d join lieux l on l.id = d.lieu_id where d.id = p_id;
$$;
grant execute on function direct_detail(uuid) to anon, authenticated;

-- RETRAIT : drop function if exists demarrer_direct(uuid,text,text), terminer_direct(uuid), directs_actifs(), direct_detail(uuid); drop table if exists directs;
