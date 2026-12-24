'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Enveloppe une image : un appui l'affiche en grand (plein écran), un nouvel appui ferme.
// « groupe » : liste de photos qu'on balaie du doigt (ou avec les flèches) ; « onDoubleTap » : double appui (ex. j'aime).
export default function PhotoAgrandie({ src, alt = '', children, style, className, groupe, index = 0, onDoubleTap }) {
  const [ouvert, setOuvert] = useState(false);
  const liste = groupe && groupe.length ? groupe : [src];
  const [i, setI] = useState(index);
  const doigt = useRef(null);
  const dernier = useRef(0);
  const attente = useRef(null);
  const aller = (d) => setI((x) => Math.min(liste.length - 1, Math.max(0, x + d)));
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => { if (e.key === 'Escape') setOuvert(false); else if (e.key === 'ArrowRight') aller(1); else if (e.key === 'ArrowLeft') aller(-1); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [ouvert]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(attente.current), []);
  if (!src) return <span style={style} className={className}>{children}</span>;

  function toucher(e) {
    e.preventDefault(); e.stopPropagation();
    if (!onDoubleTap) { setI(index); setOuvert(true); return; }
    const maintenant = Date.now();
    if (maintenant - dernier.current < 300) { clearTimeout(attente.current); dernier.current = 0; onDoubleTap(); return; }
    dernier.current = maintenant;
    attente.current = setTimeout(() => { setI(index); setOuvert(true); }, 300);
  }
  const fin = (e) => {
    if (!doigt.current) return;
    const dx = e.changedTouches[0].clientX - doigt.current; doigt.current = null;
    if (Math.abs(dx) > 50) aller(dx < 0 ? 1 : -1);
  };
  const fleche = (cote, d) => (liste.length > 1 && (d < 0 ? i > 0 : i < liste.length - 1) ? (
    <button type="button" aria-label={d < 0 ? 'Photo précédente' : 'Photo suivante'} onClick={(e) => { e.stopPropagation(); aller(d); }}
      style={{ position: 'absolute', [cote]: 10, top: '50%', transform: 'translateY(-50%)', width: 40, height: 40, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,.2)', color: '#fff', fontSize: 22, cursor: 'pointer' }}>{d < 0 ? '‹' : '›'}</button>
  ) : null);
  return (
    <>
      <span role="button" tabIndex={0} aria-label="Agrandir la photo" className={className} style={{ cursor: 'zoom-in', touchAction: 'manipulation', ...style }}
        onClick={toucher}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setI(index); setOuvert(true); } }}>{children}</span>
      {ouvert && typeof document !== 'undefined' ? createPortal(
        <div role="dialog" aria-modal="true" onClick={() => setOuvert(false)} onTouchStart={(e) => { doigt.current = e.touches[0].clientX; }} onTouchEnd={fin}
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.92)', display: 'grid', placeItems: 'center', padding: 12 }}>
          <button type="button" aria-label="Fermer" onClick={() => setOuvert(false)}
            style={{ position: 'absolute', top: 14, right: 14, width: 40, height: 40, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,.2)', color: '#fff', fontSize: 22, cursor: 'pointer', zIndex: 2 }}>×</button>
          {liste.length > 1 ? <span style={{ position: 'absolute', top: 22, left: 16, color: '#fff', fontSize: 14, fontWeight: 700 }}>{i + 1} / {liste.length}</span> : null}
          <img src={liste[i] || src} alt={alt} style={{ maxWidth: '100%', maxHeight: '92vh', objectFit: 'contain', borderRadius: 8 }} />
          {fleche('left', -1)}{fleche('right', 1)}
        </div>, document.body) : null}
    </>
  );
}
