import { supabase } from '@/lib/supabase';
import { compresser } from '@/lib/photos';

export const PAR_PAGE = 15;

export async function chargerFil({ avant = null, lieu = null, auteur = null, suivis = false, id = null, limite = PAR_PAGE, tri = 'recent', decalage = 0 } = {}) {
  const { data, error } = await supabase.rpc('fil_publications', {
    p_limite: limite, p_avant: avant, p_lieu: lieu, p_auteur: auteur, p_suivis: suivis, p_id: id, p_tri: tri, p_decalage: decalage,
  });
  if (error) throw new Error(error.message);
  // « Ne plus voir » : personnes et églises réduites au silence par le lecteur (sauf sur leur propre page)
  let liste = data || [];
  if (!lieu && !auteur && !id) {
    try {
      const sil = await supabase.rpc('mes_silences');
      const noirs = new Set((sil.data || []).map((x) => `${x.cible_type}:${x.cible}`));
      if (noirs.size) liste = liste.filter((p) => !noirs.has(`personne:${p.auteur}`) && !(p.lieu_id && noirs.has(`lieu:${p.lieu_id}`)));
    } catch { /* non connecté ou SQL 071 pas encore exécuté */ }
  }
  return liste;
}

export async function chargerCommentaires(publicationId) {
  const { data, error } = await supabase.rpc('commentaires_publication', { p_publication: publicationId });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function envoyerPhotoPublication(utilisateurId, fichier) {
  const blob = await compresser(fichier, 1280, 0.8);
  const chemin = `${utilisateurId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from('photos-publications').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return { chemin, url: supabase.storage.from('photos-publications').getPublicUrl(chemin).data.publicUrl };
}

export async function publier({ utilisateurId, texte, type, lieuId, photo, photos = [], video, fond = null, audience = 'public', commentaires = 'tous', humeur = null, identifies = [], lieuNom = null, lieuTag = null, sondage = null, programmeLe = null }) {
  let url = null; let chemin = null;
  const extra = { ...(humeur ? { humeur } : {}), ...(identifies.length ? { identifies } : {}), ...(lieuNom ? { lieu_nom: lieuNom } : {}), ...(lieuTag ? { lieu_tag: lieuTag } : {}), ...(programmeLe ? { programme_le: programmeLe } : {}) };
  if (video) {
    const ext = video.type === 'video/webm' ? 'webm' : (video.type === 'video/quicktime' ? 'mov' : 'mp4');
    const base = `${utilisateurId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const sac = supabase.storage.from('videos-publications');
    const r1 = await sac.upload(base, video.blob, { contentType: video.type, cacheControl: '31536000' });
    if (r1.error) throw new Error(r1.error.message);
    let poster = null;
    if (video.poster && video.posterVraie !== false) {
      const r2 = await sac.upload(`${base}.jpg`, video.poster, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (!r2.error) poster = sac.getPublicUrl(`${base}.jpg`).data.publicUrl;
    }
    const ins = await supabase.from('publications').insert({
      auteur: utilisateurId, texte, type, lieu_id: lieuId || null, audience, commentaires_mode: commentaires, ...extra,
      video_url: sac.getPublicUrl(base).data.publicUrl, video_poster: poster, video_chemin: base, video_duree: Math.min(86400, Math.max(1, Math.round(video.duree))),
    });
    if (ins.error) { await sac.remove([base, `${base}.jpg`]); throw new Error(ins.error.message); }
    return;
  }
  const fichiers = photos.length ? photos : (photo ? [photo] : []);
  const envoyees = [];
  try { for (const f of fichiers) envoyees.push(await envoyerPhotoPublication(utilisateurId, f)); } catch (e) {
    if (envoyees.length) await supabase.storage.from('photos-publications').remove(envoyees.map((x) => x.chemin));
    throw e;
  }
  const urls = envoyees.map((x) => x.url);
  const { error } = await supabase.from('publications').insert({
    auteur: utilisateurId, texte, type, lieu_id: lieuId || null, photo_url: urls[0] || null, photos: urls, audience, commentaires_mode: commentaires, ...extra,
    ...(sondage ? { sondage } : {}), ...(fond ? { fond } : {}),
  });
  if (error) {
    if (envoyees.length) await supabase.storage.from('photos-publications').remove(envoyees.map((x) => x.chemin));
    throw new Error(error.message);
  }
}

export const voterSondage = async (id, choix) => {
  const { data, error } = await supabase.rpc('voter_sondage', { p_pub: id, p_choix: choix });
  if (error) throw new Error(error.message);
  return data;
};

export async function basculerJaime(publicationId, utilisateurId, actuel) {
  if (actuel) await supabase.from('jaimes').delete().eq('publication_id', publicationId).eq('utilisateur', utilisateurId);
  else await supabase.from('jaimes').insert({ publication_id: publicationId, utilisateur: utilisateurId });
}

export async function commenter(publicationId, utilisateurId, texte, { parent = null, photo = null } = {}) {
  let photoUrl = null; let chemin = null;
  if (photo) { const r = await envoyerPhotoPublication(utilisateurId, photo); photoUrl = r.url; chemin = r.chemin; }
  const { error } = await supabase.from('commentaires').insert({ publication_id: publicationId, auteur: utilisateurId, texte, parent_id: parent, photo_url: photoUrl });
  if (error) {
    if (chemin) await supabase.storage.from('photos-publications').remove([chemin]);
    throw new Error(error.message);
  }
}

async function rpc(nom, args) {
  const { data, error } = await supabase.rpc(nom, args);
  if (error) throw new Error(error.message);
  return data;
}
export const modifierPublication = (id, texte, audience = null, commentaires = null) => rpc('modifier_publication', { p_id: id, p_texte: texte, p_audience: audience, p_commentaires: commentaires });
export const modifierCommentaire = (id, texte) => rpc('modifier_commentaire', { p_id: id, p_texte: texte });
export const basculerJaimeCommentaire = (id) => rpc('basculer_jaime_commentaire', { p_id: id });
export const basculerEnregistrement = (id) => rpc('basculer_enregistrement', { p_pub: id });
export const mesEnregistrements = async () => ((await rpc('mes_enregistrements', {})) || []).map((x) => x.publication_id);

export async function supprimerCommentaire(id) { await supabase.from('commentaires').delete().eq('id', id); }

export async function supprimerPublication(pub) {
  const { data, error } = await supabase.from('publications').delete().eq('id', pub.id).select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('Suppression refusée : cette publication n’est pas la vôtre ou n’existe plus.');
  if (!pub.lien) {
    const chemins = [...new Set([pub.photo_url, ...(pub.photos || [])].filter(Boolean))]
      .map((u) => (u.split('/photos-publications/')[1] || '').split('?')[0]).filter(Boolean).map(decodeURIComponent);
    if (chemins.length) await supabase.storage.from('photos-publications').remove(chemins);
  }
}

export async function signaler(type, cibleId, utilisateurId, motif) {
  const { error } = await supabase.from('signalements').insert({ cible_type: type, cible_id: cibleId, auteur: utilisateurId, motif: motif || null });
  // 23505 = déjà signalé par cette personne : on considère que c'est fait
  if (error && error.code !== '23505') throw new Error(error.message);
}

export async function masquer(publicationId, utilisateurId, raison = null) {
  const r = await supabase.rpc('masquer_publication', { p_id: publicationId, p_raison: raison });
  if (r.error) await supabase.from('masques').insert({ utilisateur: utilisateurId, publication_id: publicationId });   // avant SQL 071
}
export async function silencer(type, cible) {
  const { error } = await supabase.rpc('silencer', { p_type: type, p_cible: cible });
  if (error) throw new Error(error.message);
}

export async function bloquer(bloqueId, utilisateurId) {
  await supabase.from('blocages').insert({ bloqueur: utilisateurId, bloque: bloqueId });
}

export async function partagerPublication(id, texte) {
  const adresse = `${window.location.origin}/publication?id=${id}`;
  if (navigator.share) { try { await navigator.share({ title: 'MYCHURCH Kongo', text: (texte || '').slice(0, 100), url: adresse }); return 'partage'; } catch { return 'annule'; } }
  try { await navigator.clipboard.writeText(adresse); return 'copie'; } catch { return 'echec'; }
}

// « il y a 5 min », « hier »… (jusqu'à une semaine), sinon la date
export function ilYa(date, langue = 'fr') {
  const s = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  const m = Math.floor(s / 60); const h = Math.floor(m / 60); const j = Math.floor(h / 24);
  const en = langue === 'en'; const ln = langue === 'ln';
  if (s < 60) return en ? 'just now' : ln ? 'sik’oyo' : 'à l’instant';
  if (m < 60) return en ? `${m} min ago` : ln ? `miniti ${m} eleki` : `il y a ${m} min`;
  if (h < 24) return en ? `${h} h ago` : ln ? `ngonga ${h} eleki` : `il y a ${h} h`;
  if (j < 7) return en ? `${j} d ago` : ln ? `mikolo ${j} eleki` : `il y a ${j} j`;
  return new Date(date).toLocaleDateString(en ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const REACTIONS = {
  jaime: { e: '👍', l: 'J’aime', c: '#1877F2' },
  adore: { e: '❤️', l: 'J’adore', c: '#F33E58' },
  haha: { e: '😆', l: 'Haha', c: '#E8A20C' },
  wow: { e: '😮', l: 'Wow', c: '#E8A20C' },
  triste: { e: '😢', l: 'Triste', c: '#E8A20C' },
  grr: { e: '😡', l: 'Grr', c: '#E9710F' },
};
export async function reagir(id, type) {
  const { data, error } = await supabase.rpc('reagir', { p_pub: id, p_type: type });
  if (error) throw new Error(error.message);
  return data;
}
export async function reactionsPublication(id) {
  const { data, error } = await supabase.rpc('reactions_publication', { p_pub: id });
  if (error) throw new Error(error.message);
  return data || [];
}
export async function partagerSurProfil(id, texte, audience) {
  const { data, error } = await supabase.rpc('partager_publication', { p_pub: id, p_texte: texte, p_audience: audience });
  if (error) throw new Error(error.message);
  return data;
}
