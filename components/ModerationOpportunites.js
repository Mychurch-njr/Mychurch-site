'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { TYPES_OPP } from '@/lib/opportunites';
import { lienSur } from '@/lib/securite';

// Administration : vérification des annonces d'emploi et d'opportunités
export default function ModerationOpportunites() {
  const [liste, setListe] = useState([]);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('opportunites').select('*').eq('statut', 'en_attente').order('cree_le').limit(50);
    if (error) { setMsg('Exécutez d’abord le fichier SQL 024 dans Supabase.'); return; }
    setListe(data || []);
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function decider(o, statut, verifiee) {
    if (statut === 'refusee' && !(notes[o.id] || '').trim()) { setMsg('Indiquez la raison du refus.'); return; }
    const maj = { statut, verifiee: !!verifiee, note_admin: (notes[o.id] || '').trim() || null };
    if (statut === 'publiee') maj.publie_le = new Date().toISOString();
    const { error } = await supabase.from('opportunites').update(maj).eq('id', o.id);
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="discret" style={{ margin: 0 }}>Vérifiez que l’annonce est sérieuse : aucune demande d’argent, organisation identifiable, description cohérente. « Publier et marquer vérifiée » ajoute le badge ✓.</p>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
      <div className="liste">
        {liste.map((o) => (
          <div key={o.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <span className="element-info"><strong>{o.titre}</strong><span className="discret">{TYPES_OPP[o.type]} · {o.organisation}{o.endroit ? ` · ${o.endroit}` : ''}{o.remuneration ? ` · ${o.remuneration}` : ''}</span><span>{o.description}</span>
              {o.lien_externe ? <a href={lienSur(o.lien_externe)} target="_blank" rel="noopener noreferrer">{o.lien_externe}</a> : null}{o.note_admin ? <span className="discret">{o.note_admin}</span> : null}</span>
            <input aria-label="Message" placeholder="Message à l’annonceur (obligatoire pour refuser)" value={notes[o.id] || ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} />
            <div className="ligne" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="bouton petit" onClick={() => decider(o, 'publiee', true)}>Publier et marquer vérifiée</button>
              <button type="button" className="bouton secondaire petit" onClick={() => decider(o, 'publiee', false)}>Publier</button>
              <button type="button" className="bouton secondaire petit" onClick={() => decider(o, 'refusee', false)}>Refuser</button>
            </div>
          </div>
        ))}
        {liste.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune annonce en attente.</p> : null}
      </div>
    </div>
  );
}
