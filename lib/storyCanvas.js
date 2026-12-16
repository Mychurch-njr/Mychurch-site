// Dessin d'une story verticale 1080 x 1920 : photo (sur fond flou) et/ou texte rédigé
export const L = 1080;
export const H = 1920;
export const FONDS = [['#16348C', '#2F5BD6'], ['#C2410C', '#F2A93B'], ['#0E7C66', '#34D399'], ['#6D28D9', '#EC4899'], ['#111827', '#4B5563'], ['#B91C1C', '#F97316']];
export const COULEURS = ['#FFFFFF', '#FFD36B', '#111111', '#9DB6F0', '#F87171'];
export const TAILLES = [{ id: 'p', px: 58 }, { id: 'm', px: 80 }, { id: 'g', px: 108 }];
const POLICE = 'Inter, system-ui, -apple-system, sans-serif';

function rectArrondi(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function lignes(ctx, texte, largeur) {
  const res = [];
  texte.split('\n').forEach((par) => {
    let cur = '';
    par.split(/\s+/).filter(Boolean).forEach((mot) => {
      const test = cur ? `${cur} ${mot}` : mot;
      if (ctx.measureText(test).width > largeur && cur) { res.push(cur); cur = mot; } else cur = test;
    });
    res.push(cur);
  });
  return res;
}

// opts : { image (ImageBitmap | null), texte, couleur, fond (index), taille ('p'|'m'|'g'), position ('haut'|'milieu'|'bas'), bandeau (bool) }
export function dessinerStory(canvas, opts) {
  const { image, texte = '', couleur = '#FFFFFF', fond = 0, taille = 'm', position = 'milieu', bandeau = false } = opts;
  canvas.width = L; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (image) {
    // fond : la photo très réduite puis agrandie (flou), assombrie
    const p = document.createElement('canvas'); p.width = 18; p.height = 32;
    const pc = p.getContext('2d');
    const rc = Math.max(18 / image.width, 32 / image.height);
    pc.drawImage(image, (18 - image.width * rc) / 2, (32 - image.height * rc) / 2, image.width * rc, image.height * rc);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(p, 0, 0, L, H);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, L, H);
    const r = Math.min(L / image.width, H / image.height);
    const w = image.width * r; const h = image.height * r;
    ctx.drawImage(image, (L - w) / 2, (H - h) / 2, w, h);
  } else {
    const [a, b] = FONDS[fond % FONDS.length];
    const g = ctx.createLinearGradient(0, 0, L, H); g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
  }
  const t = texte.trim();
  if (!t) return;
  const px = (TAILLES.find((x) => x.id === taille) || TAILLES[1]).px;
  ctx.font = `800 ${px}px ${POLICE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const ls = lignes(ctx, t, 880); const inter = Math.round(px * 1.28); const hb = ls.length * inter;
  const y0 = position === 'haut' ? 260 : position === 'bas' ? H - 300 - hb : (H - hb) / 2;
  if (bandeau) {
    const lm = Math.max(...ls.map((l) => ctx.measureText(l).width));
    ctx.fillStyle = 'rgba(0,0,0,.55)'; rectArrondi(ctx, (L - lm) / 2 - 36, y0 - 30, lm + 72, hb + 52, 36); ctx.fill();
  } else { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3; }
  ctx.fillStyle = couleur;
  ls.forEach((l, i) => ctx.fillText(l, L / 2, y0 + i * inter));
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
}

export const canvasEnBlob = (canvas) => new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Image impossible à créer'))), 'image/jpeg', 0.8));
