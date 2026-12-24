'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { useCompteurs } from '@/lib/compteurs';

// Onglet « Menu » (façon Facebook) : profil en haut, puis toutes les rubriques en grille.
const RUBRIQUES = [
  { href: '/messages', icone: 'message', texte: 'Messages', compteur: 'messages', connecte: true },
  { href: '/amis', icone: 'groupe', texte: 'Amis', compteur: 'amis', connecte: true },
  { href: '/videos', icone: 'media', texte: 'Vidéos' },
  { href: '/carte', icone: 'carte', texte: 'Carte' },
  { href: '/recherche', icone: 'recherche', texte: 'Rechercher' },
  { href: '/evenements', icone: 'calendrier', texte: 'Événements' },
  { href: '/bible', icone: 'livre', texte: 'Bible' },
  { href: '/musique', icone: 'musique', texte: 'Musique' },
  { href: '/priere', icone: 'coeur', texte: 'Prière' },
  { href: '/actualites', icone: 'annonce', texte: 'Actualités' },
  { href: '/media', icone: 'media', texte: 'Espace média' },
  { href: '/marche', icone: 'etoile', texte: 'Marché' },
  { href: '/opportunites', icone: 'cible', texte: 'Opportunités' },
  { href: '/formations', icone: 'livre', texte: 'Formations' },
  { href: '/jeunesse', icone: 'etoile', texte: 'Jeunesse' },
  { href: '/favoris', icone: 'coeur', texte: 'Favoris', connecte: true },
  { href: '/enregistres', icone: 'coeur', texte: 'Enregistrés', connecte: true },
  { href: '/mes-paiements', icone: 'verifie', texte: 'Paiements', connecte: true },
  { href: '/abonnement', icone: 'etoile', texte: 'Abonnement', connecte: true },
  { href: '/proposer', icone: 'pin', texte: 'Proposer un lieu' },
  { href: '/reglages', icone: 'menu', texte: 'Réglages' },
  { href: '/langue', icone: 'globe', texte: 'Langue' },
  { href: '/a-propos', icone: 'verifie', texte: 'À propos' },
  { href: '/contact', icone: 'message', texte: 'Contact' },
];

export default function Menu() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const c = useCompteurs();
  const [profil, setProfil] = useState(null);
  useEffect(() => {
    if (!supabase || !utilisateur) { setProfil(null); return; }
    supabase.from('profils').select('prenom, nom, photo_url').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setProfil(data || null), () => {});
  }, [utilisateur]);
  const nom = profil ? `${profil.prenom || ''} ${profil.nom || ''}`.trim() : '';
  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Menu')}</h1>
      <Link href={utilisateur ? '/compte' : '/connexion'} className="panneau" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit' }}>
        {profil && profil.photo_url
          ? <img src={profil.photo_url} alt="" width={52} height={52} style={{ borderRadius: '50%', objectFit: 'cover' }} />
          : <span style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--trait)', display: 'grid', placeItems: 'center' }}><Icone nom="profil" /></span>}
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <strong>{utilisateur ? (nom || t('Mon profil')) : t('Se connecter')}</strong>
          <span className="discret" style={{ fontSize: 13 }}>{utilisateur ? t('Voir et modifier mon profil') : t('Pour publier, aimer et écrire')}</span>
        </span>
      </Link>
      <div className="menu-grille">
        {RUBRIQUES.filter((r) => !r.connecte || utilisateur).map((r) => (
          <Link key={r.href} href={r.href}>
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              <Icone nom={r.icone} taille={26} />
              {r.compteur && c[r.compteur] ? <span style={{ position: 'absolute', top: -6, right: -10, minWidth: 17, height: 17, borderRadius: 9, background: '#E5484D', color: '#fff', fontSize: 10.5, display: 'grid', placeItems: 'center', padding: '0 4px' }}>{c[r.compteur] > 99 ? '99+' : c[r.compteur]}</span> : null}
            </span>
            {t(r.texte)}
          </Link>
        ))}
      </div>
    </div>
  );
}
