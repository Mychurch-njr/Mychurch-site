// Vérification déclenchée par le navigateur juste après le paiement : ne dépend pas du callback de WezaPay.
// Sans risque : le paiement est contrôlé auprès de WezaPay et l'opération est idempotente.
import { verifierEtConfirmer } from '../_lib/wezapay.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export async function onRequestPost({ request, env }) {
  let corps; try { corps = await request.json(); } catch { return json({ erreur: 'Requête invalide' }, 400); }
  const ref = String(corps.reference || '');
  if (!/^(MA|PY)-[0-9a-f]{16}$/.test(ref)) return json({ erreur: 'Référence invalide' }, 400);
  const r = await verifierEtConfirmer(ref, env);
  return json({ etat: r.code, detail: r.detail }, 200);
}
export const onRequest = () => new Response('méthode non autorisée', { status: 405 });
