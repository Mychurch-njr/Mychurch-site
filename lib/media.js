// Lecture des liens de musique et de vidéo (YouTube ou fichiers directs)

export function youtubeId(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\.|^m\./, '');
    if (h === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (h === 'youtube.com' || h === 'music.youtube.com' || h === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{6,})/);
      if (m) return m[1];
    }
  } catch {}
  return null;
}

export function typeLien(url) {
  if (youtubeId(url)) return 'youtube';
  const chemin = String(url).split('?')[0].toLowerCase();
  if (/\.(mp3|m4a|ogg|weba|wav|aac)$/.test(chemin)) return 'audio';
  if (/\.(mp4|webm|mov)$/.test(chemin)) return 'video';
  return 'lien';
}

// Lecteur intégré pour Facebook, Vimeo et Dailymotion (renvoie l'adresse du lecteur, ou null)
export function lienIntegre(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    const h = u.hostname.replace(/^www\.|^m\.|^web\./, '');
    if (h === 'facebook.com' || h === 'fb.watch') return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true`;
    if (h === 'vimeo.com') { const m = u.pathname.match(/\/(\d{5,})/); return m ? `https://player.vimeo.com/video/${m[1]}?autoplay=1` : null; }
    if (h === 'dailymotion.com') { const m = u.pathname.match(/\/video\/([a-z0-9]+)/i); return m ? `https://www.dailymotion.com/embed/video/${m[1]}?autoplay=1` : null; }
    if (h === 'dai.ly') { const m = u.pathname.match(/^\/([a-z0-9]+)/i); return m ? `https://www.dailymotion.com/embed/video/${m[1]}?autoplay=1` : null; }
  } catch { /* adresse invalide */ }
  return null;
}

export function lienValide(url) {
  try { const u = new URL(url); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; }
}
