-- MYCHURCH Kongo : lecteur de story S5 — réactions et liste des vues
-- À exécuter une fois dans Supabase > SQL Editor (après 078).
create table if not exists stories_reactions (
  story_id    uuid not null references stories(id) on delete cascade,
  utilisateur uuid not null references auth.users(id) on delete cascade,
  emoji       text not null check (emoji in ('❤️','🙏','👍','😆','😮','😢')),
  cree_le     timestamptz not null default now(),
  primary key (story_id, utilisateur)
);
alter table stories_reactions enable row level security;   -- accès uniquement par les fonctions

-- Réagir à une story (emoji null = retirer ma réaction)
create or replace function reagir_story(p_id uuid, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not story_visible(p_id) then return; end if;
  if p_emoji is null then
    delete from stories_reactions where story_id = p_id and utilisateur = auth.uid();
  else
    insert into stories_reactions (story_id, utilisateur, emoji) values (p_id, auth.uid(), p_emoji)
    on conflict (story_id, utilisateur) do update set emoji = excluded.emoji, cree_le = now();
  end if;
end $$;
revoke all on function reagir_story(uuid, text) from public, anon;
grant execute on function reagir_story(uuid, text) to authenticated;

-- Qui a vu ma story (et avec quelle réaction) : l'auteur, ou le responsable de l'église pour une story d'église
create or replace function vues_story(p_id uuid)
returns table (utilisateur uuid, nom text, photo text, emoji text, vu_le timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id;
  if not found or auth.uid() is null then return; end if;
  if not (s.auteur = auth.uid() or (s.lieu_id is not null and gere_lieu(s.lieu_id))) then return; end if;
  return query
    select v.utilisateur, nom_public(v.utilisateur), (select pr.photo_url from profils pr where pr.id = v.utilisateur), r.emoji, v.vu_le
    from stories_vues v left join stories_reactions r on r.story_id = v.story_id and r.utilisateur = v.utilisateur
    where v.story_id = p_id
    order by (r.emoji is not null) desc, v.vu_le desc
    limit 200;
end $$;
revoke all on function vues_story(uuid) from public, anon;
grant execute on function vues_story(uuid) to authenticated;
-- RETRAIT : drop function if exists reagir_story(uuid,text), vues_story(uuid); drop table if exists stories_reactions;
