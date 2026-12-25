'use client';

import PhotoAgrandie from '@/components/PhotoAgrandie';

// En-tête façon Facebook : couverture, photo ronde qui la chevauche, nom à droite.
export default function EnteteProfil({ couverture, photo, nom, enLigne = false, badge = null, modifierCouverture = null, children }) {
  const initiales = (nom || '?').trim().slice(0, 2).toUpperCase();
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'relative', zIndex: 0, aspectRatio: '16 / 9', background: couverture ? `center / cover no-repeat url(${couverture})` : 'linear-gradient(135deg, #16348C, #2A4BC0)' }}>
        {couverture ? <PhotoAgrandie src={couverture} style={{ position: 'absolute', inset: 0 }}><span style={{ display: 'block', width: '100%', height: '100%', minHeight: 100 }} /></PhotoAgrandie> : null}
      </div>
      {modifierCouverture ? <a href={modifierCouverture} aria-label="Modifier la couverture" style={{ position: 'absolute', right: 10, top: 10, zIndex: 2, background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 999, padding: '6px 12px', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>📷 Modifier</a> : null}
      <div style={{ padding: '0 16px', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', marginTop: -48 }}>
          <PhotoAgrandie src={photo} style={{ display: 'inline-block', position: 'relative', border: '4px solid var(--fond, #0b1020)', borderRadius: '50%', lineHeight: 0, background: 'var(--fond, #0b1020)', flex: 'none' }}>
            {photo
              ? <img src={photo} alt="" style={{ width: 92, height: 92, borderRadius: '50%', objectFit: 'cover' }} />
              : <span style={{ width: 92, height: 92, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#16348C', color: '#fff', fontWeight: 800, fontSize: 36, lineHeight: 1 }}>{initiales}</span>}
          </PhotoAgrandie>
          <div style={{ minWidth: 0, paddingBottom: 6 }}>
            <h1 style={{ fontSize: 22, margin: 0, lineHeight: 1.2 }}>{nom}</h1>
            {badge}
            {enLigne ? <span style={{ color: '#16A34A', fontSize: 13, fontWeight: 700 }}>● {'En ligne'}</span> : null}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
