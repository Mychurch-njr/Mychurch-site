'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';

const MAX_DOC = 8 * 1024 * 1024;
const nettoyer = (nom) => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-60);
const ETATS = { en_attente: 'Dossier en cours d’examen', a_completer: 'Dossier à compléter', approuvee: 'Dossier approuvé', refusee: 'Dossier refusé' };

// Demande du badge « Église vérifiée » (espace responsable)
export default function VerificationEglise({ lieu }) {
  const { utilisateur } = useUtilisateur();
  const [dem, setDem] = useState(undefined);
  const [f, setF] = useState({ representant: '', fonction: '', telephone: '', email: '', autorite: '', details: '' });
  const [docs, setDocs] = useState([]);
  const [msg, setMsg] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(() => {
    supabase.from('demandes_verification').select('*').eq('lieu_id', lieu.id).order('cree_le', { ascending: false }).limit(1)
      .then(({ data, error }) => {
        if (error) { setDem(null); setMsg('Exécutez d’abord le fichier SQL 016 dans Supabase.'); return; }
        const d = data && data[0] ? data[0] : null;
        setDem(d);
        if (d && d.statut === 'a_completer') {
          setF({ representant: d.representant, fonction: d.fonction, telephone: d.telephone, email: d.email || '', autorite: d.autorite || '', details: d.details || '' });
          setDocs(d.documents || []);
        }
      });
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function ajouterDoc(e) {
    const fichier = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!fichier) return;
    if (fichier.size > MAX_DOC) { setMsg('Fichier trop lourd (8 Mo maximum).'); return; }
    setMsg('Envoi du document…');
    const chemin = `${lieu.id}/${Date.now()}-${nettoyer(fichier.name)}`;
    const { error } = await supabase.storage.from('verification-eglises').upload(chemin, fichier, { contentType: fichier.type });
    if (error) { setMsg(`Échec : ${error.message}`); return; }
    setDocs((d) => [...d, { nom: fichier.name, chemin }]); setMsg('');
  }

  async function envoyer(e) {
    e.preventDefault();
    setMsg('');
    if (docs.length === 0) { setMsg('Ajoutez au moins un document (attestation, statuts, lettre de reconnaissance, photo du lieu…).'); return; }
    setEnvoi(true);
    const ligne = {
      representant: f.representant.trim(), fonction: f.fonction.trim(), telephone: f.telephone.trim(), email: f.email.trim() || null,
      autorite: f.autorite.trim() || null, details: f.details.trim() || null, documents: docs, statut: 'en_attente',
    };
    const { error } = dem && dem.statut === 'a_completer'
      ? await supabase.from('demandes_verification').update(ligne).eq('id', dem.id)
      : await supabase.from('demandes_verification').insert({ ...ligne, lieu_id: lieu.id, demandeur: utilisateur.id });
    setEnvoi(false);
    if (error) { setMsg(`Échec : ${error.message}`); return; }
    setDocs([]); charger();
  }

  if (lieu.statut === 'verifie') {
    return <div className="encadre"><strong>✓ Église vérifiée.</strong> Le badge est affiché sur votre fiche. Pour toute modification importante (nom, responsable), contactez l’administration.</div>;
  }
  if (dem === undefined) return null;
  const peutEnvoyer = !dem || dem.statut === 'a_completer' || dem.statut === 'refusee' || dem.statut === 'approuvee';

  return (
    <div className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ fontSize: 18 }}>Obtenir le badge « Église vérifiée »</h3>
      <p className="discret" style={{ margin: 0 }}>Ce badge atteste uniquement que MYCHURCH Kongo a effectué ses contrôles. Il ne représente ni une reconnaissance de l’État ni une certification théologique. Vos documents restent privés : seule l’administration MYCHURCH Kongo les voit.</p>
      {dem ? (
        <div className="encadre"><strong>{ETATS[dem.statut]}</strong>{dem.note_admin ? <p style={{ margin: '6px 0 0' }}>Message de l’administration : {dem.note_admin}</p> : null}</div>
      ) : null}
      {peutEnvoyer ? (
        <form onSubmit={envoyer} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="champ"><label htmlFor="vr">Nom du représentant légal</label><input id="vr" required value={f.representant} onChange={(e) => setF({ ...f, representant: e.target.value })} /></div>
          <div className="champ"><label htmlFor="vf">Sa fonction (pasteur, évêque, président…)</label><input id="vf" required value={f.fonction} onChange={(e) => setF({ ...f, fonction: e.target.value })} /></div>
          <div className="champ"><label htmlFor="vt">Téléphone du responsable</label><input id="vt" required inputMode="tel" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></div>
          <div className="champ"><label htmlFor="ve">E-mail (facultatif)</label><input id="ve" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="champ"><label htmlFor="va">Reconnaissance par une autorité religieuse (facultatif)</label><input id="va" placeholder="Ex. Église du Christ au Congo, diocèse de…" value={f.autorite} onChange={(e) => setF({ ...f, autorite: e.target.value })} /></div>
          <div className="champ"><label htmlFor="vd">Informations sur l’organisation (facultatif)</label><textarea id="vd" placeholder="Dénomination, année de création, personnalité juridique, siège…" value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></div>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            <label className="bouton secondaire petit" style={{ cursor: 'pointer' }}>Ajouter un document (PDF ou photo)
              <input type="file" accept="application/pdf,image/*" style={{ display: 'none' }} onChange={ajouterDoc} />
            </label>
            {docs.map((d) => <span key={d.chemin} className="tag">{d.nom} <button type="button" aria-label={`Retirer ${d.nom}`} onClick={() => setDocs(docs.filter((x) => x.chemin !== d.chemin))} style={{ background: 'none', border: 0, cursor: 'pointer' }}>×</button></span>)}
          </div>
          <button className="bouton" type="submit" disabled={envoi}>{envoi ? '…' : dem && dem.statut === 'a_completer' ? 'Renvoyer le dossier' : 'Envoyer ma demande'}</button>
          {msg ? <span role="alert" className="discret">{msg}</span> : null}
        </form>
      ) : msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
