'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { publier } from '@/lib/social';
import { useLangue } from '@/lib/i18n';
import RognerPhoto from '@/components/RognerPhoto';

const PREDEF = [['lumiere', 'Lumière'], ['croix', 'Croix'], ['colombe', 'Colombe'], ['nuit', 'Nuit étoilée'], ['montagne', 'Montagne'], ['parole', 'Parole'], ['eau', 'Eau vive'], ['or', 'Or']];

// Changer la couverture : importer (recadrage 16:9), mes photos publiées, images MYCHURCH, anciennes couvertures
export default function ChangerCouverture({ utilisateurId, photosPossibles = [], onFerme, onChange }) {
  const { t } = useLangue();
  const [etape, setEtape] = useState('choix'); // choix | rogner | options | mesphotos | predef | anciennes
  const [fichier, setFichier] = useState(null);
  const [blob, setBlob] = useState(null);
  const [anciennes, setAnciennes] = useState(null);
  const [publie, setPublie] = useState(true);
  const [audience, setAudience] = useState('public');
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    if (etape !== 'anciennes') return;
    supabase.rpc('anciennes_couvertures').then((r) => setAnciennes(r.error ? [] : r.data || []), () => setAnciennes([]));
  }, [etape]);

  async function depuisUrl(u) {
    setOccupe(true); setMsg('');
    try { const rep = await fetch(u); if (!rep.ok) throw new Error(t('Photo introuvable')); setFichier(await rep.blob()); setEtape('rogner'); }
    catch (e) { setMsg(e.message); }
    setOccupe(false);
  }
  async function enregistrer() {
    setOccupe(true); setMsg('');
    const chemin = `${utilisateurId}/couverture-${Date.now()}.jpg`;
    try {
      const up = await supabase.storage.from('photos-profils').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw new Error(up.error.message);
      const url = supabase.storage.from('photos-profils').getPublicUrl(chemin).data.publicUrl;
      let pub = null; let echec = '';
      if (publie) {
        try {
          await publier({ utilisateurId, texte: `🖼️ ${t('Nouvelle photo de couverture')}`, type: 'publication', photos: [blob], audience });
          const q = await supabase.from('publications').select('id').eq('auteur', utilisateurId).order('cree_le', { ascending: false }).limit(1);
          pub = q.data && q.data[0] ? q.data[0].id : null;
        } catch (e) { echec = e.message; }
      }
      const r = await supabase.rpc('definir_couverture_profil', { p_url: url, p_chemin: chemin, p_publication: pub });
      if (r.error) { await supabase.storage.from('photos-profils').remove([chemin]); throw new Error(r.error.message); }
      onChange(url, pub);
      if (echec) { setMsg(`${t('Couverture enregistrée, mais la publication a échoué')} : ${echec}`); setOccupe(false); setEtape('choix'); return; }
      onFerme();
    } catch (e) { setMsg(e.message); }
    setOccupe(false);
  }
  async function predef(nom) {
    setOccupe(true); setMsg('');
    const r = await supabase.rpc('choisir_couverture_predefinie', { p_nom: nom });
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange(r.data, null); onFerme();
  }
  async function reprendre(a) {
    setOccupe(true); setMsg('');
    const r = await supabase.rpc('choisir_couverture', { p_id: a.id });
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange(r.data, null); onFerme();
  }
  async function supprimer(a) {
    if (!window.confirm(t('Supprimer cette ancienne couverture ?'))) return;
    const r = await supabase.rpc('retirer_ancienne_couverture', { p_id: a.id });
    if (r.error) { setMsg(r.error.message); return; }
    setAnciennes((l) => (l || []).filter((x) => x.id !== a.id));
  }
  if (typeof document === 'undefined') return null;
  const retour = <button type="button" className="bouton secondaire plein" onClick={() => setEtape('choix')}>{t('Retour')}</button>;
  const vignette = { width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 8, display: 'block' };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Changer la couverture')} onClick={etape === 'choix' ? onFerme : undefined} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="feuille" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 18 }}>{t('Changer la couverture')}</h2>
        {etape === 'choix' ? (
          <>
            <label className="bouton plein" style={{ textAlign: 'center', cursor: 'pointer' }}>
              {t('Importer une photo')}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { setFichier(f); setEtape('rogner'); } }} />
            </label>
            <button type="button" className="bouton secondaire plein" onClick={() => setEtape('mesphotos')}>{t('Mes photos publiées')}</button>
            <button type="button" className="bouton secondaire plein" onClick={() => setEtape('predef')}>{t('Images MYCHURCH')}</button>
            <button type="button" className="bouton secondaire plein" onClick={() => setEtape('anciennes')}>{t('Mes anciennes couvertures')}</button>
            <button type="button" className="bouton secondaire plein" onClick={onFerme}>{t('Annuler')}</button>
          </>
        ) : null}
        {etape === 'rogner' && fichier ? <RognerPhoto fichier={fichier} ratio={16 / 9} rond={false} sortie={1280} onPret={(b) => { setBlob(b); setEtape('options'); }} onAnnuler={() => setEtape('choix')} /> : null}
        {etape === 'options' ? (
          <>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={publie} onChange={(e) => setPublie(e.target.checked)} /> {t('Publier cette couverture dans le fil')}</label>
            <span className="discret" style={{ fontSize: 12.5 }}>{t('Publiée, elle peut recevoir des j’aime et des commentaires en touchant la couverture.')}</span>
            {publie ? (
              <select className="champ" value={audience} onChange={(e) => setAudience(e.target.value)} aria-label={t('Qui peut voir ?')}>
                <option value="public">{t('Tout le monde')}</option>
                <option value="amis">{t('Amis')}</option>
              </select>
            ) : null}
            <button type="button" className="bouton plein" disabled={occupe} onClick={enregistrer}>{t('Enregistrer')}</button>
            <button type="button" className="bouton secondaire plein" disabled={occupe} onClick={() => setEtape('rogner')}>{t('Retour')}</button>
          </>
        ) : null}
        {etape === 'mesphotos' ? (
          <>
            {photosPossibles.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {photosPossibles.map((u) => <button key={u} type="button" disabled={occupe} onClick={() => depuisUrl(u)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer', lineHeight: 0 }}><img src={u} alt="" loading="lazy" style={vignette} /></button>)}
              </div>
            ) : <div className="vide">{t('Publiez d’abord des photos pour pouvoir les choisir.')}</div>}
            {retour}
          </>
        ) : null}
        {etape === 'predef' ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {PREDEF.map(([n, nom]) => (
                <button key={n} type="button" disabled={occupe} onClick={() => predef(n)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer', color: 'inherit', font: 'inherit', display: 'grid', gap: 4, textAlign: 'center' }}>
                  <img src={`/couvertures/${n}.svg`} alt="" loading="lazy" style={vignette} /><span style={{ fontSize: 13, fontWeight: 700 }}>{t(nom)}</span>
                </button>
              ))}
            </div>
            {retour}
          </>
        ) : null}
        {etape === 'anciennes' ? (
          <>
            {anciennes === null ? <div className="discret">{t('Chargement…')}</div>
              : anciennes.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  {anciennes.map((a) => (
                    <div key={a.id} style={{ position: 'relative' }}>
                      <button type="button" disabled={occupe || a.actuelle} onClick={() => reprendre(a)} style={{ padding: 0, border: a.actuelle ? '3px solid #F2A93B' : '3px solid transparent', borderRadius: 10, background: 'none', cursor: 'pointer', lineHeight: 0, width: '100%' }}><img src={a.url} alt="" loading="lazy" style={vignette} /></button>
                      {!a.actuelle ? <button type="button" aria-label={t('Supprimer')} onClick={() => supprimer(a)} style={{ position: 'absolute', top: 2, right: 2, border: 0, borderRadius: '50%', width: 24, height: 24, background: 'rgba(0,0,0,.65)', color: '#fff', cursor: 'pointer' }}>×</button> : null}
                    </div>
                  ))}
                </div>
              ) : <div className="vide">{t('Aucune ancienne couverture pour le moment.')}</div>}
            {retour}
          </>
        ) : null}
        {msg ? <p role="alert" style={{ margin: 0 }}>{msg}</p> : null}
      </div>
    </div>, document.body);
}
