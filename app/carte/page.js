'use client';

import { IcWA } from '@/components/Icones';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { KINSHASA, RELIGIONS, formatKm } from '@/lib/outils';
import { Note, NonConfigure, PointReligion } from '@/components/Elements';
import FeuilleItineraire from '@/components/FeuilleItineraire';
import Icone from '@/components/Icones';
import { lireCache, ecrireCache } from '@/lib/cache';
import { obtenirTrajet, formatDuree } from '@/lib/trajet';

const Carte = dynamic(() => import('@/components/Carte'), { ssr: false, loading: () => <div className="carte" style={{ height: '100%' }} /> });

const MODES = [
  { id: 'voiture', icone: <IcWA n="voiture" t={22} />, nom: 'Voiture' },
  { id: 'moto', icone: <IcWA n="moto" t={22} />, nom: 'Moto' },
  { id: 'pied', icone: <IcWA n="marche" t={22} />, nom: 'À pied' },
];

export default function PageCarte() {
  const { t } = useLangue();
  const [centre, setCentre] = useState(KINSHASA);
  const [moi, setMoi] = useState(null);                 // position réelle du téléphone
  const [lieux, setLieux] = useState([]);
  const [choisi, setChoisi] = useState(null);
  const [feuille, setFeuille] = useState(false);
  const [erreur, setErreur] = useState('');
  const [recherche, setRecherche] = useState('');
  const [resultats, setResultats] = useState([]);
  const [trajet, setTrajet] = useState(null);           // { voiture, moto, pied, estime }
  const [mode, setMode] = useState('voiture');
  const [calcul, setCalcul] = useState(false);
  const [veutTrajet, setVeutTrajet] = useState(false);
  const moiRef = useRef(null);
  const suivi = useRef(null);

  // Position du téléphone : demandée à l'ouverture, puis suivie en continu
  const demanderPosition = useCallback((recentrer) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setErreur(t('Localisation indisponible sur cet appareil.')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        moiRef.current = pos; setMoi(pos); setErreur('');
        if (recentrer) setCentre({ ...pos, nom: 'votre position' });
      },
      () => setErreur(t('Position refusée ou indisponible : autorisez la localisation de Safari pour MYCHURCH Kongo.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
    );
  }, [t]);
  useEffect(() => {
    demanderPosition(true);
    if (navigator.geolocation) {
      suivi.current = navigator.geolocation.watchPosition(
        (p) => { const pos = { lat: p.coords.latitude, lng: p.coords.longitude }; moiRef.current = pos; setMoi(pos); },
        () => {}, { enableHighAccuracy: true, maximumAge: 10000 }
      );
    }
    return () => { if (suivi.current != null && navigator.geolocation) navigator.geolocation.clearWatch(suivi.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lieux autour du centre
  useEffect(() => {
    if (!supabase) return;
    const cle = `carte:${centre.lat.toFixed(2)},${centre.lng.toFixed(2)}`;
    const vu = lireCache(cle);
    if (vu) { setLieux(vu); setChoisi((c) => c || vu[0] || null); }
    supabase.rpc('rechercher_lieux', { p_lat: centre.lat, p_lng: centre.lng, p_limite: 200 })
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return; }
        ecrireCache(cle, data || []);
        setLieux(data || []);
        setChoisi((c) => (c && (data || []).find((l) => l.id === c.id)) || c || (data && data[0]) || null);
      });
  }, [centre]);

  // Arrivée depuis une fiche : /carte?lieu=ID&trajet=1
  useEffect(() => {
    if (!supabase) return;
    const q = new URLSearchParams(window.location.search); const id = q.get('lieu');
    if (!id) return;
    supabase.from('lieux_publics').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (!data || data.lat == null) return;
      const l = { ...data, distance_km: null };
      setLieux((x) => (x.find((y) => y.id === l.id) ? x : [...x, l])); setChoisi(l);
      if (q.get('trajet')) setVeutTrajet(true);
    });
  }, []);

  // Recherche d'une église par nom
  useEffect(() => {
    const q = recherche.trim();
    if (!supabase || q.length < 2) { setResultats([]); return undefined; }
    const tm = setTimeout(() => {
      const p = moiRef.current || centre;
      supabase.rpc('rechercher_lieux', { p_lat: p.lat, p_lng: p.lng, p_texte: q, p_limite: 6 }).then(({ data }) => setResultats(data || []));
    }, 300);
    return () => clearTimeout(tm);
  }, [recherche, centre]);

  function choisir(l) {
    setLieux((x) => (x.find((y) => y.id === l.id) ? x : [...x, l]));
    setChoisi(l); setTrajet(null); setResultats([]); setRecherche('');
    if (l.lat != null) setVeutTrajet(true);   // chercher son église trace aussitôt la route
  }

  const calculer = useCallback(async () => {
    if (!choisi || choisi.lat == null) return;
    const de = moiRef.current;
    if (!de) { demanderPosition(false); setErreur(t('Position inconnue : autorisez la localisation puis réessayez.')); return; }
    setCalcul(true); setErreur('');
    try { setTrajet(await obtenirTrajet(de, { lat: choisi.lat, lng: choisi.lng })); }
    catch { setErreur(t('Impossible de calculer le trajet pour le moment.')); }
    setCalcul(false);
  }, [choisi, demanderPosition, t]);

  // Calcul automatique dès que l'église et la position sont connues
  useEffect(() => { if (veutTrajet && choisi && moi) { setVeutTrajet(false); calculer(); } }, [veutTrajet, choisi, moi, calculer]);
  useEffect(() => { if (veutTrajet && choisi && !moi) demanderPosition(false); }, [veutTrajet, choisi, moi, demanderPosition]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const r = choisi ? RELIGIONS[choisi.religion_id] || RELIGIONS.chr : null;
  const trace = trajet ? (mode === 'pied' ? trajet.pied.coords : trajet.voiture.coords) : null;
  const actuel = trajet ? trajet[mode] : null;

  return (
    <div className="plein-ecran">
      <Carte lieux={lieux} centre={centre} focusId={choisi ? choisi.id : null} onSelect={(l) => { setChoisi(l); setTrajet(null); }} hauteur="100%" afficherCentre={false} moi={moi} trace={trace} />

      <div style={{ position: 'absolute', top: 12, left: 12, right: 66, zIndex: 7 }}>
        <input type="search" aria-label={t('Rechercher une église')} placeholder={t('Rechercher votre église…')} value={recherche} onChange={(e) => setRecherche(e.target.value)}
          style={{ width: '100%', minHeight: 44, borderRadius: 22, border: 0, padding: '0 16px', fontSize: 16, background: 'var(--surface)', color: 'var(--texte)', boxShadow: 'var(--ombre)' }} />
        {resultats.length ? (
          <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 6, background: 'var(--surface)', borderRadius: 16, boxShadow: '0 8px 24px rgba(0,0,0,.25)', maxHeight: '40vh', overflowY: 'auto' }}>
            {resultats.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => choisir(l)} style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, padding: '10px 10px', font: 'inherit', color: 'inherit', cursor: 'pointer', borderRadius: 10, display: 'flex', flexDirection: 'column' }}>
                  <strong>{l.nom}</strong>
                  <span className="discret" style={{ fontSize: 13 }}>{[l.commune, l.ville].filter(Boolean).join(', ')}{l.distance_km != null ? ` · ${formatKm(l.distance_km)}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <button type="button" className="bouton-flottant" onClick={() => { if (moiRef.current) setCentre({ ...moiRef.current, nom: 'votre position' }); else demanderPosition(true); }} aria-label={t('Ma position')}><Icone nom="cible" /></button>
      {erreur ? <div className="encadre" style={{ position: 'absolute', top: 66, left: 12, right: 12, zIndex: 6 }}>{erreur}</div> : null}

      {choisi ? (
        <div className="carte-flottante">
          <div className="ligne" style={{ flexWrap: 'nowrap', gap: 12 }}>
            <span className="vignette" style={{ background: r.couleur, width: 56, height: 56 }}>{choisi.nom.slice(0, 2).toUpperCase()}</span>
            <span className="element-info">
              <strong>{choisi.nom}</strong>
              <span className="discret"><PointReligion religion={choisi.religion_id} /> {choisi.confession || r.nom}{choisi.distance_km != null ? ` · ${formatKm(choisi.distance_km)}` : ''}</span>
            </span>
            <Note note={choisi.note_moyenne} />
          </div>

          {trajet ? (
            <>
              <div style={{ display: 'flex', gap: 8 }}>
                {MODES.map((m) => (
                  <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                    style={{ flex: 1, border: mode === m.id ? '2px solid var(--marque-2)' : '1px solid var(--trait)', background: mode === m.id ? 'var(--doux)' : 'var(--surface)', color: 'inherit', borderRadius: 14, padding: '8px 4px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, font: 'inherit' }}>
                    <span style={{ fontSize: 20 }} aria-hidden="true">{m.icone}</span>
                    <strong style={{ fontSize: 15 }}>{formatDuree(trajet[m.id].min)}</strong>
                    <span style={{ fontSize: 11 }} className="discret">{t(m.nom)}</span>
                  </button>
                ))}
              </div>
              <span className="discret" style={{ fontSize: 12 }}>
                {actuel ? `${actuel.km.toFixed(1).replace('.', ',')} km · ` : ''}
                {trajet.estime ? t('Estimation à vol d’oiseau (itinéraire indisponible). ') : ''}
                {t('Durées hors embouteillages ; moto estimée.')}
              </span>
            </>
          ) : null}

          <div className="ligne" style={{ flexWrap: 'nowrap' }}>
            <Link className="bouton secondaire" style={{ flex: 1 }} href={`/lieu?id=${choisi.id}`}>{t('Voir détails')}</Link>
            {trajet ? (
              <>
                <button type="button" className="bouton" style={{ flex: 1 }} onClick={() => setFeuille(true)}>{t('Naviguer')}</button>
                <button type="button" className="bouton secondaire" onClick={() => setTrajet(null)} aria-label={t('Fermer le trajet')}>×</button>
              </>
            ) : (
              <button type="button" className="bouton" style={{ flex: 1 }} onClick={calculer} disabled={calcul || choisi.lat == null}>{calcul ? '…' : t('Voir le trajet')}</button>
            )}
          </div>
        </div>
      ) : null}
      {feuille ? <FeuilleItineraire lieu={choisi} fermer={() => setFeuille(false)} /> : null}
    </div>
  );
}
