-- 065 — Module 2 « éditeur façon Facebook » : album (10 photos), humeur/activité, identification d'amis,
-- lieu ou église, sondage, programmation (responsables et espaces médias).

alter table publications add column if not exists photos text[] not null default '{}' check (cardinality(photos) <= 10);
alter table publications add column if not exists humeur text check (humeur is null or char_length(humeur) <= 60);
alter table publications add column if not exists identifies uuid[] not null default '{}' check (cardinality(identifies) <= 10);
alter table publications add column if not exists lieu_nom text check (lieu_nom is null or char_length(lieu_nom) <= 100);
alter table publications add column if not exists lieu_tag uuid references lieux(id) on delete set null;
alter table publications add column if not exists sondage jsonb;
alter table publications add column if not exists programme_le timestamptz;
alter table publications drop constraint if exists publications_sondage_valide;
alter table publications add constraint publications_sondage_valide
  check (sondage is null or (jsonb_typeof(sondage) = 'array' and jsonb_array_length(sondage) between 2 and 6));

create table if not exists votes_sondage (
  publication_id uuid not null references publications(id) on delete cascade,
  utilisateur    uuid not null references auth.users(id) on delete cascade,
  choix          int not null check (choix between 0 and 5),
  cree_le        timestamptz not null default now(),
  primary key (publication_id, utilisateur)
);
alter table votes_sondage enable row level security;
drop policy if exists "votes lecture" on votes_sondage;
create policy "votes lecture" on votes_sondage for select to authenticated using (utilisateur = auth.uid());

create or replace function sondage_resume(p_pub uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p.sondage is null then null else jsonb_build_object(
    'options', (select jsonb_agg(jsonb_build_object('texte', o.v, 'nb', (select count(*) from votes_sondage v where v.publication_id = p.id and v.choix = o.i - 1)) order by o.i)
                from jsonb_array_elements_text(p.sondage) with ordinality as o(v, i)),
    'total', (select count(*) from votes_sondage v where v.publication_id = p.id),
    'mon_vote', (select v.choix from votes_sondage v where v.publication_id = p.id and v.utilisateur = auth.uid())) end
  from publications p where p.id = p_pub;
$$;
grant execute on function sondage_resume(uuid) to anon, authenticated;

create or replace function voter_sondage(p_pub uuid, p_choix int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); v_n int;
begin
  if v_moi is null then raise exception 'Connexion requise.'; end if;
  if not exists (select 1 from fil_publications(1, null, null, null, false, p_pub)) then raise exception 'Publication introuvable.'; end if;
  select jsonb_array_length(sondage) into v_n from publications where id = p_pub and sondage is not null;
  if v_n is null or p_choix < 0 or p_choix >= v_n then raise exception 'Choix invalide.'; end if;
  insert into votes_sondage (publication_id, utilisateur, choix) values (p_pub, v_moi, p_choix)
    on conflict (publication_id, utilisateur) do update set choix = excluded.choix;
  return sondage_resume(p_pub);
end $$;
grant execute on function voter_sondage(uuid, int) to authenticated;

-- Contrôles à la création : amis identifiables seulement, programmation réservée, copie de la 1re photo
create or replace function publications_editeur_controle() returns trigger language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  if new.source is not null then return new; end if;
  -- identification : uniquement des amis
  if cardinality(new.identifies) > 0 then
    select coalesce(array_agg(x), '{}') into new.identifies from unnest(new.identifies) x where x <> new.auteur and sont_amis(new.auteur, x);
  end if;
  -- l'album garde la 1re photo dans photo_url
  if cardinality(new.photos) > 0 and new.photo_url is null then new.photo_url := new.photos[1]; end if;
  if new.photo_url is not null and cardinality(new.photos) = 0 then new.photos := array[new.photo_url]; end if;
  if new.sondage is not null and (new.photo_url is not null or new.video_url is not null or new.fond is not null) then
    raise exception 'Un sondage ne se combine pas avec une photo, une vidéo ou un fond coloré.';
  end if;
  -- programmation
  if new.programme_le is not null then
    select exists (select 1 from roles r where r.utilisateur = new.auteur and r.niveau = 'responsable')
        or exists (select 1 from organes_media m where m.proprietaire = new.auteur and m.statut = 'approuve')
        or est_admin() into v_ok;
    if not v_ok then raise exception 'La programmation est réservée aux responsables d''église et aux espaces médias.'; end if;
    if new.programme_le < now() + interval '1 minute' or new.programme_le > now() + interval '60 days' then
      raise exception 'Choisissez une date entre maintenant et 60 jours.';
    end if;
    new.cree_le := new.programme_le;
  end if;
  return new;
end $$;
drop trigger if exists publications_editeur_trg on publications;
create trigger publications_editeur_trg before insert on publications for each row execute function publications_editeur_controle();

-- Notifier les personnes identifiées (une fois la publication visible)
create or replace function notifier_identifies() returns trigger language plpgsql security definer set search_path = public as $$
declare x uuid;
begin
  if cardinality(new.identifies) = 0 or new.audience = 'moi' or (new.programme_le is not null and new.programme_le > now()) then return new; end if;
  foreach x in array new.identifies loop
    perform notifier(x, 'identifie', new.auteur, left(new.texte, 80), '/publication?id=' || new.id::text);
  end loop;
  return new;
end $$;
drop trigger if exists notifier_identifies_trg on publications;
create trigger notifier_identifies_trg after insert on publications for each row execute function notifier_identifies();

-- Pas de notification d'église avant l'heure d'une publication programmée
create or replace function notif_publication_eglise() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; v_nom text;
begin
  if new.lieu_id is null or (new.programme_le is not null and new.programme_le > now()) then return new; end if;
  select nom into v_nom from lieux where id = new.lieu_id;
  for r in select a.utilisateur from abonnements a where a.lieu_id = new.lieu_id and a.utilisateur <> new.auteur limit 2000 loop
    perform notifier(r.utilisateur, 'eglise_publie', null, v_nom, '/publication?id=' || new.id::text);
  end loop;
  return new;
end $$;

-- Le fil renvoie les nouveaux champs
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
  audience text, modifie_le timestamptz, commentaires_mode text, enregistre boolean,
  photos text[], humeur text, identifies jsonb, lieu_etiquette text, lieu_tag uuid, sondage jsonb, programme_le timestamptz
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
         exists (select 1 from publications_enregistrees pe where pe.publication_id = p.id and pe.utilisateur = auth.uid()),
         p.photos, p.humeur,
         (select coalesce(jsonb_agg(jsonb_build_object('id', x, 'nom', nom_public(x))), '[]'::jsonb) from unnest(p.identifies) x),
         coalesce((select l2.nom from lieux l2 where l2.id = p.lieu_tag), p.lieu_nom), p.lieu_tag,
         sondage_resume(p.id), p.programme_le
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join articles ar on p.source = 'article' and ar.id = p.source_id
  left join organes_media om on om.id = ar.media_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p.programme_le is null or p.programme_le <= now() or p.auteur = auth.uid())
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
