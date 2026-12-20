'use client';

import { IcWA } from '@/components/Icones';
import { useEffect, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { activerPush, desactiverPush, pushActif, pushPossible, estInstallee, surIphone } from '@/lib/push';

// Interrupteur « Recevoir les notifications sur ce téléphone »
export default function ActiverNotifications() {
  const { t } = useLangue();
  const [pret, setPret] = useState(false);
  const [actif, setActif] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [info, setInfo] = useState('');
  const besoinInstall = pret && surIphone() && !estInstallee();
  const possible = pret && pushPossible();

  useEffect(() => { pushActif().then(setActif).catch(() => {}).finally(() => setPret(true)); }, []);
  if (!pret) return null;

  async function basculer() {
    setOccupe(true); setInfo('');
    try { if (actif) { await desactiverPush(); setActif(false); } else { await activerPush(); setActif(true); } }
    catch (e) { setInfo(e.message); }
    setOccupe(false);
  }

  return (
    <div className="panneau" style={{ gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <strong><IcWA n="cloche" t={16} /> {t('Notifications sur ce téléphone')}</strong>
          <span className="discret" style={{ fontSize: 13 }}>{actif ? t('Activées : vous serez prévenu même si l’application est fermée.') : t('Recevez les demandes d’amis, messages, commentaires et nouveautés de vos églises.')}</span>
        </span>
        {possible && !besoinInstall ? <button type="button" className={`bouton petit ${actif ? 'secondaire' : ''}`} disabled={occupe} onClick={basculer}>{occupe ? '…' : actif ? t('Désactiver') : t('Activer')}</button> : null}
      </div>
      {besoinInstall ? <span className="discret" style={{ fontSize: 13 }}>{t('Sur iPhone : touchez Partager dans Safari, puis « Sur l’écran d’accueil », ouvrez MYCHURCH Kongo depuis cette icône et revenez ici pour activer.')}</span> : null}
      {pret && !possible && !besoinInstall ? <span className="discret" style={{ fontSize: 13 }}>{t('Ce navigateur ne gère pas les notifications téléphone.')}</span> : null}
      {info ? <span role="alert" style={{ fontSize: 13, color: '#B91C1C' }}>{info}</span> : null}
    </div>
  );
}
