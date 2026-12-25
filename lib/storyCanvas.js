// Dessin d'une story verticale 1080 x 1920 : fond (photo sur fond flou, ou dégradé) + filtre + éléments (textes, stickers)
export const L = 1080;
export const H = 1920;
export const FONDS = [['#16348C', '#2F5BD6'], ['#C2410C', '#F2A93B'], ['#0E7C66', '#34D399'], ['#6D28D9', '#EC4899'], ['#111827', '#4B5563'], ['#B91C1C', '#F97316']];
export const COULEURS = ['#FFFFFF', '#FFD36B', '#111111', '#9DB6F0', '#F87171'];
export const TAILLES_TEXTE = [48, 62, 80, 104, 132];
export const FILTRES = [['aucun', 'Normal'], ['noir', 'Noir et blanc'], ['sepia', 'Sépia'], ['vif', 'Vif'], ['chaud', 'Chaud'], ['froid', 'Froid'], ['fondu', 'Fondu']];
export const STICKERS = ['🙏', '✝️', '🕊️', '⛪', '📖', '❤️', '🙌', '👏', '🔥', '✨', '😇', '😊', '😍', '🥹', '🤗', '😂', '🎶', '🎉', '🌍', '🇨🇩', '☀️', '🌈', '💒', '🕯️', '🍞', '🌿', '💛', '💙', '🤍', '👑', '⭐', '💫', '🎤', '🥁', '🎹', '🙂', '😎', '🤝', '💪', '🏆'];
const POLICE = 'Inter, system-ui, -apple-system, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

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

function filtrer(ctx, id) {
  if (!id || id === 'aucun') return;
  const d = ctx.getImageData(0, 0, L, H); const a = d.data;
  const c = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i]; const g = a[i + 1]; const b = a[i + 2]; const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    if (id === 'noir') { a[i] = a[i + 1] = a[i + 2] = lum; }
    else if (id === 'sepia') { a[i] = c(0.393 * r + 0.769 * g + 0.189 * b); a[i + 1] = c(0.349 * r + 0.686 * g + 0.168 * b); a[i + 2] = c(0.272 * r + 0.534 * g + 0.131 * b); }
    else if (id === 'vif') { a[i] = c((lum + (r - lum) * 1.4 - 128) * 1.08 + 128); a[i + 1] = c((lum + (g - lum) * 1.4 - 128) * 1.08 + 128); a[i + 2] = c((lum + (b - lum) * 1.4 - 128) * 1.08 + 128); }
    else if (id === 'chaud') { a[i] = c(r * 1.1 + 8); a[i + 1] = c(g * 1.02); a[i + 2] = c(b * 0.88); }
    else if (id === 'froid') { a[i] = c(r * 0.9); a[i + 1] = c(g * 1.0 + 2); a[i + 2] = c(b * 1.12 + 8); }
    else if (id === 'fondu') { a[i] = c(r * 0.82 + 40); a[i + 1] = c(g * 0.82 + 40); a[i + 2] = c(b * 0.82 + 44); }
  }
  ctx.putImageData(d, 0, 0);
}

// Fond : photo entière sur fond flou, ou dégradé ; puis filtre. Résultat gardé dans `canvas` (mis en cache par l'éditeur).
export function construireFond(canvas, { image = null, fond = 0, filtre = 'aucun' }) {
  canvas.width = L; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (image) {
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
  filtrer(ctx, filtre);
}

// Éléments : { id, k: 't' | 's', x, y (0..1, centre), texte, couleur, taille (index), bandeau | emoji, px }
export function composer(canvas, fondCanvas, items, selectionId = null) {
  canvas.width = L; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(fondCanvas, 0, 0);
  const boites = [];
  items.forEach((it) => {
    const cx = it.x * L; const cy = it.y * H;
    if (it.k === 's') {
      ctx.font = `${it.px}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(it.emoji, cx, cy + it.px * 0.04);
      boites.push({ id: it.id, x0: cx - it.px * 0.62, y0: cy - it.px * 0.62, x1: cx + it.px * 0.62, y1: cy + it.px * 0.62 });
    } else if (it.k === 'v') {
      const px = 62; const pr = 44;
      ctx.font = `800 ${px}px ${POLICE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const ls = lignes(ctx, `« ${it.texte} »`, 820); const inter = Math.round(px * 1.3); const hb = ls.length * inter;
      const lm = Math.max(...ls.map((l) => ctx.measureText(l).width));
      const h = hb + pr + 80; const y0 = cy - h / 2; const larg = Math.max(lm, 400) + 100;
      ctx.fillStyle = 'rgba(0,0,0,.52)'; rectArrondi(ctx, cx - larg / 2, y0, larg, h, 48); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ls.forEach((l, i) => ctx.fillText(l, cx, y0 + 40 + i * inter));
      ctx.font = `700 ${pr}px ${POLICE}`; ctx.fillStyle = '#FFD36B'; ctx.fillText(`— ${it.ref}`, cx, y0 + 40 + hb + 12);
      boites.push({ id: it.id, x0: cx - larg / 2, y0, x1: cx + larg / 2, y1: y0 + h });
    } else {
      const t = (it.texte || '').trim();
      if (!t) return;
      const px = TAILLES_TEXTE[it.taille ?? 2];
      ctx.font = `800 ${px}px ${POLICE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const ls = lignes(ctx, t, 900); const inter = Math.round(px * 1.28); const hb = ls.length * inter;
      const y0 = cy - hb / 2; const lm = Math.max(...ls.map((l) => ctx.measureText(l).width));
      if (it.bandeau) { ctx.fillStyle = 'rgba(0,0,0,.55)'; rectArrondi(ctx, cx - lm / 2 - 36, y0 - 26, lm + 72, hb + 46, 36); ctx.fill(); ctx.shadowColor = 'transparent'; }
      else { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3; }
      ctx.fillStyle = it.couleur || '#FFFFFF';
      ls.forEach((l, i) => ctx.fillText(l, cx, y0 + i * inter));
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      boites.push({ id: it.id, x0: cx - lm / 2 - 36, y0: y0 - 26, x1: cx + lm / 2 + 36, y1: y0 + hb + 20 });
    }
  });
  if (selectionId) {
    const b = boites.find((x) => x.id === selectionId);
    if (b) { ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 5; ctx.setLineDash([22, 16]); rectArrondi(ctx, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 24); ctx.stroke(); ctx.setLineDash([]); }
  }
  return boites;
}

export const canvasEnBlob = (canvas) => new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Image impossible à créer'))), 'image/jpeg', 0.8));
