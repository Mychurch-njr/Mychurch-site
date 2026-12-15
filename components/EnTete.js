'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUtilisateur } from '@/lib/auth';
import Icone from '@/components/Icones';
import Logo from '@/components/Logo';
import SelecteurLangue from '@/components/SelecteurLangue';
import { useLangue } from '@/lib/i18n';
import { useCompteurs } from '@/lib/compteurs';

function Pastille({ n }) {
  if (!n) return null;
  return <span aria-label={`${n}`} style={{ position: 'absolute', top: -6, right: -8, minWidth: 18, height: 18, borderRadius: 9, background: '#E5484D', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center', padding: '0 4px', lineHeight: 1 }}>{n > 99 ? '99+' : n}</span>;
}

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
  const { notifs, messages } = useCompteurs();
  if (chemin === '/bienvenue' || chemin === '/langue') return null;
  const actif = (l) => (l.exact ? chemin === l.href : chemin.startsWith(l.href));

  return (
    <header className="entete">
      <div className="conteneur entete-ligne">
        <Link href="/" className="logo">
          <span className="logo-marque" aria-hidden="true"><Logo taille={38} /></span>
          <span className="logo-texte">MYCHURCH<span className="logo-kongo">KONGO</span></span>
        </Link>
        <nav className="menu" aria-label="Navigation principale">
          {LIENS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={actif(l) ? 'page' : undefined}>{t(l.texte)}</Link>
          ))}
          {utilisateur ? <Link href="/messages" aria-label="Messages" style={{ position: 'relative' }}><Icone nom="message" taille={20} /><Pastille n={messages} /></Link> : null}
          <Link href="/notifications" aria-label="Notifications" style={{ position: 'relative' }}><Icone nom="cloche" taille={20} /><Pastille n={notifs} /></Link>
          <SelecteurLangue />
          {utilisateur ? <Link href="/compte" className="menu-compte">{t('Mon compte')}</Link> : <Link href="/connexion" className="menu-compte">{t('Se connecter')}</Link>}
        </nav>
        <span className="actions-mobile"><SelecteurLangue />
  {utilisateur ? <Link href="/messages" className="cloche" aria-label="Messages" style={{ position: 'relative' }}><Icone nom="message" /><Pastille n={messages} /></Link> : null}
  <Link href="/notifications" className="cloche" aria-label="Notifications" style={{ position: 'relative' }}><Icone nom="cloche" /><Pastille n={notifs} /></Link></span>
      </div>
    </header>
  );
}
