'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';
import { telechargerCsv } from '@/lib/evenements';

const STATUTS = { actif: 'Actif', visiteur: 'Visiteur', ancien: 'Ancien' };
const VIDE = { prenom: '', nom: '', sexe: '', naissance: '', telephone: '', adresse: '', departement: '', statut: 'actif', date_adhesion: '', notes: '' };
const dateFr = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Registre interne (privé) et présences : section de l'espace responsable
export default function RegistreEglise({ lieu }) {
  const [membres, setMembres] = useState(null);
  const [seances, setSeances] = useState([]);
  const [f, setF] = useState(VIDE);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState('actif');
  const [msg, setMsg] = useState('');
  const [seance, setSeance] = useState({ titre: '', jour: new Date().toISOString().slice(0, 10) });
  const [ouverte, setOuverte] = useState(null);       // séance en cours de pointage
  const [pointes, setPointes] = useState(new Set());

  const charger = useCallback(async () => {
    const [m, s] = await Promise.all([
      supabase.from('registre_membres').select('*').eq('lieu_id', lieu.id).order('nom').order('prenom'),
      supabase.from('seances_presence').select('id, titre, jour, visiteurs, presences(count)').eq('lieu_id', lieu.id).order('jour', { ascending: false }).limit(30),
    ]);
    if (m.error) { setMsg('Exécutez d’abord le fichier SQL 019 dans Supabase.'); setMembres([]); return; }
    setMembres(m.data || []); setSeances(s.data || []);
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function ajouter(e) {
    e.preventDefault(); setMsg('');
    if (!f.prenom.trim() || !f.nom.trim()) { setMsg('Indiquez le prénom et le nom.'); return; }
    const ligne = { lieu_id: lieu.id, prenom: f.prenom.trim(), nom: f.nom.trim(), statut: f.statut,
      sexe: f.sexe || null, naissance: f.naissance || null, telephone: f.telephone.trim() || null, adresse: f.adresse.trim() || null,
      departement: f.departement.trim() || null, date_adhesion: f.date_adhesion || null, notes: f.notes.trim() || null };
    const { error } = await supabase.from('registre_membres').insert(ligne);
    if (error) { setMsg(error.message); return; }
    setF(VIDE); charger();
  }
  async function changerStatut(m, statut) { await supabase.from('registre_membres').update({ statut }).eq('id', m.id); charger(); }
  async function supprimerMembre(m) {
    if (!window.confirm(`Supprimer ${m.prenom} ${m.nom} du registre (et de ses présences) ?`)) return;
    await supabase.from('registre_membres').delete().eq('id', m.id); charger();
  }
  function exporter() {
    telechargerCsv(`registre-${lieu.nom.replace(/[^a-zA-Z0-9]+/g, '-')}.csv`, [
      ['Prénom', 'Nom', 'Sexe', 'Naissance', 'Téléphone', 'Adresse', 'Département', 'Statut', 'Adhésion', 'Notes'],
      ...(membres || []).map((m) => [m.prenom, m.nom, m.sexe, m.naissance, m.telephone, m.adresse, m.departement, STATUTS[m.statut], m.date_adhesion, m.notes]),
    ]);
  }

  async function creerSeance(e) {
    e.preventDefault(); setMsg('');
    if (!seance.titre.trim()) { setMsg('Donnez un titre à la séance (ex. Culte du dimanche).'); return; }
    const { data, error } = await supabase.from('seances_presence').insert({ lieu_id: lieu.id, titre: seance.titre.trim(), jour: seance.jour }).select('id, titre, jour, visiteurs').single();
    if (error) { setMsg(error.message); return; }
    setSeance({ ...seance, titre: '' }); await charger(); await ouvrir({ ...data, presences: [{ count: 0 }] });
  }
  async function ouvrir(s) {
    const { data } = await supabase.from('presences').select('membre_id').eq('seance_id', s.id);
    setPointes(new Set((data || []).map((p) => p.membre_id))); setOuverte(s);
  }
  async function basculer(m) {
    const present = pointes.has(m.id);
    const suivant = new Set(pointes);
    if (present) suivant.delete(m.id); else suivant.add(m.id);
    setPointes(suivant);
    const { error } = present
      ? await supabase.from('presences').delete().eq('seance_id', ouverte.id).eq('membre_id', m.id)
      : await supabase.from('presences').insert({ seance_id: ouverte.id, membre_id: m.id });
    if (error) { setMsg(error.message); setPointes(pointes); }
  }
  async function visiteurs(n) {
    const v = Math.max(0, Math.min(100000, parseInt(n, 10) || 0));
    setOuverte({ ...ouverte, visiteurs: v });
    await supabase.from('seances_presence').update({ visiteurs: v }).eq('id', ouverte.id);
  }
  async function fermer() { setOuverte(null); charger(); }
  async function supprimerSeance(s) {
    if (!window.confirm(`Supprimer la séance « ${s.titre} » ?`)) return;
    await supabase.from('seances_presence').delete().eq('id', s.id);
    if (ouverte && ouverte.id === s.id) setOuverte(null);
    charger();
  }

  const liste = (membres || []).filter((m) => (filtre === 'tous' || m.statut === filtre)
    && `${m.prenom} ${m.nom} ${m.telephone || ''} ${m.departement || ''}`.toLowerCase().includes(recherche.toLowerCase()));
  const nbPres = (s) => (s.presences && s.presences[0] ? s.presences[0].count : 0);
  const actifs = (membres || []).filter((m) => m.statut === 'actif').length;
  const dernieres = seances.slice(0, 8);
  const moyenne = dernieres.length ? Math.round(dernieres.reduce((t, s) => t + nbPres(s) + s.visiteurs, 0) / dernieres.length) : 0;

  return (
    <>
      <details className="pliant">
        <summary><Icone nom="profil" /> Registre des membres (privé)</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="discret" style={{ margin: 0 }}>Ce registre est privé : seuls les responsables de l’église le voient. N’y enregistrez que des personnes informées, et ne partagez pas le fichier exporté.</p>
          <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))' }}>
            <div className="stat s1"><Icone nom="groupe" /><b>{membres ? membres.length : '—'}</b><span>Inscrits</span></div>
            <div className="stat s2"><Icone nom="profil" /><b>{membres ? actifs : '—'}</b><span>Actifs</span></div>
          </div>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            <input aria-label="Rechercher dans le registre" placeholder="Rechercher un nom, un téléphone…" value={recherche} onChange={(e) => setRecherche(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
            <select aria-label="Filtrer par statut" value={filtre} onChange={(e) => setFiltre(e.target.value)} style={{ minHeight: 40 }}>
              <option value="actif">Actifs</option><option value="visiteur">Visiteurs</option><option value="ancien">Anciens</option><option value="tous">Tous</option>
            </select>
            <button type="button" className="bouton secondaire petit" onClick={exporter} disabled={!membres || membres.length === 0}>Exporter (CSV)</button>
          </div>
          <div className="liste">
            {liste.map((m) => (
              <div key={m.id} className="element" style={{ flexWrap: 'wrap' }}>
                <span className="element-info">
                  <strong>{m.prenom} {m.nom}</strong>
                  <span className="discret">{[m.departement, m.telephone, m.date_adhesion ? `depuis ${dateFr(m.date_adhesion)}` : null].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="ligne" style={{ gap: 6 }}>
                  <select aria-label={`Statut de ${m.prenom} ${m.nom}`} value={m.statut} onChange={(e) => changerStatut(m, e.target.value)} style={{ minHeight: 36 }}>
                    {Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <button type="button" className="bouton secondaire petit" onClick={() => supprimerMembre(m)} aria-label={`Supprimer ${m.prenom} ${m.nom}`}>Supprimer</button>
                </span>
              </div>
            ))}
            {membres && liste.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun membre pour ce filtre.</p> : null}
          </div>
          <h4 style={{ fontSize: 15 }}>Ajouter une personne</h4>
          <form onSubmit={ajouter} className="grille-form">
            <div className="champ"><label htmlFor={`rp-${lieu.id}`}>Prénom</label><input id={`rp-${lieu.id}`} required value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rn-${lieu.id}`}>Nom</label><input id={`rn-${lieu.id}`} required value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rs-${lieu.id}`}>Sexe</label><select id={`rs-${lieu.id}`} value={f.sexe} onChange={(e) => setF({ ...f, sexe: e.target.value })}><option value="">—</option><option value="M">Homme</option><option value="F">Femme</option></select></div>
            <div className="champ"><label htmlFor={`rb-${lieu.id}`}>Naissance</label><input id={`rb-${lieu.id}`} type="date" value={f.naissance} onChange={(e) => setF({ ...f, naissance: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rt-${lieu.id}`}>Téléphone</label><input id={`rt-${lieu.id}`} inputMode="tel" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rd-${lieu.id}`}>Département</label><input id={`rd-${lieu.id}`} placeholder="Chorale, jeunesse…" value={f.departement} onChange={(e) => setF({ ...f, departement: e.target.value })} /></div>
            <div className="champ plein"><label htmlFor={`ra-${lieu.id}`}>Adresse (facultatif)</label><input id={`ra-${lieu.id}`} value={f.adresse} onChange={(e) => setF({ ...f, adresse: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rh-${lieu.id}`}>Date d’adhésion</label><input id={`rh-${lieu.id}`} type="date" value={f.date_adhesion} onChange={(e) => setF({ ...f, date_adhesion: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`ru-${lieu.id}`}>Statut</label><select id={`ru-${lieu.id}`} value={f.statut} onChange={(e) => setF({ ...f, statut: e.target.value })}>{Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="champ plein"><label htmlFor={`rm-${lieu.id}`}>Notes (facultatif)</label><textarea id={`rm-${lieu.id}`} value={f.notes} maxLength={500} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
            <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter au registre</button></div>
          </form>
          {msg ? <span role="alert" className="discret">{msg}</span> : null}
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="calendrier" /> Présences aux cultes</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {ouverte ? (
            <>
              <div className="ligne entre"><strong>{ouverte.titre} · {dateFr(ouverte.jour)}</strong><button type="button" className="bouton secondaire petit" onClick={fermer}>Terminer</button></div>
              <p className="discret" style={{ margin: 0 }}>Touchez un nom pour le marquer présent. Présents : <strong>{pointes.size}</strong> sur {(membres || []).filter((m) => m.statut !== 'ancien').length}.</p>
              <div className="champ"><label htmlFor={`vis-${lieu.id}`}>Visiteurs non inscrits (nombre)</label><input id={`vis-${lieu.id}`} type="number" inputMode="numeric" min="0" value={ouverte.visiteurs} onChange={(e) => visiteurs(e.target.value)} /></div>
              <div className="liste">
                {(membres || []).filter((m) => m.statut !== 'ancien').map((m) => (
                  <button key={m.id} type="button" className="element" aria-pressed={pointes.has(m.id)} onClick={() => basculer(m)} style={{ textAlign: 'left', width: '100%', background: pointes.has(m.id) ? 'rgba(47,91,214,.18)' : undefined }}>
                    <span className="element-info"><strong>{pointes.has(m.id) ? '✓ ' : ''}{m.prenom} {m.nom}</strong>{m.departement ? <span className="discret">{m.departement}</span> : null}</span>
                  </button>
                ))}
                {(membres || []).length === 0 ? <p className="discret" style={{ margin: 0 }}>Ajoutez d’abord des personnes au registre.</p> : null}
              </div>
            </>
          ) : (
            <>
              <form onSubmit={creerSeance} className="ligne" style={{ flexWrap: 'wrap' }}>
                <input aria-label="Titre de la séance" placeholder="Culte du dimanche" value={seance.titre} maxLength={120} onChange={(e) => setSeance({ ...seance, titre: e.target.value })} style={{ flex: 1, minWidth: 160 }} />
                <input aria-label="Date" type="date" value={seance.jour} onChange={(e) => setSeance({ ...seance, jour: e.target.value })} />
                <button className="bouton petit" type="submit">Commencer le pointage</button>
              </form>
              {seances.length ? <p className="discret" style={{ margin: 0 }}>Moyenne des {dernieres.length} dernières séances : <strong>{moyenne}</strong> personnes (membres pointés + visiteurs).</p> : null}
              <div className="liste">
                {seances.map((s) => (
                  <div key={s.id} className="element" style={{ flexWrap: 'wrap' }}>
                    <span className="element-info"><strong>{s.titre}</strong><span className="discret">{dateFr(s.jour)} · {nbPres(s)} membre(s) + {s.visiteurs} visiteur(s)</span></span>
                    <span className="ligne" style={{ gap: 6 }}>
                      <button type="button" className="bouton secondaire petit" onClick={() => ouvrir(s)}>Modifier</button>
                      <button type="button" className="bouton secondaire petit" onClick={() => supprimerSeance(s)}>Supprimer</button>
                    </span>
                  </div>
                ))}
                {seances.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune séance pour le moment.</p> : null}
              </div>
            </>
          )}
        </div>
      </details>
    </>
  );
}
