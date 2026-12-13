'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';
import { CATEGORIES_MISSION, STATUTS_CANDIDATURE, dateCourte } from '@/lib/missions';

const VIDE = { titre: '', categorie: 'humanitaire', description: '', competences: '', endroit: '', debut: '', fin: '', places: '' };

// Missions de bénévolat proposées par l'église, candidatures et attestations
export default function MissionsEglise({ lieu }) {
  const [missions, setMissions] = useState([]);
  const [f, setF] = useState(VIDE);
  const [msg, setMsg] = useState('');
  const [ouverte, setOuverte] = useState(null);
  const [candidats, setCandidats] = useState([]);
  const [heures, setHeures] = useState({});

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('missions').select('*').eq('lieu_id', lieu.id).order('cree_le', { ascending: false });
    if (error) { setMsg('Exécutez d’abord le fichier SQL 021 dans Supabase.'); return; }
    setMissions(data || []);
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function creer(e) {
    e.preventDefault(); setMsg('');
    if (f.titre.trim().length < 3) { setMsg('Donnez un titre à la mission (3 caractères minimum).'); return; }
    if (f.debut && f.fin && f.fin < f.debut) { setMsg('La date de fin doit être après le début.'); return; }
    const places = f.places ? parseInt(f.places, 10) : null;
    const { error } = await supabase.from('missions').insert({
      lieu_id: lieu.id, titre: f.titre.trim(), categorie: f.categorie, description: f.description.trim() || null,
      competences: f.competences.trim() || null, endroit: f.endroit.trim() || null, debut: f.debut || null, fin: f.fin || null, places: places > 0 ? places : null,
    });
    if (error) { setMsg(error.message); return; }
    setF(VIDE); charger();
  }
  async function statut(m, s) { await supabase.from('missions').update({ statut: s }).eq('id', m.id); charger(); }
  async function supprimer(m) {
    if (!window.confirm(`Supprimer la mission « ${m.titre} » et ses candidatures ?`)) return;
    await supabase.from('missions').delete().eq('id', m.id); if (ouverte === m.id) setOuverte(null); charger();
  }
  async function voir(m) {
    if (ouverte === m.id) { setOuverte(null); return; }
    const { data } = await supabase.rpc('candidatures_mission', { p_mission: m.id });
    setCandidats(data || []); setOuverte(m.id);
  }
  async function traiter(m, c, s) {
    const maj = { statut: s };
    if (s === 'terminee') maj.heures = Math.max(0, parseInt(heures[c.utilisateur], 10) || 0);
    const { error } = await supabase.from('candidatures').update(maj).eq('mission_id', m.id).eq('utilisateur', c.utilisateur);
    if (error) { setMsg(error.message); return; }
    const { data } = await supabase.rpc('candidatures_mission', { p_mission: m.id });
    setCandidats(data || []);
  }

  return (
    <details className="pliant">
      <summary><Icone nom="coeur" /> Missions et bénévoles</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="discret" style={{ margin: 0 }}>Proposez des missions (évangélisation, aide humanitaire, visites, enseignement…). Les fidèles postulent ; vous acceptez, puis vous clôturez avec le nombre d’heures pour délivrer une attestation.</p>
        <div className="liste">
          {missions.map((m) => (
            <div key={m.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <span className="element-info"><strong>{m.titre}</strong><span className="discret">{CATEGORIES_MISSION[m.categorie]} · {m.statut}{m.places ? ` · ${m.places} places` : ''}{m.debut ? ` · ${dateCourte(m.debut)}` : ''}</span></span>
              <div className="ligne" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="bouton secondaire petit" onClick={() => voir(m)}>{ouverte === m.id ? 'Masquer les candidats' : 'Candidats'}</button>
                {m.statut === 'ouverte' ? <button type="button" className="bouton secondaire petit" onClick={() => statut(m, 'terminee')}>Clôturer</button> : <button type="button" className="bouton secondaire petit" onClick={() => statut(m, 'ouverte')}>Rouvrir</button>}
                <button type="button" className="bouton secondaire petit" onClick={() => supprimer(m)}>Supprimer</button>
              </div>
              {ouverte === m.id ? (
                <div className="liste">
                  {candidats.map((c) => (
                    <div key={c.utilisateur} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                      <span className="element-info"><strong>{c.nom}</strong><span className="discret">{STATUTS_CANDIDATURE[c.statut]}{c.heures != null ? ` · ${c.heures} h` : ''}</span>
                        {c.message ? <span>« {c.message} »</span> : null}
                        {c.competences ? <span className="discret">Compétences : {c.competences}</span> : null}
                        {c.disponibilites ? <span className="discret">Disponibilités : {c.disponibilites}</span> : null}
                      </span>
                      <div className="ligne" style={{ flexWrap: 'wrap' }}>
                        {c.statut === 'en_attente' ? <><button type="button" className="bouton petit" onClick={() => traiter(m, c, 'acceptee')}>Accepter</button><button type="button" className="bouton secondaire petit" onClick={() => traiter(m, c, 'refusee')}>Refuser</button></> : null}
                        {c.statut === 'acceptee' ? <>
                          <input aria-label={`Heures de ${c.nom}`} type="number" inputMode="numeric" min="0" placeholder="Heures" value={heures[c.utilisateur] || ''} onChange={(e) => setHeures({ ...heures, [c.utilisateur]: e.target.value })} style={{ width: 90 }} />
                          <button type="button" className="bouton petit" onClick={() => traiter(m, c, 'terminee')}>Terminée</button>
                        </> : null}
                        {c.statut === 'terminee' ? <Link className="bouton secondaire petit" href={`/attestation?m=${m.id}&u=${c.utilisateur}`}>Voir l’attestation</Link> : null}
                      </div>
                    </div>
                  ))}
                  {candidats.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune candidature.</p> : null}
                </div>
              ) : null}
            </div>
          ))}
          {missions.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune mission.</p> : null}
        </div>
        <h4 style={{ fontSize: 15 }}>Nouvelle mission</h4>
        <form onSubmit={creer} className="grille-form">
          <div className="champ plein"><label htmlFor={`mt-${lieu.id}`}>Titre</label><input id={`mt-${lieu.id}`} required maxLength={120} value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`mc-${lieu.id}`}>Catégorie</label><select id={`mc-${lieu.id}`} value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{Object.entries(CATEGORIES_MISSION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="champ"><label htmlFor={`mp-${lieu.id}`}>Places (vide = illimité)</label><input id={`mp-${lieu.id}`} type="number" inputMode="numeric" min="1" value={f.places} onChange={(e) => setF({ ...f, places: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`md-${lieu.id}`}>Début</label><input id={`md-${lieu.id}`} type="date" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`mf-${lieu.id}`}>Fin</label><input id={`mf-${lieu.id}`} type="date" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor={`me-${lieu.id}`}>Lieu de la mission (ville, pays)</label><input id={`me-${lieu.id}`} maxLength={120} value={f.endroit} onChange={(e) => setF({ ...f, endroit: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor={`mk-${lieu.id}`}>Compétences recherchées (facultatif)</label><input id={`mk-${lieu.id}`} maxLength={300} value={f.competences} onChange={(e) => setF({ ...f, competences: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor={`mx-${lieu.id}`}>Description</label><textarea id={`mx-${lieu.id}`} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">Publier la mission</button></div>
        </form>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}
      </div>
    </details>
  );
}
