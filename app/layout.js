import Link from 'next/link';
import { Inter, Manrope } from 'next/font/google';
import EnTete from '@/components/EnTete';
import BarreOnglets from '@/components/BarreOnglets';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--police-corps' });
const manrope = Manrope({ subsets: ['latin'], weight: ['700', '800'], variable: '--police-titre' });

export const metadata = {
  title: 'MYCHURCH · Votre église, où que vous soyez',
  description:
    'Trouvez une église près de chez vous, lisez la Bible (Louis Segond 1910, World English Bible) et retrouvez votre communauté où que vous soyez.',
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#16348C', viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={`${inter.variable} ${manrope.variable}`}>
      <body>
        <EnTete />
        <main>{children}</main>
        <footer className="pied">
          <div className="conteneur pied-ligne">
            <span><strong>MYCHURCH</strong> · Votre église, où que vous soyez.</span>
            <nav className="pied-liens" aria-label="Informations">
              <Link href="/a-propos">À propos</Link>
              <Link href="/confidentialite">Confidentialité</Link>
              <Link href="/conditions">Conditions</Link>
              <Link href="/contact">Contact</Link>
            </nav>
            <span className="discret">Carte © contributeurs OpenStreetMap</span>
          </div>
        </footer>
        <BarreOnglets />
      </body>
    </html>
  );
}
