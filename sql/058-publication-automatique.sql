-- 058 — Publication automatique : plus aucune validation manuelle avant publication.
-- La protection passe APRÈS la publication : signalements (retrait automatique), sanctions, centre de modération.
-- Restent volontairement manuels : badge « Vérifié » d'une église, propositions de correction de fiche, rôle de responsable (identité).

-- 1) Publicités : actives dès le paiement (ou dès la création pour l'abonné / l'admin)
create or replace function controler_pub() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if est_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if (select count(*) from pubs where annonceur = new.annonceur and statut in ('en_attente', 'active')) >= 10 then
      raise exception 'Limite de 10 campagnes en cours atteinte.';
    end if;
    new.statut := 'active'; new.vues := 0; new.clics := 0; new.note_admin := null;
    return new;
  end if;
  new.vues := old.vues; new.clics := old.clics; new.note_admin := old.note_admin;
  if new.statut not in (old.statut, 'terminee') then new.statut := old.statut; end if;
  return new;
end $$;
update pubs set statut = 'active' where statut = 'en_attente';

-- 2) Avis sur les églises : visibles tout de suite
alter table avis alter column modere set default true;
create or replace function avis_publication_auto() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then new.modere := true; end if;
  return new;
end $$;
drop trigger if exists avis_auto on avis;
create trigger avis_auto before insert on avis for each row execute function avis_publication_auto();
update avis set modere = true where not modere;

-- 3) Espaces médias et articles : publiés tout de suite
create or replace function media_publication_auto() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then new.statut := 'approuve'; end if;
  return new;
end $$;
drop trigger if exists media_auto on organes_media;
create trigger media_auto before insert on organes_media for each row execute function media_publication_auto();
drop policy if exists "organes_media creation" on organes_media;
create policy "organes_media creation" on organes_media for insert to authenticated
  with check (proprietaire = auth.uid() and statut = 'approuve' and de_confiance = false and note_admin is null);
update organes_media set statut = 'approuve' where statut = 'en_attente';

create or replace function publier_si_confiance() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() and new.statut = 'en_attente' then new.statut := 'publie'; new.publie_le := now(); end if;
  return new;
end $$;
drop policy if exists "articles creation" on articles;
create policy "articles creation" on articles for insert to authenticated
  with check (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid() and m.statut = 'approuve') and statut = 'publie' and note_admin is null);
drop policy if exists "articles modification" on articles;
create policy "articles modification" on articles for update to authenticated
  using (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid()) and statut = 'publie')
  with check (exists (select 1 from organes_media m where m.id = media_id and m.proprietaire = auth.uid()) and statut = 'publie');
update articles set statut = 'publie', publie_le = coalesce(publie_le, now()) where statut = 'en_attente' and note_admin is null;

-- 4) Annonces d'opportunités (emploi, bénévolat…) : publiées tout de suite
create or replace function opportunite_publication_auto() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then new.statut := 'publiee'; new.publie_le := now(); end if;
  return new;
end $$;
drop trigger if exists opp_auto on opportunites;
create trigger opp_auto before insert on opportunites for each row execute function opportunite_publication_auto();
drop policy if exists "opp creation" on opportunites;
create policy "opp creation" on opportunites for insert to authenticated
  with check (auteur = auth.uid() and statut = 'publiee' and verifiee = false and note_admin is null
              and (lieu_id is null or gere_lieu(lieu_id)));
update opportunites set statut = 'publiee', publie_le = coalesce(publie_le, now()) where statut = 'en_attente' and note_admin is null;

-- 5) Boutiques : actives tout de suite, modifier la vitrine ne la remet plus en attente
create or replace function boutique_controle() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if est_admin() then return new; end if;
  if tg_op = 'INSERT' then new.statut := 'active'; new.note_admin := null; return new; end if;
  new.statut := old.statut; new.note_admin := old.note_admin;
  return new;
end $$;
update boutiques set statut = 'active' where statut = 'en_attente';
