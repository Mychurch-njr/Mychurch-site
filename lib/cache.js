// Mémoire rapide « afficher d'abord, actualiser ensuite » : au retour sur une page, les dernières
// données connues s'affichent aussitôt pendant que les nouvelles se chargent.
const M = new Map();

export function lireCache(cle) {
  const e = M.get(cle);
  if (e) return e.v;
  try {
    const s = sessionStorage.getItem('mc:' + cle);
    if (s) { const o = JSON.parse(s); M.set(cle, o); return o.v; }
  } catch (e2) { /* stockage indisponible */ }
  return undefined;
}

export function ecrireCache(cle, v) {
  const o = { v, t: Date.now() };
  M.set(cle, o);
  try { sessionStorage.setItem('mc:' + cle, JSON.stringify(o)); } catch (e) { /* plein ou indisponible */ }
}
