-- 049 : recherche de profils dans la Communauté (profils publics majeurs uniquement)
create or replace function rechercher_personnes(p_texte text, p_limite int default 20)
returns table (id uuid, nom text, photo_url text, ville text, eglise text, fonction text, relation text)
language sql stable security definer set search_path = public as $$
  select p.id,
         trim(concat_ws(' ', p.prenom, p.nom)),
         case when p.visibilite->>'photo' = 'public' then p.photo_url end,
         case when p.visibilite->>'ville' = 'public' then p.ville end,
         case when p.visibilite->>'eglise' = 'public' then (select l.nom from lieux l where l.id = p.lieu_id) end,
         case when p.visibilite->>'fonction' = 'public' then p.fonction end,
         case
           when exists (select 1 from amities a where a.statut = 'acceptee' and ((a.demandeur = auth.uid() and a.destinataire = p.id) or (a.demandeur = p.id and a.destinataire = auth.uid()))) then 'amis'
           when exists (select 1 from amities a where a.statut <> 'acceptee' and a.demandeur = auth.uid() and a.destinataire = p.id) then 'envoyee'
           when exists (select 1 from amities a where a.statut <> 'acceptee' and a.demandeur = p.id and a.destinataire = auth.uid()) then 'recue'
           else 'aucune' end
  from profils p
  where auth.uid() is not null
    and char_length(trim(coalesce(p_texte, ''))) >= 2
    and p.id <> auth.uid()
    and p.visibilite->>'nom' = 'public'
    and nullif(trim(concat_ws(' ', p.prenom, p.nom)), '') is not null
    and p.naissance is not null and p.naissance <= (current_date - interval '18 years')
    and not est_mineur(auth.uid())
    and lower(concat_ws(' ', p.prenom, p.nom)) like '%' || replace(replace(replace(lower(trim(p_texte)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    and not exists (select 1 from blocages b where (b.bloqueur = auth.uid() and b.bloque = p.id) or (b.bloqueur = p.id and b.bloque = auth.uid()))
  order by (lower(coalesce(p.prenom, '')) like lower(trim(p_texte)) || '%' or lower(coalesce(p.nom, '')) like lower(trim(p_texte)) || '%') desc, 2
  limit least(greatest(p_limite, 1), 40);
$$;
grant execute on function rechercher_personnes(text, int) to authenticated;
