'use client';

import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const STYLE = {
  version: 8,
  sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© contributeurs OpenStreetMap' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

// Carte pour poser le lieu : toucher la carte ou faire glisser le repère.
export default function ChoixPosition({ position, onChange, centre }) {
  const boite = useRef(null);
  const carte = useRef(null);
  const repere = useRef(null);
  const rappel = useRef(onChange);
  rappel.current = onChange;

  useEffect(() => {
    const m = new maplibregl.Map({ container: boite.current, style: STYLE, center: [centre.lng, centre.lat], zoom: 13 });
    carte.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('click', (e) => rappel.current({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    return () => { m.remove(); carte.current = null; repere.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = carte.current;
    if (!m || !position) return;
    if (!repere.current) {
      repere.current = new maplibregl.Marker({ draggable: true, color: '#16348C' }).setLngLat([position.lng, position.lat]).addTo(m);
      repere.current.on('dragend', () => { const p = repere.current.getLngLat(); rappel.current({ lat: p.lat, lng: p.lng }); });
    } else repere.current.setLngLat([position.lng, position.lat]);
    m.easeTo({ center: [position.lng, position.lat], zoom: Math.max(m.getZoom(), 16), duration: 400 });
  }, [position]);

  return <div ref={boite} className="carte" style={{ height: 320, borderRadius: 14 }} />;
}
