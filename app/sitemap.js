export const dynamic = 'force-static';

const BASE = 'https://mychurch-site.pages.dev';
const PAGES = ['', '/carte', '/evenements', '/actualites', '/communaute', '/bible', '/musique', '/priere', '/formations', '/opportunites', '/marche', '/jeunesse', '/a-propos', '/contact', '/conditions', '/confidentialite'];

export default function sitemap() {
  return PAGES.map((p) => ({ url: BASE + p, changeFrequency: 'weekly', priority: p === '' ? 1 : 0.6 }));
}
