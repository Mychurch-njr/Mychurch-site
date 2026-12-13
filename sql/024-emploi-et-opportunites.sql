-- MYCHURCH : module 17, emploi et opportunités (annonces modérées, candidatures, CV numérique, alertes)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 023). Peut être relancé sans risque.
-- Lutte contre les escroqueries : toute annonce est vérifiée par l'administration avant publication,
-- le contact passe par la messagerie MYCHURCH, et aucune annonce ne doit demander d'argent au candidat.

create table if not exists opportunites (
  id           uuid primary key default gen_random_uuid(),
  auteur       uuid not null references auth.users(id) on delete cascade,
  lieu_id      uuid references lieux(id) on delete set null,        -- annonce publiée au nom d'une église (facultatif)
  organisation text not null check (char_length(organisation) between 2 and 120),
  type         text not null check (type in ('emploi', 'stage', 'benevolat', 'formation', 'entrepreneuriat', 'bourse', 'appel_projets', 'collaboration')),
  titre        text not null check (char_length(titre) between 5 and 140),
  description  text not null check (char_length(description) between 20 and 5000),
  endroit      text check (endroit is null or char_length(endroit) <= 120),
  remuneration text check (remuneration is null or char_length(remuneration) <= 120),
  lien_externe text,
  date_limite  date,
  statut       text not null default 'en_attente' check (statut in ('en_attente', 'publiee', 'refusee', 'fermee')),
  verifiee     boolean not null default false,
  note_admin   text,
  cree_le      timestamptz not null default now(),
  publie_le    timestamptz
);
create index if not exists opportunites_fil_idx on opportunites (statut, publie_le desc);

create table if not exists candidatures_opportunites (
  opportunite_id uuid not null references opportunites(id) on delete cascade,
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  message        text check (message is null or char_length(message) <= 800),
  statut         text not null default 'envoyee' check (statut in ('envoyee', 'vue', 'retenue', 'refusee')),
  cree_le        timestamptz not null default now(),
  primary key (opportunite_id, utilisateur)
);

create table if not exists cv_numeriques (
  utilisateur  uuid primary key references auth.users(id) on delete cascade,
  titre_pro    text check (titre_pro is null or char_length(titre_pro) <= 120),
  resume       text check (resume is null or char_length(resume) <= 1000),
  experiences  text check (experiences is null or char_length(experiences) <= 3000),
  formation    text check (formation is null or char_length(formation) <= 2000),
  competences  text check (competences is null or char_length(competences) <= 600),
  langues      text check (langues is null or char_length(langues) <= 200),
  maj_le       timestamptz not null default now()
);

create table if not exists alertes_opportunites (
  utilisateur uuid not null references auth.users(id) on delete cascade,
  type        text not null default 'tous',
  mot_cle     text not null default '' check (char_length(mot_cle) <= 60),
  primary key (utilisateur, type, mot_cle)
);

create table if not exists opportunites_signalements (
  opportunite_id uuid not null references opportunites(id) on delete cascade,
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  motif          text check (motif is null or char_length(motif) <= 300),
  cree_le        timestamptz not null default now(),
  primary key (opportunite_id, utilisateur)
);

alter table opportunites enable row level security;
alter table candidatures_opportunites enable row level security;
alter table cv_numeriques enable row level security;
alter table alertes_opportunites enable row level security;
alter table opportunites_signalements enable row level security;

drop policy if exists "opp lecture" on opportunites;
drop policy if exists "opp creation" on opportunites;
drop policy if exists "opp cloture" on opportunites;
drop policy if exists "opp suppression" on opportunites;
drop policy if exists "opp admin" on opportunites;
create policy "opp lecture" on opportunites for select using (statut in ('publiee', 'fermee') or auteur = auth.uid() or est_admin());
create policy "opp creation" on opportunites for insert to authenticated
  with check (auteur = auth.uid() and statut = 'en_attente' and verifiee = false and note_admin is null
              and (lieu_id is null or gere_lieu(lieu_id)));
create policy "opp cloture" on opportunites for update to authenticated
  using (auteur = auth.uid() and statut = 'publiee') with check (auteur = auth.uid() and statut = 'fermee');
create policy "opp suppression" on opportunites for delete to authenticated using (auteur = auth.uid());
create policy "opp admin" on opportunites for all to authenticated using (est_admin()) with check (est_admin());

drop policy if exists "cand opp lecture" on candidatures_opportunites;
drop policy if exists "cand opp envoi" on candidatures_opportunites;
drop policy if exists "cand opp retrait" on candidatures_opportunites;
drop policy if exists "cand opp traitement" on candidatures_opportunites;
create policy "cand opp lecture" on candidatures_opportunites for select to authenticated
  using (utilisateur = auth.uid() or exists (select 1 from opportunites o where o.id = opportunite_id and o.auteur = auth.uid()));
create policy "cand opp envoi" on candidatures_opportunites for insert to authenticated with check (utilisateur = auth.uid() and statut = 'envoyee');
create policy "cand opp retrait" on candidatures_opportunites for delete to authenticated using (utilisateur = auth.uid());
create policy "cand opp traitement" on candidatures_opportunites for update to authenticated
  using (exists (select 1 from opportunites o where o.id = opportunite_id and o.auteur = auth.uid()))
  with check (exists (select 1 from opportunites o where o.id = opportunite_id and o.auteur = auth.uid()));

drop policy if exists "mon cv" on cv_numeriques;
create policy "mon cv" on cv_numeriques for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());
drop policy if exists "mes alertes" on alertes_opportunites;
create policy "mes alertes" on alertes_opportunites for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());
drop policy if exists "signaler opp" on opportunites_signalements;
create policy "signaler opp" on opportunites_signalements for insert to authenticated with check (utilisateur = auth.uid());

create or replace function controler_candidature_opp() returns trigger language plpgsql security definer set search_path = public as $$
declare o opportunites%rowtype;
begin
  select * into o from opportunites where id = new.opportunite_id;
  if not found or o.statut <> 'publiee' then raise exception 'Cette annonce n’accepte plus de candidatures.'; end if;
  if o.date_limite is not null and o.date_limite < current_date then raise exception 'La date limite est dépassée.'; end if;
  if o.auteur = new.utilisateur then raise exception 'Vous ne pouvez pas postuler à votre propre annonce.'; end if;
  if (select count(*) from candidatures_opportunites where utilisateur = new.utilisateur and cree_le > now() - interval '1 day') >= 30 then
    raise exception 'Limite atteinte : 30 candidatures par jour.';
  end if;
  return new;
end $$;
drop trigger if exists controler_candidature_opp on candidatures_opportunites;
create trigger controler_candidature_opp before insert on candidatures_opportunites for each row execute function controler_candidature_opp();

create or replace function limiter_opportunites() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from opportunites where auteur = new.auteur and cree_le > now() - interval '1 day') >= 5 then
    raise exception 'Limite atteinte : 5 annonces par jour.';
  end if;
  return new;
end $$;
drop trigger if exists limiter_opportunites on opportunites;
create trigger limiter_opportunites before insert on opportunites for each row execute function limiter_opportunites();

-- 3 signalements : l'annonce repasse en vérification
create or replace function retirer_opp_signalee() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from opportunites_signalements where opportunite_id = new.opportunite_id) >= 3 then
    update opportunites set statut = 'en_attente', verifiee = false, note_admin = 'Signalée par des utilisateurs : en cours de vérification.' where id = new.opportunite_id and statut = 'publiee';
  end if;
  return new;
end $$;
drop trigger if exists retirer_opp_signalee on opportunites_signalements;
create trigger retirer_opp_signalee after insert on opportunites_signalements for each row execute function retirer_opp_signalee();

create or replace function fil_opportunites(p_type text default null, p_pour_moi boolean default false, p_limite int default 20, p_avant timestamptz default null)
returns table (id uuid, titre text, type text, organisation text, endroit text, remuneration text, date_limite date, verifiee boolean, publie_le timestamptz, fermee boolean, deja_postule boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.titre, o.type, o.organisation, o.endroit, o.remuneration, o.date_limite, o.verifiee, o.publie_le,
         (o.statut = 'fermee' or (o.date_limite is not null and o.date_limite < current_date)),
         exists (select 1 from candidatures_opportunites c where c.opportunite_id = o.id and c.utilisateur = auth.uid())
  from opportunites o
  where o.statut in ('publiee', 'fermee')
    and (p_type is null or o.type = p_type)
    and (p_avant is null or o.publie_le < p_avant)
    and (not p_pour_moi or exists (
          select 1 from alertes_opportunites a
          where a.utilisateur = auth.uid()
            and (a.type = 'tous' or a.type = o.type)
            and (a.mot_cle = '' or o.titre ilike '%' || a.mot_cle || '%' or o.description ilike '%' || a.mot_cle || '%')))
  order by (o.statut = 'publiee') desc, o.publie_le desc
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_opportunites(text, boolean, int, timestamptz) to anon, authenticated;

-- Pour l'annonceur : candidats avec leur CV
create or replace function candidats_opportunite(p_opp uuid)
returns table (utilisateur uuid, nom text, message text, statut text, titre_pro text, resume text, experiences text, formation text, competences text, langues text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select c.utilisateur, coalesce(nullif(trim(concat_ws(' ', p.prenom, p.nom)), ''), 'Candidat'), c.message, c.statut,
         v.titre_pro, v.resume, v.experiences, v.formation, v.competences, v.langues, c.cree_le
  from candidatures_opportunites c
  join opportunites o on o.id = c.opportunite_id and o.auteur = auth.uid()
  left join profils p on p.id = c.utilisateur
  left join cv_numeriques v on v.utilisateur = c.utilisateur
  where c.opportunite_id = p_opp
  order by c.cree_le;
$$;
grant execute on function candidats_opportunite(uuid) to authenticated;
