export const CATEGORIES_MISSION = {
  evangelisation: 'Mission évangélique',
  humanitaire: 'Action humanitaire',
  visites: 'Visite aux malades',
  orphelins: 'Aide aux orphelins',
  enseignement: 'Enseignement',
  communautaire: 'Assistance communautaire',
  internationale: 'Mission internationale',
  autre: 'Autre',
};
export const STATUTS_CANDIDATURE = { en_attente: 'En attente', acceptee: 'Acceptée', refusee: 'Refusée', terminee: 'Terminée' };
export const dateCourte = (d, locale = 'fr-FR') => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
