-- MYCHURCH Kongo : création de story S6 — public / amis / personnalisé, « Cacher à… », musique chrétienne
-- À exécuter une fois dans Supabase > SQL Editor (après 079).
alter table stories add column if not exists audience text not null default 'amis';
alter table stories drop constraint if exists stories_audience_ok;
alter table stories add constraint stories_audience_ok check (audience in ('public', 'amis', 'perso'));
alter table stories add column if not exists liste uuid[] not null default '{}';
alter table stories add column if not exists cacher uuid[] not null default '{}';
alter table stories add column if not exists musique jsonb;

-- Qui peut voir une story ? (église : comme avant ; personne : selon l'audience choisie, sans les personnes cachées)
create or replace function story_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from stories s
    where s.id = p_id and s.expire_le > now() and not s.retire
      and (
        (s.lieu_id is not null and exists (select 1 from lieux l where l.id = s.lieu_id and l.statut = 'verifie'))
        or (s.lieu_id is null and (
              (auth.uid() is not null and s.auteur = auth.uid())
              or (not coalesce(auth.uid() = any (s.cacher), false) and (
                    s.audience = 'public'
                    or (auth.uid() is not null and s.audience = 'amis' and sont_amis(s.auteur, auth.uid()))
                    or (auth.uid() is not null and s.audience = 'perso' and auth.uid() = any (s.liste))))))
      )
      and not exists (select 1 from blocages b
                      where (b.bloqueur = auth.uid() and b.bloque = s.auteur) or (b.bloque = auth.uid() and b.bloqueur = s.auteur))
  );
$$;
grant execute on function story_visible(uuid) to anon, authenticated;

-- Publier (remplace l'ancienne version à 4 paramètres)
drop function if exists publier_story(text, text, text, uuid);
create or replace function publier_story(p_chemin text, p_url text, p_legende text default null, p_lieu uuid default null,
  p_audience text default 'amis', p_liste uuid[] default '{}', p_cacher uuid[] default '{}', p_musique jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_aud text := coalesce(p_audience, 'amis'); v_mus jsonb := null;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_chemin is null or p_chemin not like auth.uid()::text || '/%' then raise exception 'Fichier invalide'; end if;
  if v_aud not in ('public', 'amis', 'perso') then raise exception 'Public invalide'; end if;
  if p_lieu is not null then
    if not gere_lieu(p_lieu) then raise exception 'Vous ne gérez pas cette église'; end if;
    v_aud := 'public';
  else
    if est_mineur(auth.uid()) then raise exception 'Les stories ne sont pas disponibles pour les comptes de moins de 18 ans'; end if;
    if v_aud = 'perso' and cardinality(coalesce(p_liste, '{}')) = 0 then raise exception 'Choisissez au moins une personne'; end if;
  end if;
  if cardinality(coalesce(p_liste, '{}')) > 500 or cardinality(coalesce(p_cacher, '{}')) > 500 then raise exception 'Liste trop longue'; end if;
  if p_musique is not null and (p_musique->>'url') ~* '^https://' then
    v_mus := jsonb_build_object('titre', left(coalesce(p_musique->>'titre', ''), 120), 'artiste', left(coalesce(p_musique->>'artiste', ''), 120), 'url', p_musique->>'url');
  end if;
  if (select count(*) from stories where auteur = auth.uid() and cree_le > now() - interval '24 hours') >= 15 then
    raise exception 'Limite de 15 stories par 24 h atteinte';
  end if;
  insert into stories (auteur, lieu_id, chemin, url, legende, audience, liste, cacher, musique)
  values (auth.uid(), p_lieu, p_chemin, p_url, nullif(trim(p_legende), ''), v_aud, case when v_aud = 'perso' then coalesce(p_liste, '{}') else '{}' end, coalesce(p_cacher, '{}'), v_mus)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function publier_story(text, text, text, uuid, text, uuid[], uuid[], jsonb) from public, anon;
grant execute on function publier_story(text, text, text, uuid, text, uuid[], uuid[], jsonb) to authenticated;

-- Barre de stories : amis, personnes suivies, moi et églises ; avec p_auteur : les stories visibles de cette personne (pour son profil)
drop function if exists stories_actives();
create or replace function stories_actives(p_auteur uuid default null)
returns table (cle text, nom text, photo text, est_eglise boolean, lieu_id uuid, auteur uuid, nb int, derniere timestamptz, tout_vu boolean, miniature text)
language sql stable security definer set search_path = public as $$
  with v as (
    select s.*, case when s.lieu_id is not null then 'l:' || s.lieu_id::text else 'u:' || s.auteur::text end as k
    from stories s
    where story_visible(s.id)
      and (
        (p_auteur is null and (
            s.lieu_id is not null or s.auteur = auth.uid()
            or (auth.uid() is not null and (sont_amis(s.auteur, auth.uid())
                 or exists (select 1 from abonnes_profils ap where ap.abonne = auth.uid() and ap.suivi = s.auteur)))))
        or (p_auteur is not null and s.lieu_id is null and s.auteur = p_auteur)
      )
  )
  select v.k,
         case when max(v.lieu_id::text) is not null then (select l.nom from lieux l where l.id = max(v.lieu_id::text)::uuid)
              else nom_public(max(v.auteur::text)::uuid) end,
         case when max(v.lieu_id::text) is not null then (select l.photo_url from lieux l where l.id = max(v.lieu_id::text)::uuid)
              else (select pr.photo_url from profils pr where pr.id = max(v.auteur::text)::uuid and pr.visibilite->>'photo' = 'public') end,
         max(v.lieu_id::text) is not null,
         max(v.lieu_id::text)::uuid,
         max(v.auteur::text)::uuid,
         count(*)::int,
         max(v.cree_le),
         coalesce(bool_and(v.auteur = auth.uid() or exists (select 1 from stories_vues sv where sv.story_id = v.id and sv.utilisateur = auth.uid())), false),
         (array_agg(v.url order by v.cree_le desc))[1]
  from v group by v.k
  order by 9 asc, 8 desc
  limit 60;
$$;
grant execute on function stories_actives(uuid) to anon, authenticated;

-- Contenu d'un groupe : ajoute la musique
drop function if exists stories_groupe(text);
create or replace function stories_groupe(p_cle text)
returns table (id uuid, url text, legende text, cree_le timestamptz, expire_le timestamptz, vu boolean, peut_gerer boolean, nb_vues int, musique jsonb)
language sql stable security definer set search_path = public as $$
  select s.id, s.url, s.legende, s.cree_le, s.expire_le,
         (s.auteur = auth.uid() or exists (select 1 from stories_vues sv where sv.story_id = s.id and sv.utilisateur = auth.uid())),
         (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))),
         case when s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))
              then (select count(*)::int from stories_vues sv where sv.story_id = s.id) end,
         s.musique
  from stories s
  where story_visible(s.id)
    and (case when s.lieu_id is not null then 'l:' || s.lieu_id::text else 'u:' || s.auteur::text end) = p_cle
  order by s.cree_le asc;
$$;
grant execute on function stories_groupe(text) to anon, authenticated;
-- RETRAIT : restaurer les versions de sql/044 et sql/051 (story_visible, publier_story, stories_actives, stories_groupe) ; alter table stories drop column if exists audience, drop column if exists liste, drop column if exists cacher, drop column if exists musique;
