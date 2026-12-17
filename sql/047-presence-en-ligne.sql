-- 047 : présence en ligne (visible seulement entre amis, désactivable)
create table if not exists presence (
  utilisateur uuid primary key references auth.users(id) on delete cascade,
  vu_le timestamptz not null default now(),
  visible boolean not null default true
);
alter table presence enable row level security;
-- aucune policy : tout passe par les fonctions ci-dessous

create or replace function battre_presence() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into presence (utilisateur, vu_le) values (auth.uid(), now())
  on conflict (utilisateur) do update set vu_le = now();
end $$;
grant execute on function battre_presence() to authenticated;

create or replace function regler_presence(p_visible boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  insert into presence (utilisateur, vu_le, visible) values (auth.uid(), now(), coalesce(p_visible, true))
  on conflict (utilisateur) do update set visible = coalesce(p_visible, true);
end $$;
grant execute on function regler_presence(boolean) to authenticated;

create or replace function ma_presence_visible() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select visible from presence where utilisateur = auth.uid()), true);
$$;
grant execute on function ma_presence_visible() to authenticated;

-- Présence des amis demandés. Réciprocité : si je me masque, je ne vois personne.
create or replace function presences(p_ids uuid[])
returns table (id uuid, en_ligne boolean, vu_le timestamptz)
language sql stable security definer set search_path = public as $$
  select p.utilisateur, (p.vu_le > now() - interval '2 minutes'), p.vu_le
  from presence p
  where auth.uid() is not null
    and p.utilisateur = any (p_ids)
    and p.visible
    and ma_presence_visible()
    and sont_amis(auth.uid(), p.utilisateur);
$$;
grant execute on function presences(uuid[]) to authenticated;
