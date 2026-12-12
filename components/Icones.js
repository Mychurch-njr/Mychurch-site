const D = {
  accueil: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  carte: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  calendrier: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  profil: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  cloche: 'M6 16v-5a6 6 0 1112 0v5l2 2H4zM10 21h4',
  recherche: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5',
  coeur: 'M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z',
  partage: 'M12 3v12M7 8l5-5 5 5M5 13v7h14v-7',
  tel: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z',
  itineraire: 'M3 11l18-8-8 18-2-8z',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  annonce: 'M3 11v3l12 5V6L3 11zM15 8a4 4 0 010 8M6 15v4',
  etoile: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  chevron: 'M9 6l6 6-6 6',
  retour: 'M15 6l-6 6 6 6',
  poubelle: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  verifie: 'M12 22a10 10 0 100-20 10 10 0 000 20zM8 12l3 3 5-6',
  plus: 'M12 5v14M5 12h14',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  livre: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 21V5M9 7h6',
  musique: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
  cible: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3',
  stats: 'M5 20V10M12 20V4M19 20v-7',
  message: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  groupe: 'M9 11a3 3 0 100-6 3 3 0 000 6zM17 11a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM3 20c0-3 3-5 6-5s6 2 6 5M16 15c3 0 6 1.5 6 5',
  media: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5a1 1 0 100-.01',
};

export default function Icone({ nom, taille = 22, rempli = false }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill={rempli ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={D[nom]} />
    </svg>
  );
}
