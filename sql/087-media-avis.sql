-- 087 — Espace média M4 : avis 1 à 5 étoiles avec texte, réponse du média. À lancer APRÈS 085.

create table if not exists media_avis (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  auteur uuid not null references auth.users(id) on delete cascade,
  note int not null check (note between 1 and 5),
  texte text check (texte is null or char_length(texte) <= 1000),
  reponse text check (reponse is null or char_length(reponse) <= 1000),
  reponse_le timestamptz,
  retire boolean not null default false,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  unique (media_id, auteur)
);
create index if not exists media_avis_media_idx on media_avis (media_id, cree_le desc);
alter table media_avis enable row level security;   -- aucun accès direct : tout passe par les fonctions

create or replace function donner_avis(p_media uuid, p_note int, p_texte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_texte text := nullif(trim(coalesce(p_texte, '')), ''); v_proprio uuid; v_nom text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_note is null or p_note < 1 or p_note > 5 then raise exception 'Note de 1 à 5'; end if;
  if v_texte is not null and char_length(v_texte) > 1000 then raise exception 'Avis trop long'; end if;
  select proprietaire, nom into v_proprio, v_nom from organes_media where id = p_media and statut = 'approuve';
  if v_nom is null then raise exception 'Média introuvable'; end if;
  if v_proprio = auth.uid() then raise exception 'Vous ne pouvez pas noter votre propre page'; end if;
  if exists (select 1 from blocages b where (b.bloqueur = v_proprio and b.bloque = auth.uid())) then raise exception 'Action impossible'; end if;
  insert into media_avis (media_id, auteur, note, texte) values (p_media, auth.uid(), p_note, v_texte)
  on conflict (media_id, auteur) do update set note = excluded.note, texte = excluded.texte, retire = false, modifie_le = now();
  perform notifier(v_proprio, 'media_avis', auth.uid(), v_nom, '/media?id=' || p_media::text || '&onglet=avis');
end $$;
grant execute on function donner_avis(uuid, int, text) to authenticated;

create or replace function retirer_avis(p_avis uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from media_avis where id = p_avis and (auteur = auth.uid() or est_admin());
end $$;
grant execute on function retirer_avis(uuid) to authenticated;

create or replace function repondre_avis(p_avis uuid, p_texte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_texte text := nullif(trim(coalesce(p_texte, '')), ''); v_media uuid; v_auteur uuid; v_nom text;
begin
  if v_texte is not null and char_length(v_texte) > 1000 then raise exception 'Réponse trop longue'; end if;
  select media_id, auteur into v_media, v_auteur from media_avis where id = p_avis;
  if v_media is null or not gere_media(v_media) then raise exception 'Action impossible'; end if;
  update media_avis set reponse = v_texte, reponse_le = case when v_texte is null then null else now() end where id = p_avis;
  if v_texte is not null then
    select nom into v_nom from organes_media where id = v_media;
    perform notifier(v_auteur, 'media_avis_reponse', null, v_nom, '/media?id=' || v_media::text || '&onglet=avis');
  end if;
end $$;
grant execute on function repondre_avis(uuid, text) to authenticated;

create or replace function avis_media(p_media uuid)
returns table (id uuid, auteur uuid, nom text, photo_url text, note int, texte text, reponse text, reponse_le timestamptz, cree_le timestamptz, peut_retirer boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.auteur, nom_public(a.auteur),
         (select case when pr.visibilite->>'photo' = 'public' then pr.photo_url end from profils pr where pr.id = a.auteur),
         a.note, a.texte, a.reponse, a.reponse_le, a.cree_le, (a.auteur = auth.uid() or est_admin())
  from media_avis a
  where a.media_id = p_media and not a.retire and media_visible(p_media)
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = a.auteur) or (b.bloqueur = a.auteur and b.bloque = auth.uid()))
  order by (a.auteur = auth.uid()) desc, a.cree_le desc limit 200;
$$;
grant execute on function avis_media(uuid) to anon, authenticated;

create or replace function avis_resume(p_media uuid)
returns table (nb int, moyenne numeric, n1 int, n2 int, n3 int, n4 int, n5 int)
language sql stable security definer set search_path = public as $$
  select count(*)::int, coalesce(round(avg(note)::numeric, 1), 0),
         count(*) filter (where note = 1)::int, count(*) filter (where note = 2)::int, count(*) filter (where note = 3)::int,
         count(*) filter (where note = 4)::int, count(*) filter (where note = 5)::int
  from media_avis where media_id = p_media and not retire and media_visible(p_media);
$$;
grant execute on function avis_resume(uuid) to anon, authenticated;
