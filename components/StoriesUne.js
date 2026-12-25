'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { Visionneuse } from '@/components/StoriesBarre';
import GererStoriesUne from '@/components/GererStoriesUne';

// Rangée de ronds nommés (Culte, Baptême…) sur le profil ; toucher un rond lit ses stories
export default function StoriesUne({ profilId, soi }) {
  const { t } = useLangue();
  const [liste, setListe] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [gerer, setGerer] = useState(false);
  const charger = () => { if (supabase) supabase.rpc('unes_stories_de', { p_id: profilId }).then((r) => setListe(r.error ? [] : r.data || []), () => setListe([])); };
  useEffect(() => { charger(); }, [profilId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!liste || (!liste.length && !soi)) return null;
  const rond = { width: 68, height: 68, borderRadius: '50%', objectFit: 'cover', border: '3px solid #F2A93B', padding: 2, background: 'var(--fond)', display: 'block' };
  return (
    <>
      <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 4 }}>
        {liste.map((u) => (
          <button key={u.id} type="button" onClick={() => setOuvert(u)} style={{ flex: 'none', width: 76, display: 'grid', justifyItems: 'center', gap: 4, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
            {u.couverture ? <img src={u.couverture} alt="" loading="lazy" style={rond} /> : <span style={{ ...rond, display: 'grid', placeItems: 'center' }}>⭐</span>}
            <span style={{ fontSize: 12.5, fontWeight: 700, maxWidth: 76, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.titre}</span>
          </button>
        ))}
        {soi ? (
          <button type="button" onClick={() => setGerer(true)} style={{ flex: 'none', width: 76, display: 'grid', justifyItems: 'center', gap: 4, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
            <span style={{ ...rond, border: '2px dashed var(--trait)', display: 'grid', placeItems: 'center', fontSize: 28 }}>+</span>
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>{liste.length ? t('Gérer') : t('Nouveau')}</span>
          </button>
        ) : null}
      </div>
      {ouvert ? <Visionneuse groupes={[{ cle: `h:${ouvert.id}`, nom: ouvert.titre, photo: ouvert.couverture, est_eglise: false, lieu_id: null, auteur: profilId, une: true }]} depart={0} onFermer={() => setOuvert(null)} onChange={() => {}} /> : null}
      {gerer ? <GererStoriesUne unes={liste} onFerme={() => setGerer(false)} onChange={charger} /> : null}
    </>
  );
}
