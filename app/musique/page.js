'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';

export default function Musique() {
  const { t } = useLangue();
  const [onglet, setOnglet] = useState('musique');
  const [items, setItems] = useState(null);
  const [erreur, setErreur] = useState('');
  const [texte, setTexte] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.from('medias').select('id, type, titre, artiste, url, pochette, cree_le').order('cree_le', { ascending: false }).limit(200)
      .then(({ data, error }) => { if (error) setErreur(error.message); setItems(data || []); });
  }, []);

  const liste = useMemo(() => {
    const q = texte.trim().toLowerCase();
    return (items || []).filter((m) => m.type === onglet && (!q || `${m.titre} ${m.artiste || ''}`.toLowerCase().includes(q)));
  }, [items, onglet, texte]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t('Musique gospel')}</h1>
      <div className="puces" role="group" aria-label="Type">
        <button type="button" className="puce" aria-pressed={onglet === 'musique'} onClick={() => setOnglet('musique')}>{t('Musiques')}</button>
        <button type="button" className="puce" aria-pressed={onglet === 'clip'} onClick={() => setOnglet('clip')}>{t('Clips vidéo')}</button>
      </div>
      <form className="barre-recherche" style={{ border: '1px solid var(--trait)' }} role="search" onSubmit={(e) => e.preventDefault()}>
        <Icone nom="recherche" />
        <label htmlFor="mq" style={{ position: 'absolute', left: -9999 }}>{t('Titre ou artiste')}</label>
        <input id="mq" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t('Titre ou artiste')} />
      </form>
      {erreur ? <div className="encadre">Erreur : {erreur}</div> : null}
      {items === null ? <p className="discret">{t('Chargement…')}</p> : liste.length === 0 ? (
        <div className="vide">{t('Rien à écouter pour le moment.')}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {liste.map((m) => (
            <article key={m.id} style={{ border: '1px solid var(--trait)', borderRadius: 18, padding: 12, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <strong>{m.titre}</strong>
                {m.artiste ? <div className="discret">{m.artiste}</div> : null}
              </div>
              <LecteurMedia url={m.url} titre={m.titre} pochette={m.pochette} audioSeul={m.type === 'musique'} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
