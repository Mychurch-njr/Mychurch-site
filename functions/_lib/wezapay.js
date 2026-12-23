// Vérifie un paiement auprès de WezaPay puis le confirme en base (commun au callback et à la vérification manuelle).
// Renvoie { code: 'ok' | 'ignore' | 'erreur', http, detail }.
export async function verifierEtConfirmer(ref, env) {
  const cle = (env.WEZAPAY_CLE || '').trim();
  if (!cle || !env.WEZAPAY_MERCHANT || !env.PAIEMENT_SECRET) return { code: 'erreur', http: 503, detail: 'variables Cloudflare manquantes' };
  const auth = `Basic ${btoa(`${env.WEZAPAY_MERCHANT.trim()}:${cle}`)}`;
  let rv;
  for (let essai = 0; essai < 3; essai++) {
    try { rv = await fetch(`https://appwezapay.wezafiles.com/api/widget/v1/checkout-sessions?reference=${encodeURIComponent(ref)}`, { headers: { Authorization: auth, Accept: 'application/json', 'User-Agent': 'MYCHURCH-Kongo/1.0 (+https://mychurch-site.pages.dev)' } }); }
    catch { rv = null; }
    if (rv && rv.status < 500) break;
    await new Promise((r) => setTimeout(r, 700));
  }
  if (!rv) return { code: 'erreur', http: 502, detail: 'WezaPay injoignable' };
  if (!rv.ok) return { code: 'erreur', http: 502, detail: `vérification WezaPay refusée (HTTP ${rv.status})` };
  const jv = await rv.json().catch(() => null);
  let s = jv && jv.data !== undefined ? jv.data : jv;
  if (Array.isArray(s)) s = s.find((x) => x && x.reference === ref);
  if (!s || s.reference !== ref) return { code: 'erreur', http: 502, detail: 'session introuvable chez WezaPay' };
  if (s.status !== 'paid') return { code: 'ignore', http: 200, detail: `statut WezaPay : ${s.status}` };
  const pay = s.payment && s.payment.status && s.payment.status !== 'succeeded' ? s.payment.status : null;
  if (pay) return { code: 'ignore', http: 200, detail: `paiement ${pay}` };

  let base = ''; try { base = new URL((env.NEXT_PUBLIC_SUPABASE_URL || '').trim()).origin; } catch { return { code: 'erreur', http: 503, detail: 'configuration Supabase' }; }
  const anon = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const generique = ref.startsWith('PY-');
  const rc = await fetch(`${base}/rest/v1/rpc/${generique ? 'confirmer_paiement' : 'confirmer_mise_en_avant'}`, {
    method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_reference: ref, p_secret: env.PAIEMENT_SECRET.trim(), p_montant: Number(s.amount), p_devise: String(s.currency), p_paiement: (s.payment && s.payment.reference) || s.id || null }),
  });
  if (!rc.ok) { const e = await rc.json().catch(() => ({})); return { code: 'erreur', http: 500, detail: e.message || `activation impossible (HTTP ${rc.status})` }; }
  return { code: 'ok', http: 200, detail: 'ok' };
}

// Le callback est signé (HMAC avec votre clé) : son contenu est fiable. On confirme directement avec le montant et la devise
// qu'il contient ; la base les compare à la commande (montant/devise différents = refus).
export async function confirmerDepuisCallback(ref, data, env) {
  if (!env.PAIEMENT_SECRET) return { code: 'erreur', http: 503, detail: 'variables Cloudflare manquantes' };
  const statut = String(data.status || '').toLowerCase();
  if (statut && !['paid', 'succeeded', 'success', 'completed'].includes(statut)) return { code: 'ignore', http: 200, detail: `statut ${statut}` };
  const montant = Number(data.amount); const devise = String(data.currency || '');
  if (!isFinite(montant) || montant <= 0 || !devise) return null; // données incomplètes : on retombe sur la vérification par l'API
  let base = ''; try { base = new URL((env.NEXT_PUBLIC_SUPABASE_URL || '').trim()).origin; } catch { return { code: 'erreur', http: 503, detail: 'configuration Supabase' }; }
  const anon = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const generique = ref.startsWith('PY-');
  const rc = await fetch(`${base}/rest/v1/rpc/${generique ? 'confirmer_paiement' : 'confirmer_mise_en_avant'}`, {
    method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_reference: ref, p_secret: env.PAIEMENT_SECRET.trim(), p_montant: montant, p_devise: devise, p_paiement: data.reference || null }),
  });
  if (!rc.ok) { const e = await rc.json().catch(() => ({})); return { code: 'erreur', http: 500, detail: e.message || `activation impossible (HTTP ${rc.status})` }; }
  return { code: 'ok', http: 200, detail: 'ok' };
}
