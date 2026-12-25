'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLangue } from '@/lib/i18n';

// Fenêtre « Partager mon profil » : lien, copier, partager, code QR
export default function PartageProfil({ url, onFerme }) {
  const { t } = useLangue();
  const [info, setInfo] = useState('');
  if (typeof document === 'undefined') return null;
  async function copier() { try { await navigator.clipboard.writeText(url); setInfo(t('Lien copié.')); } catch { window.prompt(t('Copiez le lien :'), url); } }
  async function partager() { if (navigator.share) { try { await navigator.share({ title: 'MYCHURCH Kongo', url }); } catch { /* annulé */ } } else copier(); }
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Partager mon profil')} onClick={onFerme} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="feuille" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: 18 }}>{t('Partager mon profil')}</h2>
        <img src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(url)}`} alt={t('Code QR de mon profil')} width={220} height={220} style={{ alignSelf: 'center', background: '#fff', borderRadius: 12 }} />
        <p className="discret" style={{ margin: 0, fontSize: 12.5, overflowWrap: 'anywhere' }}>{url}</p>
        <button type="button" className="bouton plein" onClick={partager}>{t('Partager')}</button>
        <button type="button" className="bouton secondaire plein" onClick={copier}>{t('Copier le lien')}</button>
        {info ? <p role="status" style={{ margin: 0 }}>{info}</p> : null}
        <button type="button" className="bouton secondaire plein" onClick={onFerme}>{t('Fermer')}</button>
      </div>
    </div>, document.body);
}
