-- 052 : répondre à un message précis (citation) + sonnerie d'appel vocal (notification téléphone)
alter table messages add column if not exists repond_a uuid references messages(id) on delete set null;

-- Le message cité doit appartenir à la même conversation
create or replace function verifier_reponse() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.repond_a is not null and not exists (select 1 from messages m where m.id = new.repond_a and m.conversation_id = new.conversation_id) then
    raise exception 'Message cité introuvable';
  end if;
  return new;
end $$;
drop trigger if exists verifier_reponse_ins on messages;
create trigger verifier_reponse_ins before insert on messages for each row execute function verifier_reponse();

create or replace function messages_conversation_v3(p_conv uuid, p_limite int default 100)
returns table (id uuid, texte text, photo_url text, cree_le timestamptz, auteur uuid, auteur_nom text, a_moi boolean,
               audio_duree int, audio_etat text, repond_a uuid, rep_texte text, rep_nom text, rep_a_moi boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.texte, m.photo_url, m.cree_le, m.auteur, nom_public(m.auteur), m.auteur = auth.uid(),
           m.audio_duree,
           case
             when m.audio_duree is null and not m.audio_efface then null
             when m.audio_efface then 'efface'
             when m.auteur = auth.uid() then 'envoye'
             when exists (select 1 from audios_ecoutes e where e.message_id = m.id and e.utilisateur = auth.uid()) then 'ecoute'
             else 'a_ecouter'
           end,
           m.repond_a,
           case when r.id is null or r.retire then null
                when r.texte is not null then left(r.texte, 140)
                when r.photo_url is not null then '📷 Photo'
                when r.audio_duree is not null or r.audio_efface then '🎤 Message vocal'
                else null end,
           case when r.id is null or r.retire then null else nom_public(r.auteur) end,
           r.auteur = auth.uid()
    from messages m
    left join messages r on r.id = m.repond_a
    where m.conversation_id = p_conv and est_participant(p_conv) and not m.retire
      and not exists (select 1 from blocages b where b.bloqueur = auth.uid() and b.bloque = m.auteur)
    order by m.cree_le desc
    limit least(greatest(p_limite, 1), 200)
  ) t order by cree_le;
$$;
grant execute on function messages_conversation_v3(uuid, int) to authenticated;

-- Sonnerie : prévient l'autre personne sur son téléphone (conversation privée uniquement)
create or replace function lancer_appel(p_conv uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_autre uuid; v_s sanctions;
begin
  if auth.uid() is null or not est_participant(p_conv) then raise exception 'Non autorisé'; end if;
  if not exists (select 1 from conversations c where c.id = p_conv and c.type = 'prive') then raise exception 'Les appels ne sont possibles que dans une conversation privée'; end if;
  select * into v_s from sanction_active(auth.uid());
  if v_s.id is not null then raise exception 'Votre compte est suspendu'; end if;
  select utilisateur into v_autre from participants where conversation_id = p_conv and utilisateur <> auth.uid() limit 1;
  if v_autre is null then raise exception 'Conversation terminée'; end if;
  if exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = v_autre) or (b.bloqueur = v_autre and b.bloque = auth.uid())) then
    raise exception 'Appel impossible';
  end if;
  perform envoyer_push(v_autre, coalesce(nom_public(auth.uid()), 'MYCHURCH Kongo'), '📞 Appel vocal entrant', '/conversation?id=' || p_conv::text || '&appel=1');
end $$;
grant execute on function lancer_appel(uuid) to authenticated;
