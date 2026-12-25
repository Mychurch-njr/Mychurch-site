'use client';

import PhotoAgrandie from '@/components/PhotoAgrandie';
import { cadreParId } from '@/lib/cadres';

const ROND = { position: 'absolute', zIndex: 2, width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,.55)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 17, textDecoration: 'none' };

// En-tête façon Facebook : couverture, photo ronde qui la chevauche, nom à droite.
export default function EnteteProfil({ couverture, photo, nom, enLigne = false, badge = null, sousNom = null, modifierCouverture = null, anneau = null, cadre = null, onAvatar = null, onModifierCouverture = null, lienCouverture = null, children }) {
  const initiales = (nom || '?').trim().slice(0, 2).toUpperCase();
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'relative', zIndex: 0, aspectRatio: '16 / 9', background: couverture ? `center / cover no-repeat url(${couverture})` : 'linear-gradient(135deg, #16348C, #2A4BC0)' }}>
        {couverture ? (lienCouverture
          ? <a href={lienCouverture} aria-label="Couverture" style={{ position: 'absolute', inset: 0 }} />
          : <PhotoAgrandie src={couverture} style={{ position: 'absolute', inset: 0 }}><span style={{ display: 'block', width: '100%', height: '100%', minHeight: 100 }} /></PhotoAgrandie>) : null}
        {onModifierCouverture ? <button type="button" onClick={onModifierCouverture} aria-label="Modifier la couverture" style={{ ...ROND, right: 10, bottom: 10, border: 0, cursor: 'pointer' }}>📷</button> : modifierCouverture ? <a href={modifierCouverture} aria-label="Modifier la couverture" style={{ ...ROND, right: 10, bottom: 10 }}>📷</a> : null}
      </div>
      {modifierCouverture ? <a href={modifierCouverture} aria-label="Modifier le profil" style={{ ...ROND, right: 58, top: 10 }}>✎</a> : null}
      <a href="/recherche" aria-label="Rechercher" style={{ ...ROND, right: 10, top: 10 }}>🔍</a>
      <div style={{ padding: '0 16px', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', marginTop: -64 }}>
          {(() => {
            const rond = photo
              ? <img src={photo} alt="" style={{ width: 128, height: 128, borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
              : <span style={{ width: 128, height: 128, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#16348C', color: '#fff', fontWeight: 800, fontSize: 44, lineHeight: 1 }}>{initiales}</span>;
            const cad = cadreParId(cadre);
            const boite = { display: 'inline-block', position: 'relative', borderRadius: '50%', lineHeight: 0, flex: 'none', padding: anneau ? 4 : 0, background: anneau ? (anneau.vue ? '#8A8F9C' : 'linear-gradient(45deg, #F2A93B, #E5484D, #2F5BD6)') : 'none' };
            const interieur = { display: 'block', border: '4px solid var(--fond, #0b1020)', borderRadius: '50%', background: 'var(--fond, #0b1020)', lineHeight: 0 };
            const avecCadre = (x) => (cad ? <span style={{ display: 'block', padding: 6, borderRadius: '50%', background: cad.fond, lineHeight: 0 }}>{x}</span> : x);
            const badgeCadre = cad ? <span aria-hidden="true" style={{ position: 'absolute', left: -2, bottom: 4, width: 34, height: 34, borderRadius: '50%', background: 'var(--surface, #1B2647)', border: '2px solid var(--fond, #0b1020)', display: 'grid', placeItems: 'center', fontSize: 17, lineHeight: 1 }}>{cad.badge}</span> : null;
            if (onAvatar) return <button type="button" onClick={onAvatar} aria-label="Photo de profil" style={{ ...boite, border: 0, cursor: 'pointer' }}>{avecCadre(<span style={interieur}>{rond}</span>)}{badgeCadre}{modifierCouverture ? <span aria-hidden="true" style={{ position: 'absolute', right: 2, bottom: 6, width: 32, height: 32, borderRadius: '50%', background: 'var(--surface, #1B2647)', border: '2px solid var(--fond, #0b1020)', display: 'grid', placeItems: 'center', fontSize: 15, lineHeight: 1 }}>📷</span> : null}</button>;
            return <span style={boite}>{avecCadre(<PhotoAgrandie src={photo} style={{ ...interieur, display: 'block' }}>{rond}</PhotoAgrandie>)}{badgeCadre}</span>;
          })()}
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
