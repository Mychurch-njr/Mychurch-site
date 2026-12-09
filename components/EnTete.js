'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUtilisateur } from '@/lib/auth';
import Icone from '@/components/Icones';
import Logo from '@/components/Logo';

const LIENS = [
  { href: '/', texte: 'Accueil', exact: true },
  { href: '/recherche', texte: 'Rechercher' },
  { href: '/carte', texte: 'Carte' },
  { href: '/bible', texte: 'Bible' },
  { href: '/evenements', texte: 'Événements' },
  { href: '/proposer', texte: 'Proposer un lieu' },
];

export default function EnTete() {
  const chemin = usePathname();
  const { utilisateur } = useUtilisateur();
  if (chemin === '/bienvenue' || chemin === '/langue') return null;
  const actif = (l) => (l.exact ? chemin === l.href : chemin.startsWith(l.href));

  return (
    <header className="entete">
      <div className="conteneur entete-ligne">
        <Link href="/" className="logo">
          <span className="logo-marque" aria-hidden="true"><Logo taille={38} /></span>
          MYCHURCH
        </Link>
        <nav className="menu" aria-label="Navigation principale">
          {LIENS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={actif(l) ? 'page' : undefined}>{l.texte}</Link>
          ))}
          <Link href="/notifications" aria-label="Notifications"><Icone nom="cloche" taille={20} /></Link>
          {utilisateur ? <Link href="/compte" className="menu-compte">Mon compte</Link> : <Link href="/connexion" className="menu-compte">Se connecter</Link>}
        </nav>
        <Link href="/notifications" className="cloche" aria-label="Notifications"><Icone nom="cloche" /></Link>
      </div>
    </header>
  );
}
