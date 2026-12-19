export const dynamic = 'force-static';

export default function manifest() {
  return {
    name: 'MYCHURCH Kongo',
    short_name: 'MYCHURCH Kongo',
    description: 'Trouvez une église près de chez vous et lisez la Bible.',
    start_url: '/',
    display: 'standalone',
    background_color: '#16348C',
    theme_color: '#16348C',
    lang: 'fr',
    icons: [
      { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
