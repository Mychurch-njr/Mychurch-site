'use client';

import { useCallback, useEffect, useState } from 'react';

// Les clés sont les textes français : si une traduction manque, le français s'affiche.
export const LANGUES_DISPO = ['fr', 'en', 'ln'];

const EN = {
  'Musique': 'Music', 'Musique gospel': 'Gospel music', 'Musiques': 'Songs', 'Clips vidéo': 'Video clips', 'Titre ou artiste': 'Title or artist',
  'Rien à écouter pour le moment.': 'Nothing to listen to yet.', 'Calendrier': 'Calendar', 'Vidéos des églises': 'Church videos',
  'Aucune vidéo publiée pour le moment.': 'No video published yet.',
  'Accueil': 'Home', 'Carte': 'Map', 'Événements': 'Events', 'Bible': 'Bible', 'Profil': 'Profile',
  'Rechercher': 'Search', 'Proposer un lieu': 'Suggest a place', 'Se connecter': 'Sign in', 'Mon compte': 'My account',
  'Votre église, où que vous soyez.': 'Your church, wherever you are.',
  'Rechercher une église…': 'Search for a church…', 'À proximité de Kinshasa': 'Near Kinshasa', 'Autour de moi': 'Around me',
  'Actualités': 'News', 'Favoris': 'Favorites',
  'Lieux à proximité': 'Places nearby', 'Voir tout ›': 'See all ›', 'Événements à venir': 'Upcoming events',
  'Chargement…': 'Loading…', 'Verset du jour': 'Verse of the day', 'Lire le chapitre': 'Read the chapter',
  'Comment ça marche': 'How it works', 'Cherchez': 'Search', 'Vérifiez': 'Check', 'Rejoignez': 'Join',
  'Par nom, quartier, dénomination ou autour de vous, sur la carte.': 'By name, neighborhood, denomination, near you, or on the map.',
  'Le badge « Vérifié » confirme que les informations ont été contrôlées.': 'The “Verified” badge confirms the information has been checked.',
  'Horaires, itinéraire, événements : retrouvez votre communauté.': 'Service times, directions, events: find your community.',
  'Un lieu manque ?': 'A place is missing?', 'Proposez-le : il sera vérifié avant publication.': 'Suggest it: it will be checked before publication.',
  'Aucun lieu publié pour le moment.': 'No place published yet.', 'Proposez le premier': 'Suggest the first one',
  'Aucun événement publié pour le moment.': 'No event published yet.',
  'À propos': 'About', 'Confidentialité': 'Privacy', 'Conditions': 'Terms', 'Contact': 'Contact',
  'Carte © contributeurs OpenStreetMap': 'Map © OpenStreetMap contributors',
  'Commencer': 'Get started', 'Continuer': 'Continue', 'Bientôt': 'Soon', 'Choisissez votre langue': 'Choose your language',
  'Recherche': 'Search', 'Filtres': 'Filters', 'Réinitialiser': 'Reset', 'Confession / dénomination': 'Denomination',
  'Distance : sans limite': 'Distance: no limit', 'Trier par : Distance': 'Sort by: Distance',
  'Nom, communauté, ville…': 'Name, community, city…', 'résultat': 'result', 'résultats': 'results', 'Recherche…': 'Searching…',
  'Voir détails': 'View details', 'Itinéraire': 'Directions', 'Voir les résultats': 'See results',
  'Mon profil': 'My profile', 'Mes favoris': 'My favorites', 'Mes événements': 'My events', 'Mes avis': 'My reviews',
  'Notifications': 'Notifications', 'Langue': 'Language', 'Espace professionnel': 'Professional space',
  'Se déconnecter': 'Sign out', 'Proposer mon lieu': 'Suggest my place',
  'Vous gérez un lieu de culte ?': 'Do you manage a place of worship?', 'Proposez-le pour accéder à l’espace professionnel.': 'Suggest it to access the professional space.',
  'Aller à… ex. Jean 3:16': 'Go to… e.g. John 3:16', 'Livre': 'Book', 'Chapitre': 'Chapter',
  '← Précédent': '← Previous', 'Suivant →': 'Next →', 'Mes versets enregistrés': 'My saved verses',
  'Enregistrés sur cet appareil.': 'Saved on this device.', 'Réessayer': 'Try again',
  'Ancien Testament': 'Old Testament', 'Nouveau Testament': 'New Testament', 'Verset copié.': 'Verse copied.',
  'Le texte n’a pas pu être chargé.': 'The text could not be loaded.', 'Vérifiez votre connexion internet puis réessayez.': 'Check your internet connection and try again.',
  'Référence non reconnue. Exemples : Jean 3:16, Psaumes 23, 1 Corinthiens 13.': 'Reference not recognized. Examples: John 3:16, Psalms 23, 1 Corinthians 13.',
  'Textes dans le domaine public : Louis Segond 1910 et World English Bible. Source technique : API ouverte getBible.': 'Public domain texts: Louis Segond 1910 and World English Bible. Technical source: getBible open API.',
};

const LN = {
  'Musique': 'Nzembo', 'Musique gospel': 'Nzembo ya gospel', 'Musiques': 'Nzembo', 'Clips vidéo': 'Bisaleli ya video', 'Titre ou artiste': 'Nkombo to mobongisi',
  'Rien à écouter pour le moment.': 'Eloko ya koyoka ezali naino te.', 'Calendrier': 'Kalandrie', 'Vidéos des églises': 'Video ya mangomba',
  'Aucune vidéo publiée pour le moment.': 'Video moko ebimisami naino te.',
  'Accueil': 'Ebandeli', 'Carte': 'Mapa', 'Événements': 'Makambo', 'Bible': 'Biblia', 'Profil': 'Profil',
  'Rechercher': 'Luka', 'Proposer un lieu': 'Pesa esika', 'Se connecter': 'Kota', 'Mon compte': 'Konto na ngai',
  'Votre église, où que vous soyez.': 'Eklezya na yo, esika nyonso oyo ozali.',
  'Rechercher une église…': 'Luka eklezya…', 'À proximité de Kinshasa': 'Pene na Kinshasa', 'Autour de moi': 'Zingazinga na ngai',
  'Actualités': 'Sango', 'Favoris': 'Oyo nalingi',
  'Lieux à proximité': 'Bisika pene na yo', 'Voir tout ›': 'Tala nyonso ›', 'Événements à venir': 'Makambo ekoya',
  'Chargement…': 'Ezali koya…', 'Verset du jour': 'Vɛrsɛ ya lelo', 'Lire le chapitre': 'Tanga mokapo',
  'Comment ça marche': 'Ndenge ezali kosala', 'Cherchez': 'Luka', 'Vérifiez': 'Tala', 'Rejoignez': 'Kota',
  'Par nom, quartier, dénomination ou autour de vous, sur la carte.': 'Na nkombo, na quartier, na dénominasyon, pene na yo, to na mapa.',
  'Le badge « Vérifié » confirme que les informations ont été contrôlées.': 'Elembo « Ekótisami » emonisi ete bamoni ete sango ezali solo.',
  'Horaires, itinéraire, événements : retrouvez votre communauté.': 'Ngonga, nzela, makambo : zwa lisanga na yo.',
  'Un lieu manque ?': 'Esika moko ezali te?', 'Proposez-le : il sera vérifié avant publication.': 'Pesa yango : bakotala yango liboso ya kobimisa.',
  'Aucun lieu publié pour le moment.': 'Esika moko ebimisami naino te.', 'Proposez le premier': 'Pesa ya liboso',
  'Aucun événement publié pour le moment.': 'Likambo moko ebimisami naino te.',
  'À propos': 'Makambo ya biso', 'Confidentialité': 'Kobatela makambo na yo', 'Conditions': 'Mibeko', 'Contact': 'Kosolola na biso',
  'Carte © contributeurs OpenStreetMap': 'Mapa © bato ya OpenStreetMap',
  'Commencer': 'Kobanda', 'Continuer': 'Kokoba', 'Bientôt': 'Etikali moke', 'Choisissez votre langue': 'Pona monɔkɔ na yo',
  'Recherche': 'Boluki', 'Filtres': 'Filtre', 'Réinitialiser': 'Banda lisusu', 'Confession / dénomination': 'Dénominasyon',
  'Distance : sans limite': 'Mosika : ndelo ezali te', 'Trier par : Distance': 'Kobongisa na : Mosika',
  'Nom, communauté, ville…': 'Nkombo, lisanga, engumba…', 'résultat': 'mbuma', 'résultats': 'mbuma', 'Recherche…': 'Ezali koluka…',
  'Voir détails': 'Tala makambo', 'Itinéraire': 'Nzela', 'Voir les résultats': 'Tala mbuma',
  'Mon profil': 'Profil na ngai', 'Mes favoris': 'Oyo nalingi', 'Mes événements': 'Makambo na ngai', 'Mes avis': 'Makanisi na ngai',
  'Notifications': 'Bilobeli', 'Langue': 'Monɔkɔ', 'Espace professionnel': 'Esika ya mosala',
  'Se déconnecter': 'Kobima', 'Proposer mon lieu': 'Pesa esika na ngai',
  'Vous gérez un lieu de culte ?': 'Ozali kokamba esika ya losambo?', 'Proposez-le pour accéder à l’espace professionnel.': 'Pesa yango mpo ya kokota na esika ya mosala.',
  'Aller à… ex. Jean 3:16': 'Kende na… ndakisa Yoane 3:16', 'Livre': 'Buku', 'Chapitre': 'Mokapo',
  '← Précédent': '← Ya liboso', 'Suivant →': 'Oyo elandi →', 'Mes versets enregistrés': 'Vɛrsɛ nabombi',
  'Enregistrés sur cet appareil.': 'Babombami na telefɔne oyo.', 'Réessayer': 'Meka lisusu',
  'Ancien Testament': 'Boyokani ya Kala', 'Nouveau Testament': 'Boyokani ya Sika', 'Verset copié.': 'Vɛrsɛ ekopami.',
  'Le texte n’a pas pu être chargé.': 'Mokanda ekoki kobima te.', 'Vérifiez votre connexion internet puis réessayez.': 'Tala internɛti na yo, sima meka lisusu.',
  'Référence non reconnue. Exemples : Jean 3:16, Psaumes 23, 1 Corinthiens 13.': 'Nkombo ya vɛrsɛ eyebani te. Ndakisa : Yoane 3:16, Nzembo 23.',
  'Textes dans le domaine public : Louis Segond 1910 et World English Bible. Source technique : API ouverte getBible.': 'Mikanda ya bato nyonso : Louis Segond 1910 mpe World English Bible. Esika ya mikanda : API getBible.',
};

const DICT = { en: EN, ln: LN };

export function langueActuelle() {
  try { const l = localStorage.getItem('mc_langue'); return LANGUES_DISPO.includes(l) ? l : 'fr'; } catch { return 'fr'; }
}

export function definirLangue(l) {
  try { localStorage.setItem('mc_langue', l); } catch {}
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('mc-langue'));
}

export function useLangue() {
  const [langue, setLangue] = useState('fr');
  useEffect(() => {
    const maj = () => { const l = langueActuelle(); setLangue(l); document.documentElement.lang = l; };
    maj();
    window.addEventListener('mc-langue', maj);
    return () => window.removeEventListener('mc-langue', maj);
  }, []);
  const t = useCallback((cle) => (DICT[langue] && DICT[langue][cle]) || cle, [langue]);
  return { langue, t };
}
