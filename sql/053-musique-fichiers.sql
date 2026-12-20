-- MYCHURCH Kongo : l'administrateur central peut envoyer des fichiers audio (compressés dans son téléphone)
-- À exécuter une fois dans Supabase > SQL Editor (après 052).

alter table medias add column if not exists fichier text;   -- chemin dans le stockage (null = simple lien)
alter table medias add column if not exists duree  int;     -- secondes
alter table medias add column if not exists taille int;     -- octets (après compression)

-- Stockage public : 15 Mo maximum par fichier (un morceau de 10 min compressé à 96 kbit/s pèse environ 7 Mo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('musiques', 'musiques', true, 15728640, array['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg'])
on conflict (id) do update set file_size_limit = 15728640, allowed_mime_types = array['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg'];

drop policy if exists "musiques lecture" on storage.objects;
drop policy if exists "musiques ajout admin" on storage.objects;
drop policy if exists "musiques suppression admin" on storage.objects;
create policy "musiques lecture" on storage.objects for select using (bucket_id = 'musiques');
create policy "musiques ajout admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'musiques' and est_admin());
create policy "musiques suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'musiques' and est_admin());

-- Quand un contenu est supprimé, son fichier audio l'est aussi
create or replace function medias_effacer_fichier() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.fichier is not null then
    begin
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'musiques' and name = old.fichier;
    exception when others then null;
    end;
  end if;
  return old;
end $$;
drop trigger if exists medias_effacer_fichier on medias;
create trigger medias_effacer_fichier before delete on medias for each row execute function medias_effacer_fichier();
