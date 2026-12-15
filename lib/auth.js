'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Une seule lecture de la session et un seul abonnement pour toute l'application
// (avant : chaque composant refaisait la sienne, ce qui ralentissait chaque page).
let courant = null;
let pret = false;
let demarre = false;
const ecouteurs = new Set();
const prevenir = () => ecouteurs.forEach((f) => f());

function demarrer() {
  if (demarre || !supabase) return;
  demarre = true;
  supabase.auth.getSession().then(({ data }) => {
    courant = data.session?.user ?? null;
    pret = true;
    prevenir();
  });
  supabase.auth.onAuthStateChange((_evt, session) => {
    courant = session?.user ?? null;
    pret = true;
    prevenir();
  });
}

// Renvoie { utilisateur, charge } et se met à jour à chaque connexion / déconnexion.
export function useUtilisateur() {
  const [, rafraichir] = useState(0);
  useEffect(() => {
    if (!supabase) return undefined;
    demarrer();
    const f = () => rafraichir((n) => n + 1);
    ecouteurs.add(f);
    if (pret) f();
    return () => { ecouteurs.delete(f); };
  }, []);
  if (!supabase) return { utilisateur: null, charge: true };
  return { utilisateur: courant, charge: pret };
}
