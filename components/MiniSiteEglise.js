'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';

const slugDe = (nom) => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// Espace responsable : mini-site public de l'église et prédications
export default function MiniSiteEglise({ lieu }) {
  const [m, setM] = useState(undefined);
  const [f, setF] = useState({ slug: slugDe(lieu.nom), histoire: '', vision: '', mission: '', couleur: '#16348C', actif: true });
  const [preds, setPreds] = useState([]);
  const [p, setP] = useState({ titre: '', predicateur: '', jour: new Date().toISOString().slice(0, 10), url: 'https://' });
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('minisites').select('*').eq('lieu_id', lieu.id).maybeSingle();
    if (error) { setMsg('Exécutez d’abord le fichier SQL 033 dans Supabase.'); setM(null); return; }
    setM(data || null);
    if (data) setF({ slug: data.slug, histoire: data.histoire || '', vision: data.vision || '', mission: data.mission || '', couleur: data.couleur, actif: data.actif });
    const { data: pr } = await supabase.from('predications').select('*').eq('lieu_id', lieu.id).order('jour', { ascending: false });
    setPreds(pr || []);
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function enregistrer(e) {
    e.preventDefault(); setMsg('');
    const slug = f.slug.trim().toLowerCase();
    if (!/^[a-z0-9-]{3,40}$/.test(slug)) { setMsg('Adresse : 3 à 40 caractères, lettres minuscules, chiffres et tirets.'); return; }
    const { error } = await supabase.from('minisites').upsert({
      lieu_id: lieu.id, slug, actif: f.actif, histoire: f.histoire.trim() || null, vision: f.vision.trim() || null, mission: f.mission.trim() || null, couleur: f.couleur,
    }, { onConflict: 'lieu_id' });
    if (error) { setMsg(/duplicate|unique/i.test(error.message) ? 'Cette adresse est déjà prise, choisissez-en une autre.' : error.message); return; }
    setMsg('Mini-site enregistré.'); charger();
  }
  async function ajouterPred(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('predications').insert({ lieu_id: lieu.id, titre: p.titre.trim(), predicateur: p.predicateur.trim() || null, jour: p.jour, url: p.url.trim() });
    if (error) setMsg(error.message); else { setP({ ...p, titre: '', predicateur: '', url: 'https://' }); charger(); }
  }
  async function retirerPred(x) { await supabase.from('predications').delete().eq('id', x.id); charger(); }
  const lien = m ? `${typeof window !== 'undefined' ? window.location.origin : ''}/mini-site?e=${m.slug}` : '';

  return (
    <details className="pliant">
      <summary><Icone nom="globe" /> Mini-site de l’église</summary>
      <div className="pliant-corps" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="discret" style={{ margin: 0 }}>Une page web publique pour votre église, à partager : elle reprend automatiquement votre fiche, équipe, photos, événements et publications, et vous ajoutez l’histoire, la vision, la mission et les prédications.</p>
        {m ? <div className="ligne"><a href={lien} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: 'anywhere' }}>{lien}</a>
          <button type="button" className="bouton secondaire petit" onClick={() => { if (navigator.share) navigator.share({ title: lieu.nom, url: lien }).catch(() => {}); else navigator.clipboard?.writeText(lien); }}>Partager</button></div> : null}
        {m === undefined ? <p className="discret">Chargement…</p> : (
          <form onSubmit={enregistrer} className="grille-form">
            <div className="champ plein"><label htmlFor={`ms-${lieu.id}`}>Adresse du mini-site</label><input id={`ms-${lieu.id}`} required maxLength={40} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`mc-${lieu.id}`}>Couleur</label><input id={`mc-${lieu.id}`} type="color" value={f.couleur} onChange={(e) => setF({ ...f, couleur: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`ma-${lieu.id}`}>Publié</label><select id={`ma-${lieu.id}`} value={f.actif ? 'oui' : 'non'} onChange={(e) => setF({ ...f, actif: e.target.value === 'oui' })}><option value="oui">Oui</option><option value="non">Non (brouillon)</option></select></div>
            <div className="champ plein"><label htmlFor={`mh-${lieu.id}`}>Notre histoire</label><textarea id={`mh-${lieu.id}`} maxLength={3000} value={f.histoire} onChange={(e) => setF({ ...f, histoire: e.target.value })} /></div>
            <div className="champ plein"><label htmlFor={`mv-${lieu.id}`}>Vision</label><textarea id={`mv-${lieu.id}`} maxLength={1500} value={f.vision} onChange={(e) => setF({ ...f, vision: e.target.value })} /></div>
            <div className="champ plein"><label htmlFor={`mm-${lieu.id}`}>Mission</label><textarea id={`mm-${lieu.id}`} maxLength={1500} value={f.mission} onChange={(e) => setF({ ...f, mission: e.target.value })} /></div>
            <div className="ligne plein"><button className="bouton petit" type="submit">{m ? 'Enregistrer' : 'Créer le mini-site'}</button></div>
          </form>
        )}
        <h4 style={{ fontSize: 15 }}>Prédications et enseignements</h4>
        {preds.map((x) => <div key={x.id} className="ligne" style={{ justifyContent: 'space-between' }}><span>{x.titre} · {x.jour}</span><button type="button" className="bouton secondaire petit" onClick={() => retirerPred(x)}>Retirer</button></div>)}
        <form onSubmit={ajouterPred} className="grille-form">
          <div className="champ plein"><label htmlFor={`pt-${lieu.id}`}>Titre</label><input id={`pt-${lieu.id}`} required minLength={3} maxLength={120} value={p.titre} onChange={(e) => setP({ ...p, titre: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`pp-${lieu.id}`}>Prédicateur</label><input id={`pp-${lieu.id}`} maxLength={100} value={p.predicateur} onChange={(e) => setP({ ...p, predicateur: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`pj-${lieu.id}`}>Date</label><input id={`pj-${lieu.id}`} type="date" value={p.jour} onChange={(e) => setP({ ...p, jour: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor={`pu-${lieu.id}`}>Lien (YouTube ou audio, https://)</label><input id={`pu-${lieu.id}`} required inputMode="url" value={p.url} onChange={(e) => setP({ ...p, url: e.target.value })} /></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter</button></div>
        </form>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}
      </div>
    </details>
  );
}
