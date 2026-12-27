-- 086 — Espace média M3 : direct et programme (lien YouTube / Facebook / autre lecteur, notification des abonnés).
-- À lancer APRÈS 085 (utilise gere_media et media_visible).

create table if not exists media_directs (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references organes_media(id) on delete cascade,
  titre text not null check (char_length(titre) between 2 and 120),
  description text check (description is null or char_length(description) <= 500),
  url text not null check (url ~* '^https://' and char_length(url) <= 500),
  debut timestamptz not null,
  statut text not null default 'programme' check (statut in ('programme','en_cours','termine')),
  notifie boolean not null default false,
  cree_le timestamptz not null default now()
);
create index if not exists media_directs_media_idx on media_directs (media_id, debut desc);
-- un seul direct en cours à la fois par média
create unique index if not exists media_directs_un_seul on media_directs (media_id) where statut = 'en_cours';

alter table media_directs enable row level security;
drop policy if exists "directs lecture" on media_directs;
drop policy if exists "directs ecriture" on media_directs;
create policy "directs lecture" on media_directs for select using (media_visible(media_id));
create policy "directs ecriture" on media_directs for all to authenticated using (gere_media(media_id)) with check (gere_media(media_id));

-- limite : 200 directs / programmes par média
create or replace function limiter_directs() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from media_directs where media_id = new.media_id) >= 200 then
    raise exception 'Limite de 200 directs atteinte';
  end if;
  return new;
end $$;
drop trigger if exists limiter_directs_t on media_directs;
create trigger limiter_directs_t before insert on media_directs for each row execute function limiter_directs();

-- Quand un direct passe « en cours » : avertir les abonnés (une seule fois)
create or replace function notifier_direct_media() returns trigger language plpgsql security definer set search_path = public as $$
declare v_nom text; v_proprio uuid; r record;
begin
  if new.statut = 'en_cours' and not new.notifie then
    select nom, proprietaire into v_nom, v_proprio from organes_media where id = new.media_id;
    for r in select utilisateur from media_abonnes where media_id = new.media_id limit 5000 loop
      perform notifier(r.utilisateur, 'media_direct', v_proprio, v_nom, '/media?id=' || new.media_id::text || '&onglet=direct');
    end loop;
    update media_directs set notifie = true where id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists notif_media_direct on media_directs;
create trigger notif_media_direct after insert or update of statut on media_directs for each row execute function notifier_direct_media();
