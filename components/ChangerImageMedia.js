'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import RognerPhoto from '@/components/RognerPhoto';

// Change la couverture (recadrage 16/9) ou le logo (recadrage rond) d'une page média
export default function ChangerImageMedia({ mode, mediaId, utilisateurId, onFerme, onChange }) {
  const { t } = useLangue();
  const logo = mode === 'logo';
  const [fichier, setFichier] = useState(null);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  async function enregistrer(blob) {
    setOccupe(true); setMsg('');
    const chemin = `${utilisateurId}/media-${logo ? 'logo' : 'couv'}-${Date.now()}.jpg`;
    try {
      const up = await supabase.storage.from('photos-publications').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw new Error(up.error.message);
      const url = supabase.storage.from('photos-publications').getPublicUrl(chemin).data.publicUrl;
      const r = await supabase.from('organes_media').update(logo ? { logo_url: url } : { couverture_url: url }).eq('id', mediaId);
      if (r.error) { await supabase.storage.from('photos-publications').remove([chemin]); throw new Error(r.error.message); }
      onChange(url);
      onFerme();
    } catch (e) { setMsg(e.message); setFichier(null); }
    setOccupe(false);
  }
  async function retirer() {
    if (!window.confirm(logo ? t('Retirer le logo ?') : t('Retirer la couverture ?'))) return;
    setOccupe(true); setMsg('');
    const r = await supabase.from('organes_media').update(logo ? { logo_url: null } : { couverture_url: null }).eq('id', mediaId);
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange(null); onFerme();
  }
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={logo ? t('Changer le logo') : t('Changer la couverture')} onClick={fichier ? undefined : onFerme} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="feuille" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 18 }}>{logo ? t('Changer le logo') : t('Changer la couverture')}</h2>
        {fichier ? (
          <RognerPhoto fichier={fichier} ratio={logo ? 1 : 16 / 9} rond={logo} sortie={logo ? 512 : 1600} onPret={enregistrer} onAnnuler={() => setFichier(null)} />
        ) : (
          <>
            <label className="bouton plein" style={{ textAlign: 'center', cursor: 'pointer' }}>
              {t('Importer une photo')}
              <input type="file" accept="image/*" style={{ display: 'none' }} disabled={occupe} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) setFichier(f); }} />
            </label>
            <button type="button" className="bouton secondaire plein" disabled={occupe} onClick={retirer}>{logo ? t('Retirer le logo') : t('Retirer la couverture')}</button>
            <button type="button" className="bouton secondaire plein" onClick={onFerme}>{t('Annuler')}</button>
          </>
        )}
        {occupe ? <span className="discret" role="status">{t('Envoi…')}</span> : null}
        {msg ? <span role="alert" className="erreur">{msg}</span> : null}
      </div>
    </div>,
    document.body
  );
}
