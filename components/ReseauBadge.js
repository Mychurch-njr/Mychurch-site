'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { NIVEAUX } from '@/lib/reseaux';

export default function ReseauBadge({ lieuId }) {
  const [r, setR] = useState(null);
  useEffect(() => { supabase.rpc('reseau_du_lieu', { p_lieu: lieuId }).then(({ data }) => setR(data && data[0] ? data[0] : null), () => {}); }, [lieuId]);
  if (!r) return null;
  return <div className="discret">{NIVEAUX[r.niveau]} · {r.reseau_nom}{r.parent_nom ? ` (${r.parent_nom})` : ''}</div>;
}
