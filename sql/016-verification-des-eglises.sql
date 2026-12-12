-- MYCHURCH : module 24, vérification des églises (badge « Église vérifiée »)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 015). Peut être relancé sans risque.

create table if not exists demandes_verification (
  id          uuid primary key default gen_random_uuid(),
  lieu_id     uuid not null references lieux(id) on delete cascade,
  demandeur   uuid not null references auth.users(id) on delete cascade,
  representant text not null check (char_length(representant) between 2 and 120),
  fonction    text not null check (char_length(fonction) between 2 and 120),
  telephone   text not null check (char_length(telephone) between 5 and 40),
  email       text,
  autorite    text check (autorite is null or char_length(autorite) <= 500),   -- reconnaissance par une autorité religieuse
  details     text check (details is null or char_length(details) <= 1500),    -- identité de l'organisation, dénomination, personnalité juridique
  documents   jsonb not null default '[]'::jsonb,                              -- [{nom, chemin}]
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'a_completer', 'approuvee', 'refusee')),
  note_admin  text,
  cree_le     timestamptz not null default now(),
  traite_le   timestamptz
);
create unique index if not exists une_demande_ouverte_par_lieu on demandes_verification (lieu_id) where statut in ('en_attente', 'a_completer');

alter table demandes_verification enable row level security;
drop policy if exists "voir demande" on demandes_verification;
drop policy if exists "deposer demande" on demandes_verification;
drop policy if exists "completer demande" on demandes_verification;
create policy "voir demande" on demandes_verification for select to authenticated using (gere_lieu(lieu_id) or est_admin());
create policy "deposer demande" on demandes_verification for insert to authenticated
  with check (gere_lieu(lieu_id) and demandeur = auth.uid() and statut = 'en_attente' and note_admin is null);
create policy "completer demande" on demandes_verification for update to authenticated
  using (gere_lieu(lieu_id) and statut in ('en_attente', 'a_completer'))
  with check (gere_lieu(lieu_id) and statut = 'en_attente' and note_admin is not distinct from (select d.note_admin from demandes_verification d where d.id = demandes_verification.id));

-- Décision de l'administration
create or replace function decider_verification(p_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_lieu uuid;
begin
  if not est_admin() then raise exception 'Action non autorisée'; end if;
  select lieu_id into v_lieu from demandes_verification where id = p_id;
  if v_lieu is null then raise exception 'Demande introuvable'; end if;
  if p_decision = 'approuver' then
    update demandes_verification set statut = 'approuvee', note_admin = p_note, traite_le = now() where id = p_id;
    update lieux set statut = 'verifie' where id = v_lieu;
  elsif p_decision = 'refuser' then
    update demandes_verification set statut = 'refusee', note_admin = p_note, traite_le = now() where id = p_id;
  elsif p_decision = 'completer' then
    update demandes_verification set statut = 'a_completer', note_admin = p_note, traite_le = now() where id = p_id;
  elsif p_decision = 'retirer' then   -- retirer le badge d'une église déjà vérifiée
    update lieux set statut = 'en_attente' where id = v_lieu;
    update demandes_verification set statut = 'refusee', note_admin = coalesce(p_note, note_admin), traite_le = now() where id = p_id;
  else raise exception 'Décision inconnue';
  end if;
end $$;
grant execute on function decider_verification(uuid, text, text) to authenticated;

-- Dossiers privés (jamais publics)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-eglises', 'verification-eglises', false, 8388608,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "verif lecture" on storage.objects;
drop policy if exists "verif ajout" on storage.objects;
drop policy if exists "verif suppression" on storage.objects;
create policy "verif lecture" on storage.objects for select to authenticated
  using (bucket_id = 'verification-eglises' and (est_admin() or gere_lieu(((storage.foldername(name))[1])::uuid)));
create policy "verif ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification-eglises' and gere_lieu(((storage.foldername(name))[1])::uuid));
create policy "verif suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'verification-eglises' and gere_lieu(((storage.foldername(name))[1])::uuid));
