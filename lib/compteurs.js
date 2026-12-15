'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';

// Pastilles de l'en-tête : notifications, messages non lus, demandes d'amis. Actualisées toutes les 60 s (page visible seulement).
const PAS = 60000;
export function useCompteurs() {
  const { utilisateur } = useUtilisateur();
  const [c, setC] = useState({ notifs: 0, messages: 0, amis: 0 });

  useEffect(() => {
    if (!supabase || !utilisateur) { setC({ notifs: 0, messages: 0, amis: 0 }); return undefined; }
    let vivant = true;
    const lire = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const un = async (nom) => { try { const { data, error } = await supabase.rpc(nom); return error ? 0 : (data || 0); } catch (e) { return 0; } };
      const [notifs, messages, amis] = await Promise.all([un('nb_notifications'), un('nb_messages_non_lus'), un('nb_demandes_amis')]);
      if (vivant) setC({ notifs, messages, amis });
    };
    lire();
    const t = setInterval(lire, PAS);
    const visible = () => { if (!document.hidden) lire(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('mc-compteurs', lire);
    return () => { vivant = false; clearInterval(t); document.removeEventListener('visibilitychange', visible); window.removeEventListener('mc-compteurs', lire); };
  }, [utilisateur]);

  return c;
}

export const rafraichirCompteurs = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('mc-compteurs')); };
