'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { RELIGIONS } from '@/lib/outils';
import { NonConfigure } from '@/components/Elements';

const VIDE = { nom: '', religion_id: '', confession: '', ville: 'Kinshasa', commune: '', quartier: '', avenue: '', telephone: '', horaires: '', presentation: '' };

export default function Proposer() {
  const [f, setF] = useState(VIDE);
  const [responsable, setResponsable] = useState(true);
  const [etat, setEtat] = useState('saisie'); // saisie | envoi | envoye
  const [erreur, setErreur] = useState('');

  const maj = (cle) => (e) => setF({ ...f, [cle]: e.target.value });

  async function envoyer(e) {
    e.preventDefault();
    if (!f.nom.trim() || !f.religion_id || !f.ville.trim() || !f.commune.trim()) {
      setErreur('Renseignez le nom, la religion, la ville et la commune.');
      return;
    }
    setErreur('');
    setEtat('envoi');
    const propre = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
    const { data: sess } = await supabase.auth.getSession();
    const { error } = await supabase.from('propositions').insert({ ...propre, propose_par_responsable: responsable, auteur: sess.session?.user?.id ?? null });
    if (error) { setErreur(`L’envoi a échoué : ${error.message}`); setEtat('saisie'); return; }
    setEtat('envoye');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  if (etat === 'envoye') {
    return (
      <div className="conteneur section" style={{ maxWidth: 760 }}>
        <div className="panneau">
          <span className="tag tag-attente" style={{ alignSelf: 'flex-start' }}>En attente de vérification</span>
          <h1 style={{ fontSize: 26 }}>Merci, proposition reçue : {f.nom}</h1>
          <p className="discret" style={{ margin: 0 }}>
            Un modérateur va la contrôler (téléphone, puis documents et visite si nécessaire) avant de la publier.
          </p>
          <div className="ligne">
            <Link className="bouton petit" href="/recherche">Retour à la recherche</Link>
            <button className="bouton secondaire petit" type="button" onClick={() => { setF(VIDE); setEtat('saisie'); }}>Proposer un autre lieu</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 860 }}>
      <h1 style={{ fontSize: 30 }}>Proposer un lieu de culte</h1>
      <p className="discret">Chaque proposition est vérifiée avant d’apparaître sur MYCHURCH.</p>
      <form className="panneau" onSubmit={envoyer} noValidate>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="puces">
          <legend className="discret" style={{ marginBottom: 8, fontWeight: 600 }}>Vous êtes</legend>
          <button type="button" className="puce" aria-pressed={responsable} onClick={() => setResponsable(true)}>Responsable du lieu</button>
          <button type="button" className="puce" aria-pressed={!responsable} onClick={() => setResponsable(false)}>Fidèle ou visiteur</button>
        </fieldset>
        <div className="grille-form">
          <div className="champ plein"><label htmlFor="nom">Nom du lieu de culte *</label><input id="nom" value={f.nom} onChange={maj('nom')} required /></div>
          <div className="champ"><label htmlFor="religion">Religion *</label>
            <select id="religion" value={f.religion_id} onChange={maj('religion_id')} required>
              <option value="">Choisir…</option>
              {Object.entries(RELIGIONS).map(([id, r]) => <option key={id} value={id}>{r.nom}</option>)}
            </select>
          </div>
          <div className="champ"><label htmlFor="confession">Confession ou dénomination</label><input id="confession" value={f.confession} onChange={maj('confession')} placeholder="Ex. Pentecôtiste, sunnite…" /></div>
          <div className="champ"><label htmlFor="ville">Ville *</label><input id="ville" value={f.ville} onChange={maj('ville')} required /></div>
          <div className="champ"><label htmlFor="commune">Commune *</label><input id="commune" value={f.commune} onChange={maj('commune')} required /></div>
          <div className="champ"><label htmlFor="quartier">Quartier</label><input id="quartier" value={f.quartier} onChange={maj('quartier')} /></div>
          <div className="champ"><label htmlFor="avenue">Avenue ou rue, numéro</label><input id="avenue" value={f.avenue} onChange={maj('avenue')} /></div>
          <div className="champ"><label htmlFor="telephone">Téléphone du lieu</label><input id="telephone" type="tel" value={f.telephone} onChange={maj('telephone')} placeholder="+243…" /></div>
          <div className="champ"><label htmlFor="horaires">Horaires</label><input id="horaires" value={f.horaires} onChange={maj('horaires')} placeholder="Ex. dim. 9 h" /></div>
          <div className="champ plein"><label htmlFor="presentation">Présentation</label><textarea id="presentation" value={f.presentation} onChange={maj('presentation')} /></div>
        </div>
        {erreur ? <p className="erreur" style={{ margin: 0 }}>{erreur}</p> : null}
        <div className="ligne">
          <button className="bouton" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Envoi…' : 'Envoyer la proposition'}</button>
          <span className="discret">* champs obligatoires</span>
        </div>
      </form>
    </div>
  );
}
