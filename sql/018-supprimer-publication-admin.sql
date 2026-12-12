-- MYCHURCH : l'administrateur peut supprimer n'importe quelle publication ; suppression sûre pour l'auteur
drop policy if exists "admin supprime publication" on publications;
create policy "admin supprime publication" on publications for delete to authenticated using (est_admin());
drop policy if exists "admin supprime commentaire" on commentaires;
create policy "admin supprime commentaire" on commentaires for delete to authenticated using (est_admin());
