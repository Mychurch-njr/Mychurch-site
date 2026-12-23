// Reçoit l'avis de paiement de WezaPay (callback signé), le vérifie, le re-contrôle auprès de l'API WezaPay,
// puis active la mise en avant via la fonction SQL confirmer_mise_en_avant.
// Variables Cloudflare : WEZAPAY_MERCHANT, WEZAPAY_CLE, PAIEMENT_SECRET (même valeur que config_paiement.secret), NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY.
import { verifierEtConfirmer, confirmerDepuisCallback } from '../_lib/wezapay.js';
const ok = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });

async function hmacHex(texte, cle) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(cle), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texte)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function egal(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

export async function onRequestPost({ request, env }) {
  const brut = await request.text();
  const cle = (env.WEZAPAY_CLE || '').trim();
  if (!cle || !env.WEZAPAY_MERCHANT || !env.PAIEMENT_SECRET) return ok({ erreur: 'non configuré' }, 503);

  // 1. Signature : X-WezaPay-Signature = t=<horodatage>,v1=<HMAC-SHA256 de "t.corps">
  const entete = request.headers.get('X-WezaPay-Signature') || '';
  const t = (/t=([^,]+)/.exec(entete) || [])[1]; const v1 = (/v1=([0-9a-f]+)/i.exec(entete) || [])[1];
  if (!t || !v1) return ok({ erreur: 'signature absente' }, 400);
  const attendu = await hmacHex(`${t}.${brut}`, cle);
  if (!egal(attendu, v1.toLowerCase())) return ok({ erreur: 'signature invalide' }, 400);
  const tn = Number(t); const maintenantSec = Date.now() / 1000;
  const tSec = tn > 1e12 ? tn / 1000 : tn;
  if (!isFinite(tSec) || Math.abs(maintenantSec - tSec) > 300) return ok({ erreur: 'horodatage trop ancien' }, 400);

  let evt; try { evt = JSON.parse(brut); } catch { return ok({ erreur: 'corps invalide' }, 400); }
  const type = request.headers.get('X-WezaPay-Event') || evt.type || evt.event || '';
  if (type && type !== 'payment.succeeded') return ok({ ignore: type }); // abonnements, etc. : sans objet ici

  // 2. Notre référence de commande (MA-…) : on la cherche dans la charge utile
  const data = evt.data || evt;
  const candidats = [data.metadata && data.metadata.ref, data.merchant_reference, data.reference, data.session && data.session.reference, data.checkout_session && data.checkout_session.reference];
  const ref = candidats.find((x) => typeof x === 'string' && /^(MA|PY)-[0-9a-f]{16}$/.test(x));
  if (!ref) return ok({ ignore: 'référence inconnue' });

  // 3. Re-contrôle auprès de WezaPay puis activation en base (le montant et la devise sont comparés à la commande)
  const r = (await confirmerDepuisCallback(ref, data, env)) || (await verifierEtConfirmer(ref, env));
  if (r.code === 'ok') return ok({ ok: true });
  if (r.code === 'ignore') return ok({ ignore: r.detail });
  return ok({ erreur: r.detail }, r.http); // WezaPay réessaiera
}
export const onRequest = () => new Response('méthode non autorisée', { status: 405 });
