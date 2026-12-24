'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';

// Adresse intégrable d'un lien YouTube ou Facebook ; sinon null (on propose d'ouvrir le lien)
function integrer(url) {
  try {
    const u = new URL(url); const h = u.hostname.replace(/^(www|m)\./, '');
    let id = null;
    if (h === 'youtu.be') id = u.pathname.slice(1);
    else if (h === 'youtube.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/) || [])[1];
    if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`;
    if (h === 'facebook.com' || h === 'fb.watch') return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true`;
  } catch { /* lien non reconnu */ }
  return null;
}

export default function Direct() {
  const [d, setD] = useState(undefined);
  useEffect(() => {
    if (!supabase) return;
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) { setD(null); return; }
    supabase.rpc('direct_detail', { p_id: id }).then((r) => setD(r.error || !r.data || !r.data[0] ? null : r.data[0]), () => setD(null));
  }, []);
  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (d === undefined) return <div className="conteneur section discret">Chargement…</div>;
  if (!d) return <div className="conteneur section"><div className="encadre">Direct introuvable.</div></div>;
  const src = integrer(d.url);
  return (
    <div className="conteneur section" style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <span style={{ alignSelf: 'flex-start', background: d.en_cours ? '#D92D20' : '#6B7280', color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 12, fontWeight: 800 }}>{d.en_cours ? '● EN DIRECT' : 'Direct terminé'}</span>
      <h1 style={{ fontSize: 24 }}>{d.titre}</h1>
      <Link href={`/lieu?id=${d.lieu_id}`}>{d.lieu_nom}</Link>
      {src && d.en_cours ? (
        <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 14, overflow: 'hidden', background: '#000' }}>
          <iframe src={src} title={d.titre} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
        </div>
      ) : null}
      {d.en_cours ? <a className="bouton secondaire" href={d.url} target="_blank" rel="noopener noreferrer">Ouvrir le direct dans son application</a> : null}
    </div>
  );
}
