'use client';
// Paiements Mobile Money (WezaPay) : annonces, publicités, abonnement, sponsoring.
// Le prix réel est calculé et vérifié côté serveur ; ici on ne fait que l'afficher et lancer le paiement.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const SCRIPT = 'https://appwezapay.wezafiles.com/widget.js';

export function fmtPrix(montant, devise) {
  if (montant === 0) return 'gratuit';
  if (devise === 'CDF') return `${Number(montant).toLocaleString('fr-FR')} FC`;
  return `${Number(montant).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} USD`;
}
export const fmtDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

// Prix applicables à l'utilisateur connecté (gratuit si abonné actif, etc.)
export function usePrix(utilisateur) {
  const [prix, setPrix] = useState(null);
  const recharger = useCallback(() => {
    if (!supabase || !utilisateur) { setPrix(null); return; }
    supabase.rpc('mes_prix').then((r) => setPrix(r.error ? null : r.data), () => setPrix(null));
  }, [utilisateur]);
  useEffect(() => { recharger(); }, [recharger]);
  return { prix, recharger };
}
export const libellePrix = (prix, cle) => (prix && prix[cle] ? fmtPrix(Number(prix[cle].montant), prix[cle].devise) : '');

function chargerWidget() {
  return new Promise((ok, ko) => {
    if (window.WezaPay) { ok(); return; }
    let s = document.querySelector(`script[src="${SCRIPT}"]`);
    if (!s) { s = document.createElement('script'); s.src = SCRIPT; s.async = true; document.head.appendChild(s); }
    const fin = setTimeout(() => { clearInterval(test); ko(new Error('Le service de paiement ne répond pas.')); }, 10000);
    const test = setInterval(() => { if (window.WezaPay) { clearTimeout(fin); clearInterval(test); ok(); } }, 150);
    s.addEventListener('error', () => { clearTimeout(fin); clearInterval(test); ko(new Error('Le service de paiement est inaccessible.')); }, { once: true });
  });
}

async function attendre(reference, essais, diag) {
  for (let i = 0; i < essais; i++) {
    // Toutes les 2 attentes, on demande au serveur de vérifier le paiement lui-même (sans attendre le callback de WezaPay)
    if (i % 2 === 0) {
      try {
        const r = await fetch('/api/wezapay-verifier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference }) });
        const j = await r.json().catch(() => ({}));
        if (j && j.detail && diag) diag.dernier = j.detail;
      } catch { /* on réessaie */ }
    }
    await new Promise((r) => setTimeout(r, 3000));
    const { data } = await supabase.from('paiements').select('statut').eq('reference', reference).maybeSingle();
    if (data && data.statut === 'payee') return 'payee';
    if (data && data.statut === 'a_traiter') return 'a_traiter';
  }
  return null;
}

// type : annonce | pub | abo_mensuel | abo_annuel | sponsor.  Renvoie { gratuit } ou { paye } quand le contenu est bien créé.
// onEtat(texte) reçoit les messages d'avancement.
export async function payer(type, donnees, onEtat = () => {}) {
  onEtat('Préparation…');
  const { data } = await supabase.auth.getSession();
  const jeton = data && data.session && data.session.access_token;
  const r = await fetch('/api/wezapay-commande', { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ type, donnees }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erreur || 'Impossible de préparer le paiement.');
  if (j.gratuit) return { gratuit: true };
  await chargerWidget();
  onEtat('Paiement en cours…');
  return new Promise((ok, ko) => {
    let fini = false; let recu = false;
    const ecouter = (nom, f) => window.addEventListener(nom, f);
    const retirer = () => { ['success', 'failed', 'cancel', 'error', 'close'].forEach((n) => window.removeEventListener(`wezapay:${n}`, gestion[n])); };
    const termine = (fn) => { if (fini) return; fini = true; retirer(); fn(); };
    const verifier = async (essais, vide) => {
      onEtat('Paiement reçu. Activation en cours…');
      const diag = {}; const s = await attendre(j.reference, essais, diag);
      if (s === 'payee') termine(() => ok({ paye: true }));
      else if (s === 'a_traiter') termine(() => ko(new Error(`Paiement reçu, mais le contenu n’a pas pu être créé automatiquement. Contactez-nous avec la référence ${j.reference}.`)));
      else termine(() => ko(new Error(diag.dernier && diag.dernier !== 'ok' && vide !== 'Paiement annulé.' ? `${vide} (détail : ${diag.dernier})` : vide)));
    };
    const gestion = {
      success: () => { recu = true; verifier(30, `Paiement reçu mais pas encore confirmé. Revenez dans quelques minutes ; sinon contactez-nous avec la référence ${j.reference}.`); },
      failed: () => termine(() => ko(new Error('Le paiement a échoué. Aucun argent n’est débité sans SMS de confirmation.'))),
      cancel: () => termine(() => ko(new Error('Paiement annulé.'))),
      error: (e) => termine(() => ko(new Error((e.detail && e.detail.message) || 'Erreur de paiement.'))),
      close: () => { setTimeout(() => { if (!fini && !recu) verifier(3, 'Paiement annulé.'); }, 1500); },
    };
    Object.keys(gestion).forEach((n) => ecouter(`wezapay:${n}`, gestion[n]));
    try { window.WezaPay.checkout(j.token); } catch (e) { termine(() => ko(e)); }
  });
}
