-- MYCHURCH : module 2, réseau social chrétien (publications, commentaires, J'aime, signalements)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 011). Peut être relancé sans risque.

-- 1. Tables
create table if not exists publications (
  id        uuid primary key default gen_random_uuid(),
  auteur    uuid not null references auth.users(id) on delete cascade,
  lieu_id   uuid references lieux(id) on delete cascade,   -- publié au nom d'une église (responsable)
  type      text not null default 'publication' check (type in ('publication', 'temoignage', 'annonce')),
  texte     text not null check (char_length(texte) between 1 and 2000),
  photo_url text,
  retire    boolean not null default false,                -- masqué par la modération
  cree_le   timestamptz not null default now()
);
create index if not exists publications_cree_idx on publications (cree_le desc);
create index if not exists publications_lieu_idx on publications (lieu_id, cree_le desc);

create table if not exists commentaires (
  id             uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications(id) on delete cascade,
  auteur         uuid not null references auth.users(id) on delete cascade,
  texte          text not null check (char_length(texte) between 1 and 800),
  retire         boolean not null default false,
  cree_le        timestamptz not null default now()
);
create index if not exists commentaires_pub_idx on commentaires (publication_id, cree_le);

create table if not exists jaimes (
  publication_id uuid not null references publications(id) on delete cascade,
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  cree_le        timestamptz not null default now(),
  primary key (publication_id, utilisateur)
);

create table if not exists signalements (
  id          uuid primary key default gen_random_uuid(),
  cible_type  text not null check (cible_type in ('publication', 'commentaire')),
  cible_id    uuid not null,
  auteur      uuid not null references auth.users(id) on delete cascade,
  motif       text,
  traite      boolean not null default false,
  cree_le     timestamptz not null default now(),
  unique (cible_type, cible_id, auteur)
);

create table if not exists blocages (
  bloqueur uuid not null references auth.users(id) on delete cascade,
  bloque   uuid not null references auth.users(id) on delete cascade,
  cree_le  timestamptz not null default now(),
  primary key (bloqueur, bloque)
);

create table if not exists masques (
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  publication_id uuid not null references publications(id) on delete cascade,
  primary key (utilisateur, publication_id)
);

-- 2. Sécurité (RLS) : la lecture passe par les fonctions plus bas
alter table publications enable row level security;
alter table commentaires enable row level security;
alter table jaimes enable row level security;
alter table signalements enable row level security;
alter table blocages enable row level security;
alter table masques enable row level security;

drop policy if exists "publier" on publications;
drop policy if exists "supprimer sa publication" on publications;
create policy "publier" on publications for insert to authenticated with check (
  auteur = auth.uid() and retire = false and (
    lieu_id is null or est_admin() or exists (
      select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = publications.lieu_id)
  )
);
create policy "supprimer sa publication" on publications for delete to authenticated using (auteur = auth.uid());

drop policy if exists "commenter" on commentaires;
drop policy if exists "supprimer son commentaire" on commentaires;
create policy "commenter" on commentaires for insert to authenticated with check (auteur = auth.uid() and retire = false);
create policy "supprimer son commentaire" on commentaires for delete to authenticated using (auteur = auth.uid());

drop policy if exists "voir ses jaimes" on jaimes;
drop policy if exists "aimer" on jaimes;
drop policy if exists "retirer son jaime" on jaimes;
create policy "voir ses jaimes" on jaimes for select to authenticated using (utilisateur = auth.uid());
create policy "aimer" on jaimes for insert to authenticated with check (utilisateur = auth.uid());
create policy "retirer son jaime" on jaimes for delete to authenticated using (utilisateur = auth.uid());

drop policy if exists "signaler" on signalements;
create policy "signaler" on signalements for insert to authenticated with check (auteur = auth.uid());

drop policy if exists "voir ses blocages" on blocages;
drop policy if exists "bloquer" on blocages;
drop policy if exists "debloquer" on blocages;
create policy "voir ses blocages" on blocages for select to authenticated using (bloqueur = auth.uid());
create policy "bloquer" on blocages for insert to authenticated with check (bloqueur = auth.uid() and bloque <> auth.uid());
create policy "debloquer" on blocages for delete to authenticated using (bloqueur = auth.uid());

drop policy if exists "masquer" on masques;
create policy "masquer" on masques for insert to authenticated with check (utilisateur = auth.uid());

-- 3. Limites anti-spam (par utilisateur et par jour)
create or replace function limiter_publications() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from publications where auteur = new.auteur and cree_le > now() - interval '1 day') >= 20 then
    raise exception 'Limite de 20 publications par jour atteinte';
  end if;
  return new;
end $$;
drop trigger if exists limiter_publications on publications;
create trigger limiter_publications before insert on publications for each row execute function limiter_publications();

create or replace function limiter_commentaires() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from commentaires where auteur = new.auteur and cree_le > now() - interval '1 day') >= 100 then
    raise exception 'Limite de 100 commentaires par jour atteinte';
  end if;
  return new;
end $$;
drop trigger if exists limiter_commentaires on commentaires;
create trigger limiter_commentaires before insert on commentaires for each row execute function limiter_commentaires();

-- 4. Masquage automatique : 3 signalements de personnes différentes cachent le contenu en attendant l'examen
create or replace function masquer_si_signale() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from signalements where cible_type = new.cible_type and cible_id = new.cible_id and not traite) >= 3 then
    if new.cible_type = 'publication' then update publications set retire = true where id = new.cible_id;
    else update commentaires set retire = true where id = new.cible_id; end if;
  end if;
  return new;
end $$;
drop trigger if exists masquer_si_signale on signalements;
create trigger masquer_si_signale after insert on signalements for each row execute function masquer_si_signale();

-- 5. Fil d'actualité (lecture publique ; le nom n'apparaît que si la personne l'a rendu public)
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.type, p.texte, p.photo_url, p.cree_le, p.auteur,
         case when p.lieu_id is not null then l.nom
              else coalesce(nullif(trim(concat_ws(' ',
                     case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
                     case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle') end,
         case when p.lieu_id is not null then l.photo_url
              when pr.visibilite->>'photo' = 'public' then pr.photo_url end,
         p.lieu_id, l.nom, coalesce(l.statut = 'verifie', false),
         (select count(*)::int from jaimes j where j.publication_id = p.id),
         (select count(*)::int from commentaires c where c.publication_id = p.id and not c.retire),
         exists (select 1 from jaimes j where j.publication_id = p.id and j.utilisateur = auth.uid()),
         p.auteur = auth.uid()
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p_id is null or p.id = p_id)
    and (p_avant is null or p.cree_le < p_avant)
    and (p_lieu is null or p.lieu_id = p_lieu)
    and (p_auteur is null or p.auteur = p_auteur)
    and (not p_suivis or p.lieu_id in (select a.lieu_id from abonnements a where a.utilisateur = auth.uid()))
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = p.auteur)
    and not exists (select 1 from masques m where m.utilisateur = auth.uid() and m.publication_id = p.id)
  order by p.cree_le desc
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_publications(int, timestamptz, uuid, uuid, boolean, uuid) to anon, authenticated;

create or replace function commentaires_publication(p_publication uuid)
returns table (id uuid, texte text, cree_le timestamptz, auteur uuid, auteur_nom text, auteur_photo text, a_moi boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.texte, c.cree_le, c.auteur,
         coalesce(nullif(trim(concat_ws(' ',
           case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
           case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle'),
         case when pr.visibilite->>'photo' = 'public' then pr.photo_url end,
         c.auteur = auth.uid()
  from commentaires c
  left join profils pr on pr.id = c.auteur
  where c.publication_id = p_publication and not c.retire
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = c.auteur)
  order by c.cree_le;
$$;
grant execute on function commentaires_publication(uuid) to anon, authenticated;

-- 6. Modération (administrateur)
create or replace function signalements_ouverts()
returns table (id uuid, cible_type text, cible_id uuid, motif text, nb int, extrait text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select min(s.id::text)::uuid, s.cible_type, s.cible_id, max(s.motif), count(*)::int,
         case when s.cible_type = 'publication'
              then (select left(p.texte, 200) from publications p where p.id = s.cible_id)
              else (select left(c.texte, 200) from commentaires c where c.id = s.cible_id) end,
         max(s.cree_le)
  from signalements s
  where est_admin() and not s.traite
  group by s.cible_type, s.cible_id
  order by max(s.cree_le) desc;
$$;
grant execute on function signalements_ouverts() to authenticated;

create or replace function traiter_signalements(p_type text, p_cible uuid, p_retirer boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'Action non autorisée'; end if;
  if p_type = 'publication' then update publications set retire = p_retirer where id = p_cible;
  else update commentaires set retire = p_retirer where id = p_cible; end if;
  update signalements set traite = true where cible_type = p_type and cible_id = p_cible;
end $$;
grant execute on function traiter_signalements(text, uuid, boolean) to authenticated;

-- 7. Photos des publications
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-publications', 'photos-publications', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "photos publications lecture" on storage.objects;
drop policy if exists "photos publications ajout" on storage.objects;
drop policy if exists "photos publications suppression" on storage.objects;
create policy "photos publications lecture" on storage.objects for select using (bucket_id = 'photos-publications');
create policy "photos publications ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-publications' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos publications suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'photos-publications' and (storage.foldername(name))[1] = auth.uid()::text);
