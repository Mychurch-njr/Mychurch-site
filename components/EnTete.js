'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUtilisateur } from '@/lib/auth';
import Icone from '@/components/Icones';
import Logo from '@/components/Logo';
import SelecteurLangue from '@/components/SelecteurLangue';
import { useLangue } from '@/lib/i18n';

const LIENS = [
  { href: '/', texte: 'Accueil', exact: true },
  { href: '/recherche', texte: 'Rechercher' },
  { href: '/carte', texte: 'Carte' },
  { href: '/bible', texte: 'Bible' },
  { href: '/musique', texte: 'Musique' },
  { href: '/evenements', texte: 'Événements' },
  { href: '/proposer', texte: 'Proposer un lieu' },
];

export default function EnTete() {
  const chemin = usePathname();
  const { utilisateur } = useUtilisateur();
  const { t } = useLangue();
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
            <Link key={l.href} href={l.href} aria-current={actif(l) ? 'page' : undefined}>{t(l.texte)}</Link>
          ))}
          {utilisateur ? <Link href="/messages" aria-label="Messages"><Icone nom="message" taille={20} /></Link> : null}
          <Link href="/notifications" aria-label="Notifications"><Icone nom="cloche" taille={20} /></Link>
          <SelecteurLangue />
          {utilisateur ? <Link href="/compte" className="menu-compte">{t('Mon compte')}</Link> : <Link href="/connexion" className="menu-compte">{t('Se connecter')}</Link>}
        </nav>
        <span className="actions-mobile"><SelecteurLangue />
  {utilisateur ? <Link href="/messages" className="cloche" aria-label="Messages"><Icone nom="message" /></Link> : null}
  <Link href="/notifications" className="cloche" aria-label="Notifications"><Icone nom="cloche" /></Link></span>
      </div>
    </header>
  );
}
