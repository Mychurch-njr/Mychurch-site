'use client';

import { useEffect } from 'react';

// Mobile : la barre du haut se cache en descendant et revient en remontant.
export default function ScrollEntete() {
  useEffect(() => {
    let dernier = window.scrollY; let cache = false; let attente = false;
    const poser = (v) => { if (v !== cache) { cache = v; document.documentElement.dataset.entete = v ? 'cache' : ''; } };
    const sur = () => {
      if (attente) return; attente = true;
      requestAnimationFrame(() => {
        attente = false;
        const y = window.scrollY; const d = y - dernier;
        if (y < 70) poser(false);
        else if (d > 8) poser(true);
        else if (d < -8) poser(false);
        if (Math.abs(d) > 8) dernier = y;
      });
    };
    window.addEventListener('scroll', sur, { passive: true });
    return () => { window.removeEventListener('scroll', sur); document.documentElement.dataset.entete = ''; };
  }, []);
  return null;
}
