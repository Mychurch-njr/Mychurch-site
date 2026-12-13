-- MYCHURCH : module 10, Bible (notes personnelles, historique de lecture, plans de lecture)
-- À exécuter une seule fois dans Supabase > SQL Editor (après 024). Peut être relancé sans risque.
-- Données strictement personnelles : chacun ne voit que les siennes.

create table if not exists notes_bible (
  id          uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references auth.users(id) on delete cascade,
  livre       int not null check (livre between 1 and 66),
  chapitre    int not null check (chapitre >= 1),
  verset      int check (verset is null or verset >= 1),
  texte       text not null check (char_length(texte) between 1 and 2000),
  cree_le     timestamptz not null default now()
);
create index if not exists notes_bible_idx on notes_bible (utilisateur, livre, chapitre);

create table if not exists lecture_bible (
  utilisateur uuid not null references auth.users(id) on delete cascade,
  livre       int not null check (livre between 1 and 66),
  chapitre    int not null check (chapitre >= 1),
  jour        date not null default current_date,
  lu_le       timestamptz not null default now(),
  primary key (utilisateur, livre, chapitre, jour)
);
create index if not exists lecture_bible_recent on lecture_bible (utilisateur, lu_le desc);

create table if not exists plans_suivis (
  utilisateur uuid not null references auth.users(id) on delete cascade,
  plan        text not null check (char_length(plan) between 1 and 40),
  debut       date not null default current_date,
  faits       int[] not null default '{}',
  primary key (utilisateur, plan)
);

alter table notes_bible enable row level security;
alter table lecture_bible enable row level security;
alter table plans_suivis enable row level security;

drop policy if exists "mes notes" on notes_bible;
create policy "mes notes" on notes_bible for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());
drop policy if exists "ma lecture" on lecture_bible;
create policy "ma lecture" on lecture_bible for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());
drop policy if exists "mes plans" on plans_suivis;
create policy "mes plans" on plans_suivis for all to authenticated using (utilisateur = auth.uid()) with check (utilisateur = auth.uid());

-- Limite : 300 notes par personne
create or replace function limiter_notes_bible() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from notes_bible where utilisateur = new.utilisateur) >= 300 then
    raise exception 'Limite atteinte : 300 notes.';
  end if;
  return new;
end $$;
drop trigger if exists limiter_notes_bible on notes_bible;
create trigger limiter_notes_bible before insert on notes_bible for each row execute function limiter_notes_bible();
