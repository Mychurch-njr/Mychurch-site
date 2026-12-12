-- MYCHURCH : module 22, espace de prière (sujets, prières anonymes, « j'ai prié », exaucée + témoignage)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 014). Peut être relancé sans risque.

create table if not exists prieres (
  id         uuid primary key default gen_random_uuid(),
  auteur     uuid not null references auth.users(id) on delete cascade,
  lieu_id    uuid references lieux(id) on delete set null,      -- prière liée à une église (facultatif)
  categorie  text not null default 'demande' check (categorie in ('demande', 'intercession', 'action_de_grace')),
  texte      text not null check (char_length(texte) between 1 and 1000),
  anonyme    boolean not null default false,
  exaucee    boolean not null default false,
  temoignage text check (temoignage is null or char_length(temoignage) <= 1000),
  retire     boolean not null default false,
  cree_le    timestamptz not null default now()
);
create index if not exists prieres_cree_idx on prieres (cree_le desc);
create index if not exists prieres_lieu_idx on prieres (lieu_id, cree_le desc);

create table if not exists prieres_soutiens (
  priere_id   uuid not null references prieres(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (priere_id, utilisateur)
);

create table if not exists prieres_signalements (
  priere_id   uuid not null references prieres(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (priere_id, utilisateur)
);

alter table prieres enable row level security;
alter table prieres_soutiens enable row level security;
alter table prieres_signalements enable row level security;

drop policy if exists "voir mes prieres" on prieres;
drop policy if exists "ecrire une priere" on prieres;
drop policy if exists "modifier ma priere" on prieres;
drop policy if exists "supprimer ma priere" on prieres;
create policy "voir mes prieres" on prieres for select to authenticated using (auteur = auth.uid());
create policy "ecrire une priere" on prieres for insert to authenticated with check (auteur = auth.uid() and retire = false and exaucee = false);
create policy "modifier ma priere" on prieres for update to authenticated using (auteur = auth.uid()) with check (auteur = auth.uid() and retire = false);
create policy "supprimer ma priere" on prieres for delete to authenticated using (auteur = auth.uid());

drop policy if exists "voir mes soutiens" on prieres_soutiens;
drop policy if exists "soutenir" on prieres_soutiens;
drop policy if exists "retirer mon soutien" on prieres_soutiens;
create policy "voir mes soutiens" on prieres_soutiens for select to authenticated using (utilisateur = auth.uid());
create policy "soutenir" on prieres_soutiens for insert to authenticated with check (utilisateur = auth.uid());
create policy "retirer mon soutien" on prieres_soutiens for delete to authenticated using (utilisateur = auth.uid());

drop policy if exists "signaler une priere" on prieres_signalements;
create policy "signaler une priere" on prieres_signalements for insert to authenticated with check (utilisateur = auth.uid());

-- Limite anti-spam : 10 sujets par jour
create or replace function limiter_prieres() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from prieres where auteur = new.auteur and cree_le > now() - interval '1 day') >= 10 then
    raise exception 'Limite atteinte : 10 sujets de prière par jour.';
  end if;
  return new;
end $$;
drop trigger if exists limiter_prieres on prieres;
create trigger limiter_prieres before insert on prieres for each row execute function limiter_prieres();

-- 3 signalements = masquage automatique
create or replace function masquer_priere_signalee() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from prieres_signalements where priere_id = new.priere_id) >= 3 then
    update prieres set retire = true where id = new.priere_id;
  end if;
  return new;
end $$;
drop trigger if exists masquer_priere_signalee on prieres_signalements;
create trigger masquer_priere_signalee after insert on prieres_signalements for each row execute function masquer_priere_signalee();

-- Lecture publique : l'auteur n'apparaît jamais si la prière est anonyme
create or replace function fil_prieres(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_mes boolean default false, p_exaucees boolean default false
)
returns table (
  id uuid, categorie text, texte text, anonyme boolean, exaucee boolean, temoignage text, cree_le timestamptz,
  auteur_nom text, lieu_id uuid, lieu_nom text, nb_soutiens int, soutenu boolean, a_moi boolean
)
language sql stable security definer set search_path = public as $$
  select p.id, p.categorie, p.texte, p.anonyme, p.exaucee, p.temoignage, p.cree_le,
         case when p.anonyme then 'Anonyme'
              else coalesce(nullif(trim(concat_ws(' ',
                     case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
                     case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle') end,
         p.lieu_id, l.nom,
         (select count(*)::int from prieres_soutiens s where s.priere_id = p.id),
         exists (select 1 from prieres_soutiens s where s.priere_id = p.id and s.utilisateur = auth.uid()),
         p.auteur = auth.uid()
  from prieres p
  left join lieux l on l.id = p.lieu_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p_avant is null or p.cree_le < p_avant)
    and (p_lieu is null or p.lieu_id = p_lieu)
    and (not p_mes or p.auteur = auth.uid())
    and (not p_exaucees or p.exaucee)
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = p.auteur)
  order by p.cree_le desc
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_prieres(int, timestamptz, uuid, boolean, boolean) to anon, authenticated;
