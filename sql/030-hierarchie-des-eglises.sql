-- MYCHURCH module 27 : réseaux et hiérarchie des églises (siège, diocèses, paroisses, annexes, cellules)
-- À exécuter une fois dans Supabase > SQL Editor (après 029).
-- Respect de la vie privée : un réseau ne voit les chiffres d'une église que si le responsable de cette église a accepté le rattachement. Chiffres agrégés uniquement (jamais de noms, ni de finances).

create table if not exists reseaux (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null check (char_length(nom) between 2 and 100),
  description text check (char_length(description) <= 500),
  createur    uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now()
);
create table if not exists reseau_noeuds (
  id          uuid primary key default gen_random_uuid(),
  reseau      uuid not null references reseaux(id) on delete cascade,
  parent      uuid references reseau_noeuds(id) on delete cascade,
  niveau      text not null default 'paroisse' check (niveau in ('siege', 'diocese', 'paroisse', 'annexe', 'cellule', 'autre')),
  nom         text not null check (char_length(nom) between 2 and 100),
  responsable text check (char_length(responsable) <= 100),
  lieu_id     uuid references lieux(id) on delete set null,
  lieu_statut text not null default 'aucun' check (lieu_statut in ('aucun', 'demande', 'accepte', 'refuse')),
  cree_le     timestamptz not null default now()
);
create index if not exists noeuds_reseau_idx on reseau_noeuds (reseau);
alter table reseaux enable row level security;
alter table reseau_noeuds enable row level security;

create or replace function est_createur_reseau(p_reseau uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from reseaux where id = p_reseau and createur = auth.uid()) or est_admin();
$$;
grant execute on function est_createur_reseau(uuid) to authenticated;

drop policy if exists "reseaux lecture" on reseaux;
drop policy if exists "reseaux ajout" on reseaux;
drop policy if exists "reseaux gestion" on reseaux;
create policy "reseaux lecture" on reseaux for select to authenticated
  using (createur = auth.uid() or est_admin() or exists (select 1 from reseau_noeuds n where n.reseau = id and n.lieu_id is not null and gere_lieu(n.lieu_id)));
create policy "reseaux ajout" on reseaux for insert to authenticated
  with check (createur = auth.uid() and exists (select 1 from roles r where r.utilisateur = auth.uid() and r.niveau in ('responsable', 'central')));
create policy "reseaux gestion" on reseaux for update to authenticated using (createur = auth.uid()) with check (createur = auth.uid());
drop policy if exists "reseaux suppression" on reseaux;
create policy "reseaux suppression" on reseaux for delete to authenticated using (createur = auth.uid());

drop policy if exists "noeuds lecture" on reseau_noeuds;
drop policy if exists "noeuds gestion" on reseau_noeuds;
create policy "noeuds lecture" on reseau_noeuds for select to authenticated
  using (est_createur_reseau(reseau) or (lieu_id is not null and gere_lieu(lieu_id)));
create policy "noeuds gestion" on reseau_noeuds for all to authenticated
  using (est_createur_reseau(reseau)) with check (est_createur_reseau(reseau));

-- Un lien vers une église est toujours « demandé » : seul son responsable peut l'accepter
create or replace function noeud_avant() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.lieu_id is null then new.lieu_statut := 'aucun';
  elsif tg_op = 'INSERT' or new.lieu_id is distinct from old.lieu_id then new.lieu_statut := 'demande'; end if;
  if tg_op = 'UPDATE' and new.lieu_id is not distinct from old.lieu_id then new.lieu_statut := old.lieu_statut; end if;
  if new.parent is not null and not exists (select 1 from reseau_noeuds p where p.id = new.parent and p.reseau = new.reseau) then
    raise exception 'Le niveau parent doit appartenir au même réseau.';
  end if;
  if tg_op = 'INSERT' and (select count(*) from reseau_noeuds where reseau = new.reseau) >= 500 then raise exception 'Limite de 500 niveaux atteinte.'; end if;
  return new;
end $$;
drop trigger if exists noeud_avant_t on reseau_noeuds;
create trigger noeud_avant_t before insert or update on reseau_noeuds for each row execute function noeud_avant();

-- Demandes de rattachement reçues par une église
create or replace function demandes_rattachement(p_lieu uuid)
returns table (noeud uuid, reseau_nom text, niveau text, nom_noeud text, statut text)
language sql stable security definer set search_path = public as $$
  select n.id, r.nom, n.niveau, n.nom, n.lieu_statut
  from reseau_noeuds n join reseaux r on r.id = n.reseau
  where n.lieu_id = p_lieu and gere_lieu(p_lieu) and n.lieu_statut in ('demande', 'accepte');
$$;
grant execute on function demandes_rattachement(uuid) to authenticated;

create or replace function repondre_rattachement(p_noeud uuid, p_accepte boolean)
returns void language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  select lieu_id into l from reseau_noeuds where id = p_noeud;
  if l is null or not gere_lieu(l) then raise exception 'Action non autorisée'; end if;
  update reseau_noeuds set lieu_statut = case when p_accepte then 'accepte' else 'refuse' end where id = p_noeud;
end $$;
grant execute on function repondre_rattachement(uuid, boolean) to authenticated;

-- Rapport consolidé : chiffres agrégés des églises ayant accepté
create or replace function rapport_reseau(p_reseau uuid)
returns table (noeud uuid, membres_actifs int, abonnes int, evenements_12m int, presence_moyenne numeric)
language sql stable security definer set search_path = public as $$
  select n.id,
    (select count(*)::int from registre_membres m where m.lieu_id = n.lieu_id and m.statut = 'actif'),
    (select count(*)::int from abonnements a where a.lieu_id = n.lieu_id),
    (select count(*)::int from evenements e where e.lieu_id = n.lieu_id and e.debut > now() - interval '12 months'),
    (select round(avg(coalesce((select count(*) from presences p where p.seance_id = s.id), 0) + coalesce(s.visiteurs, 0)), 1)
       from seances_presence s where s.lieu_id = n.lieu_id and s.jour > current_date - 90)
  from reseau_noeuds n
  where n.reseau = p_reseau and est_createur_reseau(p_reseau) and n.lieu_id is not null and n.lieu_statut = 'accepte';
$$;
grant execute on function rapport_reseau(uuid) to authenticated;

-- Appartenance affichée sur la fiche publique de l'église (uniquement si acceptée)
create or replace function reseau_du_lieu(p_lieu uuid)
returns table (reseau_nom text, niveau text, parent_nom text)
language sql stable security definer set search_path = public as $$
  select r.nom, n.niveau, (select p.nom from reseau_noeuds p where p.id = n.parent)
  from reseau_noeuds n join reseaux r on r.id = n.reseau
  where n.lieu_id = p_lieu and n.lieu_statut = 'accepte' limit 1;
$$;
grant execute on function reseau_du_lieu(uuid) to anon, authenticated;
