'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

// Églises dont la mise en avant (payée) est active : affichée seulement s'il y en a
export default function EglisesEnAvant() {
  const { t } = useLangue();
  const [liste, setListe] = useState([]);
  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('eglises_en_avant', { p_limite: 6 }).then((r) => setListe(r.data || []), () => {});
  }, []);
  if (!liste.length) return null;
  return (
    <section className="section" style={{ paddingTop: 0, paddingBottom: 0 }}>
      <div className="conteneur">
        <div className="tete-section"><h2>{t('Églises à la une')}</h2><span className="discret" style={{ fontSize: 12 }}>{t('Sponsorisé')}</span></div>
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '2px 2px 10px', scrollbarWidth: 'none' }}>
          {liste.map((e) => (
            <Link key={e.id} href={`/lieu?id=${e.id}`} className="element" style={{ flex: '0 0 210px', textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 4, borderTop: '3px solid #F2A93B' }}>
              <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.nom}</strong>
              <span className="discret" style={{ fontSize: 13 }}>{[e.denomination, e.commune || e.ville].filter(Boolean).join(' · ')}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
