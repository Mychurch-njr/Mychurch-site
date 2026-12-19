'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { NIVEAUX, AVERT_RESEAU, arbre } from '@/lib/reseaux';
import { telechargerCsv } from '@/lib/evenements';

const ETAT_LIEN = { aucun: '', demande: 'rattachement demandé', accepte: 'église rattachée ✓', refuse: 'rattachement refusé' };

export default function Reseau() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [reseaux, setReseaux] = useState(null);
  const [courant, setCourant] = useState(null);
  const [noeuds, setNoeuds] = useState([]);
  const [chiffres, setChiffres] = useState({});
  const [nom, setNom] = useState('');
  const [f, setF] = useState({ nom: '', niveau: 'paroisse', parent: '', responsable: '' });
  const [rech, setRech] = useState('');
  const [trouves, setTrouves] = useState([]);
  const [lieuChoisi, setLieuChoisi] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/reseau'); }, [charge, utilisateur, router]);
  const chargerReseaux = useCallback(async () => {
    const { data, error } = await supabase.from('reseaux').select('*').eq('createur', utilisateur.id).order('cree_le');
    if (error) { setMsg('Exécutez d’abord le fichier SQL 030 dans Supabase.'); setReseaux([]); return; }
    setReseaux(data || []);
  }, [utilisateur]);
  useEffect(() => { if (supabase && utilisateur) chargerReseaux(); }, [utilisateur, chargerReseaux]);

  const chargerNoeuds = useCallback(async () => {
    if (!courant) return;
    const [n, r] = await Promise.all([
      supabase.from('reseau_noeuds').select('*, lieux(nom)').eq('reseau', courant.id).order('cree_le'),
      supabase.rpc('rapport_reseau', { p_reseau: courant.id }),
    ]);
    setNoeuds(n.data || []);
    const c = {}; (r.data || []).forEach((x) => { c[x.noeud] = x; }); setChiffres(c);
  }, [courant]);
  useEffect(() => { chargerNoeuds(); }, [chargerNoeuds]);
  const lignes = useMemo(() => arbre(noeuds, chiffres), [noeuds, chiffres]);

  async function creer(e) {
    e.preventDefault(); setMsg('');
    const { data, error } = await supabase.from('reseaux').insert({ nom: nom.trim(), createur: utilisateur.id }).select().single();
    if (error) { setMsg(/row-level security/i.test(error.message) ? 'Seul un responsable d’église peut créer un réseau.' : error.message); return; }
    setNom(''); await chargerReseaux(); setCourant(data);
  }
  async function supprimerReseau() {
    if (!window.confirm(`Supprimer le réseau « ${courant.nom} » et tous ses niveaux ?`)) return;
    await supabase.from('reseaux').delete().eq('id', courant.id); setCourant(null); chargerReseaux();
  }
  async function chercher() {
    if (rech.trim().length < 2) return;
    const { data } = await supabase.from('lieux').select('id, nom, commune, ville').ilike('nom', `%${rech.trim()}%`).limit(8);
    setTrouves(data || []);
  }
  async function ajouter(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('reseau_noeuds').insert({
      reseau: courant.id, parent: f.parent || null, niveau: f.niveau, nom: f.nom.trim(), responsable: f.responsable.trim() || null, lieu_id: lieuChoisi ? lieuChoisi.id : null,
    });
    if (error) { setMsg(error.message); return; }
    setF({ ...f, nom: '', responsable: '' }); setLieuChoisi(null); setTrouves([]); setRech(''); chargerNoeuds();
  }
  async function retirer(n) {
    if (!window.confirm(`Retirer « ${n.nom} » et tous les niveaux qui en dépendent ?`)) return;
    await supabase.from('reseau_noeuds').delete().eq('id', n.id); chargerNoeuds();
  }
  function exporter() {
    telechargerCsv(`reseau-${courant.nom}.csv`, [['Niveau', 'Nom', 'Responsable', 'Églises rattachées', 'Membres actifs', 'Abonnés', 'Événements 12 mois'],
      ...lignes.map((n) => [`${'  '.repeat(n.profondeur)}${NIVEAUX[n.niveau]}`, n.nom, n.responsable, n.total.eglises, n.total.membres_actifs, n.total.abonnes, n.total.evenements_12m])]);
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Réseau d’églises</h1>
      <div className="encadre">{AVERT_RESEAU}</div>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}

      {!courant ? (
        <>
          <h2 style={{ fontSize: 18 }}>Mes réseaux</h2>
          {reseaux === null ? <p className="discret">Chargement…</p> : reseaux.length === 0 ? <div className="vide">Aucun réseau.</div> : reseaux.map((r) => (
            <button key={r.id} type="button" className="panneau" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setCourant(r)}><strong>{r.nom}</strong></button>
          ))}
          <form onSubmit={creer} className="ligne">
            <label htmlFor="rn" style={{ position: 'absolute', left: -9999 }}>Nom du réseau</label>
            <input id="rn" required minLength={2} maxLength={100} placeholder="Nom de la dénomination ou du réseau" value={nom} onChange={(e) => setNom(e.target.value)} style={{ flex: 1 }} />
            <button className="bouton petit" type="submit">Créer</button>
          </form>
        </>
      ) : (
        <>
          <div className="ligne" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: 20 }}>{courant.nom}</h2>
            <button type="button" className="bouton secondaire petit" onClick={() => setCourant(null)}>← Mes réseaux</button>
          </div>
          {lignes.length === 0 ? <p className="discret">Commencez par ajouter le siège général.</p> : lignes.map((n) => (
            <div key={n.id} style={{ marginLeft: n.profondeur * 16, border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong>{n.nom} <span className="discret" style={{ fontWeight: 400 }}>· {NIVEAUX[n.niveau]}</span></strong>
              {n.responsable ? <span className="discret">Responsable : {n.responsable}</span> : null}
              {n.lieu_id ? <span className="discret">{n.lieux?.nom} · {ETAT_LIEN[n.lieu_statut]}</span> : null}
              <span className="discret">{n.total.eglises} église(s) · {n.total.membres_actifs} membres actifs · {n.total.abonnes} abonnés · {n.total.evenements_12m} événements (12 mois)</span>
              <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={() => retirer(n)}>Retirer</button>
            </div>
          ))}
          <div className="ligne">
            <button type="button" className="bouton secondaire petit" onClick={exporter}>Exporter le rapport (CSV)</button>
            <button type="button" className="bouton secondaire petit" onClick={supprimerReseau}>Supprimer le réseau</button>
          </div>

          <h3 style={{ fontSize: 17 }}>Ajouter un niveau</h3>
          <form onSubmit={ajouter} className="grille-form">
            <div className="champ plein"><label htmlFor="nn">Nom</label><input id="nn" required minLength={2} maxLength={100} value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></div>
            <div className="champ"><label htmlFor="nv">Niveau</label><select id="nv" value={f.niveau} onChange={(e) => setF({ ...f, niveau: e.target.value })}>{Object.entries(NIVEAUX).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="champ"><label htmlFor="np">Dépend de</label><select id="np" value={f.parent} onChange={(e) => setF({ ...f, parent: e.target.value })}><option value="">— (niveau le plus haut)</option>{noeuds.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}</select></div>
            <div className="champ plein"><label htmlFor="nr">Responsable (nom, facultatif)</label><input id="nr" maxLength={100} value={f.responsable} onChange={(e) => setF({ ...f, responsable: e.target.value })} /></div>
            <div className="champ plein">
              <label htmlFor="nl">Rattacher une église de MYCHURCH Kongo (facultatif)</label>
              <div className="ligne"><input id="nl" value={rech} onChange={(e) => setRech(e.target.value)} placeholder="Nom de l’église" style={{ flex: 1 }} /><button type="button" className="bouton secondaire petit" onClick={chercher}>Chercher</button></div>
              {trouves.map((l) => <button key={l.id} type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => { setLieuChoisi(l); setTrouves([]); }}>{l.nom} · {l.commune || l.ville}</button>)}
              {lieuChoisi ? <span className="discret">Église choisie : {lieuChoisi.nom} (son responsable devra accepter)</span> : null}
            </div>
            <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter</button></div>
          </form>
        </>
      )}
    </div>
  );
}
