'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';
import { lienSur } from '@/lib/securite';

const MAX_DOC = 8 * 1024 * 1024;
const nettoyer = (nom) => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-60);

// Section de l'espace responsable : équipe, départements, documents, membres, statistiques, position GPS
export default function GestionEglise({ lieu }) {
  const [stats, setStats] = useState(null);
  const [equipe, setEquipe] = useState([]);
  const [deps, setDeps] = useState([]);
  const [docs, setDocs] = useState([]);
  const [membres, setMembres] = useState(null);
  const [r, setR] = useState({ nom: '', titre: '', bio: '' });
  const [d, setD] = useState({ nom: '', description: '', responsable: '' });
  const [titreDoc, setTitreDoc] = useState('');
  const [msg, setMsg] = useState({});
  const note = (k, v) => setMsg((m) => ({ ...m, [k]: v }));

  const charger = useCallback(() => {
    supabase.rpc('stats_eglise', { p_lieu: lieu.id }).then(({ data }) => setStats(data && data[0] ? data[0] : null), () => {});
    supabase.from('responsables_eglise').select('*').eq('lieu_id', lieu.id).order('ordre').order('cree_le').then(({ data }) => setEquipe(data || []));
    supabase.from('departements').select('*').eq('lieu_id', lieu.id).order('ordre').order('cree_le').then(({ data }) => setDeps(data || []));
    supabase.from('documents_lieux').select('*').eq('lieu_id', lieu.id).order('cree_le', { ascending: false }).then(({ data }) => setDocs(data || []));
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function ajouterResponsable(e) {
    e.preventDefault();
    if (!r.nom.trim()) { note('eq', 'Indiquez un nom.'); return; }
    const { error } = await supabase.from('responsables_eglise').insert({ lieu_id: lieu.id, nom: r.nom.trim(), titre: r.titre.trim() || null, bio: r.bio.trim() || null, ordre: equipe.length });
    if (error) { note('eq', `Échec : ${error.message}`); return; }
    setR({ nom: '', titre: '', bio: '' }); note('eq', ''); charger();
  }
  async function ajouterDepartement(e) {
    e.preventDefault();
    if (!d.nom.trim()) { note('dep', 'Indiquez un nom.'); return; }
    const { error } = await supabase.from('departements').insert({ lieu_id: lieu.id, nom: d.nom.trim(), description: d.description.trim() || null, responsable: d.responsable.trim() || null, ordre: deps.length });
    if (error) { note('dep', `Échec : ${error.message}`); return; }
    setD({ nom: '', description: '', responsable: '' }); note('dep', ''); charger();
  }
  async function retirer(table, id) {
    if (!window.confirm('Supprimer cet élément ?')) return;
    await supabase.from(table).delete().eq('id', id);
    charger();
  }

  async function ajouterDocument(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!titreDoc.trim()) { note('doc', 'Écrivez d’abord le titre du document.'); return; }
    if (f.size > MAX_DOC) { note('doc', 'Fichier trop lourd (8 Mo maximum).'); return; }
    note('doc', 'Envoi en cours…');
    const chemin = `${lieu.id}/${Date.now()}-${nettoyer(f.name)}`;
    const up = await supabase.storage.from('documents-eglises').upload(chemin, f, { contentType: f.type || 'application/octet-stream' });
    if (up.error) { note('doc', `Échec : ${up.error.message}`); return; }
    const url = supabase.storage.from('documents-eglises').getPublicUrl(chemin).data.publicUrl;
    const ins = await supabase.from('documents_lieux').insert({ lieu_id: lieu.id, titre: titreDoc.trim(), url, chemin });
    if (ins.error) { await supabase.storage.from('documents-eglises').remove([chemin]); note('doc', `Échec : ${ins.error.message}`); return; }
    setTitreDoc(''); note('doc', 'Document ajouté ✔'); charger();
  }
  async function retirerDocument(doc) {
    if (!window.confirm('Supprimer ce document ?')) return;
    if (doc.chemin) await supabase.storage.from('documents-eglises').remove([doc.chemin]);
    await supabase.from('documents_lieux').delete().eq('id', doc.id);
    charger();
  }

  async function voirMembres() {
    const { data, error } = await supabase.rpc('membres_eglise', { p_lieu: lieu.id });
    if (error) { note('mem', error.message); return; }
    setMembres(data || []);
  }

  function positionActuelle() {
    if (!navigator.geolocation) { note('gps', 'La localisation n’est pas disponible sur cet appareil.'); return; }
    note('gps', 'Localisation en cours…');
    navigator.geolocation.getCurrentPosition(async (p) => {
      const { error } = await supabase.rpc('definir_position', { p_lieu: lieu.id, p_lat: p.coords.latitude, p_lng: p.coords.longitude });
      note('gps', error ? `Échec : ${error.message}` : 'Position enregistrée ✔ (soyez sur place pour qu’elle soit exacte)');
    }, () => note('gps', 'Localisation refusée. Autorisez-la dans les réglages de Safari.'), { enableHighAccuracy: true, timeout: 15000 });
  }

  const Ligne = ({ titre, sous, onSuppr }) => (
    <div className="element"><span className="element-info"><strong>{titre}</strong>{sous ? <span className="discret">{sous}</span> : null}</span>
      <button type="button" className="bouton secondaire petit" onClick={onSuppr}>Supprimer</button></div>
  );

  return (
    <>
      <h3 style={{ fontSize: 16 }}>Fréquentation et engagement</h3>
      <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))' }}>
        <div className="stat s1"><Icone nom="stats" /><b>{stats ? stats.vues : '—'}</b><span>Vues</span></div>
        <div className="stat s2"><Icone nom="profil" /><b>{stats ? stats.abonnes : '—'}</b><span>Abonnés</span></div>
        <div className="stat s3"><Icone nom="groupe" /><b>{stats ? stats.membres : '—'}</b><span>Membres</span></div>
        <div className="stat s1"><Icone nom="coeur" /><b>{stats ? stats.jaimes : '—'}</b><span>J’aime reçus</span></div>
        <div className="stat s2"><Icone nom="annonce" /><b>{stats ? stats.publications : '—'}</b><span>Publications</span></div>
        <div className="stat s3"><Icone nom="etoile" /><b>{stats ? stats.nb_avis : '—'}</b><span>Avis</span></div>
      </div>

      <details className="pliant">
        <summary><Icone nom="profil" /> Équipe dirigeante</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="liste">{equipe.map((x) => <Ligne key={x.id} titre={x.nom} sous={x.titre} onSuppr={() => retirer('responsables_eglise', x.id)} />)}</div>
          {equipe.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun responsable présenté.</p> : null}
          <form onSubmit={ajouterResponsable} className="grille-form">
            <div className="champ"><label htmlFor={`rn-${lieu.id}`}>Nom</label><input id={`rn-${lieu.id}`} value={r.nom} onChange={(e) => setR({ ...r, nom: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rt-${lieu.id}`}>Titre</label><input id={`rt-${lieu.id}`} value={r.titre} onChange={(e) => setR({ ...r, titre: e.target.value })} placeholder="Pasteur principal, prêtre, diacre…" /></div>
            <div className="champ plein"><label htmlFor={`rb-${lieu.id}`}>Présentation (facultatif)</label><textarea id={`rb-${lieu.id}`} value={r.bio} onChange={(e) => setR({ ...r, bio: e.target.value })} /></div>
            <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter</button>{msg.eq ? <span className="erreur">{msg.eq}</span> : null}</div>
          </form>
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="groupe" /> Départements et activités</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="liste">{deps.map((x) => <Ligne key={x.id} titre={x.nom} sous={x.responsable ? `Responsable : ${x.responsable}` : null} onSuppr={() => retirer('departements', x.id)} />)}</div>
          {deps.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun département.</p> : null}
          <form onSubmit={ajouterDepartement} className="grille-form">
            <div className="champ"><label htmlFor={`dn-${lieu.id}`}>Nom</label><input id={`dn-${lieu.id}`} value={d.nom} onChange={(e) => setD({ ...d, nom: e.target.value })} placeholder="Chorale, jeunesse, intercession…" /></div>
            <div className="champ"><label htmlFor={`dr-${lieu.id}`}>Responsable</label><input id={`dr-${lieu.id}`} value={d.responsable} onChange={(e) => setD({ ...d, responsable: e.target.value })} /></div>
            <div className="champ plein"><label htmlFor={`dd-${lieu.id}`}>Description (facultatif)</label><textarea id={`dd-${lieu.id}`} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /></div>
            <div className="ligne plein"><button className="bouton petit" type="submit">Ajouter</button>{msg.dep ? <span className="erreur">{msg.dep}</span> : null}</div>
          </form>
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="annonce" /> Documents</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="discret" style={{ margin: 0 }}>Les documents sont publics : programmes, bulletins, statuts. N’y mettez rien de confidentiel. PDF, Word ou image, 8 Mo maximum.</p>
          <div className="liste">{docs.map((x) => <Ligne key={x.id} titre={x.titre} sous={<a href={lienSur(x.url)} target="_blank" rel="noopener noreferrer">Ouvrir</a>} onSuppr={() => retirerDocument(x)} />)}</div>
          <div className="champ"><label htmlFor={`dt-${lieu.id}`}>Titre du nouveau document</label><input id={`dt-${lieu.id}`} value={titreDoc} onChange={(e) => setTitreDoc(e.target.value)} placeholder="Programme de décembre" /></div>
          <label className="bouton secondaire petit" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
            Choisir le fichier
            <input type="file" accept=".pdf,.doc,.docx,image/*" onChange={ajouterDocument} style={{ display: 'none' }} />
          </label>
          {msg.doc ? <span role="status" className="discret">{msg.doc}</span> : null}
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="groupe" /> Membres de l’église</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="discret" style={{ margin: 0 }}>Les membres sont les personnes qui ont choisi votre église comme église de rattachement dans leur profil. Ils savent que l’église voit leur nom. Ne partagez pas cette liste.</p>
          {membres === null ? <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={voirMembres}>Afficher la liste</button> : (
            <div className="liste">
              {membres.map((m) => <div key={m.id} className="element"><span className="element-info"><strong>{[m.prenom, m.nom].filter(Boolean).join(' ') || 'Membre'}</strong>{m.fonction ? <span className="discret">{m.fonction}</span> : null}</span></div>)}
              {membres.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun membre pour le moment.</p> : null}
            </div>
          )}
          {msg.mem ? <span className="erreur">{msg.mem}</span> : null}
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="pin" /> Position sur la carte</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="discret" style={{ margin: 0 }}>Si vous êtes à l’église en ce moment, touchez le bouton : votre position devient celle de l’église sur la carte.</p>
          <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={positionActuelle}>Utiliser ma position actuelle</button>
          {msg.gps ? <span role="status" className="discret">{msg.gps}</span> : null}
        </div>
      </details>
    </>
  );
}
