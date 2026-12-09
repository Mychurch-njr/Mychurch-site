'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { LigneEvenement, NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';

const JOURS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
const cle = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export default function Evenements() {
  const [mois, setMois] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [evts, setEvts] = useState(null);
  const [jour, setJour] = useState(null);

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
  const titreMois = mois.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const liste = jour ? parJour[cle(new Date(mois.getFullYear(), mois.getMonth(), jour))] || [] : evts || [];

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Événements</h1>
      <div className="panneau">
        <div className="ligne entre">
          <button type="button" className="rond" style={{ background: 'var(--doux)' }} aria-label="Mois précédent" onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() - 1, 1))}><Icone nom="retour" /></button>
          <strong style={{ textTransform: 'capitalize', fontSize: 17 }}>{titreMois}</strong>
          <button type="button" className="rond" style={{ background: 'var(--doux)' }} aria-label="Mois suivant" onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() + 1, 1))}><Icone nom="chevron" /></button>
        </div>
        <div className="calendrier">
          {JOURS.map((j) => <span key={j} className="jour-nom">{j}</span>)}
          {cases.map((n, i) => n === null ? <span key={`v${i}`} /> : (
            <button key={n} type="button" className={`jour${parJour[cle(new Date(mois.getFullYear(), mois.getMonth(), n))] ? ' avec' : ''}`} aria-pressed={jour === n} onClick={() => setJour(jour === n ? null : n)}>{n}</button>
          ))}
        </div>
      </div>
      <div className="tete-section" style={{ marginBottom: 0 }}>
        <h2>{jour ? `Le ${jour} ${mois.toLocaleDateString('fr-FR', { month: 'long' })}` : 'Ce mois-ci'}</h2>
        {jour ? <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setJour(null)}>Tout le mois</button> : null}
      </div>
      {evts === null ? <p className="discret">Chargement…</p> : liste.length ? (
        <div className="liste">{liste.map((e) => <LigneEvenement key={e.id} evenement={e} />)}</div>
      ) : <div className="vide">Aucun événement {jour ? 'ce jour-là' : 'ce mois-ci'}.</div>}
    </div>
  );
}
