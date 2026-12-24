import { Inter, Manrope } from 'next/font/google';
import EnTete from '@/components/EnTete';
import BarreOnglets from '@/components/BarreOnglets';
import ScrollEntete from '@/components/ScrollEntete';
import Pied from '@/components/Pied';
import EnregistrerSW from '@/components/EnregistrerSW';
import BandeauCookies from '@/components/BandeauCookies';
import Presence from '@/components/Presence';
import BandeauSanction from '@/components/BandeauSanction';
import AppelsGlobaux from '@/components/AppelsGlobaux';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--police-corps' });
const manrope = Manrope({ subsets: ['latin'], weight: ['700', '800'], variable: '--police-titre' });

export const metadata = {
  title: 'MYCHURCH Kongo · Votre église, où que vous soyez',
  description:
    'Trouvez une église près de chez vous, lisez la Bible (Louis Segond 1910, World English Bible) et retrouvez votre communauté où que vous soyez.',
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#16348C', viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={`${inter.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var d=document.documentElement,l=localStorage,t=l.getItem('mc-theme'),x=l.getItem('mc-texte');if(t==='clair')d.dataset.theme='light';if(t==='sombre')d.dataset.theme='dark';if(x==='petit'||x==='grand')d.dataset.texte=x;if(l.getItem('mc-eco')==='1')d.dataset.eco='1'}catch(e){}" }} />
      </head>
      <body>
        <EnTete />
        <main>{children}</main>
        <Pied />
        <BarreOnglets />
        <ScrollEntete />
        <EnregistrerSW />
        <BandeauCookies />
        <Presence />
        <BandeauSanction />
        <AppelsGlobaux />
      </body>
    </html>
  );
}
