'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { lienSur } from '@/lib/securite';

// Publicité validée, toujours marquée « Sponsorisé »
export default function EncartPub({ ville = null }) {
  const { t } = useLangue();
  const [p, setP] = useState(null);
  const compte = useRef(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('pub_a_afficher', { p_ville: ville }).then(({ data }) => {
      const x = data && data[0];
      if (x) { setP(x); if (!compte.current) { compte.current = true; supabase.rpc('pub_compter', { p_id: x.id, p_clic: false }); } }
    }, () => {});
  }, [ville]);
  if (!p) return null;
  return (
    <a href={lienSur(p.lien)} target="_blank" rel="sponsored noopener noreferrer" onClick={() => supabase.rpc('pub_compter', { p_id: p.id, p_clic: true })}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, border: '1px solid var(--trait)', borderRadius: 16, padding: 12, background: 'var(--surface)', textDecoration: 'none', color: 'inherit' }}>
      <span className="discret" style={{ fontSize: 12 }}>{t('Sponsorisé')} · {p.entreprise}</span>
      {p.image_url ? <img src={p.image_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 12 }} /> : null}
      <strong>{p.titre}</strong>
      {p.texte ? <span>{p.texte}</span> : null}
    </a>
  );
}
