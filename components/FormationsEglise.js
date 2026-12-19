'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';
import { DOMAINES, NIVEAUX } from '@/lib/formations';

const VIDE = { titre: '', domaine: 'Études bibliques', niveau: 'debutant', description: '', seuil: 70 };
const LECON = { titre: '', contenu: '', media_url: '', document_url: '' };
const QUESTION = { question: '', o0: '', o1: '', o2: '', o3: '', bonne: 0 };

// Création de cours : par une église (lieu) ou par l'administration pour l'Académie (lieu = null)
export default function FormationsEglise({ lieu }) {
  const lieuId = lieu ? lieu.id : null;
  const [cours, setCours] = useState([]);
  const [f, setF] = useState(VIDE);
  const [msg, setMsg] = useState('');
  const [choisi, setChoisi] = useState(null);
  const [lecons, setLecons] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [l, setL] = useState(LECON);
  const [q, setQ] = useState(QUESTION);

  const charger = useCallback(async () => {
    let req = supabase.from('cours').select('*').order('cree_le', { ascending: false });
    req = lieuId ? req.eq('lieu_id', lieuId) : req.is('lieu_id', null);
    const { data, error } = await req;
    if (error) { setMsg('Exécutez d’abord le fichier SQL 022 dans Supabase.'); return; }
    setCours(data || []);
  }, [lieuId]);
  useEffect(() => { charger(); }, [charger]);

  async function creer(e) {
    e.preventDefault(); setMsg('');
    if (f.titre.trim().length < 3) { setMsg('Donnez un titre au cours (3 caractères minimum).'); return; }
    const { error } = await supabase.from('cours').insert({ lieu_id: lieuId, titre: f.titre.trim(), domaine: f.domaine, niveau: f.niveau, description: f.description.trim() || null, seuil: Math.min(100, Math.max(1, parseInt(f.seuil, 10) || 70)) });
    if (error) { setMsg(error.message); return; }
    setF(VIDE); charger();
  }
  async function basculerPublie(c) { await supabase.from('cours').update({ publie: !c.publie }).eq('id', c.id); charger(); }
  async function supprimer(c) {
    if (!window.confirm(`Supprimer le cours « ${c.titre} » avec ses leçons et son quiz ?`)) return;
    await supabase.from('cours').delete().eq('id', c.id); if (choisi === c.id) setChoisi(null); charger();
  }
  async function ouvrir(c) {
    if (choisi === c.id) { setChoisi(null); return; }
    const [a, b] = await Promise.all([
      supabase.from('lecons').select('*').eq('cours_id', c.id).order('ordre').order('cree_le'),
      supabase.from('questions_quiz').select('*').eq('cours_id', c.id).order('ordre').order('id'),
    ]);
    setLecons(a.data || []); setQuestions(b.data || []); setChoisi(c.id); setL(LECON); setQ(QUESTION);
  }
  async function ajouterLecon(e) {
    e.preventDefault(); setMsg('');
    if (l.titre.trim().length < 2) { setMsg('Donnez un titre à la leçon.'); return; }
    const { error } = await supabase.from('lecons').insert({ cours_id: choisi, ordre: lecons.length + 1, titre: l.titre.trim(), contenu: l.contenu.trim() || null, media_url: l.media_url.trim() || null, document_url: l.document_url.trim() || null });
    if (error) { setMsg(error.message); return; }
    setL(LECON); const { data } = await supabase.from('lecons').select('*').eq('cours_id', choisi).order('ordre').order('cree_le'); setLecons(data || []);
  }
  async function retirerLecon(x) { await supabase.from('lecons').delete().eq('id', x.id); setLecons(lecons.filter((y) => y.id !== x.id)); }
  async function ajouterQuestion(e) {
    e.preventDefault(); setMsg('');
    const options = [q.o0, q.o1, q.o2, q.o3].map((o) => o.trim()).filter(Boolean);
    if (q.question.trim().length < 3 || options.length < 2) { setMsg('Une question et au moins 2 réponses sont nécessaires.'); return; }
    const bonne = Number(q.bonne);
    const reponse = [q.o0, q.o1, q.o2, q.o3][bonne].trim();
    if (!reponse) { setMsg('La bonne réponse choisie est vide.'); return; }
    const { error } = await supabase.from('questions_quiz').insert({ cours_id: choisi, ordre: questions.length + 1, question: q.question.trim(), options, bonne: options.indexOf(reponse) });
    if (error) { setMsg(error.message); return; }
    setQ(QUESTION); const { data } = await supabase.from('questions_quiz').select('*').eq('cours_id', choisi).order('ordre').order('id'); setQuestions(data || []);
  }
  async function retirerQuestion(x) { await supabase.from('questions_quiz').delete().eq('id', x.id); setQuestions(questions.filter((y) => y.id !== x.id)); }

  return (
    <details className="pliant">
      <summary><Icone nom="annonce" /> {lieu ? 'Formations et cours' : 'Académie MYCHURCH Kongo : cours'}</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="discret" style={{ margin: 0 }}>Créez un cours, ajoutez des leçons (texte, vidéo ou audio, document) puis un quiz. Les fidèles obtiennent un certificat numérique en réussissant le quiz. Un cours n’apparaît qu’une fois publié.</p>
        <div className="liste">
          {cours.map((c) => (
            <div key={c.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <span className="element-info"><strong>{c.titre}</strong><span className="discret">{c.domaine} · {NIVEAUX[c.niveau]} · seuil {c.seuil} % · {c.publie ? 'publié' : 'brouillon'}</span></span>
              <div className="ligne" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="bouton secondaire petit" onClick={() => ouvrir(c)}>{choisi === c.id ? 'Fermer' : 'Leçons et quiz'}</button>
                <button type="button" className="bouton petit" onClick={() => basculerPublie(c)}>{c.publie ? 'Dépublier' : 'Publier'}</button>
                {c.publie ? <Link className="bouton secondaire petit" href={`/cours?id=${c.id}`}>Voir</Link> : null}
                <button type="button" className="bouton secondaire petit" onClick={() => supprimer(c)}>Supprimer</button>
              </div>
              {choisi === c.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <strong>Leçons ({lecons.length})</strong>
                  {lecons.map((x, i) => <div key={x.id} className="ligne entre"><span>{i + 1}. {x.titre}</span><button type="button" className="bouton secondaire petit" onClick={() => retirerLecon(x)}>Retirer</button></div>)}
                  <form onSubmit={ajouterLecon} className="grille-form">
                    <div className="champ plein"><label htmlFor={`lt-${c.id}`}>Titre de la leçon</label><input id={`lt-${c.id}`} maxLength={120} value={l.titre} onChange={(e) => setL({ ...l, titre: e.target.value })} /></div>
                    <div className="champ plein"><label htmlFor={`lc-${c.id}`}>Contenu (texte)</label><textarea id={`lc-${c.id}`} maxLength={8000} value={l.contenu} onChange={(e) => setL({ ...l, contenu: e.target.value })} /></div>
                    <div className="champ plein"><label htmlFor={`lm-${c.id}`}>Lien vidéo ou audio (YouTube, MP3, MP4)</label><input id={`lm-${c.id}`} value={l.media_url} onChange={(e) => setL({ ...l, media_url: e.target.value })} /></div>
                    <div className="champ plein"><label htmlFor={`ld-${c.id}`}>Lien d’un document (PDF)</label><input id={`ld-${c.id}`} value={l.document_url} onChange={(e) => setL({ ...l, document_url: e.target.value })} /></div>
                    <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter la leçon</button></div>
                  </form>
                  <strong>Quiz ({questions.length} questions)</strong>
                  {questions.map((x, i) => <div key={x.id} className="ligne entre"><span>{i + 1}. {x.question} <span className="discret">(bonne : {x.options[x.bonne]})</span></span><button type="button" className="bouton secondaire petit" onClick={() => retirerQuestion(x)}>Retirer</button></div>)}
                  <form onSubmit={ajouterQuestion} className="grille-form">
                    <div className="champ plein"><label htmlFor={`qq-${c.id}`}>Question</label><input id={`qq-${c.id}`} maxLength={400} value={q.question} onChange={(e) => setQ({ ...q, question: e.target.value })} /></div>
                    {['o0', 'o1', 'o2', 'o3'].map((k, i) => <div key={k} className="champ"><label htmlFor={`${k}-${c.id}`}>Réponse {i + 1}{i > 1 ? ' (facultatif)' : ''}</label><input id={`${k}-${c.id}`} value={q[k]} onChange={(e) => setQ({ ...q, [k]: e.target.value })} /></div>)}
                    <div className="champ"><label htmlFor={`qb-${c.id}`}>Bonne réponse</label><select id={`qb-${c.id}`} value={q.bonne} onChange={(e) => setQ({ ...q, bonne: e.target.value })}>{[0, 1, 2, 3].map((i) => <option key={i} value={i}>Réponse {i + 1}</option>)}</select></div>
                    <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter la question</button></div>
                  </form>
                </div>
              ) : null}
            </div>
          ))}
          {cours.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun cours.</p> : null}
        </div>
        <h4 style={{ fontSize: 15 }}>Nouveau cours</h4>
        <form onSubmit={creer} className="grille-form">
          <div className="champ plein"><label htmlFor={`ct-${lieuId || 'a'}`}>Titre</label><input id={`ct-${lieuId || 'a'}`} required maxLength={120} value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`cd-${lieuId || 'a'}`}>Domaine</label><select id={`cd-${lieuId || 'a'}`} value={f.domaine} onChange={(e) => setF({ ...f, domaine: e.target.value })}>{DOMAINES.map((d) => <option key={d}>{d}</option>)}</select></div>
          <div className="champ"><label htmlFor={`cn-${lieuId || 'a'}`}>Niveau</label><select id={`cn-${lieuId || 'a'}`} value={f.niveau} onChange={(e) => setF({ ...f, niveau: e.target.value })}>{Object.entries(NIVEAUX).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="champ"><label htmlFor={`cs-${lieuId || 'a'}`}>Seuil de réussite (%)</label><input id={`cs-${lieuId || 'a'}`} type="number" inputMode="numeric" min="1" max="100" value={f.seuil} onChange={(e) => setF({ ...f, seuil: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor={`cx-${lieuId || 'a'}`}>Description</label><textarea id={`cx-${lieuId || 'a'}`} maxLength={1500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">Créer le cours</button></div>
        </form>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}
      </div>
    </details>
  );
}
