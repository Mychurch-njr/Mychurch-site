'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Renvoie { utilisateur, charge } et se met à jour à chaque connexion / déconnexion.
export function useUtilisateur() {
  const [utilisateur, setUtilisateur] = useState(null);
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    if (!supabase) { setCharge(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setUtilisateur(data.session?.user ?? null);
      setCharge(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_evt, session) => {
      setUtilisateur(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return { utilisateur, charge };
}
