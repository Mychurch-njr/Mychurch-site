// Trajet et durée jusqu'à une église : voiture, moto, à pied.
// Itinéraires : serveurs OSRM libres d'OpenStreetMap (gratuits, usage raisonnable). Les durées ne tiennent pas compte
// des embouteillages ; la moto est une estimation (même route que la voiture, durée × 0,75).
const BASES = {
  voiture: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
  pied: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
};
const FACTEUR_MOTO = 0.75;
const memo = new Map();

function distanceKm(a, b) {
  const R = 6371; const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function itineraire(profil, de, vers) {
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(`${BASES[profil]}${de.lng},${de.lat};${vers.lng},${vers.lat}?overview=full&geometries=geojson`, { signal: ctrl.signal });
    if (!r.ok) throw new Error('routage');
    const j = await r.json();
    const x = j.routes && j.routes[0];
    if (!x) throw new Error('aucune route');
    return { min: Math.max(1, Math.round(x.duration / 60)), km: x.distance / 1000, coords: x.geometry.coordinates };
  } finally { clearTimeout(tm); }
}

// Estimation à vol d'oiseau si le service de routage est indisponible
function estimation(de, vers) {
  const km = distanceKm(de, vers) * 1.35;
  const ligne = [[de.lng, de.lat], [vers.lng, vers.lat]];
  const min = (v) => Math.max(1, Math.round((km / v) * 60));
  return {
    voiture: { min: min(20), km, coords: ligne }, moto: { min: min(28), km, coords: ligne }, pied: { min: min(5), km, coords: ligne }, estime: true,
  };
}

export async function obtenirTrajet(de, vers) {
  const cle = [de.lat, de.lng, vers.lat, vers.lng].map((n) => n.toFixed(4)).join(',');
  if (memo.has(cle)) return memo.get(cle);
  const [v, p] = await Promise.allSettled([itineraire('voiture', de, vers), itineraire('pied', de, vers)]);
  let res;
  if (v.status === 'fulfilled' || p.status === 'fulfilled') {
    const est = estimation(de, vers);
    const voiture = v.status === 'fulfilled' ? v.value : est.voiture;
    const pied = p.status === 'fulfilled' ? p.value : est.pied;
    res = { voiture, moto: { min: Math.max(1, Math.round(voiture.min * FACTEUR_MOTO)), km: voiture.km, coords: voiture.coords }, pied, estime: v.status !== 'fulfilled' || p.status !== 'fulfilled' };
  } else res = estimation(de, vers);
  memo.set(cle, res);
  return res;
}

export function formatDuree(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60); const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}
