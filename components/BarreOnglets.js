'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { useUtilisateur } from '@/lib/auth';
import { useCompteurs } from '@/lib/compteurs';

function Pastille({ n }) {
  if (!n) return null;
  return <span aria-label={`${n}`} style={{ position: 'absolute', top: -5, left: '50%', marginLeft: 6, minWidth: 17, height: 17, borderRadius: 9, background: '#E5484D', color: '#fff', fontSize: 10.5, fontWeight: 700, display: 'grid', placeItems: 'center', padding: '0 4px', lineHeight: 1 }}>{n > 99 ? '99+' : n}</span>;
}

// Barre du bas façon Facebook : Accueil · Communauté · Publier (+) · Notifications · Profil (le menu est dans le profil)
export default function BarreOnglets() {
  const chemin = usePathname();
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const { notifs, messages, amis } = useCompteurs();
  const [feuille, setFeuille] = useState(false);
  if (chemin === '/bienvenue' || chemin === '/langue') return null;
  const accueil = chemin === '/';
  const comm = ['/communaute', '/publication', '/priere'].some((a) => chemin.startsWith(a));
  const notif = chemin.startsWith('/notifications');
  const menu = !accueil && !comm && !notif;
  const lienProfil = utilisateur ? `/personne?id=${utilisateur.id}` : '/connexion';
  const onglet = (href, icone, texte, actif, n) => (
    <Link href={href} aria-current={actif ? 'page' : undefined} style={{ position: 'relative' }}>
      <span style={{ position: 'relative', display: 'inline-flex' }}><Icone nom={icone} taille={26} actif={!!actif} /><Pastille n={n} /></span>
      {t(texte)}
    </Link>
  );
  return (
    <>
      <nav className="onglets" aria-label="Navigation">
        {onglet('/', 'accueil', 'Accueil', accueil)}
        {onglet('/communaute', 'groupe', 'Communauté', comm)}
        <button type="button" className="onglet-plus" aria-label={t('Publier')} onClick={() => setFeuille(true)}><Icone nom="plus" taille={26} /></button>
        {onglet('/notifications', 'cloche', 'Notifications', notif, notifs)}
        {onglet(lienProfil, 'profil', 'Profil', menu, messages + amis)}
      </nav>
      {feuille ? (
        <div role="dialog" aria-modal="true" aria-label={t('Publier')} onClick={() => setFeuille(false)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div className="feuille" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 18 }}>{t('Créer')}</h2>
            {utilisateur ? (
              <>
                <Link className="bouton plein" href="/communaute?publier=1" onClick={() => setFeuille(false)}>{t('Publication')}</Link>
                <Link className="bouton secondaire plein" href="/communaute?story=1" onClick={() => setFeuille(false)}>{t('Story (24 h)')}</Link>
                <Link className="bouton secondaire plein" href="/priere" onClick={() => setFeuille(false)}>{t('Sujet de prière')}</Link>
              </>
            ) : <Link className="bouton plein" href="/connexion?retour=/communaute" onClick={() => setFeuille(false)}>{t('Se connecter pour publier')}</Link>}
            <button type="button" className="bouton secondaire plein" onClick={() => setFeuille(false)}>{t('Annuler')}</button>
          </div>
        </div>
      ) : null}
    </>
  );
}
