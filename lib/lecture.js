'use client';
// Lecture automatique des vidéos : « wifi » (défaut), « toujours » ou « jamais ».
// Safari (iPhone) ne dit pas si la connexion est du Wi-Fi : dans ce cas « wifi » reste au toucher, et l'utilisateur peut choisir « toujours ».
import { useEffect, useState } from 'react';

const CLE = 'mc-lecture-auto';
export function lireReglage() { try { return localStorage.getItem(CLE) || 'wifi'; } catch { return 'wifi'; } }
export function ecrireReglage(v) { try { localStorage.setItem(CLE, v); window.dispatchEvent(new Event('mc-lecture')); } catch { /* stockage indisponible */ } }

export function connexionWifi() {
  const c = typeof navigator !== 'undefined' && (navigator.connection || navigator.mozConnection || navigator.webkitConnection);
  if (!c) return false;                       // inconnu (iPhone) : on ne suppose pas le Wi-Fi
  if (c.saveData) return false;
  if (c.type) return c.type === 'wifi' || c.type === 'ethernet';
  return false;
}
export function lectureAutoPermise(reglage) {
  if (reglage === 'jamais') return false;
  if (typeof document !== 'undefined' && document.documentElement.dataset.eco === '1') return false;   // mode économie de données
  if (reglage === 'toujours') return true;
  return connexionWifi();
}
export function useLectureAuto() {
  const [reglage, setReglage] = useState('wifi');
  useEffect(() => {
    const maj = () => setReglage(lireReglage());
    maj(); window.addEventListener('mc-lecture', maj);
    return () => window.removeEventListener('mc-lecture', maj);
  }, []);
  return { reglage, auto: lectureAutoPermise(reglage), changer: ecrireReglage };
}
