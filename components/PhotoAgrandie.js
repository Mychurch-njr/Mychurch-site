'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Enveloppe une image : un appui l'affiche en grand (plein écran), un nouvel appui ferme.
export default function PhotoAgrandie({ src, alt = '', children, style, className }) {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [ouvert]);
  if (!src) return <span style={style} className={className}>{children}</span>;
  return (
    <>
      <span role="button" tabIndex={0} aria-label="Agrandir la photo" className={className} style={{ cursor: 'zoom-in', ...style }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOuvert(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOuvert(true); } }}>{children}</span>
      {ouvert && typeof document !== 'undefined' ? createPortal(
        <div role="dialog" aria-modal="true" onClick={() => setOuvert(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.92)', display: 'grid', placeItems: 'center', padding: 12 }}>
          <button type="button" aria-label="Fermer" onClick={() => setOuvert(false)}
            style={{ position: 'absolute', top: 14, right: 14, width: 40, height: 40, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,.2)', color: '#fff', fontSize: 22, cursor: 'pointer' }}>×</button>
          <img src={src} alt={alt} style={{ maxWidth: '100%', maxHeight: '92vh', objectFit: 'contain', borderRadius: 8 }} />
        </div>, document.body) : null}
    </>
  );
}
