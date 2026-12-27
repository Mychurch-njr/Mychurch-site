'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

const MODES = [['tous', 'Tous les contenus', 'Articles, vidéos et directs.'], ['principaux', 'Principaux', 'Directs et contenu mis en vedette.'], ['aucun', 'Aucune', 'Pas de notification de cette page.']];

// Cloche d'un abonné : Tous / Principaux / Aucun
export default function CloucheMedia({ mediaId }) {
  const { t } = useLangue();
  const [mode, setMode] = useState('tous');
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    supabase.rpc('ma_cloche_media', { p_media: mediaId }).then(({ data }) => { if (data) setMode(data); }, () => {});
  }, [mediaId]);
  async function choisir(k) {
    setMode(k); setOuvert(false);
    await supabase.rpc('regler_cloche_media', { p_media: mediaId, p_mode: k });
  }
  return (
    <div style={{ position: 'relative' }}>
      <button type="button" className="bouton secondaire" aria-expanded={ouvert} aria-label={t('Notifications de la page')} onClick={() => setOuvert(!ouvert)}>{mode === 'aucun' ? '🔕' : '🔔'}</button>
      {ouvert ? (
        <div className="panneau" role="menu" style={{ position: 'absolute', right: 0, top: '110%', zIndex: 5, width: 250, display: 'grid', gap: 6, boxShadow: '0 6px 20px rgba(0,0,0,.2)' }}>
          {MODES.map(([k, nom, d]) => (
            <button key={k} type="button" role="menuitemradio" aria-checked={mode === k} onClick={() => choisir(k)} style={{ background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit', padding: 4 }}>
              <strong>{mode === k ? '● ' : '○ '}{t(nom)}</strong><br /><span className="discret" style={{ fontSize: 12 }}>{t(d)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
