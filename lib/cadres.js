// Cadres chrétiens autour de la photo de profil (anneau coloré + petit symbole)
export const CADRES = [
  { id: 'croix', nom: 'Croix', fond: 'linear-gradient(135deg, #F2A93B, #FFF1C2, #F2A93B)', badge: '✝️' },
  { id: 'priere', nom: 'Prière', fond: 'linear-gradient(135deg, #2F5BD6, #8FB2FF)', badge: '🙏' },
  { id: 'bible', nom: 'Parole', fond: 'linear-gradient(135deg, #1F8F4E, #9BE3B5)', badge: '📖' },
  { id: 'louange', nom: 'Louange', fond: 'linear-gradient(135deg, #7A3FD1, #D3B3FF)', badge: '🎵' },
  { id: 'bapteme', nom: 'Baptême', fond: 'linear-gradient(135deg, #1CA7C9, #CDF3FF)', badge: '💧' },
  { id: 'noel', nom: 'Noël', fond: 'repeating-linear-gradient(45deg, #D92D20 0 8px, #1F8F4E 8px 16px)', badge: '🎄' },
  { id: 'paques', nom: 'Pâques', fond: 'linear-gradient(135deg, #F6E27A, #FFFFFF, #F6E27A)', badge: '🕊️' },
  { id: 'pentecote', nom: 'Pentecôte', fond: 'linear-gradient(135deg, #D92D20, #F2A93B)', badge: '🔥' },
];
export const cadreParId = (id) => CADRES.find((c) => c.id === id) || null;
