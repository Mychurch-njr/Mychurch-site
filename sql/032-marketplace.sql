-- MYCHURCH module 18 : marketplace chrétienne (vitrines, catalogue, demandes d'achat, avis)
-- À exécuter une fois dans Supabase > SQL Editor (après 031).
-- Pas de paiement ni de livraison par la plateforme : le vendeur et l'acheteur s'entendent entre eux (messagerie). MYCHURCH ne garantit pas les transactions.

create table if not exists boutiques (
  id          uuid primary key default gen_random_uuid(),
  proprietaire uuid not null unique references auth.users(id) on delete cascade,
  nom         text not null check (char_length(nom) between 2 and 80),
  description text check (char_length(description) <= 600),
  ville       text check (char_length(ville) <= 80),
  logo_url    text,
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'active', 'suspendue', 'refusee')),
  note_admin  text,
  cree_le     timestamptz not null default now()
);
create table if not exists produits (
  id          uuid primary key default gen_random_uuid(),
  boutique    uuid not null references boutiques(id) on delete cascade,
  titre       text not null check (char_length(titre) between 3 and 100),
  description text check (char_length(description) <= 1500),
  categorie   text not null check (categorie in ('bibles', 'livres', 'vetements', 'musique', 'equipement', 'religieux', 'artisanat', 'formations', 'services', 'autre')),
  etat        text not null default 'neuf' check (etat in ('neuf', 'occasion', 'service')),
  prix        numeric(12,2) check (prix is null or prix >= 0),
  devise      text not null default 'USD' check (devise in ('USD', 'CDF', 'EUR')),
  photo_url   text,
  disponible  boolean not null default true,
  statut      text not null default 'publie' check (statut in ('publie', 'masque')),
  cree_le     timestamptz not null default now()
);
create table if not exists produits_signalements (
  produit     uuid not null references produits(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  cree_le     timestamptz not null default now(),
  primary key (produit, utilisateur)
);
create table if not exists avis_boutiques (
  boutique    uuid not null references boutiques(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  note        int not null check (note between 1 and 5),
  commentaire text check (char_length(commentaire) <= 500),
  cree_le     timestamptz not null default now(),
  primary key (boutique, utilisateur)
);
create table if not exists demandes_achat (
  id          uuid primary key default gen_random_uuid(),
  produit     uuid not null references produits(id) on delete cascade,
  acheteur    uuid not null references auth.users(id) on delete cascade,
  quantite    int not null default 1 check (quantite between 1 and 1000),
  message     text check (char_length(message) <= 500),
  statut      text not null default 'envoyee' check (statut in ('envoyee', 'acceptee', 'refusee', 'conclue', 'annulee')),
  cree_le     timestamptz not null default now()
);
create index if not exists produits_boutique_idx on produits (boutique);
create index if not exists demandes_produit_idx on demandes_achat (produit);

alter table boutiques enable row level security;
alter table produits enable row level security;
alter table produits_signalements enable row level security;
alter table avis_boutiques enable row level security;
alter table demandes_achat enable row level security;

create or replace function ma_boutique(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from boutiques where id = p_id and proprietaire = auth.uid());
$$;
create or replace function boutique_active(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from boutiques where id = p_id and statut = 'active');
$$;
grant execute on function ma_boutique(uuid) to authenticated;
grant execute on function boutique_active(uuid) to anon, authenticated;

drop policy if exists "boutiques lecture" on boutiques;
drop policy if exists "boutiques ajout" on boutiques;
drop policy if exists "boutiques modif" on boutiques;
drop policy if exists "boutiques suppr" on boutiques;
drop policy if exists "boutiques admin" on boutiques;
create policy "boutiques lecture" on boutiques for select using (statut = 'active' or proprietaire = auth.uid() or est_admin());
create policy "boutiques ajout" on boutiques for insert to authenticated with check (proprietaire = auth.uid());
create policy "boutiques modif" on boutiques for update to authenticated using (proprietaire = auth.uid()) with check (proprietaire = auth.uid());
create policy "boutiques suppr" on boutiques for delete to authenticated using (proprietaire = auth.uid());
create policy "boutiques admin" on boutiques for all to authenticated using (est_admin()) with check (est_admin());

drop policy if exists "produits lecture" on produits;
drop policy if exists "produits gestion" on produits;
drop policy if exists "produits admin" on produits;
create policy "produits lecture" on produits for select using ((statut = 'publie' and boutique_active(boutique)) or ma_boutique(boutique) or est_admin());
create policy "produits gestion" on produits for all to authenticated using (ma_boutique(boutique)) with check (ma_boutique(boutique));
create policy "produits admin" on produits for all to authenticated using (est_admin()) with check (est_admin());

drop policy if exists "signal produits ajout" on produits_signalements;
create policy "signal produits ajout" on produits_signalements for insert to authenticated with check (utilisateur = auth.uid());

drop policy if exists "avis boutiques lecture" on avis_boutiques;
drop policy if exists "avis boutiques ajout" on avis_boutiques;
drop policy if exists "avis boutiques modif" on avis_boutiques;
drop policy if exists "avis boutiques suppr" on avis_boutiques;
create policy "avis boutiques lecture" on avis_boutiques for select using (boutique_active(boutique));
create policy "avis boutiques ajout" on avis_boutiques for insert to authenticated with check (utilisateur = auth.uid() and not ma_boutique(boutique));
create policy "avis boutiques modif" on avis_boutiques for update to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());
create policy "avis boutiques suppr" on avis_boutiques for delete to authenticated using (utilisateur = auth.uid() or est_admin());

drop policy if exists "demandes lecture acheteur" on demandes_achat;
drop policy if exists "demandes ajout" on demandes_achat;
drop policy if exists "demandes modif acheteur" on demandes_achat;
create policy "demandes lecture acheteur" on demandes_achat for select to authenticated using (acheteur = auth.uid());
create policy "demandes ajout" on demandes_achat for insert to authenticated with check (acheteur = auth.uid() and statut = 'envoyee');
create policy "demandes modif acheteur" on demandes_achat for update to authenticated using (acheteur = auth.uid()) with check (acheteur = auth.uid() and statut = 'annulee');

-- Limites et protections
create or replace function marche_limites() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'produits' then
    if (select count(*) from produits where boutique = new.boutique) >= 150 then raise exception 'Limite de 150 produits par boutique atteinte.'; end if;
  elsif tg_table_name = 'demandes_achat' then
    if exists (select 1 from produits p join boutiques b on b.id = p.boutique where p.id = new.produit and b.proprietaire = new.acheteur) then raise exception 'Vous ne pouvez pas acheter à votre propre boutique.'; end if;
    if (select count(*) from demandes_achat where acheteur = new.acheteur and cree_le > now() - interval '1 day') >= 20 then raise exception 'Limite de 20 demandes par jour atteinte.'; end if;
    if exists (select 1 from demandes_achat where produit = new.produit and acheteur = new.acheteur and statut in ('envoyee', 'acceptee')) then raise exception 'Vous avez déjà une demande en cours pour ce produit.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists lim_produits on produits;
create trigger lim_produits before insert on produits for each row execute function marche_limites();
drop trigger if exists lim_demandes on demandes_achat;
create trigger lim_demandes before insert on demandes_achat for each row execute function marche_limites();

-- Un vendeur ne peut pas s'activer lui-même ; modifier la vitrine relance la validation
create or replace function boutique_controle() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if est_admin() then return new; end if;
  if tg_op = 'INSERT' then new.statut := 'en_attente'; new.note_admin := null; return new; end if;
  new.statut := old.statut; new.note_admin := old.note_admin;
  if (new.nom, new.description, new.logo_url) is distinct from (old.nom, old.description, old.logo_url) and old.statut = 'active' then new.statut := 'en_attente'; end if;
  return new;
end $$;
drop trigger if exists boutique_ctrl on boutiques;
create trigger boutique_ctrl before insert or update on boutiques for each row execute function boutique_controle();

-- 3 signalements = produit masqué
create or replace function signal_produit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from produits_signalements where produit = new.produit) >= 3 then update produits set statut = 'masque' where id = new.produit; end if;
  return new;
end $$;
drop trigger if exists signal_produit_t on produits_signalements;
create trigger signal_produit_t after insert on produits_signalements for each row execute function signal_produit();

-- Catalogue public
create or replace function catalogue_marche(p_texte text default null, p_categorie text default null, p_ville text default null, p_avant timestamptz default null)
returns table (id uuid, titre text, prix numeric, devise text, etat text, categorie text, photo_url text, disponible boolean,
               boutique uuid, boutique_nom text, ville text, note numeric, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.titre, p.prix, p.devise, p.etat, p.categorie, p.photo_url, p.disponible, b.id, b.nom, b.ville,
         (select round(avg(a.note), 1) from avis_boutiques a where a.boutique = b.id), p.cree_le
  from produits p join boutiques b on b.id = p.boutique
  where p.statut = 'publie' and b.statut = 'active'
    and (p_categorie is null or p.categorie = p_categorie)
    and (p_ville is null or lower(b.ville) = lower(p_ville))
    and (p_texte is null or p.titre ilike '%' || p_texte || '%' or b.nom ilike '%' || p_texte || '%')
    and (p_avant is null or p.cree_le < p_avant)
  order by p.cree_le desc limit 24;
$$;
grant execute on function catalogue_marche(text, text, text, timestamptz) to anon, authenticated;

create or replace function note_boutique(p_id uuid) returns table (note numeric, nb int)
language sql stable security definer set search_path = public as $$
  select round(avg(a.note), 1), count(*)::int from avis_boutiques a where a.boutique = p_id and boutique_active(p_id);
$$;
grant execute on function note_boutique(uuid) to anon, authenticated;

-- Demandes reçues par la boutique du vendeur
create or replace function demandes_boutique()
returns table (id uuid, produit uuid, titre text, acheteur uuid, acheteur_nom text, quantite int, message text, statut text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.produit, p.titre, d.acheteur, nom_public(d.acheteur), d.quantite, d.message, d.statut, d.cree_le
  from demandes_achat d join produits p on p.id = d.produit join boutiques b on b.id = p.boutique
  where b.proprietaire = auth.uid() order by d.cree_le desc limit 100;
$$;
grant execute on function demandes_boutique() to authenticated;

create or replace function repondre_demande(p_id uuid, p_statut text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_statut not in ('acceptee', 'refusee', 'conclue') then raise exception 'Statut invalide'; end if;
  update demandes_achat d set statut = p_statut
   where d.id = p_id and exists (select 1 from produits p join boutiques b on b.id = p.boutique where p.id = d.produit and b.proprietaire = auth.uid());
  if not found then raise exception 'Action non autorisée'; end if;
end $$;
grant execute on function repondre_demande(uuid, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-marche', 'photos-marche', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "photos marche lecture" on storage.objects;
drop policy if exists "photos marche ajout" on storage.objects;
create policy "photos marche lecture" on storage.objects for select using (bucket_id = 'photos-marche');
create policy "photos marche ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-marche' and (storage.foldername(name))[1] = auth.uid()::text);
