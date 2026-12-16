'use client';

import { useEffect, useRef, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { dessinerStory, canvasEnBlob, FONDS, COULEURS, TAILLES } from '@/lib/storyCanvas';
import { publierStory } from '@/lib/stories';

// Éditeur façon réseau social : photo et/ou texte rédigé, puis partage pour 24 h
export default function EditeurStory({ fichier, eglises, utilisateurId, onFini, onAnnuler }) {
  const { t } = useLangue();
  const canvas = useRef(null);
  const [image, setImage] = useState(null);
  const [texte, setTexte] = useState('');
  const [couleur, setCouleur] = useState(COULEURS[0]);
  const [fond, setFond] = useState(0);
  const [taille, setTaille] = useState('m');
  const [position, setPosition] = useState('milieu');
  const [bandeau, setBandeau] = useState(false);
  const [lieu, setLieu] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    let vivant = true;
    if (fichier) createImageBitmap(fichier).then((b) => { if (vivant) setImage(b); }).catch(() => setErreur(t('Image illisible')));
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fichier]);
  useEffect(() => { if (canvas.current && (!fichier || image)) dessinerStory(canvas.current, { image, texte, couleur, fond, taille, position, bandeau }); }, [image, fichier, texte, couleur, fond, taille, position, bandeau]);

  async function partager() {
    if (!fichier && !texte.trim()) { setErreur(t('Écrivez un texte ou choisissez une photo.')); return; }
    setEnvoi(true); setErreur('');
    try {
      const blob = await canvasEnBlob(canvas.current);
      await publierStory({ utilisateurId, blob, lieuId: lieu || null });
      onFini();
    } catch (e) { setErreur(e.message); setEnvoi(false); }
  }

  const bt = (actif) => ({ border: actif ? '2px solid #fff' : '2px solid transparent', borderRadius: 999, padding: '6px 12px', background: actif ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.1)', color: '#fff', cursor: 'pointer', fontSize: 13 });
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Nouvelle story')} style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#0B0F1A', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'calc(10px + env(safe-area-inset-top)) 14px 6px' }}>
        <button type="button" onClick={onAnnuler} disabled={envoi} style={{ background: 'none', border: 0, color: '#fff', fontSize: 15, cursor: 'pointer' }}>{t('Annuler')}</button>
        <strong>{t('Nouvelle story')}</strong>
        <button type="button" onClick={partager} disabled={envoi} className="bouton jaune petit">{envoi ? '…' : t('Partager')}</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', padding: '4px 14px' }}>
        <canvas ref={canvas} style={{ height: '100%', maxWidth: '100%', aspectRatio: '9 / 16', borderRadius: 16, background: '#000', objectFit: 'contain' }} />
      </div>
      <div style={{ padding: '8px 14px calc(12px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '44vh', overflowY: 'auto' }}>
        <textarea aria-label={t('Texte de la story')} placeholder={t('Écrivez votre texte…')} value={texte} maxLength={200} rows={2} onChange={(e) => setTexte(e.target.value)}
          style={{ borderRadius: 12, border: '1px solid rgba(255,255,255,.3)', background: 'rgba(255,255,255,.08)', color: '#fff', padding: 10, fontSize: 16, resize: 'none' }} />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {COULEURS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => setCouleur(c)} style={{ width: 28, height: 28, borderRadius: '50%', background: c, border: couleur === c ? '3px solid #F2A93B' : '2px solid rgba(255,255,255,.5)', cursor: 'pointer' }} />)}
          {TAILLES.map((x, k) => <button key={x.id} type="button" onClick={() => setTaille(x.id)} style={bt(taille === x.id)}>{['A', 'A', 'A'][k]}<span style={{ fontSize: 10 + k * 4 }}> </span></button>)}
          <button type="button" onClick={() => setBandeau(!bandeau)} style={bt(bandeau)}>{t('Fond')}</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {['haut', 'milieu', 'bas'].map((p) => <button key={p} type="button" onClick={() => setPosition(p)} style={bt(position === p)}>{t({ haut: 'Haut', milieu: 'Milieu', bas: 'Bas' }[p])}</button>)}
          {!fichier ? FONDS.map((f, k) => <button key={k} type="button" aria-label={t('Couleur de fond')} onClick={() => setFond(k)} style={{ width: 28, height: 28, borderRadius: '50%', background: `linear-gradient(135deg, ${f[0]}, ${f[1]})`, border: fond === k ? '3px solid #fff' : '2px solid rgba(255,255,255,.4)', cursor: 'pointer' }} />) : null}
        </div>
        {eglises.length ? (
          <select aria-label={t('Publier en tant que')} value={lieu} onChange={(e) => setLieu(e.target.value)} style={{ borderRadius: 10, padding: 8 }}>
            <option value="">{t('Moi (visible par mes amis)')}</option>
            {eglises.map((e) => <option key={e.lieu_id} value={e.lieu_id}>{e.lieux && e.lieux.nom} {t('(visible par tous)')}</option>)}
          </select>
        ) : null}
        <span style={{ fontSize: 12, opacity: 0.75 }}>{t('Elle disparaîtra automatiquement après 24 h.')}</span>
        {erreur ? <span role="alert" style={{ fontSize: 13, color: '#FCA5A5' }}>{erreur}</span> : null}
      </div>
    </div>
  );
}
