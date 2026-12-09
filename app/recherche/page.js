'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINSHASA, RAYONS, RELIGIONS, formatKm } from '@/lib/outils';
import { ElementLieu, NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';

const Carte = dynamic(() => import('@/components/Carte'), {
  ssr: false,
  loading: () => <div className="carte" style={{ height: 300 }} />,
});

export default function PageRecherche() {
  return (
    <Suspense fallback={<div className="conteneur section discret">Chargement…</div>}>
      <Recherche />
    </Suspense>
  );
}

function Recherche() {
  const params = useSearchParams();
  const [texte, setTexte] = useState(params.get('q') || '');
  const [religion, setReligion] = useState(params.get('religion') || '');
  const [confession, setConfession] = useState('');
  const [rayon, setRayon] = useState(params.get('q') ? 0 : 10);
  const [centre, setCentre] = useState(KINSHASA);
  const [geo, setGeo] = useState('');
  const [lieux, setLieux] = useState(null);
  const [plusProche, setPlusProche] = useState(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const t = setTimeout(async () => {
      const q = texte.trim();
      const { data, error } = await supabase.rpc('rechercher_lieux', {
        p_lat: centre.lat, p_lng: centre.lng, p_rayon_km: rayon || null,
        p_texte: q || null, p_religion: religion || null, p_commune: null, p_limite: 80,
      });
      if (error) { setErreur(error.message); setLieux([]); return; }
      setErreur('');
      setLieux(data || []);
      setPlusProche(null);
      if ((!data || data.length === 0) && q) {
        const r = await supabase.rpc('rechercher_lieux', { p_lat: centre.lat, p_lng: centre.lng, p_texte: q, p_limite: 1 });
        if (r.data && r.data.length) setPlusProche(r.data[0]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [texte, religion, rayon, centre]);

  function autourDeMoi() {
    if (!navigator.geolocation) { setGeo('Votre navigateur ne permet pas la géolocalisation.'); return; }
    setGeo('Recherche de votre position…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setCentre({ lat: p.coords.latitude, lng: p.coords.longitude, nom: 'votre position' }); setGeo(''); },
      () => setGeo('Position refusée ou indisponible. La recherche reste centrée sur Kinshasa.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }
  useEffect(() => { if (params.get('moi')) autourDeMoi(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const confessions = useMemo(() => [...new Set((lieux || []).map((l) => l.confession).filter(Boolean))].sort(), [lieux]);
  const affiches = useMemo(() => (lieux || []).filter((l) => !confession || l.confession === confession), [lieux, confession]);

  function reinitialiser() { setTexte(''); setReligion(''); setConfession(''); setRayon(10); }

  return (
    <div className="conteneur section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>Recherche</h1>
      <form className="barre-recherche" style={{ border: '1px solid var(--trait)' }} role="search" onSubmit={(e) => e.preventDefault()}>
        <Icone nom="recherche" />
        <label htmlFor="texte" style={{ position: 'absolute', left: -9999 }}>Nom, communauté, ville</label>
        <input id="texte" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Nom, communauté, ville…" />
      </form>

      <div className="filtres">
        <strong style={{ marginRight: 4 }}>Filtres</strong>
        <select aria-label="Religion" value={religion} onChange={(e) => { setReligion(e.target.value); setConfession(''); }}>
          <option value="">Religion</option>
          {Object.entries(RELIGIONS).map(([id, r]) => <option key={id} value={id}>{r.nom}</option>)}
        </select>
        <select aria-label="Confession" value={confession} onChange={(e) => setConfession(e.target.value)}>
          <option value="">Confession</option>
          {confessions.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Distance" value={rayon} onChange={(e) => setRayon(Number(e.target.value))}>
          {RAYONS.map((r) => <option key={r} value={r}>{r ? `Distance : ${r} km` : 'Distance : sans limite'}</option>)}
        </select>
        <button type="button" className="puce" onClick={autourDeMoi}>Autour de moi</button>
        <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer', marginLeft: 'auto' }} onClick={reinitialiser}>Réinitialiser</button>
      </div>
      {geo ? <p className="discret" style={{ margin: 0 }}>{geo}</p> : null}

      {!supabase ? <NonConfigure /> : (
        <div className="recherche-grille" aria-live="polite">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, order: 2 }} id="resultats">
            <div className="ligne entre">
              <strong>{lieux === null ? 'Recherche…' : `${affiches.length} résultat${affiches.length > 1 ? 's' : ''}`}</strong>
              <span className="discret">Trier par : Distance</span>
            </div>
            {erreur ? <div className="encadre">Erreur : {erreur}</div> : null}
            <div className="liste">
              {affiches.map((l) => <ElementLieu key={l.id} lieu={l} />)}
              {lieux && affiches.length === 0 && plusProche ? (
                <div className="encadre">
                  Aucun résultat avec ces filtres. Le lieu correspondant le plus proche est{' '}
                  <Link href={`/lieu/${plusProche.id}`}>{plusProche.nom}</Link>, à {formatKm(plusProche.distance_km)}.
                </div>
              ) : null}
              {lieux && affiches.length === 0 && !plusProche ? (
                <div className="vide">Aucun lieu ne correspond. Élargissez la distance ou retirez un filtre.<br /><br /><Link className="bouton petit" href="/proposer">Proposer un lieu manquant</Link></div>
              ) : null}
            </div>
          </div>
          <div className="carte-collante" style={{ order: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Carte lieux={affiches} centre={centre} hauteur={300} />
            <a className="bouton plein" href="#resultats" style={{ display: 'inline-flex' }}>Voir les résultats ({affiches.length})</a>
          </div>
        </div>
      )}
    </div>
  );
}
