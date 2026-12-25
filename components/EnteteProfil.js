'use client';

import PhotoAgrandie from '@/components/PhotoAgrandie';

const ROND = { position: 'absolute', zIndex: 2, width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,.55)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 17, textDecoration: 'none' };

// En-tête façon Facebook : couverture, photo ronde qui la chevauche, nom à droite.
export default function EnteteProfil({ couverture, photo, nom, enLigne = false, badge = null, sousNom = null, modifierCouverture = null, children }) {
  const initiales = (nom || '?').trim().slice(0, 2).toUpperCase();
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'relative', zIndex: 0, aspectRatio: '16 / 9', background: couverture ? `center / cover no-repeat url(${couverture})` : 'linear-gradient(135deg, #16348C, #2A4BC0)' }}>
        {couverture ? <PhotoAgrandie src={couverture} style={{ position: 'absolute', inset: 0 }}><span style={{ display: 'block', width: '100%', height: '100%', minHeight: 100 }} /></PhotoAgrandie> : null}
        {modifierCouverture ? <a href={modifierCouverture} aria-label="Modifier la couverture" style={{ ...ROND, right: 10, bottom: 10 }}>📷</a> : null}
      </div>
      {modifierCouverture ? <a href={modifierCouverture} aria-label="Modifier le profil" style={{ ...ROND, right: 58, top: 10 }}>✎</a> : null}
      <a href="/recherche" aria-label="Rechercher" style={{ ...ROND, right: 10, top: 10 }}>🔍</a>
      <div style={{ padding: '0 16px', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', marginTop: -52 }}>
          <PhotoAgrandie src={photo} style={{ display: 'inline-block', position: 'relative', border: '4px solid var(--fond, #0b1020)', borderRadius: '50%', lineHeight: 0, background: 'var(--fond, #0b1020)', flex: 'none' }}>
            {photo
              ? <img src={photo} alt="" style={{ width: 104, height: 104, borderRadius: '50%', objectFit: 'cover' }} />
              : <span style={{ width: 104, height: 104, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#16348C', color: '#fff', fontWeight: 800, fontSize: 36, lineHeight: 1 }}>{initiales}</span>}
          </PhotoAgrandie>
          <div style={{ minWidth: 0, paddingBottom: 6 }}>
            <h1 style={{ fontSize: 24, margin: 0, lineHeight: 1.15, fontWeight: 800 }}>{nom}</h1>
            {badge}
            {sousNom}
            {enLigne ? <span style={{ color: '#16A34A', fontSize: 13, fontWeight: 700 }}>● {'En ligne'}</span> : null}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
