// Fonds colorés des publications texte (index = valeur stockée ; 0 = fond blanc, pas de fond)
export const FONDS_PUB = [
  { c: '#FFFFFF', texte: '#111111' },
  { c: '#1C74E4' }, { c: '#365899' }, { c: '#7A5658' }, { c: '#2B6389' }, { c: '#C200FF' }, { c: '#E4002B' },
  { c: 'linear-gradient(135deg,#16348C,#2F5BD6)' }, { c: 'linear-gradient(135deg,#C2410C,#F2A93B)' },
  { c: 'linear-gradient(135deg,#0E7C66,#34D399)' }, { c: 'linear-gradient(135deg,#6D28D9,#EC4899)' }, { c: 'linear-gradient(135deg,#111827,#4B5563)' },
];
export const MAX_TEXTE_FOND = 250;
export const tailleTexteFond = (n) => (n <= 40 ? 34 : n <= 90 ? 28 : n <= 160 ? 23 : 19);
