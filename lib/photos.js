import { supabase } from '@/lib/supabase';

const BUCKET = 'photos-lieux';

// Réduit la photo (1280 px max, JPEG) pour économiser les données et l'espace gratuit : pages plus rapides sur mobile
export async function compresser(fichier, maxCote = 1280, qualite = 0.78) {
  const bitmap = await createImageBitmap(fichier);
  const echelle = Math.min(1, maxCote / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * echelle);
  canvas.height = Math.round(bitmap.height * echelle);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', qualite));
  if (!blob) throw new Error('Image illisible');
  return blob;
}

export async function ajouterPhoto(lieuId, fichier, estPremiere) {
  const blob = await compresser(fichier);
  const chemin = `${lieuId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  const url = supabase.storage.from(BUCKET).getPublicUrl(chemin).data.publicUrl;
  const ins = await supabase.from('photos_lieux').insert({ lieu_id: lieuId, chemin, url });
  if (ins.error) { await supabase.storage.from(BUCKET).remove([chemin]); throw new Error(ins.error.message); }
  if (estPremiere) await supabase.from('lieux').update({ photo_url: url }).eq('id', lieuId);
  return { chemin, url };
}

export async function retirerPhoto(lieuId, photo, nouvelleCouverture) {
  await supabase.storage.from(BUCKET).remove([photo.chemin]);
  await supabase.from('photos_lieux').delete().eq('id', photo.id);
  await supabase.from('lieux').update({ photo_url: nouvelleCouverture || null }).eq('id', lieuId);
}

export async function definirCouverture(lieuId, url) {
  await supabase.from('lieux').update({ photo_url: url }).eq('id', lieuId);
}

// Photo de profil : 512 px max, un seul fichier par utilisateur (remplacé à chaque changement)
export async function envoyerAvatar(utilisateurId, fichier) {
  const blob = await compresser(fichier, 512, 0.85);
  const chemin = `${utilisateurId}/avatar.jpg`;
  const { error } = await supabase.storage.from('photos-profils').upload(chemin, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' });
  if (error) throw new Error(error.message);
  return `${supabase.storage.from('photos-profils').getPublicUrl(chemin).data.publicUrl}?v=${Date.now()}`;
}

export async function retirerAvatar(utilisateurId) {
  await supabase.storage.from('photos-profils').remove([`${utilisateurId}/avatar.jpg`]);
}

export async function envoyerCouverture(utilisateurId, fichier) {
  const blob = await compresser(fichier, 1600, 0.8);
  const chemin = `${utilisateurId}/couverture.jpg`;
  const { error } = await supabase.storage.from('photos-profils').upload(chemin, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' });
  if (error) throw new Error(error.message);
  return `${supabase.storage.from('photos-profils').getPublicUrl(chemin).data.publicUrl}?v=${Date.now()}`;
}

export async function retirerCouverture(utilisateurId) {
  await supabase.storage.from('photos-profils').remove([`${utilisateurId}/couverture.jpg`]);
}
