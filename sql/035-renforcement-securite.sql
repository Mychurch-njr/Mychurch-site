-- 035 : Renforcement de la sécurité
-- 1) Les liens saisis par les utilisateurs doivent commencer par https:// (contrôle côté base)
-- 2) Les compteurs de vues et de clics ne peuvent plus être gonflés en boucle
-- Sans danger si exécuté plusieurs fois.

-- 1. Contraintes sur les liens (NOT VALID : les anciennes lignes ne bloquent pas, les nouvelles sont contrôlées)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_lieux_url_https') then
    alter table documents_lieux add constraint documents_lieux_url_https check (url ~* '^https://') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'opportunites_lien_https') then
    alter table opportunites add constraint opportunites_lien_https check (lien_externe is null or lien_externe ~* '^https://') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'evenements_video_https') then
    alter table evenements add constraint evenements_video_https check (video_url is null or video_url ~* '^https://') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'medias_url_https') then
    alter table medias add constraint medias_url_https check (url ~* '^https://') not valid;
  end if;
end $$;

-- 2. Limitation des compteurs
create table if not exists limites_compteurs (
  cle   text not null,
  jour  date not null default current_date,
  n     int  not null default 0,
  primary key (cle, jour)
);
alter table limites_compteurs enable row level security;  -- aucune règle : accessible seulement aux fonctions internes

-- Identité approximative de l'appelant : compte connecté, sinon adresse + navigateur
create or replace function empreinte_appelant() returns text
language plpgsql stable security definer set search_path = public as $$
declare h json;
begin
  if auth.uid() is not null then return auth.uid()::text; end if;
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  return md5(coalesce(h->>'x-forwarded-for', '') || '|' || coalesce(h->>'user-agent', ''));
end $$;

-- Retourne vrai si l'appelant peut encore compter (max p_max fois par jour pour cette clé)
create or replace function autoriser_comptage(p_cle text, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  delete from limites_compteurs where jour < current_date - 1;
  insert into limites_compteurs (cle, jour, n) values (p_cle || ':' || empreinte_appelant(), current_date, 1)
  on conflict (cle, jour) do update set n = limites_compteurs.n + 1
  returning n into v;
  return v <= p_max;
end $$;

create or replace function compter_vue(p_lieu uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not autoriser_comptage('vue:' || p_lieu::text, 1) then return; end if;
  update lieux set vues = vues + 1 where id = p_lieu;
end $$;
grant execute on function compter_vue(uuid) to anon, authenticated;

create or replace function pub_compter(p_id uuid, p_clic boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pubs where id = p_id and statut = 'active') then return; end if;
  if not autoriser_comptage((case when p_clic then 'clic:' else 'pub:' end) || p_id::text, case when p_clic then 1 else 3 end) then return; end if;
  if p_clic then update pubs set clics = clics + 1 where id = p_id; else update pubs set vues = vues + 1 where id = p_id; end if;
  insert into pubs_jours (pub, jour, vues, clics) values (p_id, current_date, case when p_clic then 0 else 1 end, case when p_clic then 1 else 0 end)
  on conflict (pub, jour) do update set vues = pubs_jours.vues + excluded.vues, clics = pubs_jours.clics + excluded.clics;
end $$;
grant execute on function pub_compter(uuid, boolean) to anon, authenticated;

revoke all on function autoriser_comptage(text, int) from public, anon, authenticated;
revoke all on function empreinte_appelant() from public, anon, authenticated;
