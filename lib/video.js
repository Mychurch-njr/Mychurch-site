// Compression des vidéos dans le navigateur avant l'envoi (aucun serveur payant).
// Principe : la vidéo est relue dans un canvas réduit (480p, 24 images/s, ~0,7 Mbit/s) et réenregistrée.
// La compression dure aussi longtemps que la vidéo : l'écran doit rester allumé.
export const DUREE_MAX = 120;          // secondes
export const TAILLE_MAX_SOURCE = 50 * 1024 * 1024; // les vidéos sont envoyées telles quelles : 50 Mo maximum, aucune limite de durée
export const TAILLE_MAX_SORTIE = 15 * 1024 * 1024;
const COTE_MAX = 854;                  // plus grand côté (480p)
const DEBIT_VIDEO = 700000;
const DEBIT_AUDIO = 64000;

const FORMATS = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
function formatSupporte() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  return FORMATS.find((f) => { try { return MediaRecorder.isTypeSupported(f); } catch { return false; } }) || null;
}
const attendre = (el, evt, delai) => new Promise((ok, ko) => {
  const m = delai ? setTimeout(() => ko(new Error('Vidéo illisible')), delai) : null;
  el.addEventListener(evt, () => { if (m) clearTimeout(m); ok(); }, { once: true });
  el.addEventListener('error', () => { if (m) clearTimeout(m); ko(new Error('Vidéo illisible')); }, { once: true });
});
// Image d'aperçu de secours (fond sombre) si le téléphone refuse d'extraire une image de la vidéo
function posterSecours() {
  const c = document.createElement('canvas'); c.width = 360; c.height = 640;
  const g = c.getContext('2d'); g.fillStyle = '#0B1530'; g.fillRect(0, 0, 360, 640);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.moveTo(150, 270); g.lineTo(150, 370); g.lineTo(235, 320); g.closePath(); g.fill();
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.7));
}

// Lit la vidéo choisie : durée, dimensions, image d'aperçu
export async function preparerVideo(fichier) {
  if (fichier.size > TAILLE_MAX_SOURCE) throw new Error(`Vidéo trop lourde : 50 Mo maximum (${Math.round(fichier.size / 1048576)} Mo).`);
  const url = URL.createObjectURL(fichier);
  const el = document.createElement('video');
  el.playsInline = true; el.setAttribute('playsinline', ''); el.muted = true; el.preload = 'auto';
  el.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(el); el.src = url;
  const nettoyer = () => { URL.revokeObjectURL(url); el.remove(); };
  try { await attendre(el, 'loadedmetadata', 10000); } catch (e) { nettoyer(); throw e; }
  const duree = el.duration;
  if (!isFinite(duree) || duree < 1) { nettoyer(); throw new Error('Vidéo illisible.'); }
  let poster = null; let posterReel = false;
  try {
    el.currentTime = Math.min(1, duree / 2); await attendre(el, 'seeked', 3000);
    const r = Math.min(1, 640 / Math.max(el.videoWidth, el.videoHeight));
    const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(el.videoWidth * r)); c.height = Math.max(2, Math.round(el.videoHeight * r));
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    poster = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.7)); posterReel = !!poster;
    el.currentTime = 0; await attendre(el, 'seeked', 3000);
  } catch { if (!poster) poster = null; }
  return { fichier, el, url, duree, largeur: el.videoWidth, hauteur: el.videoHeight, poster, posterReel };
}
export function libererVideo(prep) { if (prep && prep.url) URL.revokeObjectURL(prep.url); if (prep && prep.el && prep.el.remove) prep.el.remove(); }

// À appeler directement depuis un toucher de l'utilisateur (lecture automatique sur iPhone).
export function compresserVideo(prep, onProgres) {
  const mime = formatSupporte();
  const { el, fichier, duree } = prep;
  if (!mime) {
    // Navigateur sans compression : on n'accepte que les fichiers déjà légers (mp4/webm de 5 Mo ou moins)
    if (fichier.size <= 5 * 1024 * 1024 && /^video\/(mp4|webm)$/.test(fichier.type)) {
      return Promise.resolve({ blob: fichier, type: fichier.type, duree: Math.round(duree), poster: prep.poster, compressee: false });
    }
    return Promise.reject(new Error('Votre navigateur ne permet pas de compresser les vidéos. Utilisez Safari ou Chrome à jour.'));
  }
  // Démarrage synchrone (geste de l'utilisateur) : audio + lecture
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  try { ac.resume(); } catch {}
  el.currentTime = 0; el.muted = false; el.volume = 1;
  const lecture = el.play();

  return new Promise((resoudre, rejeter) => {
    let fini = false; let rec = null; let minuteur = null;
    const nettoyer = () => {
      fini = true; clearTimeout(minuteur);
      document.removeEventListener('visibilitychange', visibilite);
      try { el.pause(); } catch {}
      try { ac.close(); } catch {}
    };
    const echec = (m) => { if (fini) return; nettoyer(); try { if (rec && rec.state !== 'inactive') rec.stop(); } catch {} rejeter(new Error(m)); };
    const visibilite = () => { if (document.hidden) el.pause(); else if (!fini) el.play().catch(() => {}); };
    document.addEventListener('visibilitychange', visibilite);

    lecture.then(() => {
      if (fini) return;
      const r = Math.min(1, COTE_MAX / Math.max(prep.largeur, prep.hauteur));
      const cw = Math.max(2, Math.round((prep.largeur * r) / 2) * 2); const ch = Math.max(2, Math.round((prep.hauteur * r) / 2) * 2);
      const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
      const ctx = canvas.getContext('2d');
      const flux = canvas.captureStream(24);
      try {
        const src = ac.createMediaElementSource(el); const dest = ac.createMediaStreamDestination();
        src.connect(dest);                       // pas de haut-parleur : compression silencieuse
        dest.stream.getAudioTracks().forEach((p) => flux.addTrack(p));
      } catch {}
      const morceaux = [];
      try { rec = new MediaRecorder(flux, { mimeType: mime, videoBitsPerSecond: DEBIT_VIDEO, audioBitsPerSecond: DEBIT_AUDIO }); }
      catch { echec('Compression impossible sur cet appareil.'); return; }
      rec.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.push(e.data); };
      rec.onstop = () => {
        if (fini && !morceaux.length) return;
        nettoyer();
        const type = (rec.mimeType || mime).split(';')[0];
        const blob = new Blob(morceaux, { type });
        if (blob.size > TAILLE_MAX_SORTIE) { rejeter(new Error('Vidéo encore trop lourde après compression : raccourcissez-la.')); return; }
        if (blob.size < 1000) { rejeter(new Error('La compression a échoué. Réessayez.')); return; }
        resoudre({ blob, type, duree: Math.round(duree), poster: prep.poster, compressee: true });
      };
      rec.start(1000);
      const dessiner = () => {
        if (fini) return;
        try { ctx.drawImage(el, 0, 0, cw, ch); } catch {}
        if (onProgres) onProgres(Math.min(0.99, el.currentTime / duree));
        requestAnimationFrame(dessiner);
      };
      dessiner();
      el.onended = () => { if (!fini && rec.state === 'recording') rec.stop(); };
      minuteur = setTimeout(() => echec('La compression a pris trop de temps. Réessayez avec une vidéo plus courte.'), (duree * 2 + 30) * 1000);
    }).catch(() => echec('Lecture de la vidéo impossible : touchez « Publier » sans quitter l’écran.'));
  });
}


// Prend une vraie image de la vidéo. Sur iPhone, une vidéo qui ne joue pas n'affiche pas d'image :
// on la lit quelques instants (muette, sans bruit) puis on la met en pause.
async function imageDeLaVideo(el, duree) {
  el.muted = true; el.setAttribute('muted', ''); el.playsInline = true;
  try { el.currentTime = Math.min(0.5, duree / 3); } catch { /* ignoré */ }
  try { await el.play(); } catch { /* lecture refusée : on tente quand même */ }
  await new Promise((ok) => {
    let n = 0;
    const iv = setInterval(() => { if ((el.readyState >= 2 && el.videoWidth > 0 && el.currentTime > 0.05) || ++n > 40) { clearInterval(iv); ok(); } }, 100);
  });
  try { el.pause(); } catch { /* ignoré */ }
  if (!el.videoWidth) return null;
  const r = Math.min(1, 640 / Math.max(el.videoWidth, el.videoHeight));
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(el.videoWidth * r)); c.height = Math.max(2, Math.round(el.videoHeight * r));
  c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
  const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.75));
  // image toute noire = échec : on la refuse
  try {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let somme = 0;
    for (let i = 0; i < d.length; i += 400) somme += d[i] + d[i + 1] + d[i + 2];
    if (somme < 60) return null;
  } catch { /* ignoré */ }
  return b;
}

// Vidéo prête à l'envoi, SANS compression : le fichier est envoyé tel quel.
// À appeler directement depuis un toucher (lecture muette autorisée sur iPhone).
// poster : vraie image de la vidéo, sinon image de secours (posterVraie = false).
export async function videoPourEnvoi(prep, elAffiche) {
  let poster = prep.posterReel ? prep.poster : null;
  if (!poster) { try { poster = await imageDeLaVideo(prep.el, prep.duree); } catch { poster = null; } }
  if (!poster && elAffiche) { try { poster = await imageDeLaVideo(elAffiche, prep.duree); } catch { poster = null; } }
  const posterVraie = !!poster;
  if (!poster) poster = await posterSecours();
  const type = /^video\/(mp4|webm|quicktime)$/.test(prep.fichier.type) ? prep.fichier.type : 'video/mp4';
  return { blob: prep.fichier, type, duree: Math.max(1, Math.round(prep.duree)), poster, posterVraie, compressee: false };
}
