export const dynamic = 'force-static';

const BASE = 'https://mychurch-site.pages.dev';
const PAGES = ['', '/carte', '/evenements', '/actualites', '/communaute', '/bible', '/musique', '/priere', '/formations', '/opportunites', '/marche', '/jeunesse', '/a-propos', '/contact', '/conditions', '/confidentialite'];

// Lit une liste publique dans Supabase au moment du déploiement. En cas de souci, le plan du site reste valable sans elle.
async function lire(chemin) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  const cle = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!url || !cle) return [];
  try {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(`${url}/rest/v1/${chemin}`, { headers: { apikey: cle, Authorization: `Bearer ${cle}` }, signal: ctrl.signal });
    clearTimeout(minuteur);
    if (!r.ok) return [];
    const d = await r.json();
    return Array.isArray(d) ? d : [];
  } catch (e) {
    return [];
  }
}

export default async function sitemap() {
  const fixes = PAGES.map((p) => ({ url: BASE + p, changeFrequency: 'weekly', priority: p === '' ? 1 : 0.6 }));
  const [lieux, minisites] = await Promise.all([
    lire('lieux_publics?select=id&limit=5000'),
    lire('minisites?select=slug&actif=eq.true&limit=5000'),
  ]);
  const fiches = lieux.filter((l) => l && l.id).map((l) => ({ url: `${BASE}/lieu?id=${l.id}`, changeFrequency: 'weekly', priority: 0.7 }));
  const sites = minisites.filter((m) => m && m.slug).map((m) => ({ url: `${BASE}/mini-site?e=${m.slug}`, changeFrequency: 'weekly', priority: 0.7 }));
  return [...fixes, ...fiches, ...sites];
}
