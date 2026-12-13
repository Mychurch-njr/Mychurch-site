'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';

// Chorales de l'église et leurs morceaux (liens YouTube ou fichiers audio/vidéo)
export default function ChoralesEglise({ lieu }) {
  const [chorales, setChorales] = useState([]);
  const [morceaux, setMorceaux] = useState({});
  const [nom, setNom] = useState('');
  const [desc, setDesc] = useState('');
  const [nouveau, setNouveau] = useState({});
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('chorales').select('*').eq('lieu_id', lieu.id).order('cree_le');
    if (error) { setMsg('Exécutez d’abord le fichier SQL 026 dans Supabase.'); return; }
    setChorales(data || []);
    const ids = (data || []).map((c) => c.id);
    if (ids.length) {
      const { data: m } = await supabase.from('chorale_morceaux').select('*').in('chorale', ids).order('cree_le');
      const g = {}; (m || []).forEach((x) => { (g[x.chorale] = g[x.chorale] || []).push(x); });
      setMorceaux(g);
    } else setMorceaux({});
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function creer(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('chorales').insert({ lieu_id: lieu.id, nom: nom.trim(), description: desc.trim() || null });
    if (error) { setMsg(error.message); return; }
    setNom(''); setDesc(''); charger();
  }
  async function supprimer(c) {
    if (!window.confirm(`Supprimer la chorale « ${c.nom} » et ses morceaux ?`)) return;
    await supabase.from('chorales').delete().eq('id', c.id); charger();
  }
  async function ajouter(c) {
    const n = nouveau[c.id] || {};
    if (!n.titre?.trim() || !/^https?:\/\//i.test((n.url || '').trim())) { setMsg('Indiquez un titre et un lien commençant par https://'); return; }
    setMsg('');
    const { error } = await supabase.from('chorale_morceaux').insert({ chorale: c.id, titre: n.titre.trim(), url: n.url.trim() });
    if (error) { setMsg(error.message); return; }
    setNouveau({ ...nouveau, [c.id]: {} }); charger();
  }
  async function retirer(m) { await supabase.from('chorale_morceaux').delete().eq('id', m.id); charger(); }

  return (
    <details className="pliant">
      <summary><Icone nom="musique" /> Chorales</summary>
      <div className="pliant-corps" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {chorales.map((c) => (
          <div key={c.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="ligne" style={{ justifyContent: 'space-between' }}>
              <strong>{c.nom}</strong>
              <button type="button" className="bouton secondaire petit" onClick={() => supprimer(c)}>Supprimer</button>
            </div>
            {(morceaux[c.id] || []).map((m) => (
              <div key={m.id} className="ligne" style={{ justifyContent: 'space-between' }}>
                <span>{m.titre}</span>
                <button type="button" className="bouton secondaire petit" onClick={() => retirer(m)}>Retirer</button>
              </div>
            ))}
            <div className="grille-form">
              <div className="champ"><label htmlFor={`ct-${c.id}`}>Titre du morceau</label><input id={`ct-${c.id}`} maxLength={120} value={nouveau[c.id]?.titre || ''} onChange={(e) => setNouveau({ ...nouveau, [c.id]: { ...nouveau[c.id], titre: e.target.value } })} /></div>
              <div className="champ"><label htmlFor={`cu-${c.id}`}>Lien (YouTube ou audio)</label><input id={`cu-${c.id}`} inputMode="url" value={nouveau[c.id]?.url || ''} onChange={(e) => setNouveau({ ...nouveau, [c.id]: { ...nouveau[c.id], url: e.target.value } })} /></div>
              <div className="ligne plein"><button type="button" className="bouton petit" onClick={() => ajouter(c)}>Ajouter le morceau</button></div>
            </div>
          </div>
        ))}
        {chorales.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune chorale.</p> : null}
        <h4 style={{ fontSize: 15 }}>Nouvelle chorale</h4>
        <form onSubmit={creer} className="grille-form">
          <div className="champ plein"><label htmlFor={`cn-${lieu.id}`}>Nom</label><input id={`cn-${lieu.id}`} required minLength={2} maxLength={100} value={nom} onChange={(e) => setNom(e.target.value)} /></div>
          <div className="champ plein"><label htmlFor={`cd-${lieu.id}`}>Présentation (facultatif)</label><textarea id={`cd-${lieu.id}`} maxLength={1000} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">Créer la chorale</button></div>
        </form>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}
      </div>
    </details>
  );
}
