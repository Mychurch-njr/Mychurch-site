// Bible : Louis Segond 1910 (domaine public) et World English Bible (domaine public)
// Texte chargé depuis l'API ouverte getBible (https://api.getbible.net/v2/…), directement depuis l'appareil du lecteur.

export const VERSIONS = {
  ls1910: { code: 'ls1910', nom: 'Louis Segond 1910', court: 'LSG', langue: 'fr' },
  web: { code: 'web', nom: 'World English Bible', court: 'WEB', langue: 'en' },
};

// [numéro, nom français, nom anglais, nombre de chapitres, testament]
export const LIVRES = [
  [1, 'Genèse', 'Genesis', 50], [2, 'Exode', 'Exodus', 40], [3, 'Lévitique', 'Leviticus', 27],
  [4, 'Nombres', 'Numbers', 36], [5, 'Deutéronome', 'Deuteronomy', 34], [6, 'Josué', 'Joshua', 24],
  [7, 'Juges', 'Judges', 21], [8, 'Ruth', 'Ruth', 4], [9, '1 Samuel', '1 Samuel', 31],
  [10, '2 Samuel', '2 Samuel', 24], [11, '1 Rois', '1 Kings', 22], [12, '2 Rois', '2 Kings', 25],
  [13, '1 Chroniques', '1 Chronicles', 29], [14, '2 Chroniques', '2 Chronicles', 36], [15, 'Esdras', 'Ezra', 10],
  [16, 'Néhémie', 'Nehemiah', 13], [17, 'Esther', 'Esther', 10], [18, 'Job', 'Job', 42],
  [19, 'Psaumes', 'Psalms', 150], [20, 'Proverbes', 'Proverbs', 31], [21, 'Ecclésiaste', 'Ecclesiastes', 12],
  [22, 'Cantique des Cantiques', 'Song of Solomon', 8], [23, 'Ésaïe', 'Isaiah', 66], [24, 'Jérémie', 'Jeremiah', 52],
  [25, 'Lamentations', 'Lamentations', 5], [26, 'Ézéchiel', 'Ezekiel', 48], [27, 'Daniel', 'Daniel', 12],
  [28, 'Osée', 'Hosea', 14], [29, 'Joël', 'Joel', 3], [30, 'Amos', 'Amos', 9],
  [31, 'Abdias', 'Obadiah', 1], [32, 'Jonas', 'Jonah', 4], [33, 'Michée', 'Micah', 7],
  [34, 'Nahum', 'Nahum', 3], [35, 'Habacuc', 'Habakkuk', 3], [36, 'Sophonie', 'Zephaniah', 3],
  [37, 'Aggée', 'Haggai', 2], [38, 'Zacharie', 'Zechariah', 14], [39, 'Malachie', 'Malachi', 4],
  [40, 'Matthieu', 'Matthew', 28], [41, 'Marc', 'Mark', 16], [42, 'Luc', 'Luke', 24],
  [43, 'Jean', 'John', 21], [44, 'Actes', 'Acts', 28], [45, 'Romains', 'Romans', 16],
  [46, '1 Corinthiens', '1 Corinthians', 16], [47, '2 Corinthiens', '2 Corinthians', 13], [48, 'Galates', 'Galatians', 6],
  [49, 'Éphésiens', 'Ephesians', 6], [50, 'Philippiens', 'Philippians', 4], [51, 'Colossiens', 'Colossians', 4],
  [52, '1 Thessaloniciens', '1 Thessalonians', 5], [53, '2 Thessaloniciens', '2 Thessalonians', 3], [54, '1 Timothée', '1 Timothy', 6],
  [55, '2 Timothée', '2 Timothy', 4], [56, 'Tite', 'Titus', 3], [57, 'Philémon', 'Philemon', 1],
  [58, 'Hébreux', 'Hebrews', 13], [59, 'Jacques', 'James', 5], [60, '1 Pierre', '1 Peter', 5],
  [61, '2 Pierre', '2 Peter', 3], [62, '1 Jean', '1 John', 5], [63, '2 Jean', '2 John', 1],
  [64, '3 Jean', '3 John', 1], [65, 'Jude', 'Jude', 1], [66, 'Apocalypse', 'Revelation', 22],
].map(([nr, fr, en, chapitres]) => ({ nr, fr, en, chapitres, testament: nr <= 39 ? 'AT' : 'NT' }));

export function nomLivre(livre, langue) {
  return langue === 'en' ? livre.en : livre.fr;
}

const sansAccents = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const ALIAS = {
  gn: 1, ge: 1, ex: 2, lv: 3, lev: 3, nb: 4, nm: 4, num: 4, dt: 5, deut: 5, jos: 6, jg: 7, jug: 7, rt: 8,
  '1s': 9, '1sa': 9, '2s': 10, '2sa': 10, '1r': 11, '1ro': 11, '1ki': 11, '2r': 12, '2ro': 12, '2ki': 12,
  '1ch': 13, '1chr': 13, '2ch': 14, '2chr': 14, esd: 15, ne: 16, neh: 16, est: 17, jb: 18, ps: 19, psa: 19, pr: 20, prov: 20,
  ec: 21, eccl: 21, ct: 22, cant: 22, es: 23, esa: 23, isa: 23, jr: 24, jer: 24, la: 25, lam: 25, ez: 26, eze: 26, dn: 27, dan: 27,
  os: 28, jl: 29, am: 30, ab: 31, jon: 32, mi: 33, na: 34, ha: 35, hab: 35, so: 36, zep: 36, ag: 37, za: 38, zec: 38, ml: 39, mal: 39,
  mt: 40, mat: 40, mc: 41, mk: 41, lc: 42, lu: 42, jn: 43, jea: 43, ac: 44, act: 44, rm: 45, ro: 45, rom: 45,
  '1co': 46, '1cor': 46, '2co': 47, '2cor': 47, ga: 48, gal: 48, ep: 49, eph: 49, ph: 50, php: 50, phil: 50, col: 51, '1th': 52, '1thes': 52,
  '2th': 53, '2thes': 53, '1ti': 54, '1tim': 54, '2ti': 55, '2tim': 55, tt: 56, tit: 56, phm: 57, he: 58, heb: 58, jc: 59, jas: 59, ja: 59,
  '1p': 60, '1pe': 60, '1pi': 60, '2p': 61, '2pe': 61, '2pi': 61, '1jn': 62, '1jean': 62, '1jo': 62, '2jn': 63, '2jo': 63, '3jn': 64, '3jo': 64,
  jd: 65, jude: 65, ap: 66, apo: 66, re: 66, rev: 66,
};

// "Jean 3:16", "Jn 3.16", "1 Corinthiens 13", "Psalms 23" → { livre, chapitre, verset }
export function lireReference(texte) {
  const t = sansAccents(texte).replace(/\./g, ':').replace(/\s*:\s*/g, ':');
  const m = t.match(/^((?:[123]\s*)?[a-z][a-z ]*?)\s*(\d+)(?::(\d+))?$/);
  if (!m) return null;
  const cle = m[1].replace(/\s+/g, '');
  let livre = LIVRES.find((l) => sansAccents(l.fr).replace(/\s+/g, '') === cle || sansAccents(l.en).replace(/\s+/g, '') === cle);
  if (!livre && ALIAS[cle]) livre = LIVRES.find((l) => l.nr === ALIAS[cle]);
  if (!livre) livre = LIVRES.find((l) => cle.length >= 3 && (sansAccents(l.fr).replace(/\s+/g, '').startsWith(cle) || sansAccents(l.en).replace(/\s+/g, '').startsWith(cle)));
  if (!livre) return null;
  const chapitre = Number(m[2]);
  if (chapitre < 1 || chapitre > livre.chapitres) return null;
  return { livre, chapitre, verset: m[3] ? Number(m[3]) : null };
}

const cache = new Map();

async function lireDepuisCache(url) {
  try { if (typeof caches === 'undefined') return null; const c = await caches.open('mychurch-bible-v1'); return (await c.match(url)) || null; } catch { return null; }
}
async function ecrireDansCache(url, reponse) {
  try { if (typeof caches === 'undefined') return; const c = await caches.open('mychurch-bible-v1'); await c.put(url, reponse); } catch {}
}
function lireJson(json) {
  const brut = Array.isArray(json.verses) ? json.verses : Object.values(json.verses || {});
  const versets = brut
    .map((v) => ({ verset: Number(v.verse), texte: String(v.text || '').replace(/\s+/g, ' ').trim() }))
    .filter((v) => v.verset && v.texte)
    .sort((a, b) => a.verset - b.verset);
  if (!versets.length) throw new Error('Chapitre vide ou format inattendu');
  return versets;
}

// Retourne [{ verset: 1, texte: '…' }, …] ; lu depuis internet, mémorisé sur l'appareil pour la lecture hors connexion
export async function chargerChapitre(version, livreNr, chapitre) {
  const cle = `${version}/${livreNr}/${chapitre}`;
  if (cache.has(cle)) return cache.get(cle);
  const url = `https://api.getbible.net/v2/${version}/${livreNr}/${chapitre}.json`;
  let versets;
  try {
    const reponse = await fetch(url);
    if (!reponse.ok) throw new Error(`Texte indisponible (${reponse.status})`);
    const copie = reponse.clone();
    versets = lireJson(await reponse.json());
    await ecrireDansCache(url, copie);
  } catch (e) {
    const memo = await lireDepuisCache(url);
    if (!memo) throw e;
    versets = lireJson(await memo.json());
  }
  cache.set(cle, versets);
  return versets;
}

// Télécharge tous les chapitres d'un livre pour les lire sans connexion
export async function telechargerLivre(version, livre, progression) {
  for (let c = 1; c <= livre.chapitres; c += 1) {
    await chargerChapitre(version, livre.nr, c);
    if (progression) progression(c, livre.chapitres);
  }
}

// Versets du jour : références (livre, chapitre, verset) — même numérotation dans LSG et WEB
export const VERSETS_DU_JOUR = [
  [43, 3, 16], [19, 23, 1], [50, 4, 13], [45, 8, 28], [20, 3, 5], [23, 41, 10], [40, 11, 28], [24, 29, 11],
  [19, 46, 2], [43, 14, 6], [45, 12, 2], [58, 11, 1], [48, 5, 22], [62, 4, 8], [19, 121, 1], [40, 6, 33],
  [49, 2, 8], [19, 27, 1], [43, 8, 12], [50, 4, 6], [51, 3, 23], [59, 1, 5], [60, 5, 7], [23, 40, 31],
  [5, 31, 6], [6, 1, 9], [19, 119, 105], [42, 1, 37], [46, 13, 13], [66, 21, 4], [43, 15, 5],
];

export function versetDuJour() {
  const jours = Math.floor(Date.now() / 86400000);
  const [nr, ch, v] = VERSETS_DU_JOUR[jours % VERSETS_DU_JOUR.length];
  return { livre: LIVRES.find((l) => l.nr === nr), chapitre: ch, verset: v };
}

export function lirePref(cle, defaut) {
  try { return localStorage.getItem(cle) || defaut; } catch { return defaut; }
}
export function ecrirePref(cle, valeur) {
  try { localStorage.setItem(cle, valeur); } catch {}
}
export function lireVersetsSauves() {
  try { return JSON.parse(localStorage.getItem('mc_versets') || '[]'); } catch { return []; }
}
export function ecrireVersetsSauves(liste) {
  try { localStorage.setItem('mc_versets', JSON.stringify(liste)); } catch {}
}
