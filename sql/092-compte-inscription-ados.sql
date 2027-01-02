-- MYCHURCH : module Compte M1 — inscription courte, âge minimum 13 ans, compte ado protégé
-- À exécuter une seule fois dans Supabase > SQL Editor. Peut être relancé sans risque.

-- 1) Contrôle de l'âge à l'inscription (13 ans minimum) — filet de sécurité côté serveur
create or replace function inscription_controle_age() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_txt text; v_nais date;
begin
  v_txt := new.raw_user_meta_data ->> 'naissance';
  if v_txt is null or v_txt = '' then return new; end if;   -- connexion Google : pas de date à l'inscription
  begin v_nais := v_txt::date; exception when others then raise exception 'Date de naissance invalide.'; end;
  if v_nais > current_date - interval '13 years' then raise exception 'AGE_MINIMUM_13'; end if;
  if v_nais < date '1900-01-01' then raise exception 'Date de naissance invalide.'; end if;
  return new;
end $$;
drop trigger if exists inscription_age on auth.users;
create trigger inscription_age before insert on auth.users for each row execute function inscription_controle_age();

-- 2) Création automatique du profil (prénom, nom, naissance) ; un ado (13–17 ans) est privé par défaut
create or replace function inscription_cree_profil() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nais date; v_vis jsonb;
begin
  begin
    begin v_nais := nullif(new.raw_user_meta_data ->> 'naissance', '')::date; exception when others then v_nais := null; end;
    if v_nais is not null and v_nais > current_date - interval '18 years' then
      v_vis := '{"nom":"contacts","photo":"contacts","ville":"prive","eglise":"prive","fonction":"prive","naissance":"prive","sexe":"prive","ville_origine":"prive","etudes":"prive","metier":"prive","situation":"prive","ministere":"prive","verset":"contacts"}'::jsonb;
      insert into profils (id, prenom, nom, naissance, visibilite)
        values (new.id, nullif(trim(new.raw_user_meta_data ->> 'prenom'), ''), nullif(trim(new.raw_user_meta_data ->> 'nom'), ''), v_nais, v_vis)
        on conflict (id) do nothing;
    else
      insert into profils (id, prenom, nom, naissance)
        values (new.id, nullif(trim(new.raw_user_meta_data ->> 'prenom'), ''), nullif(trim(new.raw_user_meta_data ->> 'nom'), ''), v_nais)
        on conflict (id) do nothing;
    end if;
  exception when others then null;   -- ne jamais bloquer une inscription à cause du profil
  end;
  return new;
end $$;
drop trigger if exists inscription_profil on auth.users;
create trigger inscription_profil after insert on auth.users for each row execute function inscription_cree_profil();

-- 3) Un mineur ne peut jamais demander le profil Responsable
create or replace function demande_resp_controle() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.statut := 'en_attente'; new.note_admin := null; new.decide_le := null;
  if est_mineur(new.utilisateur) then
    raise exception 'Le profil Responsable est réservé aux personnes de 18 ans et plus.';
  end if;
  if exists (select 1 from roles where utilisateur = new.utilisateur and niveau = 'responsable' and lieu_id = new.lieu_id) then
    raise exception 'Vous êtes déjà responsable de cette église.';
  end if;
  if (select count(*) from demandes_responsable where utilisateur = new.utilisateur and statut = 'en_attente') >= 3 then
    raise exception 'Vous avez déjà 3 demandes en attente.';
  end if;
  return new;
end $$;

-- 4) Suggestions d'accueil : églises de la même ville d'abord, puis les plus suivies
create or replace function eglises_suggerees(p_ville text default null, p_limite int default 8)
returns table (id uuid, nom text, ville text, commune text, photo_url text)
language sql stable security definer set search_path = public as $$
  select l.id, l.nom, l.ville, l.commune, l.photo_url
  from lieux l
  where l.statut in ('verifie', 'en_attente')
    and not exists (select 1 from abonnements a where a.lieu_id = l.id and a.utilisateur = auth.uid())
  order by (case when p_ville is not null and p_ville <> '' and (l.ville ilike p_ville or l.commune ilike p_ville) then 0 else 1 end),
           (select count(*) from abonnements a where a.lieu_id = l.id) desc, l.nom
  limit least(greatest(p_limite, 1), 20);
$$;
grant execute on function eglises_suggerees(text, int) to authenticated;

-- 5) Suggestions d'accueil : personnes à suivre (adultes, nom public, même ville d'abord)
create or replace function personnes_suggerees(p_limite int default 8)
returns table (id uuid, nom text, photo_url text, ville text)
language sql stable security definer set search_path = public as $$
  select p.id, nom_public(p.id),
         case when p.visibilite->>'photo' = 'public' then p.photo_url end,
         case when p.visibilite->>'ville' = 'public' then p.ville end
  from profils p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and p.visibilite->>'nom' = 'public'
    and coalesce(trim(concat_ws(' ', p.prenom, p.nom)), '') <> ''
    and not est_mineur(p.id)
    and not exists (select 1 from abonnes_profils a where a.abonne = auth.uid() and a.suivi = p.id)
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = p.id) or (b.bloqueur = p.id and b.bloque = auth.uid()))
  order by (case when p.ville is not null and p.ville = (select ville from profils where id = auth.uid()) then 0 else 1 end),
           (select count(*) from abonnes_profils a where a.suivi = p.id) desc, p.cree_le desc
  limit least(greatest(p_limite, 1), 20);
$$;
grant execute on function personnes_suggerees(int) to authenticated;
