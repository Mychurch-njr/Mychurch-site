'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Administration : demandes d'accès « responsable d'église »
export default function ModerationResponsables() {
  const [liste, setListe] = useState([]);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');
  const charger = useCallback(async () => {
    const { data, error } = await supabase.rpc('demandes_responsable_admin');
    if (error) { setMsg('Exécutez d’abord le fichier SQL 034 dans Supabase.'); return; }
    setListe(data || []);
  }, []);
  useEffect(() => { charger(); }, [charger]);
  async function decider(d, ok) {
    const { error } = await supabase.rpc('decider_demande_responsable', { p_id: d.id, p_ok: ok, p_note: notes[d.id] || null });
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="discret" style={{ margin: 0 }}>Vérifiez l’identité (appel téléphonique, contact avec l’église) avant d’approuver. L’approbation donne accès à l’espace responsable de cette église.</p>
      {liste.map((d) => (
        <div key={d.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong>{d.nom} → {d.lieu_nom}{d.ville ? ` (${d.ville})` : ''}</strong>
          <span className="discret">{d.fonction} · {d.email}{d.telephone ? ` · ${d.telephone}` : ''}</span>
          {d.justification ? <span>{d.justification}</span> : null}
          <input aria-label="Raison" placeholder="Raison (obligatoire pour refuser)" value={notes[d.id] || ''} onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })} />
          <div className="ligne"><button type="button" className="bouton petit" onClick={() => decider(d, true)}>Approuver</button><button type="button" className="bouton secondaire petit" onClick={() => decider(d, false)}>Refuser</button></div>
        </div>
      ))}
      {liste.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune demande en attente.</p> : null}
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
