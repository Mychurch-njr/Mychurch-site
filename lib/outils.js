export const RELIGIONS = {
  chr: { nom: 'Christianisme', couleur: '#2F5BD6' },
  isl: { nom: 'Islam', couleur: '#1E8A52' },
  jud: { nom: 'Judaïsme', couleur: '#7A4CC2' },
  hin: { nom: 'Hindouisme', couleur: '#C9631A' },
  bou: { nom: 'Bouddhisme', couleur: '#9C7A20' },
  aut: { nom: 'Autres spiritualités', couleur: '#6B7488' },
};

// Centre par défaut : Kinshasa (utilisé tant que l'utilisateur n'a pas partagé sa position)
export const KINSHASA = { lat: -4.3317, lng: 15.3139, nom: 'Kinshasa' };

export const RAYONS = [1, 3, 5, 10, 20, 50, 0]; // 0 = sans limite

export function distanceKm(a, b) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatKm(d) {
  if (d == null || Number.isNaN(d)) return '';
  return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`;
}

export function initiales(nom) {
  return String(nom || '')
    .replace(/^(Église|Paroisse|Temple|Mosquée|Synagogue|Centre de|Cathédrale)\s+/i, '')
    .split(/\s+/)
    .filter((m) => m.length > 2)
    .slice(0, 2)
    .map((m) => m[0])
    .join('')
    .toUpperCase();
}

export function adresse(l) {
  return [l.avenue, l.quartier, l.commune, l.ville].filter(Boolean).join(', ');
}

export function jourMois(d) {
  const x = new Date(d);
  return { jour: x.getDate(), mois: x.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '') };
}

export function quand(d) {
  return new Date(d)
    .toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    .replace(':', 'h');
}

export function note1(n) {
  return n == null ? '' : Number(n).toFixed(1).replace('.', ',');
}
