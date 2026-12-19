'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import Icone from '@/components/Icones';
import { telechargerCsv } from '@/lib/evenements';

const CAT_RECETTE = ['Offrandes', 'Dîmes', 'Dons', 'Offrandes spéciales', 'Autre recette'];
const CAT_DEPENSE = ['Aide sociale', 'Salaires et indemnités', 'Loyer et charges', 'Entretien et travaux', 'Matériel', 'Événements', 'Transport', 'Missions', 'Autre dépense'];
const MOIS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const ETAT = { en_attente: 'à valider', validee: 'validée', refusee: 'refusée', annulee: 'annulée' };
const fmt = (n) => Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const VIDE = () => ({ type: 'recette', categorie: 'Offrandes', montant: '', devise: 'USD', jour: new Date().toISOString().slice(0, 10), description: '' });

// Finances internes (privées) : recettes, dépenses avec double validation, budgets, rapport mensuel et journal
export default function FinancesEglise({ lieu }) {
  const { utilisateur } = useUtilisateur();
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [ops, setOps] = useState(null);
  const [rapport, setRapport] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [journal, setJournal] = useState(null);
  const [nbResp, setNbResp] = useState(1);
  const [f, setF] = useState(VIDE());
  const [fb, setFb] = useState({ categorie: 'Aide sociale', montant: '', devise: 'USD' });
  const [msg, setMsg] = useState('');
  const [motifs, setMotifs] = useState({});

  const charger = useCallback(async () => {
    const [o, r, b, n] = await Promise.all([
      supabase.from('finances_operations').select('*').eq('lieu_id', lieu.id).gte('jour', `${annee}-01-01`).lte('jour', `${annee}-12-31`).order('jour', { ascending: false }).order('cree_le', { ascending: false }).limit(500),
      supabase.rpc('rapport_finances', { p_lieu: lieu.id, p_annee: annee }),
      supabase.from('finances_budgets').select('*').eq('lieu_id', lieu.id).eq('annee', annee).order('categorie'),
      supabase.rpc('nb_responsables', { p_lieu: lieu.id }),
    ]);
    if (o.error) { setMsg('Exécutez d’abord le fichier SQL 029 dans Supabase.'); setOps([]); return; }
    setOps(o.data || []); setRapport(r.data || []); setBudgets(b.data || []); setNbResp(n.data || 1);
  }, [lieu.id, annee]);
  useEffect(() => { charger(); }, [charger]);

  const totaux = useMemo(() => {
    const t = {};
    (ops || []).filter((o) => o.statut === 'validee').forEach((o) => {
      t[o.devise] = t[o.devise] || { recettes: 0, depenses: 0 };
      t[o.devise][o.type === 'recette' ? 'recettes' : 'depenses'] += Number(o.montant);
    });
    return t;
  }, [ops]);

  async function ajouter(e) {
    e.preventDefault(); setMsg('');
    const montant = parseFloat(String(f.montant).replace(',', '.'));
    if (!(montant > 0)) { setMsg('Indiquez un montant supérieur à zéro.'); return; }
    const { error } = await supabase.from('finances_operations').insert({
      lieu_id: lieu.id, type: f.type, categorie: f.categorie, montant, devise: f.devise, jour: f.jour, description: f.description.trim() || null, saisi_par: utilisateur.id,
    });
    if (error) { setMsg(error.message); return; }
    setF({ ...VIDE(), type: f.type, categorie: f.categorie, devise: f.devise });
    if (f.type === 'depense' && nbResp >= 2) setMsg('Dépense enregistrée : un autre responsable doit la valider.');
    charger();
  }
  async function decider(o, action) {
    const motif = (motifs[o.id] || '').trim();
    if ((action === 'refusee' || action === 'annulee') && !motif) { setMsg('Indiquez le motif.'); return; }
    if (action === 'annulee' && !window.confirm('Annuler cette opération ? Elle restera visible dans l’historique.')) return;
    const { error } = await supabase.rpc('decider_operation', { p_id: o.id, p_action: action, p_motif: motif || null });
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }
  async function enregistrerBudget(e) {
    e.preventDefault(); setMsg('');
    const montant = parseFloat(String(fb.montant).replace(',', '.'));
    if (!(montant >= 0)) { setMsg('Montant du budget invalide.'); return; }
    const { error } = await supabase.from('finances_budgets').upsert({ lieu_id: lieu.id, annee, categorie: fb.categorie, montant, devise: fb.devise }, { onConflict: 'lieu_id,annee,categorie,devise' });
    if (error) setMsg(error.message); else { setFb({ ...fb, montant: '' }); charger(); }
  }
  async function retirerBudget(b) { await supabase.from('finances_budgets').delete().eq('id', b.id); charger(); }
  async function voirJournal() {
    if (journal) { setJournal(null); return; }
    const { data } = await supabase.from('finances_journal').select('*').eq('lieu_id', lieu.id).order('quand', { ascending: false }).limit(100);
    setJournal(data || []);
  }
  function exporter() {
    telechargerCsv(`finances-${annee}.csv`, [['Date', 'Type', 'Catégorie', 'Montant', 'Devise', 'Statut', 'Description', 'Motif'],
      ...(ops || []).map((o) => [o.jour, o.type, o.categorie, o.montant, o.devise, ETAT[o.statut], o.description, o.motif])]);
  }
  const realise = (b) => (ops || []).filter((o) => o.statut === 'validee' && o.type === 'depense' && o.categorie === b.categorie && o.devise === b.devise).reduce((s, o) => s + Number(o.montant), 0);
  const devises = Object.keys(totaux);

  return (
    <details className="pliant">
      <summary><Icone nom="calendrier" /> Finances de l’église</summary>
      <div className="pliant-corps" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="discret" style={{ margin: 0 }}>Données privées, visibles uniquement par les responsables. Cet outil sert à tenir la comptabilité : aucun argent ne transite par MYCHURCH Kongo.{nbResp >= 2 ? ' Les dépenses doivent être validées par un autre responsable que celui qui les saisit.' : ' Avec un seul responsable, les dépenses sont validées directement ; ajoutez un second responsable pour activer la double validation.'}</p>
        <div className="ligne">
          <label htmlFor={`fa-${lieu.id}`}>Année</label>
          <select id={`fa-${lieu.id}`} value={annee} onChange={(e) => setAnnee(parseInt(e.target.value, 10))}>
            {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <button type="button" className="bouton secondaire petit" onClick={exporter}>Exporter (CSV)</button>
        </div>

        {devises.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune opération validée en {annee}.</p> : devises.map((d) => (
          <div key={d} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10 }}>
            <strong>{d}</strong> : recettes {fmt(totaux[d].recettes)} · dépenses {fmt(totaux[d].depenses)} · <strong>solde {fmt(totaux[d].recettes - totaux[d].depenses)}</strong>
          </div>
        ))}

        <h4 style={{ fontSize: 15 }}>Nouvelle opération</h4>
        <form onSubmit={ajouter} className="grille-form">
          <div className="champ"><label htmlFor={`ft-${lieu.id}`}>Type</label>
            <select id={`ft-${lieu.id}`} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, categorie: e.target.value === 'recette' ? CAT_RECETTE[0] : CAT_DEPENSE[0] })}><option value="recette">Recette</option><option value="depense">Dépense</option></select></div>
          <div className="champ"><label htmlFor={`fc-${lieu.id}`}>Catégorie</label>
            <select id={`fc-${lieu.id}`} value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{(f.type === 'recette' ? CAT_RECETTE : CAT_DEPENSE).map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="champ"><label htmlFor={`fm-${lieu.id}`}>Montant</label><input id={`fm-${lieu.id}`} required inputMode="decimal" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`fd-${lieu.id}`}>Devise</label>
            <select id={`fd-${lieu.id}`} value={f.devise} onChange={(e) => setF({ ...f, devise: e.target.value })}><option>USD</option><option>CDF</option><option>EUR</option></select></div>
          <div className="champ"><label htmlFor={`fj-${lieu.id}`}>Date</label><input id={`fj-${lieu.id}`} type="date" required value={f.jour} onChange={(e) => setF({ ...f, jour: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor={`fx-${lieu.id}`}>Description (facultatif)</label><input id={`fx-${lieu.id}`} maxLength={500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">Enregistrer</button></div>
        </form>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}

        <h4 style={{ fontSize: 15 }}>Opérations {annee}</h4>
        {ops === null ? <p className="discret">Chargement…</p> : ops.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune opération.</p> : ops.map((o) => (
          <div key={o.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6, opacity: o.statut === 'annulee' || o.statut === 'refusee' ? 0.6 : 1 }}>
            <div className="ligne" style={{ justifyContent: 'space-between' }}>
              <strong style={{ color: o.type === 'recette' ? '#15803D' : '#B91C1C' }}>{o.type === 'recette' ? '+' : '−'}{fmt(o.montant)} {o.devise}</strong>
              <span className={`tag ${o.statut === 'validee' ? 'tag-ok' : 'tag-attente'}`}>{ETAT[o.statut]}</span>
            </div>
            <span className="discret">{o.jour} · {o.categorie}{o.description ? ` · ${o.description}` : ''}</span>
            {o.motif ? <span className="discret">Motif : {o.motif}</span> : null}
            {o.statut === 'en_attente' || o.statut === 'validee' ? (
              <div className="ligne">
                <input aria-label="Motif" placeholder="Motif (refus ou annulation)" value={motifs[o.id] || ''} onChange={(e) => setMotifs({ ...motifs, [o.id]: e.target.value })} style={{ flex: 1 }} />
                {o.statut === 'en_attente' ? <>
                  <button type="button" className="bouton petit" disabled={o.saisi_par === utilisateur?.id} title={o.saisi_par === utilisateur?.id ? 'Un autre responsable doit valider' : ''} onClick={() => decider(o, 'validee')}>Valider</button>
                  <button type="button" className="bouton secondaire petit" disabled={o.saisi_par === utilisateur?.id} onClick={() => decider(o, 'refusee')}>Refuser</button>
                </> : null}
                <button type="button" className="bouton secondaire petit" onClick={() => decider(o, 'annulee')}>Annuler</button>
              </div>
            ) : null}
          </div>
        ))}

        <h4 style={{ fontSize: 15 }}>Rapport mensuel {annee}</h4>
        {rapport.length === 0 ? <p className="discret" style={{ margin: 0 }}>Pas encore de données.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead><tr><th align="left">Mois</th><th align="left">Devise</th><th align="right">Recettes</th><th align="right">Dépenses</th><th align="right">Solde</th></tr></thead>
              <tbody>{rapport.map((r) => (
                <tr key={`${r.mois}-${r.devise}`}><td>{MOIS[r.mois - 1]}</td><td>{r.devise}</td><td align="right">{fmt(r.recettes)}</td><td align="right">{fmt(r.depenses)}</td><td align="right">{fmt(r.recettes - r.depenses)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={() => telechargerCsv(`rapport-${annee}.csv`, [['Mois', 'Devise', 'Recettes', 'Dépenses', 'Solde'], ...rapport.map((r) => [MOIS[r.mois - 1], r.devise, r.recettes, r.depenses, r.recettes - r.depenses])])}>Exporter le rapport (CSV)</button>

        <h4 style={{ fontSize: 15 }}>Budgets {annee} (dépenses prévues)</h4>
        {budgets.map((b) => {
          const r = realise(b); const pct = b.montant > 0 ? Math.round((r / Number(b.montant)) * 100) : 0;
          return (
            <div key={b.id} className="ligne" style={{ justifyContent: 'space-between' }}>
              <span>{b.categorie} : {fmt(r)} / {fmt(b.montant)} {b.devise} ({pct} %){pct > 100 ? ' ⚠ dépassé' : ''}</span>
              <button type="button" className="bouton secondaire petit" onClick={() => retirerBudget(b)}>Retirer</button>
            </div>
          );
        })}
        <form onSubmit={enregistrerBudget} className="grille-form">
          <div className="champ"><label htmlFor={`bc-${lieu.id}`}>Catégorie</label><select id={`bc-${lieu.id}`} value={fb.categorie} onChange={(e) => setFb({ ...fb, categorie: e.target.value })}>{CAT_DEPENSE.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="champ"><label htmlFor={`bm-${lieu.id}`}>Montant prévu</label><input id={`bm-${lieu.id}`} required inputMode="decimal" value={fb.montant} onChange={(e) => setFb({ ...fb, montant: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`bd-${lieu.id}`}>Devise</label><select id={`bd-${lieu.id}`} value={fb.devise} onChange={(e) => setFb({ ...fb, devise: e.target.value })}><option>USD</option><option>CDF</option><option>EUR</option></select></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">Enregistrer le budget</button></div>
        </form>

        <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={voirJournal}>{journal ? 'Masquer le journal' : 'Journal des actions'}</button>
        {journal ? (journal.length === 0 ? <p className="discret" style={{ margin: 0 }}>Journal vide.</p> : journal.map((j) => (
          <span key={j.id} className="discret" style={{ fontSize: 13 }}>{new Date(j.quand).toLocaleString('fr-FR')} · {j.action}{j.detail ? ` · ${j.detail}` : ''}</span>
        ))) : null}
      </div>
    </details>
  );
}
