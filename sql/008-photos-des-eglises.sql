-- MYCHURCH : photos des églises (Supabase Storage, gratuit jusqu'à 1 Go)
-- À exécuter une fois dans Supabase > SQL Editor (après 006).

-- 1. Photo de couverture sur chaque lieu + galerie
alter table lieux add column if not exists photo_url text;

create table if not exists photos_lieux (
  id      uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references lieux(id) on delete cascade,
  chemin  text not null,          -- chemin du fichier dans le bucket
  url     text not null,          -- adresse publique de l'image
  cree_le timestamptz default now()
);
alter table photos_lieux enable row level security;
drop policy if exists "photos visibles" on photos_lieux;
drop policy if exists "responsable ajoute photo" on photos_lieux;
drop policy if exists "responsable supprime photo" on photos_lieux;
create policy "photos visibles" on photos_lieux for select using (true);
create policy "responsable ajoute photo" on photos_lieux for insert
  with check (est_admin() or exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = photos_lieux.lieu_id));
create policy "responsable supprime photo" on photos_lieux for delete
  using (est_admin() or exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = photos_lieux.lieu_id));

-- 2. Espace de stockage public (images seulement, 5 Mo maximum par fichier)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-lieux', 'photos-lieux', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "photos lieux lecture" on storage.objects;
drop policy if exists "photos lieux ajout" on storage.objects;
drop policy if exists "photos lieux suppression" on storage.objects;
create policy "photos lieux lecture" on storage.objects for select using (bucket_id = 'photos-lieux');
-- le premier dossier du chemin est l'identifiant du lieu : seul son responsable (ou un administrateur) peut écrire
create policy "photos lieux ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-lieux' and (est_admin() or exists (
    select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id::text = (storage.foldername(name))[1])));
create policy "photos lieux suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'photos-lieux' and (est_admin() or exists (
    select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id::text = (storage.foldername(name))[1])));

-- 3. La vue publique et la recherche renvoient aussi la photo de couverture
create or replace view lieux_publics with (security_invoker = true) as
select l.id, l.nom, l.organisation_id, o.nom as organisation, l.religion_id, l.confession, l.denomination,
       l.pays, l.ville, l.commune, l.quartier, l.avenue, l.telephone, l.email, l.horaires, l.langues,
       l.presentation, l.statut,
       st_y(l.position::geometry) as lat,
       st_x(l.position::geometry) as lng,
       (select round(avg(a.note)::numeric, 1)::float8 from avis a where a.lieu_id = l.id and a.modere) as note_moyenne,
       (select count(*)::int from avis a where a.lieu_id = l.id and a.modere) as nb_avis,
       l.photo_url
from lieux l
left join organisations o on o.id = l.organisation_id
where l.statut in ('verifie', 'en_attente');
grant select on lieux_publics to anon, authenticated;

drop function if exists rechercher_lieux(double precision, double precision, double precision, text, text, text, int);
create or replace function rechercher_lieux(
  p_lat double precision, p_lng double precision,
  p_rayon_km double precision default null, p_texte text default null,
  p_religion text default null, p_commune text default null, p_limite int default 50
)
returns table (
  id uuid, nom text, organisation_id uuid, organisation text, religion_id text,
  confession text, denomination text, ville text, commune text, quartier text, avenue text,
  statut statut_verif, lat double precision, lng double precision, distance_km double precision,
  note_moyenne double precision, nb_avis int, photo_url text
)
language sql stable security invoker as $$
  select l.id, l.nom, l.organisation_id, o.nom, l.religion_id,
         l.confession, l.denomination, l.ville, l.commune, l.quartier, l.avenue,
         l.statut,
         st_y(l.position::geometry),
         st_x(l.position::geometry),
         st_distance(l.position, st_makepoint(p_lng, p_lat)::geography) / 1000,
         (select round(avg(a.note)::numeric, 1)::float8 from avis a where a.lieu_id = l.id and a.modere),
         (select count(*)::int from avis a where a.lieu_id = l.id and a.modere),
         l.photo_url
  from lieux l
  left join organisations o on o.id = l.organisation_id
  where l.statut in ('verifie', 'en_attente')
    and l.position is not null
    and (p_rayon_km is null or st_dwithin(l.position, st_makepoint(p_lng, p_lat)::geography, p_rayon_km * 1000))
    and (p_religion is null or l.religion_id = p_religion)
    and (p_commune is null or l.commune ilike p_commune)
    and (p_texte is null or concat_ws(' ', l.nom, o.nom, l.confession, l.denomination, l.commune, l.quartier, l.avenue)
                            ilike '%' || p_texte || '%')
  order by 15
  limit p_limite;
$$;
grant execute on function rechercher_lieux to anon, authenticated;
