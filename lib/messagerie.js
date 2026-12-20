import { supabase } from '@/lib/supabase';
import { compresser } from '@/lib/photos';

async function appel(nom, args) {
  const { data, error } = await supabase.rpc(nom, args);
  if (error) throw new Error(error.message);
  return data;
}
export const ouvrirConversation = (autre) => appel('ouvrir_conversation', { p_autre: autre });
export const contacterEglise = (lieu) => appel('contacter_eglise', { p_lieu: lieu });
export const creerGroupe = (nom) => appel('creer_groupe', { p_nom: nom });
export const rejoindreGroupe = (code) => appel('rejoindre_groupe', { p_code: code });
export const quitterConversation = (conv) => appel('quitter_conversation', { p_conv: conv });
export const retirerMembre = (conv, utilisateur) => appel('retirer_membre', { p_conv: conv, p_utilisateur: utilisateur });
export const mesConversations = async () => (await appel('mes_conversations')) || [];
export const messagesConversation = async (conv) => (await appel('messages_conversation_v3', { p_conv: conv, p_limite: 100 })) || [];
export const membresConversation = async (conv) => (await appel('membres_conversation', { p_conv: conv })) || [];
export const marquerLu = (conv) => appel('marquer_lu', { p_conv: conv });
export const nbNonLus = async () => (await appel('nb_messages_non_lus')) || 0;

export async function envoyerMessage({ conv, utilisateurId, texte, photo, repondA = null }) {
  let url = null; let chemin = null;
  if (photo) {
    const blob = await compresser(photo, 1280, 0.8);
    chemin = `${utilisateurId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    const { error } = await supabase.storage.from('photos-messages').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw new Error(error.message);
    url = supabase.storage.from('photos-messages').getPublicUrl(chemin).data.publicUrl;
  }
  const { error } = await supabase.from('messages').insert({ conversation_id: conv, auteur: utilisateurId, texte: texte || null, photo_url: url, ...(repondA ? { repond_a: repondA } : {}) });
  if (error) {
    if (chemin) await supabase.storage.from('photos-messages').remove([chemin]);
    throw new Error(error.message);
  }
}
export async function signalerMessage(id, utilisateurId) {
  const { error } = await supabase.from('messages_signalements').insert({ message_id: id, utilisateur: utilisateurId });
  if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
}
export async function supprimerMessage(id) { await supabase.from('messages').delete().eq('id', id); }

export const mesConversationsV2 = async () => (await appel('mes_conversations_v2')) || [];
export const luParAutres = async (conv) => (await appel('lu_par_autres', { p_conv: conv })) || null;
export const suggestionsPersonnes = async (limite = 12, decalage = 0) => (await appel('suggestions_personnes', { p_limite: limite, p_decalage: decalage })) || [];
// { id: photo_url } pour une liste d'utilisateurs (photos publiques seulement)
export async function photosDe(ids) {
  const liste = [...new Set((ids || []).filter(Boolean))];
  if (!liste.length) return {};
  const lignes = (await appel('photos_publiques', { p_ids: liste })) || [];
  return Object.fromEntries(lignes.map((l) => [l.id, l.photo_url]));
}

// ---- Messages vocaux (effacés après écoute) ----
export function formatAudio() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const m of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch {}
  }
  return '';
}
export async function envoyerAudio({ conv, utilisateurId, blob, duree }) {
  const base = (blob.type || 'audio/mp4').split(';')[0];
  const ext = base.includes('webm') ? 'webm' : base.includes('ogg') ? 'ogg' : 'm4a';
  const chemin = `${conv}/${utilisateurId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const { error } = await supabase.storage.from('audios-messages').upload(chemin, blob, { contentType: base, cacheControl: '60' });
  if (error) throw new Error(error.message);
  const { error: e2 } = await supabase.from('messages').insert({ conversation_id: conv, auteur: utilisateurId, audio_chemin: chemin, audio_duree: Math.min(60, Math.max(1, Math.round(duree))) });
  if (e2) { await supabase.storage.from('audios-messages').remove([chemin]); throw new Error(e2.message); }
}
// Enregistre l'écoute (une seule possible) et renvoie un lien valable 5 minutes
export async function ecouterAudio(messageId) {
  const chemin = await appel('ecouter_audio', { p_message: messageId });
  const { data, error } = await supabase.storage.from('audios-messages').createSignedUrl(chemin, 300);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
export const finirEcouteAudio = (messageId) => appel('finir_ecoute_audio', { p_message: messageId });
export const purgerAudios = () => appel('purger_audios');
