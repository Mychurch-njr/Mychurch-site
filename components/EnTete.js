'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUtilisateur } from '@/lib/auth';

const LIENS = [
  { href: '/recherche', texte: 'Rechercher' },
  { href: '/proposer', texte: 'Proposer un lieu' },
  { href: '/a-propos', texte: 'À propos' },
];

export default function EnTete() {
  const [ouvert, setOuvert] = useState(false);
  const chemin = usePathname();
  const { utilisateur } = useUtilisateur();
  const ferme = () => setOuvert(false);

  return (
    <header className="entete">
      <div className="conteneur entete-ligne">
        <Link href="/" className="logo" onClick={ferme}>
          <span className="logo-marque" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F4BE3A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" />
              <path d="M9.5 12v-2a2.5 2.5 0 015 0v2" />
            </svg>
          </span>
          MYCHURCH
        </Link>
        <button
          type="button"
          className="burger"
          aria-expanded={ouvert}
          aria-controls="menu-principal"
          aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setOuvert(!ouvert)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {ouvert ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
        <nav id="menu-principal" className={`menu${ouvert ? ' ouvert' : ''}`} aria-label="Navigation principale">
          {LIENS.map((l) => (
            <Link key={l.href} href={l.href} onClick={ferme} aria-current={chemin.startsWith(l.href) ? 'page' : undefined}>{l.texte}</Link>
          ))}
          {utilisateur ? (
            <Link href="/compte" onClick={ferme} className="menu-compte" aria-current={chemin.startsWith('/compte') ? 'page' : undefined}>Mon compte</Link>
          ) : (
            <Link href="/connexion" onClick={ferme} className="menu-compte">Se connecter</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
