-- MYCHURCH : correction de la suppression (publications, commentaires, messages)
-- Cause : ces tables n'avaient aucune règle de lecture, donc la base ne « voyait » pas la ligne à supprimer.
-- Chacun peut lire ses propres lignes (la lecture publique continue de passer par les fonctions).

drop policy if exists "lire ses publications" on publications;
create policy "lire ses publications" on publications for select to authenticated using (auteur = auth.uid() or est_admin());
drop policy if exists "admin supprime publication" on publications;
create policy "admin supprime publication" on publications for delete to authenticated using (est_admin());

drop policy if exists "lire ses commentaires" on commentaires;
create policy "lire ses commentaires" on commentaires for select to authenticated using (auteur = auth.uid() or est_admin());
drop policy if exists "admin supprime commentaire" on commentaires;
create policy "admin supprime commentaire" on commentaires for delete to authenticated using (est_admin());

do $$ begin
  if to_regclass('public.messages') is not null then
    execute 'drop policy if exists "lire mes messages" on messages';
    execute 'create policy "lire mes messages" on messages for select to authenticated using (auteur = auth.uid())';
  end if;
end $$;

-- Supprime la publication « Hollyball » restée en base
delete from publications where texte = 'Hollyball';
