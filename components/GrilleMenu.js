'use client';

import Link from 'next/link';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { useCompteurs } from '@/lib/compteurs';
import { useUtilisateur } from '@/lib/auth';

// Toutes les rubriques en grille (utilisée dans le profil et dans /menu)
const RUBRIQUES = [
  { href: '/messages', icone: 'message', couleur: '#2F6BFF', texte: 'Messages', compteur: 'messages', connecte: true },
  { href: '/amis', icone: 'amis', couleur: '#1C74E4', texte: 'Amis', compteur: 'amis', connecte: true },
  { href: '/videos', icone: 'videos', couleur: '#E5484D', texte: 'Vidéos' },
  { href: '/carte', icone: 'carte', couleur: '#12A150', texte: 'Carte' },
  { href: '/recherche', icone: 'recherche', couleur: '#6B7280', texte: 'Rechercher' },
  { href: '/evenements', icone: 'calendrier', couleur: '#F2A93B', texte: 'Événements' },
  { href: '/bible', icone: 'livre', couleur: '#7C3AED', texte: 'Bible' },
  { href: '/musique', icone: 'musique', couleur: '#EC4899', texte: 'Musique' },
  { href: '/priere', icone: 'priere', couleur: '#C2410C', texte: 'Prière' },
  { href: '/actualites', icone: 'actus', couleur: '#0EA5E9', texte: 'Actualités' },
  { href: '/media', icone: 'media', couleur: '#14B8A6', texte: 'Espace média' },
  { href: '/marche', icone: 'marche', couleur: '#F97316', texte: 'Marché' },
  { href: '/opportunites', icone: 'opportunite', couleur: '#92400E', texte: 'Opportunités' },
  { href: '/formations', icone: 'formation', couleur: '#4F46E5', texte: 'Formations' },
  { href: '/jeunesse', icone: 'jeunesse', couleur: '#EAB308', texte: 'Jeunesse' },
  { href: '/favoris', icone: 'etoile', couleur: '#F2A93B', texte: 'Favoris', connecte: true },
  { href: '/enregistres', icone: 'enregistre', couleur: '#7C3AED', texte: 'Enregistrés', connecte: true },
  { href: '/archive-stories', icone: 'historique', couleur: '#0EA5E9', texte: 'Archive des stories', connecte: true },
  { href: '/mes-paiements', icone: 'paiement', couleur: '#12A150', texte: 'Paiements', connecte: true },
  { href: '/abonnement', icone: 'abonnement', couleur: '#F2A93B', texte: 'Abonnement', connecte: true },
  { href: '/proposer', icone: 'pin', couleur: '#E5484D', texte: 'Proposer un lieu' },
  { href: '/reglages', icone: 'reglages', couleur: '#6B7280', texte: 'Réglages' },
  { href: '/langue', icone: 'globe', couleur: '#1C74E4', texte: 'Langue' },
  { href: '/a-propos', icone: 'info', couleur: '#6B7280', texte: 'À propos' },
  { href: '/contact', icone: 'courrier', couleur: '#2F6BFF', texte: 'Contact' },
];

export default function GrilleMenu() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const c = useCompteurs();
  return (
    <div className="menu-grille">
      {RUBRIQUES.filter((r) => !r.connecte || utilisateur).map((r) => (
        <Link key={r.href} href={r.href}>
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            <span style={{ color: r.couleur || 'inherit', display: 'inline-flex' }}><Icone nom={r.icone} taille={28} /></span>
            {r.compteur && c[r.compteur] ? <span style={{ position: 'absolute', top: -6, right: -10, minWidth: 17, height: 17, borderRadius: 9, background: '#E5484D', color: '#fff', fontSize: 10.5, display: 'grid', placeItems: 'center', padding: '0 4px' }}>{c[r.compteur] > 99 ? '99+' : c[r.compteur]}</span> : null}
          </span>
          {t(r.texte)}
        </Link>
      ))}
    </div>
  );
}
