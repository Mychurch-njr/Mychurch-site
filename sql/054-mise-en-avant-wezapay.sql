-- MYCHURCH Kongo : « Mise en avant » d'une église, payée par Mobile Money via WezaPay
-- Module isolé : pour le retirer, voir le bloc « RETRAIT » en bas de ce fichier.
-- À exécuter une fois dans Supabase > SQL Editor (après 053).

alter table lieux add column if not exists en_avant_jusqu timestamptz;

-- Offres (modifiables ici ou dans Table Editor). La devise doit être celle de votre compte WezaPay (USD ou CDF).
create table if not exists offres_mise_en_avant (
  id      text primary key,
  nom     text not null,
  jours   int  not null check (jours between 1 and 365),
  montant numeric not null check (montant > 0),
  devise  text not null default 'USD' check (devise in ('USD', 'CDF')),
  actif   boolean not null default true,
  ordre   int not null default 0
);
alter table offres_mise_en_avant enable row level security;
drop policy if exists "offres visibles" on offres_mise_en_avant;
drop policy if exists "offres admin" on offres_mise_en_avant;
create policy "offres visibles" on offres_mise_en_avant for select using (actif or est_admin());
create policy "offres admin" on offres_mise_en_avant for all to authenticated using (est_admin()) with check (est_admin());
insert into offres_mise_en_avant (id, nom, jours, montant, devise, ordre) values
  ('semaine', '1 semaine', 7, 1.5, 'USD', 1),
  ('mois', '1 mois', 30, 5, 'USD', 2),
  ('trimestre', '3 mois', 90, 10, 'USD', 3)
on conflict (id) do nothing;

create table if not exists commandes_mise_en_avant (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique,
  lieu_id     uuid not null references lieux(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  offre       text not null,
  jours       int not null,
  montant     numeric not null,
  devise      text not null,
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'payee')),
  paiement    text,
  cree_le     timestamptz not null default now(),
  payee_le    timestamptz
);
create index if not exists commandes_ma_lieu on commandes_mise_en_avant (lieu_id, cree_le desc);
alter table commandes_mise_en_avant enable row level security;
drop policy if exists "commandes visibles" on commandes_mise_en_avant;
create policy "commandes visibles" on commandes_mise_en_avant for select to authenticated using (utilisateur = auth.uid() or est_admin());

-- Secret partagé avec la fonction Cloudflare (jamais lisible depuis le site : aucune politique)
create table if not exists config_paiement (id int primary key default 1 check (id = 1), secret text not null);
alter table config_paiement enable row level security;
insert into config_paiement (id, secret) values (1, '__PAIEMENT_SECRET__') on conflict (id) do nothing;

-- Création d'une commande par un responsable de l'église (ou l'administrateur)
create or replace function creer_commande_mise_en_avant(p_lieu uuid, p_offre text)
returns table (reference text, montant numeric, devise text, description text)
language plpgsql security definer set search_path = public as $$
declare o offres_mise_en_avant; ref text; nom_lieu text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if not gere_lieu(p_lieu) then raise exception 'Vous ne gérez pas cette église'; end if;
  select * into o from offres_mise_en_avant where id = p_offre and actif;
  if not found then raise exception 'Offre introuvable'; end if;
  if (select count(*) from commandes_mise_en_avant where utilisateur = auth.uid() and statut = 'en_attente' and cree_le > now() - interval '1 day') >= 10 then
    raise exception 'Trop de commandes en attente. Réessayez demain.';
  end if;
  select nom into nom_lieu from lieux where id = p_lieu;
  ref := 'MA-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  insert into commandes_mise_en_avant (reference, lieu_id, utilisateur, offre, jours, montant, devise)
  values (ref, p_lieu, auth.uid(), o.id, o.jours, o.montant, o.devise);
  return query select ref, o.montant, o.devise, left('Mise en avant ' || o.nom || ' : ' || coalesce(nom_lieu, 'église'), 160);
end $$;
revoke all on function creer_commande_mise_en_avant(uuid, text) from public, anon;
grant execute on function creer_commande_mise_en_avant(uuid, text) to authenticated;

-- Confirmation après paiement (appelée par la fonction Cloudflare, qui a déjà vérifié le paiement auprès de WezaPay)
create or replace function confirmer_mise_en_avant(p_reference text, p_secret text, p_montant numeric, p_devise text, p_paiement text)
returns text language plpgsql security definer set search_path = public as $$
declare c commandes_mise_en_avant;
begin
  if p_secret is null or p_secret <> (select secret from config_paiement where id = 1) then raise exception 'Refusé'; end if;
  select * into c from commandes_mise_en_avant where reference = p_reference for update;
  if not found then raise exception 'Commande inconnue'; end if;
  if c.statut = 'payee' then return 'deja'; end if;
  if c.montant <> p_montant or upper(c.devise) <> upper(p_devise) then raise exception 'Montant ou devise différent de la commande'; end if;
  update commandes_mise_en_avant set statut = 'payee', paiement = p_paiement, payee_le = now() where id = c.id;
  update lieux set en_avant_jusqu = greatest(coalesce(en_avant_jusqu, now()), now()) + (c.jours || ' days')::interval where id = c.lieu_id;
  return 'ok';
end $$;
revoke all on function confirmer_mise_en_avant(text, text, numeric, text, text) from public;
grant execute on function confirmer_mise_en_avant(text, text, numeric, text, text) to anon, authenticated;

-- Églises actuellement mises en avant (accueil) et état d'une église (page de l'église)
create or replace function eglises_en_avant(p_limite int default 6)
returns table (id uuid, nom text, ville text, commune text, denomination text)
language sql stable security definer set search_path = public as $$
  select l.id, l.nom, l.ville, l.commune, l.denomination from lieux l
  where l.en_avant_jusqu > now() order by random() limit least(coalesce(p_limite, 6), 20);
$$;
grant execute on function eglises_en_avant(int) to anon, authenticated;
create or replace function lieu_en_avant(p_lieu uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when en_avant_jusqu > now() then en_avant_jusqu end from lieux where id = p_lieu;
$$;
grant execute on function lieu_en_avant(uuid) to anon, authenticated;

-- RETRAIT (si WezaPay ne convient pas) : exécuter ces lignes
-- drop function if exists creer_commande_mise_en_avant(uuid, text); drop function if exists confirmer_mise_en_avant(text, text, numeric, text, text);
-- drop function if exists eglises_en_avant(int); drop function if exists lieu_en_avant(uuid);
-- drop table if exists commandes_mise_en_avant; drop table if exists offres_mise_en_avant; drop table if exists config_paiement;
-- alter table lieux drop column if exists en_avant_jusqu;
