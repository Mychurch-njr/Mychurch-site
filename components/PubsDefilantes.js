'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { lienSur } from '@/lib/securite';

// Publicités de l'accueil : une à la fois, changement toutes les 5 secondes
export default function PubsDefilantes({ ville = null }) {
  const { t } = useLangue();
  const [liste, setListe] = useState([]);
  const [i, setI] = useState(0);
  const [pause, setPause] = useState(false);
  const vues = useRef(new Set());

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('pubs_a_afficher', { p_ville: ville, p_limite: 10 }).then(({ data }) => setListe(data || []), () => {});
  }, [ville]);
  useEffect(() => {
    if (liste.length < 2 || pause) return undefined;
    const id = setInterval(() => setI((x) => (x + 1) % liste.length), 5000);
    return () => clearInterval(id);
  }, [liste.length, pause]);
  const p = liste[i % (liste.length || 1)];
  useEffect(() => {
    if (p && !vues.current.has(p.id)) { vues.current.add(p.id); supabase.rpc('pub_compter', { p_id: p.id, p_clic: false }); }
  }, [p]);
  if (!p) return null;
  return (
    <div style={{ display: 'grid', gap: 6 }} onPointerDown={() => setPause(true)} onPointerUp={() => setTimeout(() => setPause(false), 4000)}>
      <a key={p.id} href={lienSur(p.lien)} target="_blank" rel="sponsored noopener noreferrer" onClick={() => supabase.rpc('pub_compter', { p_id: p.id, p_clic: true })}
        style={{ display: 'flex', gap: 12, alignItems: 'center', border: '1px solid var(--trait)', borderRadius: 16, padding: 10, background: 'var(--surface)', textDecoration: 'none', color: 'inherit', minHeight: 92 }}>
        {p.image_url ? <img src={p.image_url} alt="" style={{ width: 84, height: 72, objectFit: 'cover', borderRadius: 10, flex: 'none' }} /> : null}
        <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <span className="discret" style={{ fontSize: 12 }}>{t('Publicité')} · {p.entreprise}</span>
          <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.titre}</strong>
          {p.texte ? <span className="discret" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.texte}</span> : null}
        </span>
      </a>
      {liste.length > 1 ? (
        <div style={{ display: 'flex', gap: 5, justifyContent: 'center' }} aria-hidden="true">
          {liste.map((x, k) => <span key={x.id} style={{ width: k === i ? 18 : 6, height: 6, borderRadius: 3, background: k === i ? '#1877F2' : 'var(--trait)', transition: 'width .3s' }} />)}
        </div>
      ) : null}
    </div>
  );
}
