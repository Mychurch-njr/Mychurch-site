'use client';

import { useEffect, useState } from 'react';
import { mesAmis } from '@/lib/amis';
import { useLangue } from '@/lib/i18n';

// Public d'une story : Public / Amis / Personnalisé + « Cacher à… »
export default function ChoixPublicStory({ audience, setAudience, liste, setListe, cacher, setCacher }) {
  const { t } = useLangue();
  const [amis, setAmis] = useState(null);
  useEffect(() => { mesAmis().then(setAmis, () => setAmis([])); }, []);
  const bascule = (l, set, id) => set(l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <strong>{t('Qui peut voir ma story ?')}</strong>
      {[['public', t('Public'), t('Tout le monde')], ['amis', t('Amis'), t('Mes amis seulement')], ['perso', t('Personnalisé'), t('Seulement les personnes choisies')]].map(([k, nom, sous]) => (
        <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0' }}>
          <input type="radio" name="aud-story-v" checked={audience === k} onChange={() => setAudience(k)} />
          <span><strong>{nom}</strong><br /><span style={{ fontSize: 12.5, opacity: 0.75 }}>{sous}</span></span>
        </label>
      ))}
      {audience === 'perso' ? (
        <details open>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('Choisir les personnes')} ({liste.length})</summary>
          <div style={{ maxHeight: 160, overflowY: 'auto', display: 'grid', gap: 2, marginTop: 6 }}>
            {amis === null ? <span style={{ opacity: 0.7 }}>{t('Chargement…')}</span> : amis.map((a) => <label key={a.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}><input type="checkbox" checked={liste.includes(a.id)} onChange={() => bascule(liste, setListe, a.id)} /> {a.nom}</label>)}
            {amis && !amis.length ? <span style={{ opacity: 0.7 }}>{t('Aucun ami pour le moment.')}</span> : null}
          </div>
        </details>
      ) : null}
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('Cacher à…')} ({cacher.length})</summary>
        <div style={{ maxHeight: 160, overflowY: 'auto', display: 'grid', gap: 2, marginTop: 6 }}>
          {amis === null ? <span style={{ opacity: 0.7 }}>{t('Chargement…')}</span> : amis.map((a) => <label key={a.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}><input type="checkbox" checked={cacher.includes(a.id)} onChange={() => bascule(cacher, setCacher, a.id)} /> {a.nom}</label>)}
        </div>
      </details>
    </div>
  );
}
