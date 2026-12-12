'use client';

import { useMemo } from 'react';
import { matriceQR } from '@/lib/qr';

// QR code dessiné en SVG (aucun service externe)
export default function CodeQR({ texte, taille = 200, etiquette = 'QR code' }) {
  const m = useMemo(() => { try { return matriceQR(texte); } catch { return null; } }, [texte]);
  if (!m) return <span className="discret">QR indisponible</span>;
  const n = m.length; const marge = 3;
  let d = '';
  m.forEach((ligne, r) => ligne.forEach((v, c) => { if (v) d += `M${c + marge} ${r + marge}h1v1h-1z`; }));
  return (
    <svg role="img" aria-label={etiquette} width={taille} height={taille} viewBox={`0 0 ${n + marge * 2} ${n + marge * 2}`} shapeRendering="crispEdges" style={{ background: '#fff', borderRadius: 8 }}>
      <path d={d} fill="#000" />
    </svg>
  );
}
