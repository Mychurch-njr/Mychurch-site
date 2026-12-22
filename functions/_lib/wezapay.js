// Vérifie un paiement auprès de WezaPay puis le confirme en base (commun au callback et à la vérification manuelle).
// Renvoie { code: 'ok' | 'ignore' | 'erreur', http, detail }.
export async function verifierEtConfirmer(ref, env) {
  const cle = (env.WEZAPAY_CLE || '').trim();
  if (!cle || !env.WEZAPAY_MERCHANT || !env.PAIEMENT_SECRET) return { code: 'erreur', http: 503, detail: 'variables Cloudflare manquantes' };
  const auth = `Basic ${btoa(`${env.WEZAPAY_MERCHANT.trim()}:${cle}`)}`;
  let rv;
  try { rv = await fetch(`https://appwezapay.wezafiles.com/api/widget/v1/checkout-sessions?reference=${encodeURIComponent(ref)}`, { headers: { Authorization: auth, Accept: 'application/json' } }); }
  catch { return { code: 'erreur', http: 502, detail: 'WezaPay injoignable' }; }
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
