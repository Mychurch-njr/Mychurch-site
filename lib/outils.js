// MYCHURCH Kongo référence uniquement des lieux chrétiens.
export const RELIGIONS = {
  chr: { nom: 'Christianisme', couleur: '#2F5BD6' },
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
    .replace(/^(Église|Paroisse|Temple|Centre de|Cathédrale)\s+/i, '')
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

export function jourMois(d, locale = 'fr-FR') {
  const x = new Date(d);
  return { jour: x.getDate(), mois: x.toLocaleDateString(locale, { month: 'short' }).replace('.', '') };
}

export function quand(d, locale = 'fr-FR') {
  const txt = new Date(d).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return locale === 'fr-FR' ? txt.replace(':', 'h') : txt;
}

export function note1(n) {
  return n == null ? '' : Number(n).toFixed(1).replace('.', ',');
}

export function religionDe() { return RELIGIONS.chr; }
