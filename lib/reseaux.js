export const NIVEAUX = { siege: 'Siège général', diocese: 'Diocèse / district / région', paroisse: 'Église locale / paroisse', annexe: 'Annexe', cellule: 'Cellule', autre: 'Autre' };
export const AVERT_RESEAU = 'Un réseau est une organisation interne déclarée par son créateur ; MYCHURCH Kongo ne certifie pas l’appartenance d’une église à une dénomination. Une église n’est rattachée que si son responsable accepte, et seuls des chiffres agrégés sont partagés (jamais de noms ni de finances).';

// Ordonne les niveaux en arbre : [{ ...noeud, profondeur, total }]
export function arbre(noeuds, chiffres) {
  const enfants = {};
  noeuds.forEach((n) => { (enfants[n.parent || 'racine'] = enfants[n.parent || 'racine'] || []).push(n); });
  const vide = () => ({ membres_actifs: 0, abonnes: 0, evenements_12m: 0, eglises: 0 });
  const sortie = [];
  function visiter(n, profondeur) {
    const c = chiffres[n.id];
    const total = vide();
    if (c) { total.membres_actifs += c.membres_actifs; total.abonnes += c.abonnes; total.evenements_12m += c.evenements_12m; total.eglises += 1; }
    const index = sortie.length;
    sortie.push({ ...n, profondeur, total });
    (enfants[n.id] || []).forEach((e) => {
      const t = visiter(e, profondeur + 1);
      total.membres_actifs += t.membres_actifs; total.abonnes += t.abonnes; total.evenements_12m += t.evenements_12m; total.eglises += t.eglises;
    });
    sortie[index].total = total;
    return total;
  }
  (enfants.racine || []).forEach((n) => visiter(n, 0));
  return sortie;
}
