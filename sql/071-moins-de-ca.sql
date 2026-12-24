-- MYCHURCH Kongo : « Je ne veux pas voir ça » (affichage F)
-- À exécuter une fois dans Supabase > SQL Editor (après 070).
-- Masquer avec une raison ; ne plus voir une personne ou une église (sans la bloquer) ; liste modifiable dans Réglages.
alter table masques add column if not exists raison text check (raison is null or char_length(raison) <= 60);

create table if not exists silences (
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cible_type  text not null check (cible_type in ('personne', 'lieu')),
  cible       uuid not null,
  cree_le     timestamptz not null default now(),
  primary key (utilisateur, cible_type, cible)
);
alter table silences enable row level security;   -- accès uniquement par les fonctions

create or replace function masquer_publication(p_id uuid, p_raison text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  insert into masques (utilisateur, publication_id, raison) values (auth.uid(), p_id, left(nullif(btrim(coalesce(p_raison, '')), ''), 60))
  on conflict (utilisateur, publication_id) do update set raison = excluded.raison;
end $$;
revoke all on function masquer_publication(uuid, text) from public, anon;
grant execute on function masquer_publication(uuid, text) to authenticated;

create or replace function silencer(p_type text, p_cible uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_type not in ('personne', 'lieu') then raise exception 'Type inconnu'; end if;
  if p_type = 'personne' and p_cible = auth.uid() then raise exception 'Impossible sur vous-même'; end if;
  insert into silences (utilisateur, cible_type, cible) values (auth.uid(), p_type, p_cible) on conflict do nothing;
end $$;
revoke all on function silencer(text, uuid) from public, anon;
grant execute on function silencer(text, uuid) to authenticated;

create or replace function reactiver(p_type text, p_cible uuid) returns void
language sql security definer set search_path = public as $$
  delete from silences where utilisateur = auth.uid() and cible_type = p_type and cible = p_cible;
$$;
revoke all on function reactiver(text, uuid) from public, anon;
grant execute on function reactiver(text, uuid) to authenticated;

create or replace function mes_silences() returns table (cible_type text, cible uuid, nom text)
language sql stable security definer set search_path = public as $$
  select s.cible_type, s.cible,
         case when s.cible_type = 'lieu' then (select l.nom from lieux l where l.id = s.cible) else nom_public(s.cible) end
  from silences s where s.utilisateur = auth.uid() order by s.cree_le desc;
$$;
revoke all on function mes_silences() from public, anon;
grant execute on function mes_silences() to authenticated;
-- RETRAIT : drop function if exists masquer_publication(uuid,text), silencer(text,uuid), reactiver(text,uuid), mes_silences(); drop table if exists silences;
