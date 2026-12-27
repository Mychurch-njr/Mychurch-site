'use client';

import { useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { payer } from '@/lib/paiement';

const PRESETS = { USD: [1, 2, 5, 10], CDF: [3000, 5000, 10000, 20000] };

// Don à un média par mobile money (WezaPay)
export default function DonMedia({ mediaId, nomMedia, onFerme }) {
  const { t } = useLangue();
  const [devise, setDevise] = useState('USD');
  const [montant, setMontant] = useState(2);
  const [message, setMessage] = useState('');
  const [anonyme, setAnonyme] = useState(false);
  const [etat, setEtat] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [fait, setFait] = useState(false);

  async function donner() {
    setEtat(''); setOccupe(true);
    try {
      await payer('don_media', { media: mediaId, montant: Number(montant), devise, message: message.trim() || undefined, anonyme }, setEtat);
      setFait(true); setEtat(t('Merci pour votre don !'));
    } catch (e) { setEtat(e.message); }
    setOccupe(false);
  }

  return (
    <div className="panneau" style={{ display: 'grid', gap: 10 }}>
      <div className="ligne entre"><strong>💛 {t('Soutenir')} {nomMedia}</strong><button type="button" className="bouton secondaire petit" onClick={onFerme}>{t('Fermer')}</button></div>
      {fait ? <span role="status">{etat}</span> : (
        <>
          <div className="ligne" style={{ gap: 6 }}>
            {['USD', 'CDF'].map((d) => <button key={d} type="button" className={`bouton petit ${devise === d ? '' : 'secondaire'}`} onClick={() => { setDevise(d); setMontant(PRESETS[d][1]); }}>{d === 'USD' ? 'USD' : 'FC'}</button>)}
          </div>
          <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
            {PRESETS[devise].map((x) => <button key={x} type="button" className={`bouton petit ${Number(montant) === x ? '' : 'secondaire'}`} onClick={() => setMontant(x)}>{x.toLocaleString('fr-FR')} {devise === 'USD' ? '$' : 'FC'}</button>)}
          </div>
          <div className="champ"><label htmlFor="don-m">{t('Autre montant')} ({devise === 'USD' ? 'USD' : 'FC'})</label><input id="don-m" type="number" inputMode="decimal" min={devise === 'USD' ? 1 : 3000} value={montant} onChange={(e) => setMontant(e.target.value)} /></div>
          <div className="champ"><label htmlFor="don-t">{t('Message (facultatif)')}</label><input id="don-t" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
          <label className="ligne" style={{ gap: 10 }}><input type="checkbox" checked={anonyme} onChange={(e) => setAnonyme(e.target.checked)} /> {t('Don anonyme')}</label>
          <button type="button" className="bouton" disabled={occupe} onClick={donner}>{occupe ? t('Patientez…') : `${t('Donner')} ${Number(montant) ? Number(montant).toLocaleString('fr-FR') : ''} ${devise === 'USD' ? '$' : 'FC'}`}</button>
          <span className="discret" style={{ fontSize: 12 }}>{t('Paiement sécurisé par mobile money (WezaPay). Le don est encaissé par MYCHURCH puis reversé au média.')}</span>
          {etat ? <span role="status" className="discret">{etat}</span> : null}
        </>
      )}
    </div>
  );
}
