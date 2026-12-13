-- MYCHURCH module 25 : publicité (campagnes validées par l'administrateur)
-- À exécuter une fois dans Supabase > SQL Editor (après 027).
-- Pas de paiement en ligne : l'entente commerciale se fait hors plateforme. Ciblage uniquement par ville, jamais par religion ou données personnelles.

create table if not exists pubs (
  id          uuid primary key default gen_random_uuid(),
  annonceur   uuid not null references auth.users(id) on delete cascade,
  entreprise  text not null check (char_length(entreprise) between 2 and 100),
  titre       text not null check (char_length(titre) between 3 and 80),
  texte       text check (char_length(texte) <= 300),
  image_url   text,
  lien        text not null check (lien ~* '^https://'),
  categorie   text not null default 'produit' check (categorie in ('produit', 'evenement', 'formation', 'partenaire', 'autre')),
  ville       text,
  debut       date not null default current_date,
  fin         date not null,
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'active', 'refusee', 'suspendue', 'terminee')),
  note_admin  text,
  vues        int not null default 0,
  clics       int not null default 0,
  cree_le     timestamptz not null default now(),
  check (fin >= debut)
);
create table if not exists pubs_jours (
  pub   uuid not null references pubs(id) on delete cascade,
  jour  date not null default current_date,
  vues  int not null default 0,
  clics int not null default 0,
  primary key (pub, jour)
);
alter table pubs enable row level security;
alter table pubs_jours enable row level security;

drop policy if exists "pubs lecture" on pubs;
drop policy if exists "pubs ajout" on pubs;
drop policy if exists "pubs modif proprio" on pubs;
drop policy if exists "pubs suppr proprio" on pubs;
drop policy if exists "pubs admin" on pubs;
create policy "pubs lecture" on pubs for select using (annonceur = auth.uid() or est_admin());
create policy "pubs ajout" on pubs for insert to authenticated with check (annonceur = auth.uid());
create policy "pubs modif proprio" on pubs for update to authenticated using (annonceur = auth.uid()) with check (annonceur = auth.uid());
create policy "pubs suppr proprio" on pubs for delete to authenticated using (annonceur = auth.uid());
create policy "pubs admin" on pubs for all to authenticated using (est_admin()) with check (est_admin());

drop policy if exists "pubs jours lecture" on pubs_jours;
create policy "pubs jours lecture" on pubs_jours for select to authenticated
  using (exists (select 1 from pubs p where p.id = pub and (p.annonceur = auth.uid() or est_admin())));

-- Règles : un annonceur ne peut ni s'activer, ni modifier ses compteurs ; toute modification du contenu relance la validation
create or replace function controler_pub() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if est_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if (select count(*) from pubs where annonceur = new.annonceur and statut in ('en_attente', 'active')) >= 10 then
      raise exception 'Limite de 10 campagnes en cours atteinte.';
    end if;
    new.statut := 'en_attente'; new.vues := 0; new.clics := 0; new.note_admin := null;
    return new;
  end if;
  new.vues := old.vues; new.clics := old.clics; new.note_admin := old.note_admin;
  if new.statut not in (old.statut, 'terminee') then new.statut := old.statut; end if;
  if (new.titre, new.texte, new.image_url, new.lien, new.entreprise, new.categorie, new.ville) is distinct from
     (old.titre, old.texte, old.image_url, old.lien, old.entreprise, old.categorie, old.ville) then
    new.statut := 'en_attente';
  end if;
  return new;
end $$;
drop trigger if exists ctrl_pub on pubs;
create trigger ctrl_pub before insert or update on pubs for each row execute function controler_pub();

-- Une publicité à afficher (au hasard parmi les actives, filtre éventuel par ville)
create or replace function pub_a_afficher(p_ville text default null)
returns table (id uuid, entreprise text, titre text, texte text, image_url text, lien text)
language sql stable security definer set search_path = public as $$
  select p.id, p.entreprise, p.titre, p.texte, p.image_url, p.lien
  from pubs p
  where p.statut = 'active' and current_date between p.debut and p.fin
    and (p.ville is null or p_ville is null or lower(p.ville) = lower(p_ville))
  order by random() limit 1;
$$;
grant execute on function pub_a_afficher(text) to anon, authenticated;

create or replace function pub_compter(p_id uuid, p_clic boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pubs where id = p_id and statut = 'active') then return; end if;
  if p_clic then update pubs set clics = clics + 1 where id = p_id; else update pubs set vues = vues + 1 where id = p_id; end if;
  insert into pubs_jours (pub, jour, vues, clics) values (p_id, current_date, case when p_clic then 0 else 1 end, case when p_clic then 1 else 0 end)
  on conflict (pub, jour) do update set vues = pubs_jours.vues + excluded.vues, clics = pubs_jours.clics + excluded.clics;
end $$;
grant execute on function pub_compter(uuid, boolean) to anon, authenticated;

-- Fin automatique des campagnes échues (appelée à chaque chargement du tableau annonceur)
create or replace function cloturer_pubs_echues() returns void language sql security definer set search_path = public as $$
  update pubs set statut = 'terminee' where statut = 'active' and fin < current_date;
$$;
grant execute on function cloturer_pubs_echues() to authenticated;

-- Images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('publicites', 'publicites', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "publicites lecture" on storage.objects;
drop policy if exists "publicites ajout" on storage.objects;
create policy "publicites lecture" on storage.objects for select using (bucket_id = 'publicites');
create policy "publicites ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'publicites' and (storage.foldername(name))[1] = auth.uid()::text);
