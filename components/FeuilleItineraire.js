'use client';

import Link from 'next/link';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';

export default function FeuilleItineraire({ lieu, fermer }) {
  const { t } = useLangue();
  if (!lieu || lieu.lat == null) return null;
  const c = `${lieu.lat},${lieu.lng}`;
  const liens = [
    { nom: 'Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${c}` },
    { nom: 'Apple Plans', href: `https://maps.apple.com/?daddr=${c}` },
    { nom: 'Waze', href: `https://waze.com/ul?ll=${c}&navigate=yes` },
  ];
  return (
    <div className="voile" onClick={fermer} role="dialog" aria-modal="true" aria-label={t('Choisir une application d’itinéraire')}>
      <div className="feuille" onClick={(e) => e.stopPropagation()}>
        <strong style={{ fontSize: 17 }}>{t('Itinéraire vers')} {lieu.nom}</strong>
        <span className="discret">{t('Ouvrir dans votre application de navigation :')}</span>
        <Link className="bouton" href={`/carte?lieu=${lieu.id}&trajet=1`} onClick={fermer}><Icone nom="pin" taille={18} />{t('Voir le trajet et la durée')}</Link>
        {liens.map((l) => (
          <a key={l.nom} className="bouton secondaire" href={l.href} target="_blank" rel="noopener noreferrer" onClick={fermer}><Icone nom="itineraire" taille={18} />{l.nom}</a>
        ))}
        <button type="button" className="bouton secondaire" onClick={fermer}>{t('Annuler')}</button>
      </div>
    </div>
  );
}
