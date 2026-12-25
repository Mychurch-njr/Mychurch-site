'use client';

import { useEffect, useRef, useState } from 'react';
import { useLangue } from '@/lib/i18n';


// Recadrage rond : on déplace la photo avec le doigt et on zoome avec le curseur.
// ratio 1 + rond = photo de profil ; ratio 16/9 sans rond = couverture
export default function RognerPhoto({ fichier, onPret, onAnnuler, ratio = 1, rond = true, sortie = 512 }) {
  const TW = ratio > 1 ? 320 : 280; const TH = TW / ratio;
  const { t } = useLangue();
  const [bmp, setBmp] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [dec, setDec] = useState({ x: 0, y: 0 });
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [src, setSrc] = useState('');
  const toucher = useRef(null);

  useEffect(() => {
    let vivant = true; const url = URL.createObjectURL(fichier); setSrc(url);
    createImageBitmap(fichier).then((b) => { if (vivant) setBmp(b); }, () => setErreur(t('Image illisible')));
    return () => { vivant = false; URL.revokeObjectURL(url); };
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  if (erreur) return <div role="alert">{erreur} <button type="button" className="bouton secondaire petit" onClick={onAnnuler}>{t('Annuler')}</button></div>;
  if (!bmp) return <div className="discret">{t('Chargement…')}</div>;
  const base = Math.max(TW / bmp.width, TH / bmp.height);
  const W = bmp.width * base * zoom; const H = bmp.height * base * zoom;
  const limite = (x, y, w = W, h = H) => ({ x: Math.max(-(w - TW) / 2, Math.min((w - TW) / 2, x)), y: Math.max(-(h - TH) / 2, Math.min((h - TH) / 2, y)) });
  const pos = limite(dec.x, dec.y);
  const g = { left: (TW - W) / 2 + pos.x, top: (TH - H) / 2 + pos.y };

  const debut = (e) => { toucher.current = { x: e.clientX - pos.x, y: e.clientY - pos.y }; e.currentTarget.setPointerCapture(e.pointerId); };
  const bouge = (e) => { if (toucher.current) setDec(limite(e.clientX - toucher.current.x, e.clientY - toucher.current.y)); };
  const fin = () => { toucher.current = null; };
  const changeZoom = (v) => { const z = Number(v); const w = bmp.width * base * z; const h = bmp.height * base * z; setZoom(z); setDec(limite(pos.x, pos.y, w, h)); };

  async function valider() {
    setOccupe(true);
    try {
      const c = document.createElement('canvas'); c.width = sortie; c.height = Math.round(sortie / ratio);
      const k = sortie / TW;
      c.getContext('2d').drawImage(bmp, g.left * k, g.top * k, W * k, H * k);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
      if (!blob) throw new Error('Image illisible');
      onPret(blob);
    } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }
  return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
      <div onPointerDown={debut} onPointerMove={bouge} onPointerUp={fin} onPointerCancel={fin}
        style={{ position: 'relative', width: TW, height: TH, overflow: 'hidden', borderRadius: rond ? '50%' : 12, touchAction: 'none', cursor: 'grab', background: '#000', outline: '3px solid #F2A93B' }}>
        <img src={src} alt="" draggable={false} style={{ position: 'absolute', left: g.left, top: g.top, width: W, height: H, maxWidth: 'none', userSelect: 'none', pointerEvents: 'none' }} />
      </div>
      <span className="discret" style={{ fontSize: 13 }}>{t('Glissez pour placer la photo, zoomez avec le curseur.')}</span>
      <input type="range" min="1" max="3" step="0.02" value={zoom} onChange={(e) => changeZoom(e.target.value)} aria-label={t('Zoom')} style={{ width: TW }} />
      <button type="button" className="bouton plein" disabled={occupe} onClick={valider}>{t('Suivant')}</button>
      <button type="button" className="bouton secondaire plein" onClick={onAnnuler}>{t('Annuler')}</button>
    </div>
  );
}
