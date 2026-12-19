'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Administration : validation des boutiques du marché
export default function ModerationBoutiques() {
  const [liste, setListe] = useState([]);
  const [actives, setActives] = useState([]);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');
  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('boutiques').select('*').in('statut', ['en_attente', 'active']).order('cree_le').limit(100);
    if (error) { setMsg('Exécutez d’abord le fichier SQL 032 dans Supabase.'); return; }
    setListe((data || []).filter((b) => b.statut === 'en_attente')); setActives((data || []).filter((b) => b.statut === 'active'));
  }, []);
  useEffect(() => { charger(); }, [charger]);
  async function decider(b, statut) {
    if ((statut === 'refusee' || statut === 'suspendue') && !(notes[b.id] || '').trim()) { setMsg('Indiquez la raison.'); return; }
    const { error } = await supabase.from('boutiques').update({ statut, note_admin: (notes[b.id] || '').trim() || null }).eq('id', b.id);
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }
  const carte = (b, boutons) => (
    <div key={b.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <strong>{b.nom}</strong><span className="discret">{b.ville || '—'}</span>
      {b.description ? <span>{b.description}</span> : null}
      <a href={`/boutique?id=${b.id}`} target="_blank" rel="noopener noreferrer">Voir la vitrine</a>
      <input aria-label="Raison" placeholder="Raison (obligatoire pour refuser ou suspendre)" value={notes[b.id] || ''} onChange={(e) => setNotes({ ...notes, [b.id]: e.target.value })} />
      <div className="ligne">{boutons}</div>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="discret" style={{ margin: 0 }}>Vérifiez que la boutique est sérieuse et que les produits respectent les valeurs de MYCHURCH Kongo (pas d’alcool, de tabac, ni de produits illicites). Les produits signalés 3 fois sont masqués automatiquement.</p>
      <h3 style={{ fontSize: 15 }}>À valider ({liste.length})</h3>
      {liste.map((b) => carte(b, <><button type="button" className="bouton petit" onClick={() => decider(b, 'active')}>Activer</button><button type="button" className="bouton secondaire petit" onClick={() => decider(b, 'refusee')}>Refuser</button></>))}
      <h3 style={{ fontSize: 15 }}>Actives ({actives.length})</h3>
      {actives.map((b) => carte(b, <button type="button" className="bouton secondaire petit" onClick={() => decider(b, 'suspendue')}>Suspendre</button>))}
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
