'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { LigneEvenement, NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import LecteurMedia from '@/components/LecteurMedia';
import { useLangue } from '@/lib/i18n';

const JOURS_FR = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
const JOURS_EN = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const cle = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export default function Evenements() {
  const [mois, setMois] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [evts, setEvts] = useState(null);
  const [jour, setJour] = useState(null);
  const { t, locale, langue } = useLangue();
  const [vue, setVue] = useState('calendrier');
  const [videos, setVideos] = useState(null);

  useEffect(() => {
    if (!supabase || vue !== 'videos' || videos) return;
    supabase.from('evenements').select('id, titre, type, debut, video_url, lieu_id, lieux(nom, commune)').not('video_url', 'is', null).order('debut', { ascending: false }).limit(40)
      .then(({ data }) => setVideos(data || []));
  }, [vue, videos]);

  useEffect(() => {
    if (!supabase) return;
    const debut = new Date(mois.getFullYear(), mois.getMonth(), 1);
    const fin = new Date(mois.getFullYear(), mois.getMonth() + 1, 1);
    supabase.from('evenements').select('id, titre, type, debut, lieu_id, lieux(nom, commune)')
      .gte('debut', debut.toISOString()).lt('debut', fin.toISOString()).order('debut')
      .then(({ data }) => { setEvts(data || []); setJour(null); });
  }, [mois]);

  const parJour = useMemo(() => {
    const m = {};
    (evts || []).forEach((e) => { const k = cle(new Date(e.debut)); (m[k] = m[k] || []).push(e); });
    return m;
  }, [evts]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  const premier = (mois.getDay() + 6) % 7; // lundi = 0
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  const cases = [...Array(premier).fill(null), ...Array.from({ length: nbJours }, (_, i) => i + 1)];
  const titreMois = mois.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const liste = jour ? parJour[cle(new Date(mois.getFullYear(), mois.getMonth(), jour))] || [] : evts || [];

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Événements')}</h1>
      <div className="puces" role="group" aria-label="Vue">
        <button type="button" className="puce" aria-pressed={vue === 'calendrier'} onClick={() => setVue('calendrier')}>{t('Calendrier')}</button>
        <button type="button" className="puce" aria-pressed={vue === 'videos'} onClick={() => setVue('videos')}>{t('Vidéos des églises')}</button>
      </div>
      {vue === 'videos' ? (
        videos === null ? <p className="discret">{t('Chargement…')}</p> : videos.length === 0 ? (
          <div className="vide">{t('Aucune vidéo publiée pour le moment.')}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {videos.map((v) => (
              <article key={v.id} style={{ border: '1px solid var(--trait)', borderRadius: 18, padding: 12, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <strong>{v.titre}</strong>
                  <div className="discret">{v.lieux ? <Link href={`/lieu?id=${v.lieu_id}`}>{v.lieux.nom}</Link> : null}{v.lieux && v.lieux.commune ? ` · ${v.lieux.commune}` : ''}</div>
                </div>
                <LecteurMedia url={v.video_url} titre={v.titre} />
              </article>
            ))}
          </div>
        )
      ) : (
      <>
      <div className="panneau">
        <div className="ligne entre">
          <button type="button" className="rond" style={{ background: 'var(--doux)' }} aria-label={t('Mois précédent')} onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() - 1, 1))}><Icone nom="retour" /></button>
          <strong style={{ textTransform: 'capitalize', fontSize: 17 }}>{titreMois}</strong>
          <button type="button" className="rond" style={{ background: 'var(--doux)' }} aria-label={t('Mois suivant')} onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() + 1, 1))}><Icone nom="chevron" /></button>
        </div>
        <div className="calendrier">
          {(langue === 'en' ? JOURS_EN : JOURS_FR).map((j) => <span key={j} className="jour-nom">{j}</span>)}
          {cases.map((n, i) => n === null ? <span key={`v${i}`} /> : (
            <button key={n} type="button" className={`jour${parJour[cle(new Date(mois.getFullYear(), mois.getMonth(), n))] ? ' avec' : ''}`} aria-pressed={jour === n} onClick={() => setJour(jour === n ? null : n)}>{n}</button>
          ))}
        </div>
      </div>
      <div className="tete-section" style={{ marginBottom: 0 }}>
        <h2>{jour ? (langue === 'en' ? `${mois.toLocaleDateString(locale, { month: 'long' })} ${jour}` : `Le ${jour} ${mois.toLocaleDateString(locale, { month: 'long' })}`) : t('Ce mois-ci')}</h2>
        {jour ? <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setJour(null)}>{t('Tout le mois')}</button> : null}
      </div>
      {evts === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">{liste.map((e) => <LigneEvenement key={e.id} evenement={e} />)}</div>
      ) : <div className="vide">{jour ? t('Aucun événement ce jour-là.') : t('Aucun événement ce mois-ci.')}</div>}
      </>
      )}
    </div>
  );
}
