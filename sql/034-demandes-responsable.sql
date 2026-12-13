-- MYCHURCH : demande d'accès « responsable d'église » (choisie à l'inscription ou depuis le compte)
-- À exécuter une fois dans Supabase > SQL Editor (après 033).
-- L'accès à l'espace responsable n'est donné qu'après validation par l'administrateur.

create table if not exists demandes_responsable (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  lieu_id     uuid not null references lieux(id) on delete cascade,
  fonction    text not null check (char_length(fonction) between 2 and 80),
  telephone   text check (char_length(telephone) <= 40),
  justification text check (char_length(justification) <= 600),
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'approuvee', 'refusee')),
  note_admin  text,
  cree_le     timestamptz not null default now(),
  decide_le   timestamptz
);
create unique index if not exists demandes_resp_unique on demandes_responsable (utilisateur, lieu_id) where statut = 'en_attente';
alter table demandes_responsable enable row level security;

drop policy if exists "demandes resp lecture" on demandes_responsable;
drop policy if exists "demandes resp ajout" on demandes_responsable;
create policy "demandes resp lecture" on demandes_responsable for select to authenticated using (utilisateur = auth.uid() or est_admin());
create policy "demandes resp ajout" on demandes_responsable for insert to authenticated with check (utilisateur = auth.uid() and statut = 'en_attente');

create or replace function demande_resp_controle() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.statut := 'en_attente'; new.note_admin := null; new.decide_le := null;
  if exists (select 1 from roles where utilisateur = new.utilisateur and niveau = 'responsable' and lieu_id = new.lieu_id) then
    raise exception 'Vous êtes déjà responsable de cette église.';
  end if;
  if (select count(*) from demandes_responsable where utilisateur = new.utilisateur and statut = 'en_attente') >= 3 then
    raise exception 'Vous avez déjà 3 demandes en attente.';
  end if;
  return new;
end $$;
drop trigger if exists demande_resp_ctrl on demandes_responsable;
create trigger demande_resp_ctrl before insert on demandes_responsable for each row execute function demande_resp_controle();

-- Liste pour l'administrateur
create or replace function demandes_responsable_admin()
returns table (id uuid, utilisateur uuid, nom text, email text, lieu_id uuid, lieu_nom text, ville text, fonction text, telephone text, justification text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.utilisateur, nom_public(d.utilisateur), u.email::text, d.lieu_id, l.nom, l.ville, d.fonction, d.telephone, d.justification, d.cree_le
  from demandes_responsable d join lieux l on l.id = d.lieu_id join auth.users u on u.id = d.utilisateur
  where d.statut = 'en_attente' and est_admin() order by d.cree_le;
$$;
grant execute on function demandes_responsable_admin() to authenticated;

-- Décision : l'approbation donne le rôle « responsable » de cette église
create or replace function decider_demande_responsable(p_id uuid, p_ok boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare d demandes_responsable;
begin
  if not est_admin() then raise exception 'Action non autorisée'; end if;
  select * into d from demandes_responsable where id = p_id and statut = 'en_attente';
  if not found then raise exception 'Demande introuvable ou déjà traitée.'; end if;
  if not p_ok and coalesce(trim(p_note), '') = '' then raise exception 'Indiquez la raison du refus.'; end if;
  update demandes_responsable set statut = case when p_ok then 'approuvee' else 'refusee' end, note_admin = nullif(trim(p_note), ''), decide_le = now() where id = p_id;
  if p_ok and not exists (select 1 from roles where utilisateur = d.utilisateur and niveau = 'responsable' and lieu_id = d.lieu_id) then
    insert into roles (utilisateur, niveau, lieu_id) values (d.utilisateur, 'responsable', d.lieu_id);
  end if;
end $$;
grant execute on function decider_demande_responsable(uuid, boolean, text) to authenticated;
