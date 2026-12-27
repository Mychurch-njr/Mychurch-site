-- 088 — Espace média M5 : équipe (rédacteur, modérateur, analyste) + boîte de réception de la page.
-- À lancer APRÈS 085 et 087.

create table if not exists media_equipe (
  media_id uuid not null references organes_media(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('redacteur','moderateur','analyste')),
  cree_le timestamptz not null default now(),
  primary key (media_id, utilisateur)
);
alter table media_equipe enable row level security;   -- accès par fonctions uniquement

-- Rôle de la personne connectée sur un média : proprietaire, redacteur, moderateur, analyste ou null (l'administrateur compte comme propriétaire)
create or replace function role_media(p_media uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then null
    when est_admin() or exists (select 1 from organes_media m where m.id = p_media and m.proprietaire = auth.uid()) then 'proprietaire'
    else (select e.role from media_equipe e where e.media_id = p_media and e.utilisateur = auth.uid())
  end;
$$;
grant execute on function role_media(uuid) to anon, authenticated;

-- Contenus (émissions, albums, directs, articles) : propriétaire, administrateur ou rédacteur
create or replace function gere_media(p_media uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(role_media(p_media) in ('proprietaire','redacteur'), false);
$$;
grant execute on function gere_media(uuid) to anon, authenticated;

-- Réponses aux avis, commentaires, messages : propriétaire, administrateur ou modérateur
create or replace function peut_moderer_media(p_media uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(role_media(p_media) in ('proprietaire','moderateur'), false);
$$;
grant execute on function peut_moderer_media(uuid) to anon, authenticated;

-- Articles : les rédacteurs publient et modifient comme le propriétaire
drop policy if exists "articles creation" on articles;
create policy "articles creation" on articles for insert to authenticated
  with check (gere_media(media_id) and exists (select 1 from organes_media m where m.id = media_id and m.statut = 'approuve') and statut = 'publie' and note_admin is null);
drop policy if exists "articles modification" on articles;
create policy "articles modification" on articles for update to authenticated
  using (gere_media(media_id) and statut = 'publie') with check (gere_media(media_id) and statut = 'publie');
drop policy if exists "articles suppression" on articles;
create policy "articles suppression" on articles for delete to authenticated using (gere_media(media_id));

create or replace function repondre_avis(p_avis uuid, p_texte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_texte text := nullif(trim(coalesce(p_texte, '')), ''); v_media uuid; v_auteur uuid; v_nom text;
begin
  if v_texte is not null and char_length(v_texte) > 1000 then raise exception 'Réponse trop longue'; end if;
  select media_id, auteur into v_media, v_auteur from media_avis where id = p_avis;
  if v_media is null or not peut_moderer_media(v_media) then raise exception 'Action impossible'; end if;
  update media_avis set reponse = v_texte, reponse_le = case when v_texte is null then null else now() end where id = p_avis;
  if v_texte is not null then
    select nom into v_nom from organes_media where id = v_media;
    perform notifier(v_auteur, 'media_avis_reponse', null, v_nom, '/media?id=' || v_media::text || '&onglet=avis');
  end if;
end $$;
grant execute on function repondre_avis(uuid, text) to authenticated;

create or replace function retirer_commentaire_article(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update articles_commentaires c set retire = true
  where c.id = p_id and (c.auteur = auth.uid() or est_admin()
        or exists (select 1 from articles a where a.id = c.article_id and peut_moderer_media(a.media_id)));
end $$;
grant execute on function retirer_commentaire_article(uuid) to authenticated;

-- Équipe -------------------------------------------------------------------
create or replace function equipe_media(p_media uuid)
returns table (utilisateur uuid, nom text, photo_url text, role text)
language sql stable security definer set search_path = public as $$
  select e.utilisateur, nom_public(e.utilisateur),
         (select case when pr.visibilite->>'photo' = 'public' then pr.photo_url end from profils pr where pr.id = e.utilisateur), e.role
  from media_equipe e where e.media_id = p_media and role_media(p_media) = 'proprietaire' order by e.cree_le;
$$;
grant execute on function equipe_media(uuid) to authenticated;

create or replace function ajouter_equipe_media(p_media uuid, p_utilisateur uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid;
begin
  if role_media(p_media) is distinct from 'proprietaire' then raise exception 'Action réservée au propriétaire'; end if;
  if p_role not in ('redacteur','moderateur','analyste') then raise exception 'Rôle invalide'; end if;
  select nom, proprietaire into v_nom, v_proprio from organes_media where id = p_media;
  if p_utilisateur = v_proprio then raise exception 'Le propriétaire a déjà tous les droits'; end if;
  if not exists (select 1 from auth.users where id = p_utilisateur) then raise exception 'Personne introuvable'; end if;
  if (select count(*) from media_equipe where media_id = p_media) >= 20 and not exists (select 1 from media_equipe where media_id = p_media and utilisateur = p_utilisateur) then
    raise exception 'Équipe limitée à 20 personnes';
  end if;
  insert into media_equipe (media_id, utilisateur, role) values (p_media, p_utilisateur, p_role)
  on conflict (media_id, utilisateur) do update set role = excluded.role;
  perform notifier(p_utilisateur, 'media_equipe', v_proprio, v_nom || '|' || p_role, '/equipe-media?id=' || p_media::text);
end $$;
grant execute on function ajouter_equipe_media(uuid, uuid, text) to authenticated;

create or replace function retirer_equipe_media(p_media uuid, p_utilisateur uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if role_media(p_media) = 'proprietaire' or p_utilisateur = auth.uid() then
    delete from media_equipe where media_id = p_media and utilisateur = p_utilisateur;
  end if;
end $$;
grant execute on function retirer_equipe_media(uuid, uuid) to authenticated;

-- Les médias où je suis dans l'équipe
create or replace function mes_medias_equipe()
returns table (media_id uuid, nom text, role text)
language sql stable security definer set search_path = public as $$
  select e.media_id, m.nom, e.role from media_equipe e join organes_media m on m.id = e.media_id
  where e.utilisateur = auth.uid() and m.statut = 'approuve' order by m.nom;
$$;
grant execute on function mes_medias_equipe() to authenticated;

-- Boîte de réception de la page -----------------------------------------------
create table if not exists media_conversations (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  apercu text,
  dernier_message timestamptz not null default now(),
  non_lu_equipe boolean not null default true,
  non_lu_utilisateur boolean not null default false,
  unique (media_id, utilisateur)
);
create table if not exists media_messages (
  id uuid primary key default gen_random_uuid(),
  conv_id uuid not null references media_conversations(id) on delete cascade,
  auteur uuid not null references auth.users(id) on delete cascade,
  de_equipe boolean not null default false,
  texte text not null check (char_length(texte) between 1 and 2000),
  cree_le timestamptz not null default now()
);
create index if not exists media_messages_conv_idx on media_messages (conv_id, cree_le);
alter table media_conversations enable row level security;
alter table media_messages enable row level security;   -- accès par fonctions uniquement

create or replace function ecrire_au_media(p_media uuid, p_texte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_texte text := trim(coalesce(p_texte, '')); v_proprio uuid; v_nom text; v_conv uuid; r record;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if char_length(v_texte) < 1 or char_length(v_texte) > 2000 then raise exception 'Message de 1 à 2000 caractères'; end if;
  select proprietaire, nom into v_proprio, v_nom from organes_media where id = p_media and statut = 'approuve';
  if v_nom is null then raise exception 'Média introuvable'; end if;
  if role_media(p_media) is not null then raise exception 'Vous faites partie de ce média'; end if;
  if exists (select 1 from blocages b where b.bloqueur = v_proprio and b.bloque = auth.uid()) then raise exception 'Action impossible'; end if;
  if (select count(*) from media_messages where auteur = auth.uid() and cree_le > now() - interval '1 hour') >= 20 then raise exception 'Trop de messages, réessayez plus tard'; end if;
  insert into media_conversations (media_id, utilisateur, apercu, dernier_message, non_lu_equipe)
  values (p_media, auth.uid(), left(v_texte, 120), now(), true)
  on conflict (media_id, utilisateur) do update set apercu = left(v_texte, 120), dernier_message = now(), non_lu_equipe = true
  returning id into v_conv;
  insert into media_messages (conv_id, auteur, de_equipe, texte) values (v_conv, auth.uid(), false, v_texte);
  for r in select v_proprio as u union select utilisateur from media_equipe where media_id = p_media and role = 'moderateur' loop
    perform notifier(r.u, 'media_message', auth.uid(), v_nom, '/equipe-media?id=' || p_media::text);
  end loop;
end $$;
grant execute on function ecrire_au_media(uuid, text) to authenticated;

create or replace function repondre_conversation_media(p_conv uuid, p_texte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_texte text := trim(coalesce(p_texte, '')); v_media uuid; v_user uuid; v_nom text;
begin
  if char_length(v_texte) < 1 or char_length(v_texte) > 2000 then raise exception 'Message de 1 à 2000 caractères'; end if;
  select media_id, utilisateur into v_media, v_user from media_conversations where id = p_conv;
  if v_media is null or not peut_moderer_media(v_media) then raise exception 'Action impossible'; end if;
  insert into media_messages (conv_id, auteur, de_equipe, texte) values (p_conv, auth.uid(), true, v_texte);
  update media_conversations set apercu = left(v_texte, 120), dernier_message = now(), non_lu_utilisateur = true, non_lu_equipe = false where id = p_conv;
  select nom into v_nom from organes_media where id = v_media;
  perform notifier(v_user, 'media_reponse', null, v_nom, '/media?id=' || v_media::text || '&message=1');
end $$;
grant execute on function repondre_conversation_media(uuid, text) to authenticated;

create or replace function conversations_media(p_media uuid)
returns table (id uuid, utilisateur uuid, nom text, photo_url text, apercu text, dernier_message timestamptz, non_lu boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.utilisateur, nom_public(c.utilisateur),
         (select case when pr.visibilite->>'photo' = 'public' then pr.photo_url end from profils pr where pr.id = c.utilisateur),
         c.apercu, c.dernier_message, c.non_lu_equipe
  from media_conversations c where c.media_id = p_media and peut_moderer_media(p_media)
  order by c.dernier_message desc limit 100;
$$;
grant execute on function conversations_media(uuid) to authenticated;

-- Messages vus par l'équipe (marque la conversation comme lue)
create or replace function messages_conversation_media(p_conv uuid)
returns table (id uuid, de_equipe boolean, nom text, texte text, cree_le timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_media uuid;
begin
  select media_id into v_media from media_conversations where media_conversations.id = p_conv;
  if v_media is null or not peut_moderer_media(v_media) then return; end if;
  update media_conversations set non_lu_equipe = false where media_conversations.id = p_conv;
  return query select m.id, m.de_equipe, nom_public(m.auteur), m.texte, m.cree_le from media_messages m where m.conv_id = p_conv order by m.cree_le limit 300;
end $$;
grant execute on function messages_conversation_media(uuid) to authenticated;

-- Messages vus par l'utilisateur avec le média (les réponses sont signées du média)
create or replace function messages_avec_media(p_media uuid)
returns table (id uuid, de_equipe boolean, texte text, cree_le timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_conv uuid;
begin
  select c.id into v_conv from media_conversations c where c.media_id = p_media and c.utilisateur = auth.uid();
  if v_conv is null then return; end if;
  update media_conversations set non_lu_utilisateur = false where media_conversations.id = v_conv;
  return query select m.id, m.de_equipe, m.texte, m.cree_le from media_messages m where m.conv_id = v_conv order by m.cree_le limit 300;
end $$;
grant execute on function messages_avec_media(uuid) to authenticated;
