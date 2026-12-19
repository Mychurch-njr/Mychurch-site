// Cloudflare Pages Function : envoie les notifications téléphone (Web Push, protocole standard, gratuit).
// Appelée par Supabase (pg_net) avec l'en-tête x-push-secret. Variables Cloudflare à définir :
//   PUSH_SECRET (secret partagé avec Supabase), VAPID_PUBLIC, VAPID_PRIVATE (clés VAPID), VAPID_SUJET (facultatif, mailto:…)
const enc = new TextEncoder();

export const b64uVersOctets = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
export const octetsVersB64u = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const concat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; a.forEach((x) => { o.set(x, p); p += x.length; }); return o; };

async function hkdf(sel, ikm, info, octets) {
  const cle = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sel, info }, cle, octets * 8));
}

// Chiffrement RFC 8291 (aes128gcm) d'un message pour un abonnement
export async function chiffrer(message, p256dh, auth) {
  const uaPublic = b64uVersOctets(p256dh);
  const secretAuth = b64uVersOctets(auth);
  const paire = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', paire.publicKey));
  const uaCle = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const partage = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaCle }, paire.privateKey, 256));
  const ikm = await hkdf(secretAuth, partage, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sel, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const cleAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const clair = concat(enc.encode(message), new Uint8Array([2]));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, cleAes, clair));
  const entete = concat(sel, new Uint8Array([0, 0, 0x10, 0]), new Uint8Array([asPublic.length]), asPublic);
  return concat(entete, chiffre);
}

// Jeton VAPID (JWT ES256) pour l'origine du service de push
export async function jetonVapid(endpoint, publique, privee, sujet) {
  const pub = b64uVersOctets(publique);
  const jwk = { kty: 'EC', crv: 'P-256', x: octetsVersB64u(pub.slice(1, 33)), y: octetsVersB64u(pub.slice(33, 65)), d: privee, ext: true };
  const cle = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const entete = octetsVersB64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corps = octetsVersB64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sujet })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cle, enc.encode(`${entete}.${corps}`)));
  return `${entete}.${corps}.${octetsVersB64u(signature)}`;
}

async function envoyerUn(sub, message, env) {
  const sujet = env.VAPID_SUJET || 'mailto:contact@mychurch.cd';
  const corps = await chiffrer(message, sub.p256dh, sub.auth);
  const jeton = await jetonVapid(sub.endpoint, env.VAPID_PUBLIC, env.VAPID_PRIVATE, sujet);
  const rep = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal', Authorization: `vapid t=${jeton}, k=${env.VAPID_PUBLIC}` },
    body: corps,
  });
  return rep.status;
}

export async function onRequestPost({ request, env }) {
  if (!env.PUSH_SECRET || request.headers.get('x-push-secret') !== env.PUSH_SECRET) return new Response('interdit', { status: 403 });
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return new Response('clés VAPID manquantes', { status: 500 });
  let d;
  try { d = await request.json(); } catch { return new Response('requête invalide', { status: 400 }); }
  const subs = (Array.isArray(d.subs) ? d.subs : []).filter((s) => s && /^https:\/\//.test(s.endpoint || '') && s.p256dh && s.auth).slice(0, 10);
  const message = JSON.stringify({ titre: String(d.titre || 'MYCHURCH Kongo').slice(0, 80), corps: String(d.corps || '').slice(0, 160), url: String(d.url || '/notifications').slice(0, 200) });
  const res = await Promise.allSettled(subs.map((s) => envoyerUn(s, message, env)));
  const statuts = res.map((r) => (r.status === 'fulfilled' ? r.value : 0));
  return new Response(JSON.stringify({ envoyes: statuts.filter((s) => s >= 200 && s < 300).length, statuts }), { headers: { 'Content-Type': 'application/json' } });
}
export const onRequest = () => new Response('méthode non autorisée', { status: 405 });
