// Compression des musiques dans le navigateur avant l'envoi (aucun serveur payant).
// Principe : le fichier est lu, puis réenregistré en AAC (iPhone) ou Opus (autres) à 96 kbit/s.
// La compression dure aussi longtemps que le morceau : l'écran doit rester allumé.
export const DUREE_MAX = 600;                       // secondes (10 min)
export const TAILLE_MAX_SOURCE = 150 * 1024 * 1024;
export const TAILLE_MAX_SORTIE = 14 * 1024 * 1024;
export const DEBIT_AUDIO = 96000;

const FORMATS = [
  ['audio/mp4;codecs=mp4a.40.2', 'm4a', 'audio/mp4'],
  ['audio/mp4', 'm4a', 'audio/mp4'],
  ['audio/webm;codecs=opus', 'weba', 'audio/webm'],
  ['audio/ogg;codecs=opus', 'ogg', 'audio/ogg'],
];
export function formatAudio() {
  if (typeof MediaRecorder === 'undefined') return null;
  const f = FORMATS.find(([m]) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } });
  return f ? { mime: f[0], ext: f[1], type: f[2] } : null;
}
export const mo = (o) => `${(o / 1048576).toFixed(1).replace('.', ',')} Mo`;
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// Lit le fichier choisi : durée, contrôle des limites
export async function preparerAudio(fichier) {
  if (fichier.size > TAILLE_MAX_SOURCE) throw new Error('Fichier trop volumineux (150 Mo maximum).');
  const url = URL.createObjectURL(fichier);
  const el = new Audio(); el.preload = 'auto'; el.src = url;
  try {
    await new Promise((ok, ko) => {
      el.addEventListener('loadedmetadata', ok, { once: true });
      el.addEventListener('error', () => ko(new Error('Fichier audio illisible. Utilisez un fichier MP3, M4A, WAV ou OGG.')), { once: true });
    });
  } catch (e) { URL.revokeObjectURL(url); throw e; }
  const duree = el.duration;
  if (!isFinite(duree) || duree < 1) { URL.revokeObjectURL(url); throw new Error('Fichier audio illisible.'); }
  if (duree > DUREE_MAX) { URL.revokeObjectURL(url); throw new Error(`Morceau trop long : ${DUREE_MAX / 60} minutes maximum.`); }
  return { fichier, el, url, duree };
}
export function libererAudio(prep) { if (prep && prep.url) URL.revokeObjectURL(prep.url); }

// À appeler directement depuis un clic (le navigateur exige un geste de l'utilisateur pour démarrer le son).
// Renvoie { blob, ext, type, duree }.
export function compresserAudio(prep, onProgres, annulation) {
  const fmt = formatAudio();
  if (!fmt) return Promise.reject(new Error('Ce navigateur ne sait pas compresser l’audio. Essayez avec Safari ou Chrome à jour.'));
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC(); if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return new Promise((ok, ko) => {
    const el = prep.el; let rec; let fini = false; let veille; let derniere = 0; let tmDernier = Date.now();
    const nettoyer = () => { clearInterval(veille); try { el.pause(); } catch { /* ok */ } try { ctx.close(); } catch { /* ok */ } };
    const echec = (m) => { if (fini) return; fini = true; nettoyer(); try { if (rec && rec.state !== 'inactive') rec.stop(); } catch { /* ok */ } ko(new Error(m)); };
    try {
      const source = ctx.createMediaElementSource(el);
      const dest = ctx.createMediaStreamDestination();
      source.connect(dest); // non relié aux haut-parleurs : la compression est silencieuse
      rec = new MediaRecorder(dest.stream, { mimeType: fmt.mime, audioBitsPerSecond: DEBIT_AUDIO });
      const morceaux = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.push(e.data); };
      rec.onerror = () => echec('La compression a échoué.');
      rec.onstop = () => {
        if (fini) return; fini = true; nettoyer();
        const blob = new Blob(morceaux, { type: fmt.type });
        if (!blob.size) { ko(new Error('La compression a échoué.')); return; }
        if (blob.size > TAILLE_MAX_SORTIE) { ko(new Error('Fichier encore trop lourd après compression. Choisissez un morceau plus court.')); return; }
        ok({ blob, ext: fmt.ext, type: fmt.type, duree: prep.duree });
      };
      el.onended = () => { try { if (rec.state !== 'inactive') rec.stop(); } catch { /* ok */ } };
      el.onerror = () => echec('Lecture du fichier interrompue.');
      el.currentTime = 0;
      rec.start(1000);
      el.play().catch(() => echec('Lecture refusée par le navigateur. Réessayez.'));
      veille = setInterval(() => {
        if (annulation && annulation.annule) { echec('Compression annulée.'); return; }
        const t = el.currentTime;
        if (t > derniere) { derniere = t; tmDernier = Date.now(); } else if (Date.now() - tmDernier > 20000) { echec('La compression s’est bloquée. Gardez l’écran allumé et réessayez.'); return; }
        if (onProgres) onProgres(Math.min(99, Math.round((t / prep.duree) * 100)));
      }, 500);
    } catch (e) { echec(e.message || 'La compression a échoué.'); }
  });
}
