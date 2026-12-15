-- 037 : Messagerie façon Messenger (photos de profil) et suggestions de personnes dans Communauté
-- Sans danger si exécuté plusieurs fois.

-- Photos de profil visibles par tous (seulement si la personne les a rendues publiques)
create or replace function photos_publiques(p_ids uuid[])
returns table (id uuid, photo_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.photo_url from profils p
  where auth.uid() is not null and p.id = any (p_ids) and p.visibilite->>'photo' = 'public' and p.photo_url is not null
    and not exists (select 1 from blocages b where (b.bloqueur = p.id and b.bloque = auth.uid()) or (b.bloqueur = auth.uid() and b.bloque = p.id));
$$;
grant execute on function photos_publiques(uuid[]) to authenticated;

-- Liste des conversations, avec l'interlocuteur des conversations privées
create or replace function mes_conversations_v2()
returns table (id uuid, type text, titre text, code text, dernier_texte text, dernier_le timestamptz, non_lus int, lieu_id uuid, autre uuid)
language sql stable security definer set search_path = public as $$
  select m.id, m.type, m.titre, m.code, m.dernier_texte, m.dernier_le, m.non_lus, m.lieu_id,
         case when m.type = 'prive' then (select o.utilisateur from participants o where o.conversation_id = m.id and o.utilisateur <> auth.uid() limit 1) end
  from mes_conversations() m;
$$;
grant execute on function mes_conversations_v2() to authenticated;

-- Heure de lecture de l'autre personne (pour afficher « Vu »)
create or replace function lu_par_autres(p_conv uuid)
returns timestamptz
language sql stable security definer set search_path = public as $$
  select max(p.lu_jusqua) from participants p
  where p.conversation_id = p_conv and est_participant(p_conv) and p.utilisateur <> auth.uid();
$$;
grant execute on function lu_par_autres(uuid) to authenticated;

-- Personnes que vous pouvez connaître
-- Règles : nom public, adulte avec date de naissance renseignée, ni vous, ni bloqué (dans les deux sens),
-- pas déjà en conversation privée avec vous. Tri : même église, même ville, puis comptes récents.
create or replace function suggestions_personnes(p_limite int default 12, p_decalage int default 0)
returns table (id uuid, nom text, photo_url text, ville text, eglise text, fonction text, meme_eglise boolean, meme_ville boolean)
language sql stable security definer set search_path = public as $$
  with moi as (select pr.lieu_id, lower(pr.ville) as ville from profils pr where pr.id = auth.uid())
  select p.id,
         trim(concat_ws(' ', p.prenom, p.nom)),
         case when p.visibilite->>'photo' = 'public' then p.photo_url end,
         case when p.visibilite->>'ville' = 'public' then p.ville end,
         case when p.visibilite->>'eglise' = 'public' then (select l.nom from lieux l where l.id = p.lieu_id) end,
         case when p.visibilite->>'fonction' = 'public' then p.fonction end,
         (p.visibilite->>'eglise' = 'public' and p.lieu_id is not null and p.lieu_id = (select lieu_id from moi)),
         (p.visibilite->>'ville' = 'public' and p.ville is not null and lower(p.ville) = (select ville from moi))
  from profils p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and p.visibilite->>'nom' = 'public'
    and nullif(trim(concat_ws(' ', p.prenom, p.nom)), '') is not null
    and p.naissance is not null and p.naissance <= (current_date - interval '18 years')
    and not est_mineur(auth.uid())
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = p.id) or (b.bloqueur = p.id and b.bloque = auth.uid()))
    and not exists (
      select 1 from conversations c
      where c.type = 'prive'
        and exists (select 1 from participants a where a.conversation_id = c.id and a.utilisateur = auth.uid())
        and exists (select 1 from participants b where b.conversation_id = c.id and b.utilisateur = p.id)
    )
  order by 7 desc, 8 desc, p.cree_le desc
  limit least(greatest(p_limite, 1), 50) offset greatest(p_decalage, 0);
$$;
grant execute on function suggestions_personnes(int, int) to authenticated;
