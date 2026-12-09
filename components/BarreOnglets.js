'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icone from '@/components/Icones';

const ONGLETS = [
  { href: '/', texte: 'Accueil', icone: 'accueil', exact: true },
  { href: '/carte', texte: 'Carte', icone: 'carte' },
  { href: '/evenements', texte: 'Événements', icone: 'calendrier' },
  { href: '/bible', texte: 'Bible', icone: 'livre' },
  { href: '/compte', texte: 'Profil', icone: 'profil', aussi: ['/connexion', '/favoris', '/espace-responsable', '/mes-avis'] },
];

export default function BarreOnglets() {
  const chemin = usePathname();
  if (chemin === '/bienvenue' || chemin === '/langue') return null;
  const actif = (o) => (o.exact ? chemin === o.href : chemin.startsWith(o.href) || (o.aussi || []).some((a) => chemin.startsWith(a)));
  return (
    <nav className="onglets" aria-label="Navigation">
      {ONGLETS.map((o) => (
        <Link key={o.href} href={o.href} aria-current={actif(o) ? 'page' : undefined}>
          <Icone nom={o.icone} />
          {o.texte}
        </Link>
      ))}
    </nav>
  );
}
