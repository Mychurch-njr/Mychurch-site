export const dynamic = 'force-static';

export default function robots() {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/compte', '/espace-responsable', '/messages', '/conversation', '/connexion'] }],
    sitemap: 'https://mychurch-site.pages.dev/sitemap.xml',
  };
}
