import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Signal de vie toutes les 60 s tant que l'application est visible
export function demarrerPresence() {
  if (typeof window === 'undefined' || !supabase) return () => {};
  const battre = () => { if (document.visibilityState === 'visible') supabase.rpc('battre_presence').then(() => {}, () => {}); };
  battre();
  const id = setInterval(battre, 60000);
  document.addEventListener('visibilitychange', battre);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', battre); };
}

export async function presencesDe(ids) {
  const liste = [...new Set((ids || []).filter(Boolean))];
  if (!liste.length || !supabase) return {};
  const { data, error } = await supabase.rpc('presences', { p_ids: liste });
  if (error) return {};
  return Object.fromEntries((data || []).map((l) => [l.id, l]));
}
export async function presenceVisible() {
  const { data, error } = await supabase.rpc('ma_presence_visible');
  if (error) throw new Error(error.message);
  return data !== false;
}
export async function reglerPresence(v) {
  const { error } = await supabase.rpc('regler_presence', { p_visible: v });
  if (error) throw new Error(error.message);
}

// Hook : { [id]: { en_ligne, vu_le } } pour une liste d'amis, rafraîchi toutes les 30 s
export function usePresences(ids) {
  const [p, setP] = useState({});
  const cle = [...new Set((ids || []).filter(Boolean))].sort().join(',');
  useEffect(() => {
    if (!cle) return undefined;
    let vivant = true;
    const aller = () => presencesDe(cle.split(',')).then((r) => { if (vivant) setP(r); });
    aller();
    const t = setInterval(aller, 30000);
    return () => { vivant = false; clearInterval(t); };
  }, [cle]);
  return p;
}
export function libelleVu(pr, t, ilYa, langue) {
  if (!pr) return '';
  return pr.en_ligne ? t('En ligne') : `${t('Vu')} ${ilYa(pr.vu_le, langue)}`;
}
