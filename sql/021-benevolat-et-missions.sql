-- MYCHURCH : module 21, bénévolat et missions (offres, candidatures, profil de compétences, attestations)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 020). Peut être relancé sans risque.

create table if not exists missions (
  id          uuid primary key default gen_random_uuid(),
  lieu_id     uuid not null references lieux(id) on delete cascade,
  titre       text not null check (char_length(titre) between 3 and 120),
  categorie   text not null default 'autre' check (categorie in ('evangelisation', 'humanitaire', 'visites', 'orphelins', 'enseignement', 'communautaire', 'internationale', 'autre')),
  description text check (description is null or char_length(description) <= 2000),
  competences text check (competences is null or char_length(competences) <= 300),   -- compétences recherchées
  endroit     text check (endroit is null or char_length(endroit) <= 120),            -- ville / pays
  debut       date,
  fin         date,
  places      int check (places is null or places between 1 and 10000),
  statut      text not null default 'ouverte' check (statut in ('ouverte', 'terminee', 'annulee')),
  cree_le     timestamptz not null default now()
);
create index if not exists missions_lieu_idx on missions (lieu_id, cree_le desc);

create table if not exists candidatures (
  mission_id  uuid not null references missions(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  message     text check (message is null or char_length(message) <= 500),
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'acceptee', 'refusee', 'terminee')),
  heures      int check (heures is null or heures between 0 and 10000),
  cree_le     timestamptz not null default now(),
  primary key (mission_id, utilisateur)
);

create table if not exists competences_benevole (
  utilisateur    uuid primary key references auth.users(id) on delete cascade,
  competences    text check (competences is null or char_length(competences) <= 500),
  disponibilites text check (disponibilites is null or char_length(disponibilites) <= 300),
  maj_le         timestamptz not null default now()
);

alter table missions enable row level security;
alter table candidatures enable row level security;
alter table competences_benevole enable row level security;

drop policy if exists "missions publiques" on missions;
drop policy if exists "gestion missions" on missions;
create policy "missions publiques" on missions for select using (statut <> 'annulee' or gere_lieu(lieu_id));
create policy "gestion missions" on missions for all to authenticated using (gere_lieu(lieu_id)) with check (gere_lieu(lieu_id));

drop policy if exists "voir candidature" on candidatures;
drop policy if exists "postuler" on candidatures;
drop policy if exists "retirer candidature" on candidatures;
drop policy if exists "traiter candidature" on candidatures;
create policy "voir candidature" on candidatures for select to authenticated
  using (utilisateur = auth.uid() or exists (select 1 from missions m where m.id = mission_id and gere_lieu(m.lieu_id)));
create policy "postuler" on candidatures for insert to authenticated
  with check (utilisateur = auth.uid() and statut = 'en_attente' and heures is null);
create policy "retirer candidature" on candidatures for delete to authenticated using (utilisateur = auth.uid());
create policy "traiter candidature" on candidatures for update to authenticated
  using (exists (select 1 from missions m where m.id = mission_id and gere_lieu(m.lieu_id)))
  with check (exists (select 1 from missions m where m.id = mission_id and gere_lieu(m.lieu_id)));

drop policy if exists "mes competences" on competences_benevole;
create policy "mes competences" on competences_benevole for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());

-- Contrôle des candidatures : mission ouverte, places disponibles, limite quotidienne
create or replace function controler_candidature() returns trigger language plpgsql security definer set search_path = public as $$
declare m missions%rowtype;
begin
  select * into m from missions where id = new.mission_id;
  if not found or m.statut <> 'ouverte' then raise exception 'Cette mission n’accepte plus de candidatures.'; end if;
  if m.fin is not null and m.fin < current_date then raise exception 'Cette mission est terminée.'; end if;
  if m.places is not null and (select count(*) from candidatures where mission_id = m.id and statut in ('acceptee', 'terminee')) >= m.places then
    raise exception 'Toutes les places sont prises.';
  end if;
  if (select count(*) from candidatures where utilisateur = new.utilisateur and cree_le > now() - interval '1 day') >= 20 then
    raise exception 'Limite atteinte : 20 candidatures par jour.';
  end if;
  return new;
end $$;
drop trigger if exists controler_candidature on candidatures;
create trigger controler_candidature before insert on candidatures for each row execute function controler_candidature();

-- Liste publique des missions avec ma candidature
create or replace function missions_ouvertes(p_categorie text default null, p_limite int default 40)
returns table (id uuid, lieu_id uuid, lieu_nom text, lieu_verifie boolean, titre text, categorie text, description text, competences text,
               endroit text, debut date, fin date, places int, pris int, ma_candidature text)
language sql stable security definer set search_path = public as $$
  select m.id, m.lieu_id, l.nom, l.statut = 'verifie', m.titre, m.categorie, m.description, m.competences, m.endroit, m.debut, m.fin, m.places,
         (select count(*)::int from candidatures c where c.mission_id = m.id and c.statut in ('acceptee', 'terminee')),
         (select c.statut from candidatures c where c.mission_id = m.id and c.utilisateur = auth.uid())
  from missions m join lieux l on l.id = m.lieu_id
  where m.statut = 'ouverte' and (m.fin is null or m.fin >= current_date)
    and (p_categorie is null or m.categorie = p_categorie)
  order by m.debut nulls last, m.cree_le desc
  limit least(greatest(p_limite, 1), 100);
$$;
grant execute on function missions_ouvertes(text, int) to anon, authenticated;

-- Pour le responsable : les candidats d'une mission (avec leur profil de compétences)
create or replace function candidatures_mission(p_mission uuid)
returns table (utilisateur uuid, nom text, message text, statut text, heures int, competences text, disponibilites text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select c.utilisateur, coalesce(nullif(trim(concat_ws(' ', p.prenom, p.nom)), ''), 'Un fidèle'), c.message, c.statut, c.heures,
         b.competences, b.disponibilites, c.cree_le
  from candidatures c
  join missions m on m.id = c.mission_id and gere_lieu(m.lieu_id)
  left join profils p on p.id = c.utilisateur
  left join competences_benevole b on b.utilisateur = c.utilisateur
  where c.mission_id = p_mission
  order by c.cree_le;
$$;
grant execute on function candidatures_mission(uuid) to authenticated;

-- Pour la personne : ses candidatures et missions
create or replace function mes_missions()
returns table (mission_id uuid, titre text, lieu_nom text, statut text, heures int, debut date, fin date, mission_statut text)
language sql stable security definer set search_path = public as $$
  select m.id, m.titre, l.nom, c.statut, c.heures, m.debut, m.fin, m.statut
  from candidatures c join missions m on m.id = c.mission_id join lieux l on l.id = m.lieu_id
  where c.utilisateur = auth.uid()
  order by c.cree_le desc;
$$;
grant execute on function mes_missions() to authenticated;

-- Attestation de participation : pour le bénévole concerné ou le responsable de l'église
create or replace function attestation(p_mission uuid, p_utilisateur uuid)
returns table (titulaire text, titre text, lieu_nom text, lieu_verifie boolean, categorie text, endroit text, debut date, fin date, heures int, delivree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(concat_ws(' ', p.prenom, p.nom)), ''), 'Bénévole'), m.titre, l.nom, l.statut = 'verifie',
         m.categorie, m.endroit, m.debut, m.fin, c.heures, now()
  from candidatures c
  join missions m on m.id = c.mission_id
  join lieux l on l.id = m.lieu_id
  left join profils p on p.id = c.utilisateur
  where c.mission_id = p_mission and c.utilisateur = p_utilisateur and c.statut = 'terminee'
    and (c.utilisateur = auth.uid() or gere_lieu(m.lieu_id));
$$;
grant execute on function attestation(uuid, uuid) to authenticated;
