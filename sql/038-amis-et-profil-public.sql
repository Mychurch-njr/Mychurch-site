-- 038 : Amis (demandes, acceptation) et profil public d'une personne
-- Sans danger si exécuté plusieurs fois.

create table if not exists amities (
  demandeur    uuid not null references auth.users(id) on delete cascade,
  destinataire uuid not null references auth.users(id) on delete cascade,
  statut       text not null default 'en_attente' check (statut in ('en_attente', 'acceptee')),
  cree_le      timestamptz not null default now(),
  accepte_le   timestamptz,
  primary key (demandeur, destinataire),
  check (demandeur <> destinataire)
);
create unique index if not exists amities_paire_unique on amities (least(demandeur, destinataire), greatest(demandeur, destinataire));
create index if not exists amities_destinataire_idx on amities (destinataire, statut);
alter table amities enable row level security;
drop policy if exists "voir mes amities" on amities;
create policy "voir mes amities" on amities for select to authenticated using (auth.uid() in (demandeur, destinataire));
-- aucune écriture directe : tout passe par les fonctions ci-dessous

-- Un blocage met fin à l'amitié et aux demandes
create or replace function fin_amitie_si_blocage() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from amities where (demandeur = new.bloqueur and destinataire = new.bloque) or (demandeur = new.bloque and destinataire = new.bloqueur);
  return new;
end $$;
drop trigger if exists fin_amitie_blocage on blocages;
create trigger fin_amitie_blocage after insert on blocages for each row execute function fin_amitie_si_blocage();

create or replace function sont_amis(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from amities where statut = 'acceptee' and ((demandeur = a and destinataire = b) or (demandeur = b and destinataire = a)));
$$;

-- Envoyer une demande (si l'autre vous en avait déjà envoyé une, vous devenez amis)
create or replace function demander_ami(p_autre uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid();
begin
  if v_moi is null then raise exception 'Connexion requise'; end if;
  if p_autre is null or p_autre = v_moi then raise exception 'Demande impossible'; end if;
  if not exists (select 1 from auth.users where id = p_autre) then raise exception 'Utilisateur introuvable'; end if;
  if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = p_autre) or (b.bloqueur = p_autre and b.bloque = v_moi)) then
    raise exception 'Vous ne pouvez pas envoyer de demande à cette personne.';
  end if;
  if est_mineur(v_moi) or est_mineur(p_autre) then raise exception 'Les amitiés ne sont pas ouvertes aux comptes de moins de 18 ans.'; end if;
  if exists (select 1 from amities where statut = 'acceptee' and ((demandeur = v_moi and destinataire = p_autre) or (demandeur = p_autre and destinataire = v_moi))) then return 'amis'; end if;
  if exists (select 1 from amities where demandeur = p_autre and destinataire = v_moi and statut = 'en_attente') then
    update amities set statut = 'acceptee', accepte_le = now() where demandeur = p_autre and destinataire = v_moi;
    return 'amis';
  end if;
  if exists (select 1 from amities where demandeur = v_moi and destinataire = p_autre) then return 'envoyee'; end if;
  if (select count(*) from amities where demandeur = v_moi and statut = 'en_attente') >= 50 then
    raise exception 'Trop de demandes en attente (50 maximum).';
  end if;
  insert into amities (demandeur, destinataire) values (v_moi, p_autre);
  return 'envoyee';
end $$;
grant execute on function demander_ami(uuid) to authenticated;

create or replace function repondre_ami(p_demandeur uuid, p_accepter boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_accepter then
    update amities set statut = 'acceptee', accepte_le = now() where demandeur = p_demandeur and destinataire = auth.uid() and statut = 'en_attente';
  else
    delete from amities where demandeur = p_demandeur and destinataire = auth.uid() and statut = 'en_attente';
  end if;
end $$;
grant execute on function repondre_ami(uuid, boolean) to authenticated;

-- Annuler sa demande ou retirer un ami
create or replace function retirer_ami(p_autre uuid) returns void
language sql security definer set search_path = public as $$
  delete from amities where (demandeur = auth.uid() and destinataire = p_autre) or (demandeur = p_autre and destinataire = auth.uid());
$$;
grant execute on function retirer_ami(uuid) to authenticated;

create or replace function nb_demandes_amis() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from amities where destinataire = auth.uid() and statut = 'en_attente';
$$;
grant execute on function nb_demandes_amis() to authenticated;

create or replace function demandes_amis_recues()
returns table (id uuid, nom text, photo_url text, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select a.demandeur, nom_public(a.demandeur),
         (select p.photo_url from profils p where p.id = a.demandeur and p.visibilite->>'photo' = 'public'),
         a.cree_le
  from amities a
  where a.destinataire = auth.uid() and a.statut = 'en_attente'
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = a.demandeur) or (b.bloqueur = a.demandeur and b.bloque = auth.uid()))
  order by a.cree_le desc;
$$;
grant execute on function demandes_amis_recues() to authenticated;

create or replace function mes_amis()
returns table (id uuid, nom text, photo_url text, ville text)
language sql stable security definer set search_path = public as $$
  select x.ami, nom_public(x.ami),
         (select p.photo_url from profils p where p.id = x.ami and (p.visibilite->>'photo' in ('public', 'contacts'))),
         (select p.ville from profils p where p.id = x.ami and (p.visibilite->>'ville' in ('public', 'contacts')))
  from (
    select case when demandeur = auth.uid() then destinataire else demandeur end as ami, accepte_le
    from amities where statut = 'acceptee' and auth.uid() in (demandeur, destinataire)
  ) x
  where not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = x.ami) or (b.bloqueur = x.ami and b.bloque = auth.uid()))
  order by x.accepte_le desc nulls last;
$$;
grant execute on function mes_amis() to authenticated;

-- Profil d'une personne tel que le voit l'utilisateur connecté :
-- champs « public » pour tous, champs « contacts » pour les amis, « prive » jamais.
-- Les comptes de moins de 18 ans ne sont visibles que par eux-mêmes.
create or replace function profil_vu(p_id uuid)
returns table (id uuid, nom text, photo_url text, ville text, eglise text, lieu_id uuid, fonction text, nb_amis int, relation text)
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
    case when p_id = v_moi or pr.visibilite->>'photo' = 'public' or (v_amis and pr.visibilite->>'photo' = 'contacts') then pr.photo_url end,
    case when p_id = v_moi or pr.visibilite->>'ville' = 'public' or (v_amis and pr.visibilite->>'ville' = 'contacts') then pr.ville end,
    case when p_id = v_moi or pr.visibilite->>'eglise' = 'public' or (v_amis and pr.visibilite->>'eglise' = 'contacts')
         then (select l.nom from lieux l where l.id = pr.lieu_id) end,
    case when p_id = v_moi or pr.visibilite->>'eglise' = 'public' or (v_amis and pr.visibilite->>'eglise' = 'contacts') then pr.lieu_id end,
    case when p_id = v_moi or pr.visibilite->>'fonction' = 'public' or (v_amis and pr.visibilite->>'fonction' = 'contacts') then pr.fonction end,
    (select count(*)::int from amities a where a.statut = 'acceptee' and p_id in (a.demandeur, a.destinataire)),
    v_rel;
end $$;
grant execute on function profil_vu(uuid) to authenticated;

-- Suggestions : on retire les personnes déjà amies ou ayant une demande en cours
create or replace function suggestions_personnes(p_limite int default 12, p_decalage int default 0)
returns table (id uuid, nom text, photo_url text, ville text, eglise text, fonction text, meme_eglise boolean, meme_ville boolean)
language sql stable security definer set search_path = public as $$
  with moi as (select pr.lieu_id, lower(pr.ville) as ville from profils pr where pr.id = auth.uid())
  select p.id,
         trim(concat_ws(' ', p.prenom, p.nom)),
         case when p.visibilite->>'photo' = 'public' then p.photo_url end,
         case when p.visibilite->>'ville' = 'public' then p.ville end,
         case when p.visibilite->>'eglise' = 'public' then (select l.nom from lieux l where l.id = p.lieu_id) end,
         case when p.visibilite->>'fonction' = 'public' then p.fonction end,
         (p.visibilite->>'eglise' = 'public' and p.lieu_id is not null and p.lieu_id = (select lieu_id from moi)),
         (p.visibilite->>'ville' = 'public' and p.ville is not null and lower(p.ville) = (select ville from moi))
  from profils p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and p.visibilite->>'nom' = 'public'
    and nullif(trim(concat_ws(' ', p.prenom, p.nom)), '') is not null
    and p.naissance is not null and p.naissance <= (current_date - interval '18 years')
    and not est_mineur(auth.uid())
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = p.id) or (b.bloqueur = p.id and b.bloque = auth.uid()))
    and not exists (select 1 from amities a where (a.demandeur = auth.uid() and a.destinataire = p.id) or (a.demandeur = p.id and a.destinataire = auth.uid()))
    and not exists (
      select 1 from conversations c
      where c.type = 'prive'
        and exists (select 1 from participants a where a.conversation_id = c.id and a.utilisateur = auth.uid())
        and exists (select 1 from participants b where b.conversation_id = c.id and b.utilisateur = p.id)
    )
  order by 7 desc, 8 desc, p.cree_le desc
  limit least(greatest(p_limite, 1), 50) offset greatest(p_decalage, 0);
$$;
grant execute on function suggestions_personnes(int, int) to authenticated;
