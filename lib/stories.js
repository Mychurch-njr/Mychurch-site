import { supabase } from '@/lib/supabase';
import { compresser } from '@/lib/photos';

async function appel(nom, args) {
  const { data, error } = await supabase.rpc(nom, args);
  if (error) throw new Error(error.message);
  return data;
}
export const storiesActives = async (auteur = null) => (await appel('stories_actives', auteur ? { p_auteur: auteur } : undefined)) || [];
export const storiesGroupe = async (cle) => (await appel('stories_groupe', { p_cle: cle })) || [];
export const voirStory = (id) => appel('voir_story', { p_id: id });
export const supprimerStory = (id) => appel('supprimer_story', { p_id: id });
export const purgerStories = () => appel('purger_stories');

// Photo réduite (1080 px, JPEG) puis publication ; fichier supprimé si l'enregistrement échoue
export async function publierStory({ utilisateurId, fichier, blob: pret, legende, lieuId, audience = 'amis', liste = [], cacher = [], musique = null }) {
  const blob = pret || await compresser(fichier, 1080, 0.78);
  const chemin = `${utilisateurId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from('stories').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '86400' });
  if (error) throw new Error(error.message);
  const url = supabase.storage.from('stories').getPublicUrl(chemin).data.publicUrl;
  try { await appel('publier_story', { p_chemin: chemin, p_url: url, p_legende: legende || null, p_lieu: lieuId || null, p_audience: lieuId ? 'public' : audience, p_liste: liste, p_cacher: cacher, p_musique: musique }); }
  catch (e) { await supabase.storage.from('stories').remove([chemin]); throw e; }
}

// Story vidéo (50 Mo max, sans compression) : vidéo telle quelle → videos-publications ; image d'aperçu → stories
export async function publierStoryVideo({ utilisateurId, video, legende, lieuId, audience = 'amis', liste = [], cacher = [] }) {
  if (!video || !video.poster) throw new Error('Aperçu de la vidéo indisponible');
  const ext = video.type === 'video/webm' ? 'webm' : (video.type === 'video/quicktime' ? 'mov' : 'mp4');
  const base = `${utilisateurId}/story-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const vChemin = `${base}.${ext}`; const pChemin = `${base}.jpg`;
  const sacV = supabase.storage.from('videos-publications');
  const r1 = await sacV.upload(vChemin, video.blob, { contentType: video.type, cacheControl: '86400' });
  if (r1.error) throw new Error(r1.error.message);
  const r2 = await supabase.storage.from('stories').upload(pChemin, video.poster, { contentType: 'image/jpeg', cacheControl: '86400' });
  if (r2.error) { await sacV.remove([vChemin]); throw new Error(r2.error.message); }
  try {
    await appel('publier_story_video', {
      p_chemin: pChemin, p_url: supabase.storage.from('stories').getPublicUrl(pChemin).data.publicUrl,
      p_video_url: sacV.getPublicUrl(vChemin).data.publicUrl, p_video_chemin: vChemin, p_duree: Math.max(1, Math.min(86400, Math.round(video.duree))),
      p_legende: legende || null, p_lieu: lieuId || null, p_audience: lieuId ? 'public' : audience, p_liste: liste, p_cacher: cacher,
    });
  } catch (e) { await sacV.remove([vChemin]); await supabase.storage.from('stories').remove([pChemin]); throw e; }
}
