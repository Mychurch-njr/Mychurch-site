'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINSHASA, RELIGIONS, formatKm } from '@/lib/outils';
import { Note, NonConfigure, PointReligion } from '@/components/Elements';
import FeuilleItineraire from '@/components/FeuilleItineraire';
import Icone from '@/components/Icones';

const Carte = dynamic(() => import('@/components/Carte'), { ssr: false, loading: () => <div className="carte" style={{ height: '100%' }} /> });

export default function PageCarte() {
  const [centre, setCentre] = useState(KINSHASA);
  const [religion, setReligion] = useState('');
  const [lieux, setLieux] = useState([]);
  const [choisi, setChoisi] = useState(null);
  const [feuille, setFeuille] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('rechercher_lieux', { p_lat: centre.lat, p_lng: centre.lng, p_religion: religion || null, p_limite: 200 })
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return; }
        setLieux(data || []);
        setChoisi((c) => (c && (data || []).find((l) => l.id === c.id)) || (data && data[0]) || null);
      });
  }, [centre, religion]);

  function localiser() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setCentre({ lat: p.coords.latitude, lng: p.coords.longitude, nom: 'votre position' }),
      () => setErreur('Position refusée ou indisponible.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const r = choisi ? RELIGIONS[choisi.religion_id] || RELIGIONS.aut : null;

  return (
    <div className="plein-ecran">
      <Carte lieux={lieux} centre={centre} focusId={choisi ? choisi.id : null} onSelect={setChoisi} hauteur="100%" />
      <div className="carte-filtres puces" style={{ flexWrap: 'nowrap', overflowX: 'auto' }}>
        <button type="button" className="puce" aria-pressed={!religion} onClick={() => setReligion('')}>Tous</button>
        {Object.entries(RELIGIONS).filter(([id]) => id !== 'aut').map(([id, x]) => (
          <button key={id} type="button" className="puce" aria-pressed={religion === id} onClick={() => setReligion(id)}>{x.nom}</button>
        ))}
      </div>
      <button type="button" className="bouton-flottant" onClick={localiser} aria-label="Ma position"><Icone nom="cible" /></button>
      {erreur ? <div className="encadre" style={{ position: 'absolute', top: 60, left: 12, right: 12, zIndex: 6 }}>{erreur}</div> : null}
      {choisi ? (
        <div className="carte-flottante">
          <div className="ligne" style={{ flexWrap: 'nowrap', gap: 12 }}>
            <span className="vignette" style={{ background: r.couleur, width: 56, height: 56 }}>{choisi.nom.slice(0, 2).toUpperCase()}</span>
            <span className="element-info">
              <strong>{choisi.nom}</strong>
              <span className="discret"><PointReligion religion={choisi.religion_id} /> {choisi.confession || r.nom} · {formatKm(choisi.distance_km)}</span>
            </span>
            <Note note={choisi.note_moyenne} />
          </div>
          <div className="ligne" style={{ flexWrap: 'nowrap' }}>
            <Link className="bouton secondaire" style={{ flex: 1 }} href={`/lieu/${choisi.id}`}>Voir détails</Link>
            <button type="button" className="bouton" style={{ flex: 1 }} onClick={() => setFeuille(true)}>Itinéraire</button>
          </div>
        </div>
      ) : null}
      {feuille ? <FeuilleItineraire lieu={choisi} fermer={() => setFeuille(false)} /> : null}
    </div>
  );
}
