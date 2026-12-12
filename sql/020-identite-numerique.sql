-- MYCHURCH : module 23, identité numérique et cartes (QR code, vérification, renouvellement, désactivation)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 019). Peut être relancé sans risque.
-- Une carte MYCHURCH n'est PAS une reconnaissance religieuse ou administrative officielle.

create table if not exists cartes (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  type        text not null check (type in ('fidele', 'membre_verifie', 'benevole', 'serviteur', 'responsable')),
  lieu_id     uuid references lieux(id) on delete cascade,        -- église qui a délivré la carte (null pour la carte de fidèle)
  emise_par   uuid references auth.users(id) on delete set null,
  expire_le   date not null default (current_date + 365),
  active      boolean not null default true,
  cree_le     timestamptz not null default now()
);
create index if not exists cartes_user_idx on cartes (utilisateur);
create index if not exists cartes_lieu_idx on cartes (lieu_id);
create unique index if not exists une_carte_active on cartes (utilisateur, type, coalesce(lieu_id, '00000000-0000-0000-0000-000000000000'::uuid)) where active;

alter table cartes enable row level security;
drop policy if exists "voir mes cartes" on cartes;
create policy "voir mes cartes" on cartes for select to authenticated using (utilisateur = auth.uid() or (lieu_id is not null and gere_lieu(lieu_id)));
-- aucune écriture directe : tout passe par les fonctions ci-dessous

create or replace function nouveau_code_carte() returns text language plpgsql as $$
declare v text;
begin
  loop
    v := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from cartes where code = v);
  end loop;
  return v;
end $$;

-- Carte de fidèle : créée ou renouvelée par la personne elle-même
create or replace function ma_carte_fidele() returns text
language plpgsql security definer set search_path = public as $$
declare v cartes%rowtype;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into v from cartes where utilisateur = auth.uid() and type = 'fidele' and lieu_id is null order by cree_le desc limit 1;
  if not found then
    insert into cartes (code, utilisateur, type) values (nouveau_code_carte(), auth.uid(), 'fidele') returning * into v;
  end if;
  return v.code;
end $$;
grant execute on function ma_carte_fidele() to authenticated;

-- Carte délivrée par une église à l'un de ses membres (profil rattaché à l'église)
create or replace function emettre_carte(p_utilisateur uuid, p_lieu uuid, p_type text) returns text
language plpgsql security definer set search_path = public as $$
declare v cartes%rowtype;
begin
  if not gere_lieu(p_lieu) then raise exception 'Action non autorisée'; end if;
  if p_type not in ('membre_verifie', 'benevole', 'serviteur', 'responsable') then raise exception 'Type de carte inconnu'; end if;
  if not exists (select 1 from profils where id = p_utilisateur and lieu_id = p_lieu) then
    raise exception 'Cette personne n’a pas choisi votre église dans son profil.';
  end if;
  select * into v from cartes where utilisateur = p_utilisateur and type = p_type and lieu_id = p_lieu and active;
  if found then
    update cartes set expire_le = current_date + 365 where id = v.id;
    return v.code;
  end if;
  insert into cartes (code, utilisateur, type, lieu_id, emise_par) values (nouveau_code_carte(), p_utilisateur, p_type, p_lieu, auth.uid()) returning * into v;
  return v.code;
end $$;
grant execute on function emettre_carte(uuid, uuid, text) to authenticated;

create or replace function renouveler_carte(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v cartes%rowtype;
begin
  select * into v from cartes where id = p_id;
  if not found then raise exception 'Carte introuvable'; end if;
  if not ((v.type = 'fidele' and v.utilisateur = auth.uid()) or (v.lieu_id is not null and gere_lieu(v.lieu_id))) then
    raise exception 'Action non autorisée';
  end if;
  update cartes set expire_le = current_date + 365, active = true where id = p_id;
end $$;
grant execute on function renouveler_carte(uuid) to authenticated;

create or replace function desactiver_carte(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v cartes%rowtype;
begin
  select * into v from cartes where id = p_id;
  if not found then raise exception 'Carte introuvable'; end if;
  if not ((v.type = 'fidele' and v.utilisateur = auth.uid()) or (v.lieu_id is not null and gere_lieu(v.lieu_id))) then
    raise exception 'Action non autorisée';
  end if;
  update cartes set active = false where id = p_id;
end $$;
grant execute on function desactiver_carte(uuid) to authenticated;

create or replace function mes_cartes()
returns table (id uuid, code text, type text, lieu_id uuid, lieu_nom text, lieu_verifie boolean, expire_le date, active boolean, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.code, c.type, c.lieu_id, l.nom, coalesce(l.statut = 'verifie', false), c.expire_le, c.active, c.cree_le
  from cartes c left join lieux l on l.id = c.lieu_id
  where c.utilisateur = auth.uid()
  order by c.active desc, c.cree_le desc;
$$;
grant execute on function mes_cartes() to authenticated;

create or replace function cartes_eglise(p_lieu uuid)
returns table (id uuid, code text, type text, titulaire text, expire_le date, active boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.code, c.type, trim(concat_ws(' ', p.prenom, p.nom)), c.expire_le, c.active
  from cartes c left join profils p on p.id = c.utilisateur
  where c.lieu_id = p_lieu and gere_lieu(p_lieu)
  order by c.active desc, c.cree_le desc;
$$;
grant execute on function cartes_eglise(uuid) to authenticated;

-- Vérification instantanée (publique) : le nom complet n'apparaît que si le titulaire l'a rendu public
create or replace function verifier_carte(p_code text)
returns table (type text, titulaire text, lieu_nom text, lieu_verifie boolean, expire_le date, active boolean, valide boolean)
language sql stable security definer set search_path = public as $$
  select c.type,
         case when p.visibilite->>'nom' = 'public' and trim(concat_ws(' ', p.prenom, p.nom)) <> ''
                then trim(concat_ws(' ', p.prenom, p.nom))
              when coalesce(p.prenom, p.nom) is not null
                then concat_ws(' ', left(p.prenom, 1) || '.', left(p.nom, 1) || '.')
              else 'Titulaire' end,
         l.nom, coalesce(l.statut = 'verifie', false), c.expire_le, c.active,
         c.active and c.expire_le >= current_date
  from cartes c
  left join profils p on p.id = c.utilisateur
  left join lieux l on l.id = c.lieu_id
  where c.code = upper(trim(p_code));
$$;
grant execute on function verifier_carte(text) to anon, authenticated;
