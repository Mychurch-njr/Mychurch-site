'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

const nb = (n) => Number(n || 0).toLocaleString('fr-FR');

export default function AudiencePlateforme() {
  const [a, setA] = useState(null);
  const [erreur, setErreur] = useState('');
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('audience_plateforme').then(({ data, error }) => {
      if (error) setErreur(error.message); else setA(data);
    });
  }, []);

  if (erreur) {
    return (
      <section className="panneau" style={{ gap: 6 }}>
        <h2 style={{ fontSize: 18 }}>Audience de la plateforme</h2>
        <div className="encadre">Exécutez le fichier SQL 042 (audience) dans Supabase pour activer cette section. <span className="discret">{erreur}</span></div>
      </section>
    );
  }
  if (!a) return <section className="panneau"><span className="discret">Chargement de l’audience…</span></section>;

  const tuile = (n, nom, sous) => (
    <div className="stat s1" key={nom}><b>{nb(n)}</b><span>{nom}</span>{sous ? <span className="discret" style={{ fontSize: 11 }}>{sous}</span> : null}</div>
  );
  const max = Math.max(1, ...(a.comptes_par_jour || []).map((j) => j.n));
  const jour = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  const resume = [
    `MYCHURCH Kongo · Chiffres au ${jour}`,
    `• ${nb(a.comptes)} comptes créés (${nb(a.comptes_30j)} sur les 30 derniers jours)`,
    `• ${nb(a.lieux_verifies)} églises vérifiées sur ${nb(a.lieux)} lieux de culte référencés`,
    `• ${nb(a.vues_lieux)} consultations de fiches d’églises`,
    `• ${nb(a.abonnements)} abonnements aux églises`,
    `• ${nb(a.publications)} publications, ${nb(a.commentaires)} commentaires, ${nb(a.jaimes)} mentions j’aime`,
    `• ${nb(a.messages)} messages privés, ${nb(a.prieres)} sujets de prière`,
    `• ${nb(a.evenements)} événements (${nb(a.evenements_a_venir)} à venir), ${nb(a.inscriptions_evenements)} inscriptions`,
    `• Espace publicitaire : ${nb(a.pubs_vues)} affichages, ${nb(a.pubs_clics)} clics`,
  ].join('\n');

  async function copier() {
    try { await navigator.clipboard.writeText(resume); setCopie(true); setTimeout(() => setCopie(false), 2500); }
    catch { window.prompt('Copiez ce résumé :', resume); }
  }

  return (
    <section className="panneau" style={{ gap: 14 }} id="audience">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 style={{ fontSize: 20 }}>Audience de la plateforme</h2>
        <span className="discret">Vue d’ensemble réservée à l’administration centrale, à présenter aux partenaires.</span>
      </div>

      <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {tuile(a.comptes, 'Comptes', `+${nb(a.comptes_30j)} en 30 jours`)}
        {tuile(a.vues_lieux, 'Vues de fiches')}
        {tuile(a.abonnements, 'Abonnements', `+${nb(a.abonnements_30j)} en 30 jours`)}
        {tuile(a.lieux_verifies, 'Églises vérifiées', `sur ${nb(a.lieux)} lieux`)}
        {tuile(a.publications, 'Publications', `+${nb(a.publications_30j)} en 30 jours`)}
        {tuile(a.messages, 'Messages privés', `+${nb(a.messages_30j)} en 30 jours`)}
        {tuile(a.commentaires, 'Commentaires')}
        {tuile(a.jaimes, 'J’aime')}
        {tuile(a.prieres, 'Sujets de prière')}
        {tuile(a.evenements, 'Événements', `${nb(a.evenements_a_venir)} à venir`)}
        {tuile(a.inscriptions_evenements, 'Inscriptions')}
        {tuile(a.opportunites, 'Opportunités')}
        {tuile(a.produits, 'Produits')}
        {tuile(a.cours, 'Cours')}
        {tuile(a.pubs_vues, 'Affichages pub', `${nb(a.pubs_clics)} clics`)}
      </div>

      <div>
        <strong>Nouveaux comptes, 14 derniers jours</strong>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 90, marginTop: 8 }}>
          {(a.comptes_par_jour || []).map((j) => (
            <div key={j.jour} title={`${j.jour} : ${j.n}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
              <div style={{ width: '100%', background: 'var(--marque-2)', borderRadius: 4, height: `${Math.max(4, (j.n / max) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="discret" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
          <span>{(a.comptes_par_jour || [])[0]?.jour}</span><span>{(a.comptes_par_jour || []).slice(-1)[0]?.jour}</span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        <div>
          <strong>Villes</strong>
          {(a.villes || []).map((v) => <div key={v.nom} className="discret">{v.nom} · {nb(v.lieux)} lieu(x) · {nb(v.abonnes)} abonné(s)</div>)}
        </div>
        <div>
          <strong>Dénominations</strong>
          {(a.denominations || []).map((v) => <div key={v.nom} className="discret">{v.nom} · {nb(v.lieux)} lieu(x)</div>)}
        </div>
      </div>

      <div>
        <strong>Églises les plus consultées</strong>
        {(a.top_lieux || []).map((l) => (
          <div key={l.id} className="discret"><Link href={`/lieu?id=${l.id}`}>{l.nom}</Link>{l.ville ? ` (${l.ville})` : ''} · {nb(l.vues)} vue(s) · {nb(l.abonnes)} abonné(s)</div>
        ))}
      </div>

      <div className="ligne">
        <button type="button" className="bouton petit" onClick={copier}>{copie ? 'Résumé copié' : 'Copier le résumé'}</button>
        <button type="button" className="bouton secondaire petit" onClick={() => window.print()}>Imprimer / PDF</button>
      </div>
      <p className="discret" style={{ margin: 0, fontSize: 12 }}>Les vues de fiches comptent au plus une consultation par appareil et par jour. Aucun contenu privé (messages, profils) n’est lu : seuls des totaux sont affichés.</p>
    </section>
  );
}
