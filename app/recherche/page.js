'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINSHASA, RAYONS, RELIGIONS, formatKm } from '@/lib/outils';
import { ElementLieu, NonConfigure } from '@/components/Elements';

const Carte = dynamic(() => import('@/components/Carte'), {
  ssr: false,
  loading: () => <div className="carte" style={{ height: 440 }} />,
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
  const [commune, setCommune] = useState('');
  const [rayon, setRayon] = useState(params.get('q') ? 0 : 10);
  const [centre, setCentre] = useState(KINSHASA);
  const [geo, setGeo] = useState('');
  const [lieux, setLieux] = useState(null);
  const [plusProche, setPlusProche] = useState(null);
  const [erreur, setErreur] = useState('');

  // Recherche, relancée 300 ms après la dernière modification
  useEffect(() => {
    if (!supabase) return;
    const t = setTimeout(async () => {
      const q = texte.trim();
      const { data, error } = await supabase.rpc('rechercher_lieux', {
        p_lat: centre.lat,
        p_lng: centre.lng,
        p_rayon_km: rayon || null,
        p_texte: q || null,
        p_religion: religion || null,
        p_commune: commune.trim() || null,
        p_limite: 60,
      });
      if (error) { setErreur(error.message); setLieux([]); return; }
      setErreur('');
      setLieux(data || []);

      // Aucun résultat : on cherche la branche la plus proche sans limite de rayon ni de commune
      setPlusProche(null);
      if ((!data || data.length === 0) && q) {
        const r = await supabase.rpc('rechercher_lieux', { p_lat: centre.lat, p_lng: centre.lng, p_texte: q, p_limite: 1 });
        if (r.data && r.data.length) setPlusProche(r.data[0]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [texte, religion, commune, rayon, centre]);

  function autourDeMoi() {
    if (!navigator.geolocation) { setGeo('Votre navigateur ne permet pas la géolocalisation.'); return; }
    setGeo('Recherche de votre position…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setCentre({ lat: p.coords.latitude, lng: p.coords.longitude, nom: 'votre position' }); setGeo(''); },
      () => setGeo('Position refusée ou indisponible. La recherche reste centrée sur Kinshasa.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="conteneur recherche">
      <form className="panneau" role="search" onSubmit={(e) => e.preventDefault()}>
        <div className="champ">
          <label htmlFor="texte">Nom, communauté, adresse</label>
          <input id="texte" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Ex. CEPAC, Matonge, Kasa-Vubu" />
        </div>
        <div className="champ">
          <label htmlFor="commune">Commune</label>
          <input id="commune" value={commune} onChange={(e) => setCommune(e.target.value)} placeholder="Ex. Bandalungwa" />
        </div>
        <div className="champ">
          <label htmlFor="religion">Religion</label>
          <select id="religion" value={religion} onChange={(e) => setReligion(e.target.value)}>
            <option value="">Toutes</option>
            {Object.entries(RELIGIONS).map(([id, r]) => <option key={id} value={id}>{r.nom}</option>)}
          </select>
        </div>
        <div className="champ">
          <span>Rayon autour de {centre.nom}</span>
          <div className="puces">
            {RAYONS.map((r) => (
              <button key={r} type="button" className="puce" aria-pressed={rayon === r} onClick={() => setRayon(r)}>
                {r ? `${r} km` : 'Tout'}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="bouton secondaire" onClick={autourDeMoi}>Autour de moi</button>
        {geo ? <p className="discret" style={{ margin: 0 }}>{geo}</p> : null}
      </form>

      <section aria-live="polite">
        {!supabase ? <NonConfigure /> : (
          <>
            <h1 style={{ fontSize: 22, marginBottom: 4 }}>
              {lieux === null ? 'Recherche…' : `${lieux.length} lieu${lieux.length > 1 ? 'x' : ''} trouvé${lieux.length > 1 ? 's' : ''}`}
            </h1>
            <p className="discret" style={{ marginTop: 0 }}>
              {rayon ? `Dans un rayon de ${rayon} km autour de ${centre.nom}` : `Sans limite de distance, triés depuis ${centre.nom}`}
            </p>
            {erreur ? <div className="encadre">Erreur : {erreur}</div> : null}
            <div className="resultats">
              <div className="liste">
                {lieux && lieux.map((l) => <ElementLieu key={l.id} lieu={l} />)}
                {lieux && lieux.length === 0 && plusProche ? (
                  <div className="encadre">
                    Aucun résultat avec ces filtres. Le lieu correspondant le plus proche est{' '}
                    <Link href={`/lieu/${plusProche.id}`}>{plusProche.nom}</Link>, à {formatKm(plusProche.distance_km)}.
                  </div>
                ) : null}
                {lieux && lieux.length === 0 && !plusProche ? (
                  <div className="vide">
                    Aucun lieu ne correspond. Élargissez le rayon ou retirez un filtre.
                    <br /><br /><Link className="bouton petit" href="/proposer">Proposer un lieu manquant</Link>
                  </div>
                ) : null}
              </div>
              <div className="carte-collante">
                <Carte lieux={lieux || []} centre={centre} />
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
