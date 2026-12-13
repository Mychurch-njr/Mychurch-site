-- MYCHURCH module 13 : espace jeunesse et enfants + protection des mineurs
-- À exécuter une fois dans Supabase > SQL Editor (après 030).
-- Principes : contenus choisis par l'administrateur uniquement, aucune photo ni discussion publique d'enfant dans cet espace,
-- et messagerie privée fermée aux comptes dont la date de naissance indique moins de 18 ans.

create table if not exists contenus_jeunesse (
  id       uuid primary key default gen_random_uuid(),
  tranche  text not null check (tranche in ('enfants', 'ados', 'jeunes')),
  type     text not null check (type in ('meditation', 'enseignement', 'chant', 'histoire', 'activite', 'video')),
  titre    text not null check (char_length(titre) between 3 and 120),
  texte    text check (char_length(texte) <= 4000),
  url      text check (url is null or url ~* '^https://'),
  publie   boolean not null default true,
  cree_le  timestamptz not null default now()
);
create table if not exists quiz_jeunesse (
  id         uuid primary key default gen_random_uuid(),
  tranche    text not null check (tranche in ('enfants', 'ados', 'jeunes')),
  question   text not null check (char_length(question) between 5 and 300),
  options    text[] not null check (array_length(options, 1) between 2 and 5),
  bonne      int not null check (bonne >= 0),
  explication text check (char_length(explication) <= 400),
  cree_le    timestamptz not null default now(),
  check (bonne < array_length(options, 1))
);
create table if not exists jeunesse_signalements (
  id          uuid primary key default gen_random_uuid(),
  contenu     uuid references contenus_jeunesse(id) on delete cascade,
  utilisateur uuid references auth.users(id) on delete set null,
  raison      text check (char_length(raison) <= 300),
  cree_le     timestamptz not null default now()
);
alter table contenus_jeunesse enable row level security;
alter table quiz_jeunesse enable row level security;
alter table jeunesse_signalements enable row level security;

drop policy if exists "jeunesse lecture" on contenus_jeunesse;
drop policy if exists "jeunesse admin" on contenus_jeunesse;
drop policy if exists "quiz jeunesse lecture" on quiz_jeunesse;
drop policy if exists "quiz jeunesse admin" on quiz_jeunesse;
drop policy if exists "signal jeunesse ajout" on jeunesse_signalements;
drop policy if exists "signal jeunesse admin" on jeunesse_signalements;
create policy "jeunesse lecture" on contenus_jeunesse for select using (publie or est_admin());
create policy "jeunesse admin" on contenus_jeunesse for all to authenticated using (est_admin()) with check (est_admin());
create policy "quiz jeunesse lecture" on quiz_jeunesse for select using (true);
create policy "quiz jeunesse admin" on quiz_jeunesse for all to authenticated using (est_admin()) with check (est_admin());
create policy "signal jeunesse ajout" on jeunesse_signalements for insert to authenticated with check (utilisateur = auth.uid());
create policy "signal jeunesse admin" on jeunesse_signalements for select to authenticated using (est_admin());

-- Protection : un compte dont la date de naissance indique moins de 18 ans
create or replace function est_mineur(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profils where id = p_id and naissance is not null and naissance > (current_date - interval '18 years'));
$$;

-- Pas de conversation privée ni de groupe pour un mineur, et personne ne peut en ouvrir une avec lui
create or replace function proteger_conversation() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('prive', 'groupe') and auth.uid() is not null and est_mineur(auth.uid()) then
    raise exception 'La messagerie privée est réservée aux personnes majeures. Vous pouvez écrire à une église depuis sa fiche.';
  end if;
  return new;
end $$;
drop trigger if exists proteger_conv on conversations;
create trigger proteger_conv before insert on conversations for each row execute function proteger_conversation();

create or replace function proteger_participant() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  select type into t from conversations where id = new.conversation_id;
  if t in ('prive', 'groupe') and est_mineur(new.utilisateur) then
    raise exception 'Vous ne pouvez pas écrire à cette personne.';
  end if;
  return new;
end $$;
drop trigger if exists proteger_part on participants;
create trigger proteger_part before insert on participants for each row execute function proteger_participant();

-- Contenus de départ (modifiables par l'administrateur)
insert into quiz_jeunesse (tranche, question, options, bonne, explication)
select * from (values
 ('enfants', 'Qui a construit l’arche ?', array['Moïse', 'Noé', 'Abraham'], 1, 'Dieu a demandé à Noé de construire une arche pour sauver sa famille et les animaux.'),
 ('enfants', 'Combien de disciples Jésus a-t-il choisis ?', array['7', '12', '40'], 1, 'Jésus a choisi douze disciples pour le suivre.'),
 ('enfants', 'Qui a vaincu le géant Goliath ?', array['David', 'Samson', 'Pierre'], 0, 'Le jeune David a vaincu Goliath avec l’aide de Dieu.'),
 ('enfants', 'Dans quelle ville Jésus est-il né ?', array['Jérusalem', 'Nazareth', 'Bethléem'], 2, 'Jésus est né à Bethléem.'),
 ('enfants', 'Qui a été protégé dans la fosse aux lions ?', array['Daniel', 'Joseph', 'Élie'], 0, 'Dieu a protégé Daniel dans la fosse aux lions.'),
 ('ados', 'Combien de livres compte la Bible protestante ?', array['39', '66', '73'], 1, '39 livres dans l’Ancien Testament et 27 dans le Nouveau, soit 66.'),
 ('ados', 'Quel est le premier livre de la Bible ?', array['Exode', 'Genèse', 'Psaumes'], 1, 'La Genèse raconte les commencements.'),
 ('ados', 'Qui a écrit la plupart des lettres du Nouveau Testament ?', array['Pierre', 'Jean', 'Paul'], 2, 'L’apôtre Paul a écrit treize lettres.'),
 ('ados', 'Lequel n’est PAS un fruit de l’Esprit (Galates 5) ?', array['La joie', 'La paix', 'La richesse'], 2, 'Le fruit de l’Esprit : amour, joie, paix, patience, bonté, fidélité, douceur, maîtrise de soi.'),
 ('jeunes', 'Dans quel livre trouve-t-on « Je puis tout par celui qui me fortifie » ?', array['Philippiens', 'Romains', 'Jacques'], 0, 'Philippiens 4.13.')
) as v(tranche, question, options, bonne, explication)
where not exists (select 1 from quiz_jeunesse);

insert into contenus_jeunesse (tranche, type, titre, texte)
select * from (values
 ('enfants', 'meditation', 'Dieu prend soin de moi', 'Dieu aime chaque enfant. Quand j’ai peur, je peux lui parler comme à un ami. Prière : « Seigneur, merci de prendre soin de moi. Amen. » À lire avec un adulte : Psaume 23.'),
 ('enfants', 'activite', 'Dessine ton verset', 'Choisis un verset que tu aimes, écris-le sur une feuille et dessine ce qu’il te fait penser. Montre ton dessin à ta famille.'),
 ('ados', 'meditation', 'Ma valeur vient de Dieu', 'Dieu ne m’aime pas à cause de mes notes ou de mon apparence. Je suis précieux à ses yeux. Pour y penser : Psaume 139.14.'),
 ('ados', 'enseignement', 'Bien choisir ses amis', 'Les amis influencent nos choix. Cherche des amis qui t’encouragent à faire le bien, et parle à un adulte de confiance si tu es mal à l’aise. Pour y penser : Proverbes 13.20.'),
 ('jeunes', 'meditation', 'Servir là où je suis', 'Servir Dieu ne commence pas plus tard : à l’école, au travail et dans mon quartier, je peux aider concrètement. Pour y penser : 1 Timothée 4.12.')
) as v(tranche, type, titre, texte)
where not exists (select 1 from contenus_jeunesse);
