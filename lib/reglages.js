'use client';
// Réglages d'affichage mémorisés sur l'appareil : thème (clair/sombre/auto), taille du texte, économie de données.
import { useEffect, useState } from 'react';

const CLES = { theme: 'mc-theme', texte: 'mc-texte', eco: 'mc-eco' };
export function lire(nom, defaut) { try { return localStorage.getItem(CLES[nom]) || defaut; } catch { return defaut; } }
export function ecrire(nom, valeur) {
  try { if (valeur) localStorage.setItem(CLES[nom], valeur); else localStorage.removeItem(CLES[nom]); } catch { /* stockage indisponible */ }
  appliquer();
  window.dispatchEvent(new Event('mc-reglages'));
}
export function appliquer() {
  const d = document.documentElement;
  const t = lire('theme', ''); const x = lire('texte', ''); const e = lire('eco', '');
  if (t === 'clair') d.dataset.theme = 'light'; else if (t === 'sombre') d.dataset.theme = 'dark'; else delete d.dataset.theme;
  if (x === 'petit' || x === 'grand') d.dataset.texte = x; else delete d.dataset.texte;
  if (e === '1') d.dataset.eco = '1'; else delete d.dataset.eco;
}
export function useEco() {
  const [eco, setEco] = useState(false);
  useEffect(() => {
    const maj = () => setEco(document.documentElement.dataset.eco === '1');
    maj(); window.addEventListener('mc-reglages', maj);
    return () => window.removeEventListener('mc-reglages', maj);
  }, []);
  return eco;
}
