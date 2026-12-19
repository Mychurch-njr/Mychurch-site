import { supabase } from '@/lib/supabase';
import { compresser } from '@/lib/photos';

export const CATEGORIES_MARCHE = {
  bibles: 'Bibles', livres: 'Livres', vetements: 'Vêtements', musique: 'Instruments de musique', equipement: 'Équipements d’église',
  religieux: 'Articles religieux', artisanat: 'Artisanat', formations: 'Formations', services: 'Services professionnels', autre: 'Autre',
};
export const ETATS = { neuf: 'Neuf', occasion: 'Occasion', service: 'Service' };
export const AVERT_MARCHE = 'Prudence : MYCHURCH Kongo met en relation mais ne gère ni le paiement ni la livraison et ne garantit pas les transactions. Rencontrez-vous dans un lieu sûr, ne payez pas à l’avance à un inconnu et signalez toute annonce suspecte.';
export const prixTexte = (p) => (p.prix == null ? 'Prix à discuter' : `${Number(p.prix).toLocaleString('fr-FR')} ${p.devise}`);

export async function envoyerPhotoMarche(fichier, utilisateurId) {
  const blob = await compresser(fichier, 1280, 0.8);
  const chemin = `${utilisateurId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from('photos-marche').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return supabase.storage.from('photos-marche').getPublicUrl(chemin).data.publicUrl;
}
