'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { publier } from '@/lib/social';
import { useLangue } from '@/lib/i18n';
import RognerPhoto from '@/components/RognerPhoto';

// Changer la photo de profil : choisir → recadrer en rond → enregistrer → proposer de publier ; ou reprendre une ancienne photo
export default function ChangerPhotoProfil({ utilisateurId, onFerme, onChange }) {
  const { t } = useLangue();
  const [etape, setEtape] = useState('choix');   // choix | anciennes | rogner | publier
  const [fichier, setFichier] = useState(null);
  const [blob, setBlob] = useState(null);
  const [anciennes, setAnciennes] = useState(null);
  const [publie, setPublie] = useState(true);
  const [audience, setAudience] = useState('public');
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    if (etape !== 'anciennes') return;
    supabase.rpc('anciennes_photos_profil').then((r) => setAnciennes(r.error ? [] : r.data || []), () => setAnciennes([]));
  }, [etape]);

  async function enregistrer(b) {
    setOccupe(true); setMsg('');
    const chemin = `${utilisateurId}/avatar-${Date.now()}.jpg`;
    try {
      const up = await supabase.storage.from('photos-profils').upload(chemin, b, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw new Error(up.error.message);
      const url = supabase.storage.from('photos-profils').getPublicUrl(chemin).data.publicUrl;
      const r = await supabase.rpc('definir_photo_profil', { p_url: url, p_chemin: chemin });
      if (r.error) { await supabase.storage.from('photos-profils').remove([chemin]); throw new Error(r.error.message); }
      onChange(url); setBlob(b); setEtape('publier');
    } catch (e) { setMsg(e.message); setEtape('choix'); }
    setOccupe(false);
  }
  async function terminer() {
    if (publie && blob) {
      setOccupe(true);
      try { await publier({ utilisateurId, texte: `📸 ${t('Nouvelle photo de profil')}`, type: 'publication', photos: [blob], audience }); }
      catch (e) { setMsg(e.message); setOccupe(false); return; }
      setOccupe(false);
    }
    onFerme();
  }
  async function reprendre(a) {
    setOccupe(true); setMsg('');
    const r = await supabase.rpc('choisir_photo_profil', { p_id: a.id });
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange(r.data); onFerme();
  }
  async function supprimer(a) {
    if (!window.confirm(t('Supprimer cette ancienne photo ?'))) return;
    const r = await supabase.rpc('retirer_ancienne_photo', { p_id: a.id });
    if (r.error) { setMsg(r.error.message); return; }
    setAnciennes((l) => (l || []).filter((x) => x.id !== a.id));
  }
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Changer la photo de profil')} onClick={etape === 'choix' ? onFerme : undefined} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="feuille" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 18 }}>{t('Changer la photo de profil')}</h2>
        {etape === 'choix' ? (
          <>
            <label className="bouton plein" style={{ textAlign: 'center', cursor: 'pointer' }}>
              {t('Choisir une photo')}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { setFichier(f); setEtape('rogner'); } }} />
            </label>
            <button type="button" className="bouton secondaire plein" onClick={() => setEtape('anciennes')}>{t('Mes anciennes photos')}</button>
            <button type="button" className="bouton secondaire plein" onClick={onFerme}>{t('Annuler')}</button>
          </>
        ) : null}
        {etape === 'rogner' && fichier ? <RognerPhoto fichier={fichier} onPret={enregistrer} onAnnuler={() => setEtape('choix')} /> : null}
        {etape === 'anciennes' ? (
          <>
            {anciennes === null ? <div className="discret">{t('Chargement…')}</div>
              : anciennes.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {anciennes.map((a) => (
                    <div key={a.id} style={{ position: 'relative' }}>
                      <button type="button" disabled={occupe || a.actuelle} onClick={() => reprendre(a)} style={{ padding: 0, border: a.actuelle ? '3px solid #F2A93B' : '3px solid transparent', borderRadius: '50%', background: 'none', cursor: 'pointer', lineHeight: 0 }}>
                        <img src={a.url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '50%' }} />
                      </button>
                      {!a.actuelle ? <button type="button" aria-label={t('Supprimer')} onClick={() => supprimer(a)} style={{ position: 'absolute', top: 0, right: 0, border: 0, borderRadius: '50%', width: 24, height: 24, background: 'rgba(0,0,0,.65)', color: '#fff', cursor: 'pointer' }}>×</button> : null}
                    </div>
                  ))}
                </div>
              ) : <div className="vide">{t('Aucune ancienne photo pour le moment.')}</div>}
            <button type="button" className="bouton secondaire plein" onClick={() => setEtape('choix')}>{t('Retour')}</button>
          </>
        ) : null}
        {etape === 'publier' ? (
          <>
            <p style={{ margin: 0 }}>✔ {t('Photo de profil enregistrée.')}</p>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={publie} onChange={(e) => setPublie(e.target.checked)} /> {t('Publier cette photo dans le fil')}</label>
            {publie ? (
              <select className="champ" value={audience} onChange={(e) => setAudience(e.target.value)} aria-label={t('Qui peut voir ?')}>
                <option value="public">{t('Tout le monde')}</option>
                <option value="amis">{t('Amis')}</option>
              </select>
            ) : null}
            <button type="button" className="bouton plein" disabled={occupe} onClick={terminer}>{t('Terminer')}</button>
          </>
        ) : null}
        {msg ? <p role="alert" style={{ margin: 0 }}>{msg}</p> : null}
      </div>
    </div>, document.body);
}
