-- MYCHURCH : modules 11 et 12, formations chrétiennes et Académie (cours, leçons, quiz, progression, certificats)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 021). Peut être relancé sans risque.
-- Cours gratuits pour l'instant. lieu_id vide = cours de l'Académie MYCHURCH (géré par l'administration centrale).

create or replace function gere_cours(p_lieu uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_lieu is null then est_admin() else gere_lieu(p_lieu) end;
$$;
grant execute on function gere_cours(uuid) to authenticated;

create table if not exists cours (
  id          uuid primary key default gen_random_uuid(),
  lieu_id     uuid references lieux(id) on delete cascade,
  titre       text not null check (char_length(titre) between 3 and 120),
  domaine     text not null default 'Autre',
  niveau      text not null default 'debutant' check (niveau in ('debutant', 'intermediaire', 'avance')),
  description text check (description is null or char_length(description) <= 1500),
  seuil       int not null default 70 check (seuil between 1 and 100),
  publie      boolean not null default false,
  cree_le     timestamptz not null default now()
);
create table if not exists lecons (
  id           uuid primary key default gen_random_uuid(),
  cours_id     uuid not null references cours(id) on delete cascade,
  ordre        int not null default 0,
  titre        text not null check (char_length(titre) between 2 and 120),
  contenu      text check (contenu is null or char_length(contenu) <= 8000),
  media_url    text,
  document_url text,
  cree_le      timestamptz not null default now()
);
create index if not exists lecons_cours_idx on lecons (cours_id, ordre);
create table if not exists questions_quiz (
  id       uuid primary key default gen_random_uuid(),
  cours_id uuid not null references cours(id) on delete cascade,
  ordre    int not null default 0,
  question text not null check (char_length(question) between 3 and 400),
  options  jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  bonne    int not null check (bonne >= 0)
);
create index if not exists questions_cours_idx on questions_quiz (cours_id, ordre);
create table if not exists progression_lecons (
  utilisateur uuid not null references auth.users(id) on delete cascade,
  lecon_id    uuid not null references lecons(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (utilisateur, lecon_id)
);
create table if not exists resultats_quiz (
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cours_id    uuid not null references cours(id) on delete cascade,
  meilleur    int not null default 0,
  reussi      boolean not null default false,
  code        text unique,
  tentatives  int not null default 0,
  reussi_le   timestamptz,
  maj_le      timestamptz not null default now(),
  primary key (utilisateur, cours_id)
);

alter table cours enable row level security;
alter table lecons enable row level security;
alter table questions_quiz enable row level security;
alter table progression_lecons enable row level security;
alter table resultats_quiz enable row level security;

drop policy if exists "cours lecture" on cours;
drop policy if exists "cours gestion" on cours;
create policy "cours lecture" on cours for select using (publie or gere_cours(lieu_id));
create policy "cours gestion" on cours for all to authenticated using (gere_cours(lieu_id)) with check (gere_cours(lieu_id));

drop policy if exists "lecons lecture" on lecons;
drop policy if exists "lecons gestion" on lecons;
create policy "lecons lecture" on lecons for select using (exists (select 1 from cours c where c.id = cours_id and (c.publie or gere_cours(c.lieu_id))));
create policy "lecons gestion" on lecons for all to authenticated
  using (exists (select 1 from cours c where c.id = cours_id and gere_cours(c.lieu_id)))
  with check (exists (select 1 from cours c where c.id = cours_id and gere_cours(c.lieu_id)));

-- Les bonnes réponses ne sont lisibles que par les gestionnaires du cours
drop policy if exists "quiz gestion" on questions_quiz;
create policy "quiz gestion" on questions_quiz for all to authenticated
  using (exists (select 1 from cours c where c.id = cours_id and gere_cours(c.lieu_id)))
  with check (exists (select 1 from cours c where c.id = cours_id and gere_cours(c.lieu_id)));

drop policy if exists "progression" on progression_lecons;
create policy "progression" on progression_lecons for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());
drop policy if exists "mes resultats" on resultats_quiz;
create policy "mes resultats" on resultats_quiz for select to authenticated using (utilisateur = auth.uid());

create or replace function catalogue_cours(p_domaine text default null)
returns table (id uuid, lieu_id uuid, organisateur text, titre text, domaine text, niveau text, description text,
               nb_lecons int, nb_faites int, nb_questions int, reussi boolean, code text)
language sql stable security definer set search_path = public as $$
  select c.id, c.lieu_id, coalesce(l.nom, 'Académie MYCHURCH'), c.titre, c.domaine, c.niveau, c.description,
         (select count(*)::int from lecons x where x.cours_id = c.id),
         (select count(*)::int from progression_lecons p join lecons x on x.id = p.lecon_id where x.cours_id = c.id and p.utilisateur = auth.uid()),
         (select count(*)::int from questions_quiz q where q.cours_id = c.id),
         coalesce((select r.reussi from resultats_quiz r where r.cours_id = c.id and r.utilisateur = auth.uid()), false),
         (select r.code from resultats_quiz r where r.cours_id = c.id and r.utilisateur = auth.uid())
  from cours c left join lieux l on l.id = c.lieu_id
  where c.publie and (p_domaine is null or c.domaine = p_domaine)
  order by (c.lieu_id is null) desc, c.cree_le desc
  limit 100;
$$;
grant execute on function catalogue_cours(text) to anon, authenticated;

create or replace function quiz_cours(p_cours uuid)
returns table (id uuid, ordre int, question text, options jsonb)
language sql stable security definer set search_path = public as $$
  select q.id, q.ordre, q.question, q.options
  from questions_quiz q join cours c on c.id = q.cours_id
  where q.cours_id = p_cours and c.publie
  order by q.ordre, q.id;
$$;
grant execute on function quiz_cours(uuid) to authenticated;

create or replace function soumettre_quiz(p_cours uuid, p_reponses jsonb)
returns table (score int, reussi boolean, seuil int, code text)
language plpgsql security definer set search_path = public as $$
declare v_seuil int; v_total int; v_bonnes int := 0; v_score int; v_ok boolean; v_code text; v_lecons int; v_faites int; r record; v_deja resultats_quiz%rowtype;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select c.seuil into v_seuil from cours c where c.id = p_cours and c.publie;
  if v_seuil is null then raise exception 'Cours introuvable'; end if;
  select count(*) into v_lecons from lecons where cours_id = p_cours;
  select count(*) into v_faites from progression_lecons p join lecons x on x.id = p.lecon_id where x.cours_id = p_cours and p.utilisateur = auth.uid();
  if v_faites < v_lecons then raise exception 'Terminez d’abord toutes les leçons.'; end if;
  select count(*) into v_total from questions_quiz where cours_id = p_cours;
  if v_total = 0 then raise exception 'Ce cours n’a pas encore de quiz.'; end if;
  for r in select q.id, q.bonne from questions_quiz q where q.cours_id = p_cours loop
    if (p_reponses ->> r.id::text) is not null and (p_reponses ->> r.id::text)::int = r.bonne then v_bonnes := v_bonnes + 1; end if;
  end loop;
  v_score := round(100.0 * v_bonnes / v_total);
  v_ok := v_score >= v_seuil;
  select * into v_deja from resultats_quiz where utilisateur = auth.uid() and cours_id = p_cours;
  if v_deja.tentatives is not null and v_deja.maj_le > now() - interval '1 minute' and v_deja.tentatives >= 3 and not v_deja.reussi then
    raise exception 'Patientez une minute avant de recommencer.';
  end if;
  if v_ok and (v_deja.code is null) then
    loop
      v_code := 'C-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
      exit when not exists (select 1 from resultats_quiz where code = v_code);
    end loop;
  else
    v_code := v_deja.code;
  end if;
  insert into resultats_quiz (utilisateur, cours_id, meilleur, reussi, code, tentatives, reussi_le)
  values (auth.uid(), p_cours, v_score, v_ok, v_code, 1, case when v_ok then now() end)
  on conflict (utilisateur, cours_id) do update set
    meilleur = greatest(resultats_quiz.meilleur, v_score),
    reussi = resultats_quiz.reussi or v_ok,
    code = coalesce(resultats_quiz.code, v_code),
    tentatives = resultats_quiz.tentatives + 1,
    reussi_le = coalesce(resultats_quiz.reussi_le, case when v_ok then now() end),
    maj_le = now();
  return query select v_score, v_ok, v_seuil, v_code;
end $$;
grant execute on function soumettre_quiz(uuid, jsonb) to authenticated;

-- Vérification publique d'un certificat
create or replace function verifier_certificat(p_code text)
returns table (titulaire text, titre text, domaine text, organisateur text, organisateur_verifie boolean, score int, delivre_le timestamptz)
language sql stable security definer set search_path = public as $$
  select case when pr.visibilite->>'nom' = 'public' and trim(concat_ws(' ', pr.prenom, pr.nom)) <> ''
                then trim(concat_ws(' ', pr.prenom, pr.nom))
              when coalesce(pr.prenom, pr.nom) is not null then concat_ws(' ', left(pr.prenom, 1) || '.', left(pr.nom, 1) || '.')
              else 'Titulaire' end,
         c.titre, c.domaine, coalesce(l.nom, 'Académie MYCHURCH'), coalesce(l.statut = 'verifie', c.lieu_id is null), r.meilleur, r.reussi_le
  from resultats_quiz r
  join cours c on c.id = r.cours_id
  left join lieux l on l.id = c.lieu_id
  left join profils pr on pr.id = r.utilisateur
  where r.code = upper(trim(p_code)) and r.reussi;
$$;
grant execute on function verifier_certificat(text) to anon, authenticated;

-- Pour le titulaire : son nom complet sur son propre certificat
create or replace function mon_nom_certificat(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Titulaire')
  from resultats_quiz r left join profils pr on pr.id = r.utilisateur
  where r.code = upper(trim(p_code)) and r.utilisateur = auth.uid();
$$;
grant execute on function mon_nom_certificat(text) to authenticated;
