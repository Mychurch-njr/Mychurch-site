'use client';

import { useState } from 'react';
import { typeLien, youtubeId, lienIntegre } from '@/lib/media';
import { lienSur } from '@/lib/securite';

// Lecteur léger : la vidéo YouTube ne se charge qu'au toucher
export default function LecteurMedia({ url, titre, pochette, audioSeul = false }) {
  const [actif, setActif] = useState(false);
  const type = typeLien(url);

  if (type === 'audio') return <audio controls preload="none" src={url} style={{ width: '100%' }} aria-label={titre} />;
  if (type === 'video') return <video controls preload="metadata" src={url} poster={pochette || undefined} style={{ width: '100%', borderRadius: 14, background: '#000' }} aria-label={titre} />;
  if (type === 'youtube') {
    const id = youtubeId(url);
    if (actif) {
      return (
        <div style={{ position: 'relative', paddingTop: audioSeul ? 0 : '56.25%', height: audioSeul ? 90 : undefined, borderRadius: 14, overflow: 'hidden', background: '#000' }}>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={titre}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            style={{ position: audioSeul ? 'static' : 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
          />
        </div>
      );
    }
    return (
      <button type="button" onClick={() => setActif(true)} aria-label={`Lire ${titre}`}
        style={{ position: 'relative', display: 'block', width: '100%', padding: 0, border: 0, borderRadius: 14, overflow: 'hidden', cursor: 'pointer', background: '#000' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading="lazy" decoding="async" src={pochette || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', display: 'block', opacity: .9 }} />
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <span style={{ width: 58, height: 58, borderRadius: '50%', background: '#F2A93B', display: 'grid', placeItems: 'center' }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="#16348C"><path d="M8 5v14l11-7z" /></svg>
          </span>
        </span>
      </button>
    );
  }
  const integre = lienIntegre(url);
  if (integre) {
    if (actif) {
      return (
        <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 14, overflow: 'hidden', background: '#000' }}>
          <iframe src={integre} title={titre} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
        </div>
      );
    }
    return (
      <button type="button" onClick={() => setActif(true)} aria-label={`Lire ${titre}`}
        style={{ position: 'relative', display: 'grid', placeItems: 'center', width: '100%', aspectRatio: '16 / 9', padding: 0, border: 0, borderRadius: 14, cursor: 'pointer', background: pochette ? `center / cover url(${pochette})` : 'linear-gradient(135deg, #16348C, #0B1020)' }}>
        <span style={{ width: 58, height: 58, borderRadius: '50%', background: '#F2A93B', display: 'grid', placeItems: 'center' }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="#16348C"><path d="M8 5v14l11-7z" /></svg>
        </span>
      </button>
    );
  }
  return <a className="bouton secondaire petit" href={lienSur(url)} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>;
}
