-- 063 — Profils de comptes façon Facebook : bio, infos « à propos », rubrique spirituelle, contacts (amis), abonnés,
-- publications épinglées (jusqu'à 3), liste d'amis (si la personne l'accepte). Photo et couverture toujours publiques.

alter table profils add column if not exists bio text check (bio is null or char_length(bio) <= 100);
alter table profils add column if not exists ville_origine text check (ville_origine is null or char_length(ville_origine) <= 80);
alter table profils add column if not exists etudes text check (etudes is null or char_length(etudes) <= 120);
alter table profils add column if not exists metier text check (metier is null or char_length(metier) <= 120);
alter table profils add column if not exists situation text check (situation is null or situation in ('celibataire', 'fiance', 'marie', 'veuf', 'divorce'));
alter table profils add column if not exists ministere text check (ministere is null or char_length(ministere) <= 120);
alter table profils add column if not exists verset text check (verset is null or char_length(verset) <= 200);
alter table profils add column if not exists telephone_contact text check (telephone_contact is null or char_length(telephone_contact) <= 40);
alter table profils add column if not exists email_contact text check (email_contact is null or char_length(email_contact) <= 120);
alter table profils add column if not exists montrer_amis boolean not null default false;
alter table profils add column if not exists epingles uuid[] not null default '{}' check (cardinality(epingles) <= 3);

-- Abonnés (suivre sans être ami)
create table if not exists abonnes_profils (
  abonne uuid not null references auth.users(id) on delete cascade,
  suivi  uuid not null references auth.users(id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (abonne, suivi),
  check (abonne <> suivi)
);
alter table abonnes_profils enable row level security;
drop policy if exists "abonnes_profils lecture" on abonnes_profils;
create policy "abonnes_profils lecture" on abonnes_profils for select to authenticated using (abonne = auth.uid() or suivi = auth.uid());

create or replace function basculer_suivi_profil(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid();
begin
  if v_moi is null or p_id = v_moi then raise exception 'Action impossible.'; end if;
  if est_mineur(p_id) then raise exception 'Profil non disponible.'; end if;
  if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then raise exception 'Profil non disponible.'; end if;
  if exists (select 1 from abonnes_profils where abonne = v_moi and suivi = p_id) then
    delete from abonnes_profils where abonne = v_moi and suivi = p_id; return false;
  end if;
  insert into abonnes_profils (abonne, suivi) values (v_moi, p_id);
  return true;
end $$;
grant execute on function basculer_suivi_profil(uuid) to authenticated;

-- Épingler / désépingler une de ses publications (3 maximum)
create or replace function epingler_publication(p_pub uuid, p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); v_liste uuid[];
begin
  if v_moi is null then raise exception 'Connexion requise.'; end if;
  if p_on and not exists (select 1 from publications where id = p_pub and auteur = v_moi and lieu_id is null and source is null and not retire) then
    raise exception 'Vous ne pouvez épingler que vos propres publications personnelles.';
  end if;
  insert into profils (id) values (v_moi) on conflict (id) do nothing;
  select epingles into v_liste from profils where id = v_moi;
  v_liste := array_remove(v_liste, p_pub);
  if p_on then
    if cardinality(v_liste) >= 3 then raise exception 'Vous pouvez épingler 3 publications au maximum.'; end if;
    v_liste := array_prepend(p_pub, v_liste);
  end if;
  update profils set epingles = v_liste where id = v_moi;
  return case when p_on then 'epinglee' else 'retiree' end;
end $$;
grant execute on function epingler_publication(uuid, boolean) to authenticated;

-- Profil vu par l'utilisateur connecté (ajoute `details`)
drop function if exists profil_vu(uuid);
create or replace function profil_vu(p_id uuid)
returns table (id uuid, nom text, photo_url text, ville text, eglise text, lieu_id uuid, fonction text, nb_amis int, relation text, couverture_url text, details jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  v_moi uuid := auth.uid();
  v_amis boolean;
  v_rel text;
  pr profils%rowtype;
begin
  if v_moi is null then return; end if;
  select * into pr from profils where profils.id = p_id;
  if not found then return; end if;
  if p_id <> v_moi then
    if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then return; end if;
    if est_mineur(p_id) then return; end if;
  end if;
  v_amis := p_id = v_moi or sont_amis(v_moi, p_id);
  v_rel := case
    when p_id = v_moi then 'soi'
    when v_amis then 'amis'
    when exists (select 1 from amities where demandeur = v_moi and destinataire = p_id) then 'envoyee'
    when exists (select 1 from amities where demandeur = p_id and destinataire = v_moi) then 'recue'
    else 'aucune' end;
  return query select
    p_id,
    case when p_id = v_moi or pr.visibilite->>'nom' = 'public' or (v_amis and pr.visibilite->>'nom' = 'contacts')
         then coalesce(nullif(trim(concat_ws(' ', pr.prenom, pr.nom)), ''), 'Un fidèle') else 'Un fidèle' end,
    pr.photo_url,
    case when p_id = v_moi or pr.visibilite->>'ville' = 'public' or (v_amis and pr.visibilite->>'ville' = 'contacts') then pr.ville end,
    case when p_id = v_moi or pr.visibilite->>'eglise' = 'public' or (v_amis and pr.visibilite->>'eglise' = 'contacts')
         then (select l.nom from lieux l where l.id = pr.lieu_id) end,
    case when p_id = v_moi or pr.visibilite->>'eglise' = 'public' or (v_amis and pr.visibilite->>'eglise' = 'contacts') then pr.lieu_id end,
    case when p_id = v_moi or pr.visibilite->>'fonction' = 'public' or (v_amis and pr.visibilite->>'fonction' = 'contacts') then pr.fonction end,
    (select count(*)::int from amities a where a.statut = 'acceptee' and p_id in (a.demandeur, a.destinataire)),
    v_rel,
    pr.couverture_url,
    jsonb_build_object(
      'bio', pr.bio,
      'ville_origine', case when p_id = v_moi or coalesce(pr.visibilite->>'ville_origine', 'contacts') = 'public' or (v_amis and coalesce(pr.visibilite->>'ville_origine', 'contacts') = 'contacts') then pr.ville_origine end,
      'etudes', case when p_id = v_moi or coalesce(pr.visibilite->>'etudes', 'contacts') = 'public' or (v_amis and coalesce(pr.visibilite->>'etudes', 'contacts') = 'contacts') then pr.etudes end,
      'metier', case when p_id = v_moi or coalesce(pr.visibilite->>'metier', 'contacts') = 'public' or (v_amis and coalesce(pr.visibilite->>'metier', 'contacts') = 'contacts') then pr.metier end,
      'situation', case when p_id = v_moi or coalesce(pr.visibilite->>'situation', 'contacts') = 'public' or (v_amis and coalesce(pr.visibilite->>'situation', 'contacts') = 'contacts') then pr.situation end,
      'ministere', case when p_id = v_moi or coalesce(pr.visibilite->>'ministere', 'public') = 'public' or (v_amis and coalesce(pr.visibilite->>'ministere', 'public') = 'contacts') then pr.ministere end,
      'verset', case when p_id = v_moi or coalesce(pr.visibilite->>'verset', 'public') = 'public' or (v_amis and coalesce(pr.visibilite->>'verset', 'public') = 'contacts') then pr.verset end,
      'telephone', case when v_amis then pr.telephone_contact end,
      'email', case when v_amis then pr.email_contact end,
      'montrer_amis', pr.montrer_amis,
      'nb_abonnes', (select count(*)::int from abonnes_profils s where s.suivi = p_id),
      'suis', exists (select 1 from abonnes_profils s where s.suivi = p_id and s.abonne = v_moi),
      'epingles', to_jsonb(pr.epingles)
    );
end $$;
grant execute on function profil_vu(uuid) to authenticated;

-- Liste d'amis d'une personne (soi-même, ou si la personne l'accepte)
create or replace function amis_de(p_id uuid)
returns table (id uuid, nom text, photo_url text)
language plpgsql stable security definer set search_path = public as $$
declare v_moi uuid := auth.uid();
begin
  if v_moi is null then return; end if;
  if p_id <> v_moi then
    if not coalesce((select montrer_amis from profils where profils.id = p_id), false) then return; end if;
    if est_mineur(p_id) then return; end if;
    if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_id) or (b.bloqueur = p_id and b.bloque = v_moi)) then return; end if;
  end if;
  return query
    select u.id, nom_public(u.id), (select pr.photo_url from profils pr where pr.id = u.id)
    from (select case when a.demandeur = p_id then a.destinataire else a.demandeur end as id
          from amities a where a.statut = 'acceptee' and p_id in (a.demandeur, a.destinataire)) u
    where not est_mineur(u.id)
      and not exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = u.id) or (b.bloqueur = u.id and b.bloque = v_moi))
    limit 200;
end $$;
grant execute on function amis_de(uuid) to authenticated;

-- Le fil « suivis » inclut maintenant les personnes suivies
drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int, lien text, source text, lien_auteur text
)
language sql stable security definer set search_path = public as $$
  select p.id, p.type, p.texte, p.photo_url, p.cree_le, p.auteur,
         case when p.source = 'article' then om.nom
              when p.source = 'pub' then 'Publicité'
              when p.lieu_id is not null then l.nom
              else coalesce(nullif(trim(concat_ws(' ',
                     case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
                     case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle') end,
         case when p.source = 'article' then om.logo_url
              when p.source = 'pub' then null
              when p.lieu_id is not null then l.photo_url
              when pr.visibilite->>'photo' = 'public' then pr.photo_url end,
         p.lieu_id, l.nom, coalesce(l.statut = 'verifie', false),
         (select count(*)::int from jaimes j where j.publication_id = p.id),
         (select count(*)::int from commentaires c where c.publication_id = p.id and not c.retire),
         exists (select 1 from jaimes j where j.publication_id = p.id and j.utilisateur = auth.uid()),
         p.auteur = auth.uid(),
         p.video_url, p.video_poster, p.video_duree, p.fond::int, p.lien, p.source,
         case when p.source = 'article' then '/media?id=' || om.id end
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join articles ar on p.source = 'article' and ar.id = p.source_id
  left join organes_media om on om.id = ar.media_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p_id is null or p.id = p_id)
    and (p_avant is null or p.cree_le < p_avant)
    and (p_lieu is null or p.lieu_id = p_lieu)
    and (p_auteur is null or p.auteur = p_auteur)
    and (not p_suivis or p.lieu_id in (select a.lieu_id from abonnements a where a.utilisateur = auth.uid())
         or p.auteur in (select ap.suivi from abonnes_profils ap where ap.abonne = auth.uid()))
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = p.auteur)
    and not exists (select 1 from masques m where m.utilisateur = auth.uid() and m.publication_id = p.id)
  order by p.cree_le desc
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_publications(int, timestamptz, uuid, uuid, boolean, uuid) to anon, authenticated;
