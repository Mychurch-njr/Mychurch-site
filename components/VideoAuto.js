'use client';

import { useEffect, useRef, useState } from 'react';
import { useLectureAuto } from '@/lib/lecture';

// Vidéo qui démarre sans son quand elle est bien visible (si la lecture auto est permise) ; un toucher la lance / la met en pause.
export default function VideoAuto({ src, poster, className, style, plein = false }) {
  const ref = useRef(null);
  const { auto } = useLectureAuto();
  const [lecture, setLecture] = useState(false);
  const [son, setSon] = useState(false);

  useEffect(() => {
    const v = ref.current; if (!v || typeof IntersectionObserver === 'undefined') return undefined;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && e.intersectionRatio >= 0.6) { if (auto) { v.muted = true; setSon(false); v.play().catch(() => {}); } }
      else v.pause();
    }, { threshold: [0, 0.6, 1] });
    obs.observe(v);
    return () => obs.disconnect();
  }, [auto]);

  const basculer = () => { const v = ref.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); };
  return (
    <div style={{ position: 'relative', ...(plein ? { width: '100%', height: '100%' } : {}) }}>
      <video ref={ref} className={className} style={style} src={poster ? src : `${src}#t=0.1`} poster={poster || undefined} playsInline loop={auto || plein} muted preload={auto || !poster ? 'metadata' : 'none'}
        onPlay={() => setLecture(true)} onPause={() => setLecture(false)} onClick={basculer} />
      {!lecture ? <button type="button" aria-label="Lire" onClick={basculer} style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 64, height: 64, borderRadius: '50%', border: 0, background: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 28, cursor: 'pointer' }}>▶</button> : null}
      {lecture ? <button type="button" aria-label={son ? 'Couper le son' : 'Activer le son'} onClick={() => { const v = ref.current; v.muted = !v.muted; setSon(!v.muted); }} style={{ position: 'absolute', right: 10, bottom: 10, width: 36, height: 36, borderRadius: '50%', border: 0, background: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 16, cursor: 'pointer' }}>{son ? '🔊' : '🔇'}</button> : null}
    </div>
  );
}
