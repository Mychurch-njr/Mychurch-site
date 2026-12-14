-- 036 : Ajout direct d'un lieu de culte par un responsable ou un administrateur
-- Le lieu apparaît tout de suite sur la carte (avec sa position).
-- Administrateur : lieu « vérifié ». Responsable : lieu « en attente de vérification » (visible, badge non vérifié)
-- et le responsable en reçoit aussitôt la gestion. Sans danger si exécuté plusieurs fois.

create or replace function peut_ajouter_lieu() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    est_admin() or exists (
      select 1 from roles r where r.utilisateur = auth.uid() and r.niveau in ('responsable', 'local', 'national')
    )
  );
$$;
grant execute on function peut_ajouter_lieu() to authenticated;

create or replace function ajouter_lieu(
  p_nom text, p_confession text, p_ville text, p_commune text, p_quartier text, p_avenue text,
  p_telephone text, p_horaires text, p_presentation text, p_lat double precision, p_lng double precision
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid;
  v_admin boolean := est_admin();
  v_nom text := nullif(btrim(p_nom), '');
begin
  if auth.uid() is null or not peut_ajouter_lieu() then raise exception 'Action non autorisée'; end if;
  if v_nom is null or char_length(v_nom) < 3 or char_length(v_nom) > 150 then raise exception 'Indiquez le nom du lieu (3 à 150 caractères)'; end if;
  if nullif(btrim(p_ville), '') is null or nullif(btrim(p_commune), '') is null then raise exception 'Indiquez la ville et la commune'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Placez le lieu sur la carte';
  end if;
  if exists (
    select 1 from lieux l where lower(l.nom) = lower(v_nom) and lower(coalesce(l.commune, '')) = lower(btrim(p_commune))
      and l.statut in ('verifie', 'en_attente')
  ) then raise exception 'Ce lieu existe déjà dans cette commune'; end if;
  if not v_admin and (
    (select count(*) from lieux where cree_par = auth.uid() and cree_le > now() - interval '1 day') >= 3
    or (select count(*) from lieux where cree_par = auth.uid()) >= 10
  ) then raise exception 'Limite atteinte : 3 lieux par jour et 10 au total. Contactez l’administration.'; end if;

  insert into lieux (nom, religion_id, confession, ville, commune, quartier, avenue, telephone, horaires, presentation, position, statut, cree_par)
  values (
    v_nom, 'chr', nullif(btrim(p_confession), ''), btrim(p_ville), btrim(p_commune), nullif(btrim(p_quartier), ''), nullif(btrim(p_avenue), ''),
    nullif(btrim(p_telephone), ''), nullif(btrim(p_horaires), ''), nullif(btrim(p_presentation), ''),
    st_makepoint(p_lng, p_lat)::geography,
    case when v_admin then 'verifie'::statut_verif else 'en_attente'::statut_verif end,
    auth.uid()
  ) returning id into v_id;

  -- Un responsable reçoit tout de suite la gestion du lieu qu'il vient d'ajouter
  if not v_admin then
    insert into roles (utilisateur, niveau, lieu_id) values (auth.uid(), 'responsable', v_id);
  end if;
  return v_id;
end $$;
grant execute on function ajouter_lieu(text, text, text, text, text, text, text, text, text, double precision, double precision) to authenticated;
