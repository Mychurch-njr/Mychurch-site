'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

// Bandeau rouge « En direct » (accueil)
export default function BandeauDirect() {
  const { t } = useLangue();
  const [liste, setListe] = useState([]);
  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('directs_actifs').then((r) => setListe(r.error ? [] : r.data || []), () => {});
  }, []);
  if (!liste.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {liste.slice(0, 3).map((d) => (
        <Link key={d.id} href={`/direct?id=${d.id}`} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#D92D20', color: '#fff', borderRadius: 14, padding: '10px 14px', textDecoration: 'none' }}>
          <span style={{ background: '#fff', color: '#D92D20', borderRadius: 6, padding: '1px 7px', fontSize: 11, fontWeight: 800 }}>● {t('EN DIRECT')}</span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
            <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.lieu_nom}</strong>
            <span style={{ fontSize: 12.5, opacity: .9, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.titre}</span>
          </span>
          <span aria-hidden="true">›</span>
        </Link>
      ))}
    </div>
  );
}
