-- 066 — Module 3 « publications façon Facebook » : 6 réactions, liste de qui a réagi, repartage avec commentaire,
-- fil « Pour vous » classé (engagement + proximité + fraîcheur).

alter table jaimes add column if not exists reaction text not null default 'jaime' check (reaction in ('jaime', 'adore', 'haha', 'wow', 'triste', 'grr'));
alter table publications add column if not exists partage_de uuid references publications(id) on delete set null;
create index if not exists publications_partage_idx on publications (partage_de);

create or replace function reagir(p_pub uuid, p_type text) returns text
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); v_actuel text;
begin
  if v_moi is null then raise exception 'Connexion requise.'; end if;
  if not exists (select 1 from fil_publications(1, null, null, null, false, p_pub)) then raise exception 'Publication introuvable.'; end if;
  select reaction into v_actuel from jaimes where publication_id = p_pub and utilisateur = v_moi;
  if p_type is null or p_type = v_actuel then
    delete from jaimes where publication_id = p_pub and utilisateur = v_moi; return null;
  end if;
  if p_type not in ('jaime', 'adore', 'haha', 'wow', 'triste', 'grr') then raise exception 'Réaction inconnue.'; end if;
  if v_actuel is null then insert into jaimes (publication_id, utilisateur, reaction) values (p_pub, v_moi, p_type);
  else update jaimes set reaction = p_type where publication_id = p_pub and utilisateur = v_moi; end if;
  return p_type;
end $$;
grant execute on function reagir(uuid, text) to authenticated;

create or replace function reactions_publication(p_pub uuid)
returns table (utilisateur uuid, nom text, photo_url text, reaction text)
language sql stable security definer set search_path = public as $$
  select j.utilisateur, nom_public(j.utilisateur), pr.photo_url, j.reaction
  from jaimes j left join profils pr on pr.id = j.utilisateur
  where j.publication_id = p_pub
    and exists (select 1 from fil_publications(1, null, null, null, false, p_pub))
    and not est_mineur(j.utilisateur)
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = j.utilisateur) or (b.bloqueur = j.utilisateur and b.bloque = auth.uid()))
  order by j.cree_le desc limit 200;
$$;
grant execute on function reactions_publication(uuid) to anon, authenticated;

-- Résumé de la publication d'origine d'un repartage
create or replace function partage_resume(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when p_id is null then null
    when o.id is null or o.retire or o.audience <> 'public' or (o.programme_le is not null and o.programme_le > now()) then jsonb_build_object('indisponible', true)
    else jsonb_build_object('id', o.id, 'texte', o.texte, 'photo_url', o.photo_url, 'photos', to_jsonb(o.photos), 'fond', o.fond, 'cree_le', o.cree_le,
           'auteur', o.auteur, 'lieu_id', o.lieu_id, 'lien', o.lien,
           'auteur_nom', case when o.source = 'pub' then 'Publicité'
                              when o.source = 'article' then (select om.nom from articles ar join organes_media om on om.id = ar.media_id where ar.id = o.source_id)
                              when o.lieu_id is not null then (select l.nom from lieux l where l.id = o.lieu_id)
                              else coalesce(nullif(trim(concat_ws(' ', case when pr.visibilite->>'nom' = 'public' then pr.prenom end, case when pr.visibilite->>'nom' = 'public' then pr.nom end)), ''), 'Un fidèle') end,
           'auteur_photo', case when o.source = 'pub' then null
                                when o.source = 'article' then (select om.logo_url from articles ar join organes_media om on om.id = ar.media_id where ar.id = o.source_id)
                                when o.lieu_id is not null then (select l.photo_url from lieux l where l.id = o.lieu_id)
                                when pr.visibilite->>'photo' = 'public' then pr.photo_url end)
    end
  from (select p_id as pid) x
  left join publications o on o.id = x.pid
  left join profils pr on pr.id = o.auteur;
$$;
grant execute on function partage_resume(uuid) to anon, authenticated;

-- Repartager sur son profil, avec un commentaire
create or replace function partager_publication(p_pub uuid, p_texte text, p_audience text default 'public') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_moi uuid := auth.uid(); o publications%rowtype; v_id uuid;
begin
  if v_moi is null then raise exception 'Connexion requise.'; end if;
  select * into o from publications where id = p_pub and not retire;
  if not found or o.audience <> 'public' or (o.programme_le is not null and o.programme_le > now()) then raise exception 'Cette publication ne peut pas être partagée.'; end if;
  if o.partage_de is not null then select * into o from publications where id = o.partage_de and not retire and audience = 'public'; if not found then raise exception 'Cette publication ne peut pas être partagée.'; end if; end if;
  if exists (select 1 from blocages b where (b.bloqueur = v_moi and b.bloque = o.auteur) or (b.bloqueur = o.auteur and b.bloque = v_moi)) then raise exception 'Partage impossible.'; end if;
  p_texte := left(btrim(coalesce(p_texte, '')), 2000);
  if p_texte = '' then p_texte := '↻'; end if;
  if p_audience not in ('public', 'amis', 'moi') then p_audience := 'public'; end if;
  insert into publications (auteur, texte, type, audience, partage_de) values (v_moi, p_texte, 'publication', p_audience, o.id) returning id into v_id;
  perform notifier(o.auteur, 'partage', v_moi, left(o.texte, 80), '/publication?id=' || v_id::text);
  return v_id;
end $$;
grant execute on function partager_publication(uuid, text, text) to authenticated;

drop function if exists fil_publications(int, timestamptz, uuid, uuid, boolean, uuid);
create or replace function fil_publications(
  p_limite int default 20, p_avant timestamptz default null,
  p_lieu uuid default null, p_auteur uuid default null, p_suivis boolean default false, p_id uuid default null,
  p_tri text default 'recent', p_decalage int default 0
)
returns table (
  id uuid, type text, texte text, photo_url text, cree_le timestamptz, auteur uuid,
  auteur_nom text, auteur_photo text, lieu_id uuid, lieu_nom text, lieu_verifie boolean,
  nb_jaimes int, nb_commentaires int, jaime boolean, a_moi boolean,
  video_url text, video_poster text, video_duree int, fond int, lien text, source text, lien_auteur text,
  audience text, modifie_le timestamptz, commentaires_mode text, enregistre boolean,
  photos text[], humeur text, identifies jsonb, lieu_etiquette text, lieu_tag uuid, sondage jsonb, programme_le timestamptz,
  ma_reaction text, reactions jsonb, partage jsonb, nb_partages int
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
         sondage_resume(p.id), p.programme_le,
         (select j.reaction from jaimes j where j.publication_id = p.id and j.utilisateur = auth.uid()),
         (select coalesce(jsonb_object_agg(r.reaction, r.n), '{}'::jsonb) from (select j.reaction, count(*)::int as n from jaimes j where j.publication_id = p.id group by j.reaction) r),
         partage_resume(p.partage_de),
         (select count(*)::int from publications s where s.partage_de = p.id and not s.retire)
  from publications p
  left join lieux l on l.id = p.lieu_id
  left join articles ar on p.source = 'article' and ar.id = p.source_id
  left join organes_media om on om.id = ar.media_id
  left join profils pr on pr.id = p.auteur
  where not p.retire
    and (p.programme_le is null or p.programme_le <= now() or p.auteur = auth.uid())
    and (p.audience = 'public' or p.auteur = auth.uid() or (p.audience = 'amis' and auth.uid() is not null and sont_amis(auth.uid(), p.auteur)))
    and (p_id is null or p.id = p_id)
    and (p_tri <> 'pour_vous' or p_id is not null or p.cree_le > now() - interval '30 days')
    and (p_avant is null or p.cree_le < p_avant)
    and (p_lieu is null or p.lieu_id = p_lieu)
    and (p_auteur is null or p.auteur = p_auteur)
    and (not p_suivis or p.lieu_id in (select a.lieu_id from abonnements a where a.utilisateur = auth.uid())
         or p.auteur in (select ap.suivi from abonnes_profils ap where ap.abonne = auth.uid()))
    and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = p.auteur)
    and not exists (select 1 from masques m where m.utilisateur = auth.uid() and m.publication_id = p.id)
  order by case when p_tri = 'pour_vous' then
      ((select count(*) from jaimes j where j.publication_id = p.id) + 2 * (select count(*) from commentaires c where c.publication_id = p.id and not c.retire)
        + 3 * (select count(*) from publications s where s.partage_de = p.id) + 1)
      / power(extract(epoch from (now() - p.cree_le)) / 3600 + 2, 1.3)
      * case when auth.uid() is not null and p.auteur <> auth.uid() and (sont_amis(auth.uid(), p.auteur)
              or p.auteur in (select ap.suivi from abonnes_profils ap where ap.abonne = auth.uid())
              or p.lieu_id in (select a.lieu_id from abonnements a where a.utilisateur = auth.uid())) then 2.5 else 1 end
    else 0 end desc,
    p.cree_le desc
  offset greatest(coalesce(p_decalage, 0), 0)
  limit least(greatest(p_limite, 1), 50);
$$;
grant execute on function fil_publications(int, timestamptz, uuid, uuid, boolean, uuid, text, int) to anon, authenticated;
