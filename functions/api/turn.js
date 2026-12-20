// Fournit des identifiants TURN temporaires (relais Cloudflare) aux utilisateurs connectés, pour que les appels
// traversent les réseaux mobiles. Variables Cloudflare : TURN_KEY_ID, TURN_KEY_API_TOKEN (facultatives :
// sans elles, l'application utilise uniquement STUN), NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY.
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequestGet({ request, env }) {
  const jeton = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jeton) return json({ erreur: 'connexion requise' }, 401);
  let base = '';
  try { base = new URL((env.NEXT_PUBLIC_SUPABASE_URL || '').trim()).origin; } catch { return json({ iceServers: [] }); }
  const u = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: `Bearer ${jeton}`, apikey: (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim() } });
  if (!u.ok) return json({ erreur: 'connexion requise' }, 401);
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: [] });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 3600 }),
    });
    if (!r.ok) return json({ iceServers: [] });
    const d = await r.json();
    const liste = Array.isArray(d.iceServers) ? d.iceServers : d.iceServers ? [d.iceServers] : [];
    // le port 53 est bloqué par les navigateurs
    const propre = liste.map((s) => ({ ...s, urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((x) => !/:53(\?|$)/.test(x)) })).filter((s) => s.urls.length);
    return json({ iceServers: propre });
  } catch { return json({ iceServers: [] }); }
}
export const onRequest = () => new Response('méthode non autorisée', { status: 405 });
