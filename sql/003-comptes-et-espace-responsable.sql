-- MYCHURCH : comptes, avis, espace responsable, contact (à exécuter après 002)
-- Supabase > SQL Editor > New query > coller > Run

-- 1. Messages de la page Contact
create table if not exists messages_contact (
  id      uuid primary key default gen_random_uuid(),
  nom     text,
  email   text not null,
  sujet   text,
  message text not null,
  cree_le timestamptz default now()
);
alter table messages_contact enable row level security;
drop policy if exists "envoyer un message" on messages_contact;
create policy "envoyer un message" on messages_contact for insert with check (true);

-- 2. Un utilisateur voit aussi ses propres avis, même avant modération
drop policy if exists "voir ses avis" on avis;
create policy "voir ses avis" on avis for select using (auth.uid() = auteur);

-- 3. Un responsable modifie SON lieu et gère SES événements
drop policy if exists "responsable modifie son lieu" on lieux;
create policy "responsable modifie son lieu" on lieux for update
  using (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = lieux.id))
  with check (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = lieux.id));

drop policy if exists "responsable ajoute evenement" on evenements;
drop policy if exists "responsable modifie evenement" on evenements;
drop policy if exists "responsable supprime evenement" on evenements;
create policy "responsable ajoute evenement" on evenements for insert
  with check (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = evenements.lieu_id));
create policy "responsable modifie evenement" on evenements for update
  using (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = evenements.lieu_id));
create policy "responsable supprime evenement" on evenements for delete
  using (exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau = 'responsable' and r.lieu_id = evenements.lieu_id));

-- 4. Protéger le statut : un responsable ne peut pas se « vérifier » lui-même
create or replace function proteger_statut_lieu() returns trigger language plpgsql as $$
begin
  if new.statut is distinct from old.statut and not exists (
       select 1 from roles r where r.utilisateur = auth.uid() and r.niveau in ('central', 'national', 'local')
     ) then
    new.statut := old.statut;
  end if;
  return new;
end $$;
drop trigger if exists proteger_statut_lieu on lieux;
create trigger proteger_statut_lieu before update on lieux for each row execute function proteger_statut_lieu();

-- Pour donner un lieu à un responsable (à faire à la main après vérification) :
-- insert into roles (utilisateur, niveau, lieu_id) values ('<id utilisateur dans Authentication > Users>', 'responsable', '<id du lieu>');
