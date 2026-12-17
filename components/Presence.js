'use client';

import { useEffect } from 'react';
import { useUtilisateur } from '@/lib/auth';
import { demarrerPresence } from '@/lib/presence';

// Montée une fois dans la mise en page : signale que le compte connecté est en ligne
export default function Presence() {
  const { utilisateur } = useUtilisateur();
  useEffect(() => (utilisateur ? demarrerPresence() : undefined), [utilisateur]);
  return null;
}
