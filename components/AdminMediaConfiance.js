'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const EMPL = [['accueil', 'Accueil'], ['actualites', 'Actualités'], ['recherche', 'Recherche'], ['fil', 'Suggestions dans le fil']];

// Administration : demandes de badge « de confiance » et mise en avant des médias
export default function AdminMediaConfiance({ medias }) {
  const [demandes, setDemandes] = useState([]);
  const [avant, setAvant] = useState([]);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');
  const [dons, setDons] = useState([]);
  const [choix, setChoix] = useState({ media: '', empl: ['actualites'], jours: 30 });

  const charger = useCallback(async () => {
    const [d, a, dn] = await Promise.all([supabase.rpc('demandes_badge_admin'), supabase.rpc('en_avant_admin'), supabase.rpc('dons_a_reverser_admin')]);
    setDemandes(d.data || []); setAvant(a.data || []); setDons(dn.data || []);
    if (d.error || a.error) setMsg('Exécutez d’abord le fichier SQL 090 dans Supabase.');
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function traiter(x, ok) {
    setMsg('');
    const r = await supabase.rpc('traiter_badge_media', { p_demande: x.id, p_accepte: ok, p_note: notes[x.id] || '' });
    if (r.error) return setMsg(r.error.message);
    charger();
  }
  async function mettre() {
    setMsg('');
    if (!choix.media) return setMsg('Choisissez un média.');
    if (!choix.empl.length) return setMsg('Choisissez au moins un emplacement.');
    const r = await supabase.rpc('mettre_media_en_avant', { p_media: choix.media, p_emplacements: choix.empl, p_jours: Number(choix.jours) });
    if (r.error) return setMsg(r.error.message);
    setMsg('Média mis en avant.'); charger();
  }
  async function verse(x) {
    if (!window.confirm(`Confirmer que ${x.total} ${x.devise} ont été reversés à ${x.nom} ?`)) return;
    const r = await supabase.rpc('marquer_dons_verses', { p_media: x.media_id, p_devise: x.devise });
    if (r.error) setMsg(r.error.message); else charger();
  }
  async function retirer(id) { await supabase.rpc('retirer_media_en_avant', { p_id: id }); charger(); }
  const nomEmpl = (k) => (EMPL.find((e) => e[0] === k) || [k, k])[1];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg ? <span role="status" className="discret">{msg}</span> : null}
      <h3 style={{ fontSize: 16 }}>Demandes de badge « de confiance » ({demandes.length})</h3>
      <div className="liste">
        {demandes.map((x) => (
          <div key={x.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <span className="element-info"><strong>{x.nom}</strong><span className="discret">{x.nb_abonnes} abonnés · {x.nb_articles} articles publiés</span><span>{x.motif}</span></span>
            <input aria-label="Raison" placeholder="Raison (obligatoire pour refuser)" value={notes[x.id] || ''} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} />
            <div className="ligne"><button type="button" className="bouton petit" onClick={() => traiter(x, true)}>Accorder le badge</button><button type="button" className="bouton secondaire petit" onClick={() => traiter(x, false)}>Refuser</button></div>
          </div>
        ))}
        {demandes.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune demande.</p> : null}
      </div>

      <h3 style={{ fontSize: 16 }}>Mise en avant des médias</h3>
      <div className="panneau" style={{ display: 'grid', gap: 8 }}>
        <div className="champ"><label htmlFor="ea-m">Média</label>
          <select id="ea-m" value={choix.media} onChange={(e) => setChoix({ ...choix, media: e.target.value })}><option value="">—</option>{(medias || []).filter((x) => x.statut === 'approuve').map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></div>
        {EMPL.map(([k, nom]) => (
          <label key={k} className="ligne" style={{ gap: 10 }}><input type="checkbox" checked={choix.empl.includes(k)} onChange={() => setChoix({ ...choix, empl: choix.empl.includes(k) ? choix.empl.filter((y) => y !== k) : [...choix.empl, k] })} /> {nom}</label>
        ))}
        <div className="champ"><label htmlFor="ea-j">Durée</label>
          <select id="ea-j" value={choix.jours} onChange={(e) => setChoix({ ...choix, jours: e.target.value })}>{[7, 14, 30, 90].map((j) => <option key={j} value={j}>{j} jours</option>)}</select></div>
        <button type="button" className="bouton petit" style={{ justifySelf: 'start' }} onClick={mettre}>Mettre en avant</button>
      </div>
      <h3 style={{ fontSize: 16 }}>Dons à reverser aux médias ({dons.length})</h3>
      {dons.map((x) => (
        <div key={`${x.media_id}${x.devise}`} className="panneau" style={{ display: 'grid', gap: 6 }}>
          <strong>{x.nom} — {Number(x.total).toLocaleString('fr-FR')} {x.devise === 'USD' ? '$' : 'FC'}</strong>
          <span className="discret">{x.nb} dons · {x.operateur || '?'} {x.numero || '(numéro non renseigné)'}</span>
          <button type="button" className="bouton petit" style={{ justifySelf: 'start' }} onClick={() => verse(x)}>Marquer comme reversé</button>
        </div>
      ))}
      {dons.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun don à reverser.</p> : null}
      {avant.map((e) => (
        <div key={e.id} className="ligne entre"><span><strong>{e.nom}</strong> · {nomEmpl(e.emplacement)} <span className="discret">· jusqu’au {new Date(e.fin).toLocaleDateString('fr-FR')}</span></span><button type="button" className="bouton secondaire petit" onClick={() => retirer(e.id)}>Retirer</button></div>
      ))}
    </div>
  );
}
