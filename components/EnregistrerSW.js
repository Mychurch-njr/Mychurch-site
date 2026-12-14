'use client';

import { useEffect } from 'react';

// Active la lecture hors connexion (page déjà vue, fichiers du site)
export default function EnregistrerSW() {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
