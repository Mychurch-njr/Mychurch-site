-- MYCHURCH : module 3, gestion des églises (équipe, départements, documents, membres, statistiques)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 012). Peut être relancé sans risque.

-- 0. Qui gère ce lieu ? (responsable de ce lieu ou administrateur central)
create or replace function gere_lieu(p_lieu uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from roles r
    where r.utilisateur = auth.uid()
      and (r.niveau = 'central' or (r.niveau = 'responsable' and r.lieu_id = p_lieu))
  );
$$;
grant execute on function gere_lieu(uuid) to authenticated;

-- 1. Équipe dirigeante
create table if not exists responsables_eglise (
  id      uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references lieux(id) on delete cascade,
  nom     text not null,
  titre   text,          -- pasteur principal, prêtre, évêque, diacre…
  bio     text,
  ordre   int not null default 0,
  cree_le timestamptz not null default now()
);

-- 2. Départements et activités
create table if not exists departements (
  id          uuid primary key default gen_random_uuid(),
  lieu_id     uuid not null references lieux(id) on delete cascade,
  nom         text not null,
  description text,
  responsable text,
  ordre       int not null default 0,
  cree_le     timestamptz not null default now()
);

-- 3. Documents publics (programmes, bulletins, statuts…)
create table if not exists documents_lieux (
  id      uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references lieux(id) on delete cascade,
  titre   text not null,
  url     text not null,
  chemin  text,
  cree_le timestamptz not null default now()
);

alter table responsables_eglise enable row level security;
alter table departements enable row level security;
alter table documents_lieux enable row level security;

do $$
declare t text;
begin
  foreach t in array array['responsables_eglise', 'departements', 'documents_lieux'] loop
    execute format('drop policy if exists "lecture publique" on %I', t);
    execute format('drop policy if exists "gestion par le responsable" on %I', t);
    execute format('create policy "lecture publique" on %I for select using (true)', t);
    execute format('create policy "gestion par le responsable" on %I for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id))', t);
  end loop;
end $$;

-- 4. Membres : les personnes qui ont choisi cette église dans leur profil
create or replace function nb_membres(p_lieu uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from profils where lieu_id = p_lieu;
$$;
grant execute on function nb_membres(uuid) to anon, authenticated;

create or replace function membres_eglise(p_lieu uuid)
returns table (id uuid, prenom text, nom text, fonction text, photo_url text, depuis timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.prenom, p.nom, p.fonction, p.photo_url, p.maj_le
  from profils p
  where p.lieu_id = p_lieu and gere_lieu(p_lieu)
  order by p.nom nulls last, p.prenom nulls last;
$$;
grant execute on function membres_eglise(uuid) to authenticated;

-- 5. Statistiques de l'église (responsable ou administrateur)
create or replace function stats_eglise(p_lieu uuid)
returns table (vues int, abonnes int, membres int, nb_avis int, publications int, jaimes int, commentaires int, evenements_a_venir int)
language sql stable security definer set search_path = public as $$
  select l.vues,
         (select count(*)::int from abonnements s where s.lieu_id = l.id),
         (select count(*)::int from profils p where p.lieu_id = l.id),
         (select count(*)::int from avis a where a.lieu_id = l.id and a.modere),
         (select count(*)::int from publications pu where pu.lieu_id = l.id and not pu.retire),
         (select count(*)::int from jaimes j join publications pu on pu.id = j.publication_id where pu.lieu_id = l.id and not pu.retire),
         (select count(*)::int from commentaires c join publications pu on pu.id = c.publication_id where pu.lieu_id = l.id and not pu.retire and not c.retire),
         (select count(*)::int from evenements e where e.lieu_id = l.id and e.debut >= now())
  from lieux l
  where l.id = p_lieu and gere_lieu(p_lieu);
$$;
grant execute on function stats_eglise(uuid) to authenticated;

-- 6. Stockage des documents
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents-eglises', 'documents-eglises', true, 8388608,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

drop policy if exists "documents eglises lecture" on storage.objects;
drop policy if exists "documents eglises ajout" on storage.objects;
drop policy if exists "documents eglises suppression" on storage.objects;
create policy "documents eglises lecture" on storage.objects for select using (bucket_id = 'documents-eglises');
create policy "documents eglises ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents-eglises' and gere_lieu(((storage.foldername(name))[1])::uuid));
create policy "documents eglises suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'documents-eglises' and gere_lieu(((storage.foldername(name))[1])::uuid));
