// Prépare un paiement WezaPay « bouton dynamique » : crée la commande en base (au nom de l'utilisateur connecté),
// puis signe le jeton de paiement avec la clé WezaPay (qui ne quitte jamais le serveur).
// Variables Cloudflare : WEZAPAY_MERCHANT, WEZAPAY_CLE (whsec_… ou whsec_test_…), NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY.
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const b64url = (octets) => { let s = ''; octets.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

async function signer(texte, cle) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(cle), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texte)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  const jeton = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jeton) return json({ erreur: 'Connexion requise' }, 401);
  let corps; try { corps = await request.json(); } catch { return json({ erreur: 'Requête invalide' }, 400); }
  let base = ''; try { base = new URL((env.NEXT_PUBLIC_SUPABASE_URL || '').trim()).origin; } catch { return json({ erreur: 'Configuration manquante' }, 503); }
  const anon = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const rpc = (nom, args) => fetch(`${base}/rest/v1/rpc/${nom}`, { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });

  // Deux familles : « mise en avant d'église » (lieu + offre, module 054) et paiements génériques (type + données, module 055)
  let c; let lieu = null; let generique = false;
  if (corps.type) {
    const type = String(corps.type);
    if (!['annonce', 'pub', 'abo_mensuel', 'abo_annuel', 'sponsor', 'don_media'].includes(type) || typeof corps.donnees !== 'object' || !corps.donnees) return json({ erreur: 'Requête invalide' }, 400);
    if (JSON.stringify(corps.donnees).length > 6000) return json({ erreur: 'Données trop volumineuses' }, 400);
    const r = await rpc('creer_paiement', { p_type: type, p_donnees: corps.donnees });
    const d = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(d) || !d[0]) return json({ erreur: (d && d.message) || 'Commande impossible' }, r.status === 401 ? 401 : 400);
    c = d[0]; generique = true;
    if (c.gratuit) return json({ gratuit: true, reference: c.reference });
  } else {
    lieu = String(corps.lieu || ''); const offre = String(corps.offre || '');
    if (!/^[0-9a-f-]{36}$/i.test(lieu) || !/^[a-z0-9_-]{1,40}$/i.test(offre)) return json({ erreur: 'Requête invalide' }, 400);
    const r = await rpc('creer_commande_mise_en_avant', { p_lieu: lieu, p_offre: offre });
    const d = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(d) || !d[0]) return json({ erreur: (d && d.message) || 'Commande impossible' }, r.status === 401 ? 401 : 400);
    c = d[0];
  }

  if (!env.WEZAPAY_MERCHANT || !env.WEZAPAY_CLE) return json({ erreur: 'Le paiement n’est pas encore configuré.' }, 503);
  const charge = {
    merchant: env.WEZAPAY_MERCHANT.trim(), amount: Number(c.montant), currency: c.devise, reference: c.reference,
    description: c.description, expires_at: Math.floor(Date.now() / 1000) + 3600, metadata: generique ? { ref: c.reference } : { ref: c.reference, lieu },
  };
  const b64 = b64url(new TextEncoder().encode(JSON.stringify(charge)));
  const signature = await signer(b64, env.WEZAPAY_CLE.trim());
  return json({ token: `${b64}.${signature}`, reference: c.reference, montant: c.montant, devise: c.devise, montant_affiche: c.montant_affiche ?? c.montant, devise_affichee: c.devise_affichee || c.devise });
}
export const onRequest = () => new Response('méthode non autorisée', { status: 405 });
