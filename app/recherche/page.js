'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { KINSHASA, RAYONS, formatKm } from '@/lib/outils';
import { ElementLieu, NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import RechercheTout from '@/components/RechercheTout';
import { lireCache, ecrireCache } from '@/lib/cache';

const Carte = dynamic(() => import('@/components/Carte'), {
  ssr: false,
  loading: () => <div className="carte" style={{ height: 300 }} />,
});

const ONGLETS = [['tout', 'Tout'], ['personnes', 'Personnes'], ['eglises', 'Églises'], ['publications', 'Publications'], ['photos', 'Photos'], ['medias', 'Médias']];

export default function PageRecherche() {
  return (
    <Suspense fallback={<div className="conteneur section discret">Chargement…</div>}>
      <Recherche />
    </Suspense>
  );
}

function Recherche() {
  const { t } = useLangue();
  const params = useSearchParams();
  const [texte, setTexte] = useState(params.get('q') || '');
  const [confession, setConfession] = useState('');
  const [rayon, setRayon] = useState(params.get('q') ? 0 : 10);
  const [centre, setCentre] = useState(KINSHASA);
  const [geo, setGeo] = useState('');
  const [lieux, setLieux] = useState(null);
  const [plusProche, setPlusProche] = useState(null);
  const [erreur, setErreur] = useState('');
  const [onglet, setOnglet] = useState('tout');

  useEffect(() => {
    if (!supabase) return;
    const q0 = texte.trim();
    const cleR = `rech:${q0}|${rayon}|${centre.lat.toFixed(3)},${centre.lng.toFixed(3)}`;
    const vuR = lireCache(cleR);
    if (vuR) setLieux(vuR);
    const t = setTimeout(async () => {
      const q = texte.trim();
      const { data, error } = await supabase.rpc('rechercher_lieux', {
        p_lat: centre.lat, p_lng: centre.lng, p_rayon_km: rayon || null,
        p_texte: q || null, p_commune: null, p_limite: 80,
      });
      if (error) { setErreur(error.message); setLieux([]); return; }
      setErreur('');
      ecrireCache(cleR, data || []);
      setLieux(data || []);
      setPlusProche(null);
      if ((!data || data.length === 0) && q) {
        const r = await supabase.rpc('rechercher_lieux', { p_lat: centre.lat, p_lng: centre.lng, p_texte: q, p_limite: 1 });
        if (r.data && r.data.length) setPlusProche(r.data[0]);
      }
    }, texte.trim() ? 250 : 0);
    return () => clearTimeout(t);
  }, [texte, rayon, centre]);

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

  function reinitialiser() { setTexte(''); setConfession(''); setRayon(10); }

  return (
    <div className="conteneur section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t('Recherche')}</h1>
      <form className="barre-recherche" style={{ border: '1px solid var(--trait)' }} role="search" onSubmit={(e) => e.preventDefault()}>
        <Icone nom="recherche" />
        <label htmlFor="texte" style={{ position: 'absolute', left: -9999 }}>Nom, communauté, ville</label>
        <input id="texte" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t('Nom, communauté, ville…')} />
      </form>

      <div className="puces" role="tablist" aria-label="Type de résultat" style={{ overflowX: 'auto', flexWrap: 'nowrap' }}>
        {ONGLETS.map(([k, nom]) => <button key={k} type="button" role="tab" className="puce" aria-selected={onglet === k} aria-pressed={onglet === k} onClick={() => setOnglet(k)} style={{ flex: 'none' }}>{t(nom)}</button>)}
      </div>
      {onglet !== 'tout' && onglet !== 'eglises' ? <RechercheTout texte={texte} onglet={onglet} onVoirPlus={setOnglet} /> : null}

      {onglet === 'tout' || onglet === 'eglises' ? <>
      {onglet === 'eglises' ? (
      <>
      <div className="filtres">
        <strong style={{ marginRight: 4 }}>{t('Filtres')}</strong>
        <select aria-label="Confession" value={confession} onChange={(e) => setConfession(e.target.value)}>
          <option value="">{t('Confession / dénomination')}</option>
          {confessions.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Distance" value={rayon} onChange={(e) => setRayon(Number(e.target.value))}>
          {RAYONS.map((r) => <option key={r} value={r}>{r ? `Distance : ${r} km` : t('Distance : sans limite')}</option>)}
        </select>
        <button type="button" className="puce" onClick={autourDeMoi}>{t('Autour de moi')}</button>
        <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer', marginLeft: 'auto' }} onClick={reinitialiser}>{t('Réinitialiser')}</button>
      </div>
      {geo ? <p className="discret" style={{ margin: 0 }}>{geo}</p> : null}
      </>
      ) : null}

      {onglet === 'tout' && supabase ? (
        <>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="ligne entre"><strong>{t('Églises')}</strong>{affiches.length > 5 ? <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setOnglet('eglises')}>{t('Voir tout ›')}</button> : null}</div>
            <div className="liste">{affiches.slice(0, 5).map((l) => <ElementLieu key={l.id} lieu={l} />)}</div>
            {lieux && !affiches.length ? <p className="discret">{t('Aucun résultat.')}</p> : null}
          </section>
          {texte.trim().length >= 2 ? <RechercheTout texte={texte} onglet="tout" onVoirPlus={setOnglet} /> : null}
        </>
      ) : null}
      {onglet === 'eglises' ? (!supabase ? <NonConfigure /> : (
        <div className="recherche-grille" aria-live="polite">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, order: 2 }} id="resultats">
            <div className="ligne entre">
              <strong>{lieux === null ? t('Recherche…') : `${affiches.length} ${affiches.length > 1 ? t('résultats') : t('résultat')}`}</strong>
              <span className="discret">{t('Trier par : Distance')}</span>
            </div>
            {erreur ? <div className="encadre">Erreur : {erreur}</div> : null}
            <div className="liste">
              {affiches.map((l) => <ElementLieu key={l.id} lieu={l} />)}
              {lieux && affiches.length === 0 && plusProche ? (
                <div className="encadre">
                  Aucun résultat avec ces filtres. Le lieu correspondant le plus proche est{' '}
                  <Link href={`/lieu?id=${plusProche.id}`}>{plusProche.nom}</Link>, à {formatKm(plusProche.distance_km)}.
                </div>
              ) : null}
              {lieux && affiches.length === 0 && !plusProche ? (
                <div className="vide">Aucun lieu ne correspond. Élargissez la distance ou retirez un filtre.<br /><br /><Link className="bouton petit" href="/proposer">Proposer un lieu manquant</Link></div>
              ) : null}
            </div>
          </div>
          <div className="carte-collante" style={{ order: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Carte lieux={affiches} centre={centre} hauteur={300} />
            <a className="bouton plein" href="#resultats" style={{ display: 'inline-flex' }}>{t('Voir les résultats')} ({affiches.length})</a>
          </div>
        </div>
      )) : null}
      </> : null}
    </div>
  );
}
