// Types d'événements (le texte français est enregistré tel quel en base)
export const TYPES_EVENEMENT = ['Culte', 'Prière', 'Conférence', 'Séminaire', 'Convention', 'Croisade', 'Concert gospel', 'Retraite', 'Jeunesse', 'Étude', 'Direct', 'Vidéo', 'Autre'];

const pad = (n) => String(n).padStart(2, '0');
const utc = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const echapper = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

// Fichier calendrier (.ics) avec un rappel une heure avant : s'ouvre dans le Calendrier de l'iPhone
export function telechargerIcs(ev, lieuTexte) {
  const debut = new Date(ev.debut);
  const fin = ev.fin ? new Date(ev.fin) : new Date(debut.getTime() + 2 * 3600 * 1000);
  const lignes = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MYCHURCH//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${ev.id}@mychurch`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(debut)}`, `DTEND:${utc(fin)}`,
    `SUMMARY:${echapper(ev.titre)}`,
    `LOCATION:${echapper(lieuTexte)}`,
    `DESCRIPTION:${echapper(ev.description || '')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${echapper(ev.titre)}`, 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const blob = new Blob([lignes.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'evenement.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function telechargerCsv(nom, lignes) {
  const cellule = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const texte = '\ufeff' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
