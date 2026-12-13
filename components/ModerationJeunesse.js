'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const TRANCHES = { enfants: 'Enfants', ados: 'Ados', jeunes: 'Jeunes' };
const TYPES = { meditation: 'Méditation', enseignement: 'Enseignement', chant: 'Chant', histoire: 'Histoire biblique', activite: 'Activité', video: 'Vidéo' };

// Administration : contenus et quiz de l'espace jeunesse (seul l'administrateur publie)
export default function ModerationJeunesse() {
  const [liste, setListe] = useState([]);
  const [quiz, setQuiz] = useState([]);
  const [signaux, setSignaux] = useState({});
  const [c, setC] = useState({ tranche: 'ados', type: 'meditation', titre: '', texte: '', url: '' });
  const [qz, setQz] = useState({ tranche: 'ados', question: '', options: '', bonne: '1', explication: '' });
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const [a, b, s] = await Promise.all([
      supabase.from('contenus_jeunesse').select('*').order('cree_le', { ascending: false }).limit(100),
      supabase.from('quiz_jeunesse').select('*').order('cree_le', { ascending: false }).limit(100),
      supabase.from('jeunesse_signalements').select('contenu'),
    ]);
    if (a.error) { setMsg('Exécutez d’abord le fichier SQL 031 dans Supabase.'); return; }
    setListe(a.data || []); setQuiz(b.data || []);
    const n = {}; (s.data || []).forEach((x) => { n[x.contenu] = (n[x.contenu] || 0) + 1; }); setSignaux(n);
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function ajouterContenu(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('contenus_jeunesse').insert({ tranche: c.tranche, type: c.type, titre: c.titre.trim(), texte: c.texte.trim() || null, url: c.url.trim() || null });
    if (error) setMsg(error.message); else { setC({ ...c, titre: '', texte: '', url: '' }); charger(); }
  }
  async function ajouterQuiz(e) {
    e.preventDefault(); setMsg('');
    const options = qz.options.split('\n').map((x) => x.trim()).filter(Boolean);
    const bonne = parseInt(qz.bonne, 10) - 1;
    if (options.length < 2 || !(bonne >= 0 && bonne < options.length)) { setMsg('Au moins 2 réponses (une par ligne) et un numéro de bonne réponse valide.'); return; }
    const { error } = await supabase.from('quiz_jeunesse').insert({ tranche: qz.tranche, question: qz.question.trim(), options, bonne, explication: qz.explication.trim() || null });
    if (error) setMsg(error.message); else { setQz({ ...qz, question: '', options: '', explication: '' }); charger(); }
  }
  async function basculer(x) { await supabase.from('contenus_jeunesse').update({ publie: !x.publie }).eq('id', x.id); charger(); }
  async function supprimer(table, id) { if (!window.confirm('Supprimer ?')) return; await supabase.from(table).delete().eq('id', id); charger(); }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="discret" style={{ margin: 0 }}>Seul l’administrateur publie dans cet espace. Pas de photo d’enfant, pas de coordonnées, liens https uniquement.</p>
      <h3 style={{ fontSize: 15 }}>Contenus ({liste.length})</h3>
      {liste.map((x) => (
        <div key={x.id} style={{ border: '1px solid var(--trait)', borderRadius: 12, padding: 8, display: 'flex', flexDirection: 'column', gap: 4, opacity: x.publie ? 1 : 0.6 }}>
          <strong>{x.titre}</strong>
          <span className="discret">{TRANCHES[x.tranche]} · {TYPES[x.type]}{signaux[x.id] ? ` · ⚠ ${signaux[x.id]} signalement(s)` : ''}</span>
          <div className="ligne"><button type="button" className="bouton secondaire petit" onClick={() => basculer(x)}>{x.publie ? 'Masquer' : 'Republier'}</button><button type="button" className="bouton secondaire petit" onClick={() => supprimer('contenus_jeunesse', x.id)}>Supprimer</button></div>
        </div>
      ))}
      <form onSubmit={ajouterContenu} className="grille-form">
        <div className="champ"><label htmlFor="jt">Tranche</label><select id="jt" value={c.tranche} onChange={(e) => setC({ ...c, tranche: e.target.value })}>{Object.entries(TRANCHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="champ"><label htmlFor="jy">Type</label><select id="jy" value={c.type} onChange={(e) => setC({ ...c, type: e.target.value })}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="champ plein"><label htmlFor="jn">Titre</label><input id="jn" required minLength={3} maxLength={120} value={c.titre} onChange={(e) => setC({ ...c, titre: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="jx">Texte</label><textarea id="jx" maxLength={4000} value={c.texte} onChange={(e) => setC({ ...c, texte: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="ju">Lien vidéo ou audio (https://, facultatif)</label><input id="ju" inputMode="url" value={c.url} onChange={(e) => setC({ ...c, url: e.target.value })} /></div>
        <div className="ligne plein"><button className="bouton petit" type="submit">Publier le contenu</button></div>
      </form>
      <h3 style={{ fontSize: 15 }}>Quiz ({quiz.length})</h3>
      {quiz.map((x) => (
        <div key={x.id} className="ligne" style={{ justifyContent: 'space-between' }}>
          <span className="discret">{TRANCHES[x.tranche]} · {x.question}</span>
          <button type="button" className="bouton secondaire petit" onClick={() => supprimer('quiz_jeunesse', x.id)}>Supprimer</button>
        </div>
      ))}
      <form onSubmit={ajouterQuiz} className="grille-form">
        <div className="champ"><label htmlFor="qt">Tranche</label><select id="qt" value={qz.tranche} onChange={(e) => setQz({ ...qz, tranche: e.target.value })}>{Object.entries(TRANCHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="champ"><label htmlFor="qb">N° de la bonne réponse</label><input id="qb" type="number" min="1" max="5" value={qz.bonne} onChange={(e) => setQz({ ...qz, bonne: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="qq">Question</label><input id="qq" required minLength={5} maxLength={300} value={qz.question} onChange={(e) => setQz({ ...qz, question: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="qo">Réponses (une par ligne)</label><textarea id="qo" value={qz.options} onChange={(e) => setQz({ ...qz, options: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="qe">Explication (facultatif)</label><input id="qe" maxLength={400} value={qz.explication} onChange={(e) => setQz({ ...qz, explication: e.target.value })} /></div>
        <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter la question</button></div>
      </form>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
