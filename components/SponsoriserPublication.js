'use client';

import { useState } from 'react';
import ReglesPublication from '@/components/ReglesPublication';
import { useLangue } from '@/lib/i18n';
import { payer, usePrix, libellePrix } from '@/lib/paiement';

// Fenêtre « Sponsoriser cette publication » : visible par tous les comptes en tête de Communauté et dans À la une
export default function SponsoriserPublication({ publicationId, utilisateur, onFerme }) {
  const { t } = useLangue();
  const { prix } = usePrix(utilisateur);
  const [etat, setEtat] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [fait, setFait] = useState(false);
  const [regles, setRegles] = useState(false);
  const jours = (prix && prix.jours_sponsor) || 7;
  const p = libellePrix(prix, 'sponsor');

  async function lancer() {
    setOccupe(true); setEtat('');
    try { const r = await payer('sponsor', { publication: publicationId }, setEtat); setFait(true); setEtat(r.gratuit ? t('Publication sponsorisée.') : t('Paiement confirmé : votre publication est sponsorisée.')); }
    catch (e) { setEtat(e.message); }
    setOccupe(false);
  }
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Sponsoriser')} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,.55)', display: 'grid', placeItems: 'center', padding: 16 }} onClick={() => { if (!occupe) onFerme(); }}>
      <div className="panneau" style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
        <h2>{t('Sponsoriser cette publication')}</h2>
        <p style={{ margin: 0 }}>{t('Elle sera affichée en tête de Communauté et dans À la une pour tous les comptes pendant')} <strong>{jours} {t('jours')}</strong>.</p>
        <p style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{p || '…'}</p>
        <p className="discret" style={{ margin: 0, fontSize: 13 }}>{t('Paiement par Mobile Money (Orange Money, M-Pesa, Airtel Money). Les contenus qui enfreignent les règles de MYCHURCH Kongo peuvent être retirés par la modération.')} <a href="/conditions#remboursement">{t('Règle de remboursement')}</a></p>
        {!fait ? <ReglesPublication accepte={regles} onChange={setRegles} /> : null}
        {etat ? <p role="status" style={{ margin: 0 }}>{etat}</p> : null}
        <div className="ligne">
          {!fait ? <button type="button" className="bouton" disabled={occupe || !prix || !regles} onClick={lancer}>{occupe ? t('Veuillez patienter…') : prix && prix.sponsor && prix.sponsor.montant === 0 ? t('Sponsoriser gratuitement') : `${t('Payer')} ${p}`}</button> : null}
          <button type="button" className="bouton secondaire" disabled={occupe} onClick={onFerme}>{fait ? t('Fermer') : t('Annuler')}</button>
        </div>
      </div>
    </div>
  );
}
