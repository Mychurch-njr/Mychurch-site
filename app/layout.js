import Link from 'next/link';
import { Inter, Manrope } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--police-corps' });
const manrope = Manrope({ subsets: ['latin'], weight: ['700', '800'], variable: '--police-titre' });

export const metadata = {
  title: 'MYCHURCH · Votre lieu de culte, où que vous soyez',
  description:
    'Trouvez une église, une mosquée, une synagogue ou un temple près de chez vous et retrouvez votre communauté où que vous soyez.',
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#16348C' };

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={`${inter.variable} ${manrope.variable}`}>
      <body>
        <header className="entete">
          <div className="conteneur entete-ligne">
            <Link href="/" className="logo">
              <span className="logo-marque" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F4BE3A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" />
                  <path d="M9.5 12v-2a2.5 2.5 0 015 0v2" />
                </svg>
              </span>
              MYCHURCH
            </Link>
            <nav className="menu" aria-label="Navigation principale">
              <Link href="/recherche">Rechercher</Link>
              <Link href="/proposer">Proposer un lieu</Link>
              <Link href="/a-propos">À propos</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="pied">
          <div className="conteneur pied-ligne">
            <span><strong>MYCHURCH</strong> · Votre lieu de culte, où que vous soyez.</span>
            <span className="discret">Carte © contributeurs OpenStreetMap</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
