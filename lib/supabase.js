import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// null tant que les variables d'environnement ne sont pas renseignées
export const supabase = url && cle ? createClient(url, cle) : null;
