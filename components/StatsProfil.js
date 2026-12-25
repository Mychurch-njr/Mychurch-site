'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

// Statistiques simples pour les responsables : visites, abonnés, publications
export default function StatsProfil() {
  const { t } = useLangue();
  const [s, setS] = useState(null);
  useEffect(() => { supabase.rpc('stats_profil').then((r) => setS(r.error ? null : r.data), () => {}); }, []);
  if (!s) return null;
  const Case = ({ n, sous, nom }) => <div style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800 }}>{n}</div><div style={{ fontSize: 12.5, fontWeight: 700 }}>{nom}</div><div className="discret" style={{ fontSize: 12 }}>{sous}</div></div>;
  return (
    <section className="panneau" style={{ display: 'grid', gap: 10 }}>
      <strong style={{ fontSize: 18 }}>{t('Statistiques de mon profil')}</strong>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        <Case n={s.visites_30} nom={t('Visites')} sous={`${s.visites_7} ${t('cette semaine')}`} />
        <Case n={s.abonnes} nom={t('Abonnés')} sous={`+${s.abonnes_30} ${t('en 30 jours')}`} />
        <Case n={s.publications} nom={t('Publications')} sous={`+${s.publications_30} ${t('en 30 jours')}`} />
      </div>
      <span className="discret" style={{ fontSize: 12 }}>{t('Visible par vous seul. Les visites sont comptées une fois par personne et par session.')}</span>
    </section>
  );
}
