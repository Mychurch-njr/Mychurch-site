'use client';

import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { RELIGIONS } from '@/lib/outils';

// Fond de carte OpenStreetMap. Pour un trafic important, passer à un fournisseur
// de tuiles (MapTiler, Stadia…) : seule l'adresse dans `tiles` change.
const STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© contributeurs OpenStreetMap',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

export default function Carte({ lieux = [], centre, focusId = null, hauteur = 440, afficherCentre = true, onSelect = null, moi = null, trace = null }) {
  const boite = useRef(null);
  const carte = useRef(null);
  const marqueurs = useRef([]);
  const marqueurMoi = useRef(null);
  const traceRef = useRef(null);
  const pret = useRef(false);

  useEffect(() => {
    carte.current = new maplibregl.Map({
      container: boite.current,
      style: STYLE,
      center: [centre.lng, centre.lat],
      zoom: 12,
    });
    carte.current.on('load', () => { pret.current = true; });
    carte.current.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    return () => carte.current && carte.current.remove();
    // la carte n'est créée qu'une fois ; les mises à jour passent par l'effet suivant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = carte.current;
    if (!m) return;
    marqueurs.current.forEach((x) => x.remove());
    marqueurs.current = [];

    const limites = new maplibregl.LngLatBounds([centre.lng, centre.lat], [centre.lng, centre.lat]);

    if (afficherCentre) {
      const moi = document.createElement('div');
      moi.className = 'pin-moi';
      moi.title = 'Votre position';
      marqueurs.current.push(new maplibregl.Marker({ element: moi }).setLngLat([centre.lng, centre.lat]).addTo(m));
    }

    lieux.forEach((l) => {
      if (l.lat == null || l.lng == null) return;
      const el = document.createElement(onSelect ? 'button' : 'a');
      if (onSelect) { el.type = 'button'; el.addEventListener('click', () => onSelect(l)); }
      else el.href = `/lieu?id=${l.id}`;
      el.className = l.id === focusId ? 'pin pin-focus' : 'pin';
      el.style.background = (RELIGIONS[l.religion_id] || RELIGIONS.chr).couleur;
      el.title = l.nom;
      el.setAttribute('aria-label', l.nom);
      marqueurs.current.push(new maplibregl.Marker({ element: el }).setLngLat([l.lng, l.lat]).addTo(m));
      limites.extend([l.lng, l.lat]);
    });

    if (traceRef.current) return;
    if (lieux.length) m.fitBounds(limites, { padding: 60, maxZoom: 15, duration: 0 });
    else m.jumpTo({ center: [centre.lng, centre.lat], zoom: 12 });
  }, [lieux, centre.lat, centre.lng, focusId, afficherCentre]); // eslint-disable-line react-hooks/exhaustive-deps

  // Position réelle de l'utilisateur (point bleu), mise à jour sans recentrer la carte
  useEffect(() => {
    const m = carte.current;
    if (!m) return;
    if (!moi) { if (marqueurMoi.current) { marqueurMoi.current.remove(); marqueurMoi.current = null; } return; }
    if (!marqueurMoi.current) {
      const el = document.createElement('div'); el.className = 'pin-moi'; el.title = 'Votre position';
      marqueurMoi.current = new maplibregl.Marker({ element: el }).setLngLat([moi.lng, moi.lat]).addTo(m);
    } else marqueurMoi.current.setLngLat([moi.lng, moi.lat]);
  }, [moi]);

  // Tracé du trajet
  useEffect(() => {
    const m = carte.current;
    traceRef.current = trace;
    if (!m) return undefined;
    const appliquer = () => {
      const data = { type: 'Feature', geometry: { type: 'LineString', coordinates: trace && trace.length > 1 ? trace : [] } };
      if (!m.getSource('trajet')) {
        m.addSource('trajet', { type: 'geojson', data });
        m.addLayer({ id: 'trajet-bord', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
        m.addLayer({ id: 'trajet-ligne', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2F5BD6', 'line-width': 5 } });
      } else m.getSource('trajet').setData(data);
      if (trace && trace.length > 1) {
        const b = new maplibregl.LngLatBounds(trace[0], trace[0]);
        trace.forEach((c) => b.extend(c));
        m.fitBounds(b, { padding: { top: 70, bottom: 260, left: 40, right: 40 }, maxZoom: 17, duration: 600 });
      }
    };
    if (pret.current) { appliquer(); return undefined; }
    m.once('load', appliquer);
    return () => { m.off('load', appliquer); };
  }, [trace]);

  return <div ref={boite} className="carte" style={{ height: hauteur }} />;
}
