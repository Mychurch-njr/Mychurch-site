import { createClient } from '@supabase/supabase-js';

const brut = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const cle = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

// Garde seulement l'adresse de base (https://xxxx.supabase.co) même si l'on a collé « …/rest/v1/ »
function adresseBase(u) {
  try { return new URL(u).origin; } catch { return ''; }
}
const url = adresseBase(brut);

// null tant que les variables d'environnement ne sont pas renseignées
export const supabase = url && cle ? createClient(url, cle) : null;
