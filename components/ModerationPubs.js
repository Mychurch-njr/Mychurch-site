'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CATEGORIES_PUB, REGLES_PUB } from '@/lib/pubs';

// Administration : validation des campagnes publicitaires
export default function ModerationPubs() {
  const [liste, setListe] = useState([]);
  const [actives, setActives] = useState([]);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('pubs').select('*').in('statut', ['en_attente', 'active']).order('cree_le').limit(100);
    if (error) { setMsg('Exécutez d’abord le fichier SQL 028 dans Supabase.'); return; }
    setListe((data || []).filter((p) => p.statut === 'en_attente'));
    setActives((data || []).filter((p) => p.statut === 'active'));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function decider(p, statut) {
    if ((statut === 'refusee' || statut === 'suspendue') && !(notes[p.id] || '').trim()) { setMsg('Indiquez la raison.'); return; }
    const { error } = await supabase.from('pubs').update({ statut, note_admin: (notes[p.id] || '').trim() || null }).eq('id', p.id);
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }
  const carte = (p, boutons) => (
    <div key={p.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <strong>{p.titre}</strong>
      <span className="discret">{p.entreprise} · {CATEGORIES_PUB[p.categorie]} · {p.debut} → {p.fin}{p.ville ? ` · ${p.ville}` : ''}</span>
      {p.texte ? <span>{p.texte}</span> : null}
      {p.image_url ? <img src={p.image_url} alt="" style={{ maxHeight: 140, objectFit: 'cover', borderRadius: 10 }} /> : null}
      <a href={p.lien} target="_blank" rel="noopener noreferrer nofollow" style={{ overflowWrap: 'anywhere' }}>{p.lien}</a>
      {p.statut === 'active' ? <span className="discret">{p.vues} vues · {p.clics} clics</span> : null}
      <input aria-label="Note ou raison" placeholder="Note ou raison (obligatoire pour refuser ou suspendre)" value={notes[p.id] || ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
      <div className="ligne">{boutons}</div>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="discret" style={{ margin: 0 }}>{REGLES_PUB}</p>
      <h3 style={{ fontSize: 15 }}>À valider ({liste.length})</h3>
      {liste.map((p) => carte(p, <>
        <button type="button" className="bouton petit" onClick={() => decider(p, 'active')}>Activer</button>
        <button type="button" className="bouton secondaire petit" onClick={() => decider(p, 'refusee')}>Refuser</button>
      </>))}
      {liste.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune campagne en attente.</p> : null}
      <h3 style={{ fontSize: 15 }}>Actives ({actives.length})</h3>
      {actives.map((p) => carte(p, <button type="button" className="bouton secondaire petit" onClick={() => decider(p, 'suspendue')}>Suspendre</button>))}
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
