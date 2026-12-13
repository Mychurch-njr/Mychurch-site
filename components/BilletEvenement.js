'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import CodeQR from '@/components/CodeQR';
import { useLangue } from '@/lib/i18n';

// Billet gratuit avec QR code pour un événement auquel on est inscrit
export default function BilletEvenement({ evenementId }) {
  const { t, locale } = useLangue();
  const [b, setB] = useState(null);
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    supabase.rpc('mon_billet', { p_evenement: evenementId }).then(({ data }) => setB(data && data[0] ? data[0] : null), () => {});
  }, [evenementId]);
  if (!b) return null;
  const lien = `${typeof window !== 'undefined' ? window.location.origin : ''}/billet?c=${b.code}`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={() => setOuvert(!ouvert)}>{ouvert ? t('Masquer mon billet') : t('Afficher mon billet')}</button>
      {ouvert ? (
        <div style={{ border: '1px dashed var(--trait)', borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, background: 'var(--surface)' }}>
          <strong>{b.titre}</strong>
          <span className="discret">{b.lieu} · {new Date(b.debut).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
          <CodeQR texte={lien} taille={200} etiquette={t('Mon billet')} />
          <code style={{ letterSpacing: 2 }}>{b.code}</code>
          {b.present ? <span className="tag tag-ok">{t('Billet utilisé ✔')}</span> : <span className="discret" style={{ fontSize: 13 }}>{t('Présentez ce code à l’entrée. Billet gratuit et personnel.')}</span>}
        </div>
      ) : null}
    </div>
  );
}
