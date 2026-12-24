'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import VideoAuto from '@/components/VideoAuto';
import Icone from '@/components/Icones';
import { reagir } from '@/lib/social';
import { useLectureAuto, connexionWifi } from '@/lib/lecture';
import { useLangue } from '@/lib/i18n';

const PAR_PAGE = 8;

// Vidéos : défilement vertical plein écran, une vidéo à la fois
export default function Videos() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [chargeEnCours, setCharge] = useState(false);
  const { reglage, changer } = useLectureAuto();

  const charger = useCallback(async (decalage) => {
    setCharge(true);
    const r = await supabase.rpc('fil_videos', { p_limite: PAR_PAGE, p_decalage: decalage });
    const d = r.error ? [] : r.data || [];
    setListe((l) => (decalage === 0 ? d : [...(l || []), ...d]));
    setEncore(d.length === PAR_PAGE); setCharge(false);
  }, []);
  useEffect(() => { if (supabase) charger(0); }, [charger, utilisateur]);

  async function aimer(v) {
    if (!utilisateur) { window.location.href = '/connexion?retour=/videos'; return; }
    const avant = v.jaime;
    setListe((l) => l.map((x) => (x.id === v.id ? { ...x, jaime: !avant, nb_jaimes: x.nb_jaimes + (avant ? -1 : 1) } : x)));
    try { await reagir(v.id, 'jaime'); } catch { setListe((l) => l.map((x) => (x.id === v.id ? { ...x, jaime: avant, nb_jaimes: v.nb_jaimes } : x))); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const bouton = { border: 0, background: 'rgba(0,0,0,.45)', color: '#fff', borderRadius: 999, width: 46, height: 46, display: 'grid', placeItems: 'center', cursor: 'pointer', textDecoration: 'none', fontSize: 12 };
  return (
    <div style={{ background: '#000', color: '#fff' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 12px', background: '#0B0F1A', fontSize: 13 }}>
        <label htmlFor="lecture-auto">{t('Lecture automatique')}</label>
        <select id="lecture-auto" className="champ" value={reglage} onChange={(e) => changer(e.target.value)} style={{ minHeight: 34, padding: '0 8px', width: 'auto' }}>
          <option value="wifi">{t('Wi-Fi seulement')}</option>
          <option value="toujours">{t('Toujours')}</option>
          <option value="jamais">{t('Jamais (au toucher)')}</option>
        </select>
        {reglage === 'wifi' && typeof navigator !== 'undefined' && !connexionWifi() ? <span style={{ opacity: .7 }}>{t('Wi-Fi non détecté : lecture au toucher')}</span> : null}
      </div>
      <div style={{ height: 'calc(100dvh - 58px - 50px - var(--hauteur-onglets) - env(safe-area-inset-bottom))', minHeight: 420, overflowY: 'scroll', scrollSnapType: 'y mandatory' }}>
        {liste === null ? <p style={{ padding: 20, opacity: .7 }}>{t('Chargement…')}</p> : null}
        {liste && liste.length === 0 ? <p style={{ padding: 20, opacity: .7 }}>{t('Aucune vidéo pour le moment.')}</p> : null}
        {(liste || []).map((v) => (
          <section key={v.id} style={{ height: '100%', scrollSnapAlign: 'start', scrollSnapStop: 'always', position: 'relative' }}>
            <VideoAuto src={v.video_url} poster={v.video_poster} plein style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000', display: 'block' }} />
            <div style={{ position: 'absolute', left: 12, right: 76, bottom: 14, textShadow: '0 1px 4px rgba(0,0,0,.8)', pointerEvents: 'none' }}>
              <strong>{v.lieu_nom || v.auteur_nom}</strong>
              {v.texte && v.texte !== '↻' ? <p style={{ margin: '4px 0 0', fontSize: 14, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{v.texte}</p> : null}
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 70, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
              <button type="button" aria-label={t('J’aime')} onClick={() => aimer(v)} style={{ ...bouton, background: v.jaime ? '#E5484D' : bouton.background }}>♥</button>
              <span style={{ fontSize: 12, marginTop: -8 }}>{v.nb_jaimes}</span>
              <Link href={`/publication?id=${v.id}`} aria-label={t('Commentaires')} style={bouton}><Icone nom="message" taille={22} /></Link>
              <span style={{ fontSize: 12, marginTop: -8 }}>{v.nb_commentaires}</span>
            </div>
          </section>
        ))}
        {encore ? <button type="button" className="bouton secondaire" disabled={chargeEnCours} style={{ margin: 16 }} onClick={() => charger((liste || []).length)}>{t('Plus de vidéos')}</button> : null}
      </div>
    </div>
  );
}
