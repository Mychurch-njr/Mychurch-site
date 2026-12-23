-- 064 — Module 1 « publications façon Facebook » : audience (Public / Amis / Moi seul), mention « modifié »,
-- publications enregistrées, commentaires (réponses, modification, photo, j'aime) et qui peut commenter.

alter table publications add column if not exists audience text not null default 'public' check (audience in ('public', 'amis', 'moi'));
alter table publications add column if not exists modifie_le timestamptz;
alter table publications add column if not exists commentaires_mode text not null default 'tous' check (commentaires_mode in ('tous', 'amis', 'personne'));

-- Les publications d'église, copies automatiques et publicités restent toujours publiques
create or replace function publications_audience_controle() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.lieu_id is not null or new.source is not null then new.audience := 'public'; new.commentaires_mode := 'tous'; end if;
  return new;
end $$;
drop trigger if exists publications_audience_trg on publications;
create trigger publications_audience_trg before insert or update of audience on publications for each row execute function publications_audience_controle();

create table if not exists publications_enregistrees (
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  publication_id uuid not null references publications(id) on delete cascade,
  cree_le        timestamptz not null default now(),
  primary key (utilisateur, publication_id)
);
alter table publications_enregistrees enable row level security;
drop policy if exists "enregistrees lecture" on publications_enregistrees;
create policy "enregistrees lecture" on publications_enregistrees for select to authenticated using (utilisateur = auth.uid());

create or replace function basculer_enregistrement(p_pub uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid();
begin
  if v_moi is null then raise exception 'Connexion requise.'; end if;
  if exists (select 1 from publications_enregistrees where utilisateur = v_moi and publication_id = p_pub) then
    delete from publications_enregistrees where utilisateur = v_moi and publication_id = p_pub; return false;
  end if;
  if not exists (select 1 from fil_publications(1, null, null, null, false, p_pub)) then raise exception 'Publication introuvable.'; end if;
  insert into publications_enregistrees (utilisateur, publication_id) values (v_moi, p_pub);
  return true;
end $$;
grant execute on function basculer_enregistrement(uuid) to authenticated;

create or replace function mes_enregistrements() returns table (publication_id uuid)
language sql stable security definer set search_path = public as $$
  select publication_id from publications_enregistrees where utilisateur = auth.uid() order by cree_le desc limit 60;
$$;
grant execute on function mes_enregistrements() to authenticated;

-- Modifier sa publication (texte, audience, qui peut commenter) ; la mention « modifié » apparaît si le texte change
create or replace function modifier_publication(p_id uuid, p_texte text, p_audience text default null, p_commentaires text default null)
returns void language plpgsql security definer set search_path = public as $$
declare pr publications%rowtype;
begin
  select * into pr from publications where id = p_id and auteur = auth.uid() and not retire;
  if not found then raise exception 'Publication introuvable ou non modifiable.'; end if;
  if pr.source is not null then raise exception 'Cette publication est automatique : modifiez l''original.'; end if;
  p_texte := btrim(coalesce(p_texte, pr.texte));
  if char_length(p_texte) < 1 or char_length(p_texte) > 2000 then raise exception 'Le texte doit faire entre 1 et 2000 caractères.'; end if;
  if pr.fond is not null and char_length(p_texte) > 250 then raise exception 'Un texte sur fond coloré est limité à 250 caractères.'; end if;
  update publications set
    texte = p_texte,
    audience = coalesce(p_audience, audience),
    commentaires_mode = coalesce(p_commentaires, commentaires_mode),
    modifie_le = case when p_texte is distinct from pr.texte then now() else modifie_le end
  where id = p_id;
end $$;
grant execute on function modifier_publication(uuid, text, text, text) to authenticated;

-- Commentaires : réponses, photo, modification, j'aime
alter table commentaires add column if not exists parent_id uuid references commentaires(id) on delete cascade;
alter table commentaires add column if not exists photo_url text;
alter table commentaires add column if not exists modifie_le timestamptz;
create table if not exists commentaires_jaimes (
  commentaire_id uuid not null references commentaires(id) on delete cascade,
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  cree_le        timestamptz not null default now(),
  primary key (commentaire_id, utilisateur)
);
alter table commentaires_jaimes enable row level security;
drop policy if exists "com jaimes lecture" on commentaires_jaimes;
create policy "com jaimes lecture" on commentaires_jaimes for select to authenticated using (utilisateur = auth.uid());

create or replace function peut_commenter(p_pub uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from publications p
    where p.id = p_pub and not p.retire and auth.uid() is not null
      and (p.audience = 'public' or p.auteur = auth.uid() or (p.audience = 'amis' and sont_amis(auth.uid(), p.auteur)))
      and (p.commentaires_mode = 'tous' or (p.commentaires_mode = 'amis' and (p.auteur = auth.uid() or sont_amis(auth.uid(), p.auteur)))));
$$;
grant execute on function peut_commenter(uuid) to authenticated;

drop policy if exists "commenter" on commentaires;
create policy "commenter" on commentaires for insert to authenticated
  with check (auteur = auth.uid() and retire = false and peut_commenter(publication_id));

create or replace function controle_commentaire() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is not null then
    if not exists (select 1 from commentaires c where c.id = new.parent_id and c.publication_id = new.publication_id and c.parent_id is null) then
      raise exception 'Réponse impossible : commentaire introuvable.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists controle_commentaire_trg on commentaires;
create trigger controle_commentaire_trg before insert on commentaires for each row execute function controle_commentaire();

create or replace function modifier_commentaire(p_id uuid, p_texte text) returns void
language plpgsql security definer set search_path = public as $$
begin
  p_texte := btrim(coalesce(p_texte, ''));
  if char_length(p_texte) < 1 or char_length(p_texte) > 800 then raise exception 'Le commentaire doit faire entre 1 et 800 caractères.'; end if;
  update commentaires set texte = p_texte, modifie_le = now() where id = p_id and auteur = auth.uid() and not retire;
  if not found then raise exception 'Commentaire introuvable.'; end if;
end $$;
grant execute on function modifier_commentaire(uuid, text) to authenticated;

create or replace function basculer_jaime_commentaire(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid();
begin
  if v_moi is null then raise exception 'Connexion requise.'; end if;
  if exists (select 1 from commentaires_jaimes where commentaire_id = p_id and utilisateur = v_moi) then
    delete from commentaires_jaimes where commentaire_id = p_id and utilisateur = v_moi; return false;
  end if;
  if not exists (select 1 from commentaires c where c.id = p_id and not c.retire) then raise exception 'Commentaire introuvable.'; end if;
  insert into commentaires_jaimes (commentaire_id, utilisateur) values (p_id, v_moi);
  return true;
end $$;
grant execute on function basculer_jaime_commentaire(uuid) to authenticated;

drop function if exists commentaires_publication(uuid);
create or replace function commentaires_publication(p_publication uuid)
returns table (id uuid, texte text, cree_le timestamptz, auteur uuid, auteur_nom text, auteur_photo text, a_moi boolean,
               parent_id uuid, photo_url text, modifie_le timestamptz, nb_jaimes int, jaime boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.texte, c.cree_le, c.auteur,
         coalesce(nullif(trim(concat_ws(' ',
           case when pr.visibilite->>'nom' = 'public' then pr.prenom end,
           case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle'),
         pr.photo_url,
         c.auteur = auth.uid(),
         c.parent_id, c.photo_url, c.modifie_le,
         (select count(*)::int from commentaires_jaimes j where j.commentaire_id = c.id),
         exists (select 1 from commentaires_jaimes j where j.commentaire_id = c.id and j.utilisateur = auth.uid())
  from commentaires c
  left join profils pr on pr.id = c.auteur
  where c.publication_id = p_publication and not c.retire
    and exists (select 1 from fil_publications(1, null, null, null, false, p_publication))
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = c.auteur)
  order by c.cree_le;
$$;
grant execute on function commentaires_publication(uuid) to anon, authenticated;

-- Le fil renvoie audience, modification, mode de commentaires, enregistrement
drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int, lien text, source text, lien_auteur text,
  audience text, modifie_le timestamptz, commentaires_mode text, enregistre boolean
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
         case when p.source = 'article' then '/media?id=' || om.id end,
         p.audience, p.modifie_le, p.commentaires_mode,
         exists (select 1 from publications_enregistrees pe where pe.publication_id = p.id and pe.utilisateur = auth.uid())
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join articles ar on p.source = 'article' and ar.id = p.source_id
  left join organes_media om on om.id = ar.media_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p.audience = 'public' or p.auteur = auth.uid() or (p.audience = 'amis' and auth.uid() is not null and sont_amis(auth.uid(), p.auteur)))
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
