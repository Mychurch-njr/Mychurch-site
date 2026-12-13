import { LIVRES } from '@/lib/bible';

const nt = LIVRES.filter((l) => l.testament === 'NT');
const toutes = (livres) => livres.flatMap((l) => Array.from({ length: l.chapitres }, (_, i) => ({ livre: l.nr, chapitre: i + 1 })));
const un = (nr) => toutes(LIVRES.filter((l) => l.nr === nr));

// Plans de lecture : une liste de chapitres répartie sur un nombre de jours
export const PLANS = {
  jean21: { nom: 'Évangile de Jean en 21 jours', jours: 21, chapitres: () => un(43) },
  proverbes31: { nom: 'Proverbes en 31 jours', jours: 31, chapitres: () => un(20) },
  psaumes30: { nom: 'Psaumes en 30 jours', jours: 30, chapitres: () => un(19) },
  nt90: { nom: 'Nouveau Testament en 90 jours', jours: 90, chapitres: () => toutes(nt) },
  bible365: { nom: 'La Bible en un an', jours: 365, chapitres: () => toutes(LIVRES) },
};

export function chapitresDuJour(plan, jour) {
  const p = PLANS[plan];
  const tous = p.chapitres();
  const debut = Math.floor(((jour - 1) * tous.length) / p.jours);
  const fin = Math.floor((jour * tous.length) / p.jours);
  return tous.slice(debut, fin);
}
