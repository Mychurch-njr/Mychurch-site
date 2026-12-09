-- MYCHURCH : christianisme uniquement
-- À exécuter une fois dans Supabase > SQL Editor.
update lieux set religion_id = 'chr' where religion_id <> 'chr';
delete from religions where id <> 'chr';
