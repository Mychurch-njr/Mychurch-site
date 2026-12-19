'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';

const VIDE = { nom: '', religion_id: 'chr', confession: '', ville: 'Kinshasa', commune: '', quartier: '', avenue: '', telephone: '', horaires: '', presentation: '' };

export default function Proposer() {
  const { t } = useLangue();
  const [f, setF] = useState(VIDE);
  const [responsable, setResponsable] = useState(true);
  const [etat, setEtat] = useState('saisie'); // saisie | envoi | envoye
  const [erreur, setErreur] = useState('');

  const maj = (cle) => (e) => setF({ ...f, [cle]: e.target.value });

  async function envoyer(e) {
    e.preventDefault();
    if (!f.nom.trim() || !f.ville.trim() || !f.commune.trim()) {
      setErreur(t('Renseignez le nom, la ville et la commune.'));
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
          <span className="tag tag-attente" style={{ alignSelf: 'flex-start' }}>{t('En attente de vérification')}</span>
          <h1 style={{ fontSize: 26 }}>{t('Merci, proposition reçue :')} {f.nom}</h1>
          <p className="discret" style={{ margin: 0 }}>
            {t('Un modérateur va la contrôler (téléphone, puis documents et visite si nécessaire) avant de la publier.')}
          </p>
          <div className="ligne">
            <Link className="bouton petit" href="/recherche">{t('Retour à la recherche')}</Link>
            <button className="bouton secondaire petit" type="button" onClick={() => { setF(VIDE); setEtat('saisie'); }}>{t('Proposer un autre lieu')}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 860 }}>
      <h1 style={{ fontSize: 30 }}>{t('Proposer un lieu de culte')}</h1>
      <p className="discret">{t('Chaque proposition est vérifiée avant d’apparaître sur MYCHURCH Kongo.')}</p>
      <form className="panneau" onSubmit={envoyer} noValidate>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="puces">
          <legend className="discret" style={{ marginBottom: 8, fontWeight: 600 }}>{t('Vous êtes')}</legend>
          <button type="button" className="puce" aria-pressed={responsable} onClick={() => setResponsable(true)}>{t('Responsable du lieu')}</button>
          <button type="button" className="puce" aria-pressed={!responsable} onClick={() => setResponsable(false)}>{t('Fidèle ou visiteur')}</button>
        </fieldset>
        <div className="grille-form">
          <div className="champ plein"><label htmlFor="nom">{t('Nom du lieu de culte *')}</label><input id="nom" value={f.nom} onChange={maj('nom')} required /></div>
          <div className="champ"><label htmlFor="confession">{t('Confession ou dénomination')}</label><input id="confession" value={f.confession} onChange={maj('confession')} placeholder={t('Ex. Catholique, Protestante, Pentecôtiste…')} /></div>
          <div className="champ"><label htmlFor="ville">{t('Ville *')}</label><input id="ville" value={f.ville} onChange={maj('ville')} required /></div>
          <div className="champ"><label htmlFor="commune">{t('Commune *')}</label><input id="commune" value={f.commune} onChange={maj('commune')} required /></div>
          <div className="champ"><label htmlFor="quartier">{t('Quartier')}</label><input id="quartier" value={f.quartier} onChange={maj('quartier')} /></div>
          <div className="champ"><label htmlFor="avenue">{t('Avenue ou rue, numéro')}</label><input id="avenue" value={f.avenue} onChange={maj('avenue')} /></div>
          <div className="champ"><label htmlFor="telephone">{t('Téléphone du lieu')}</label><input id="telephone" type="tel" value={f.telephone} onChange={maj('telephone')} placeholder="+243…" /></div>
          <div className="champ"><label htmlFor="horaires">{t('Horaires')}</label><input id="horaires" value={f.horaires} onChange={maj('horaires')} placeholder={t('Ex. dim. 9 h')} /></div>
          <div className="champ plein"><label htmlFor="presentation">{t('Présentation')}</label><textarea id="presentation" value={f.presentation} onChange={maj('presentation')} /></div>
        </div>
        {erreur ? <p className="erreur" style={{ margin: 0 }}>{erreur}</p> : null}
        <div className="ligne">
          <button className="bouton" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? t('Envoi…') : t('Envoyer la proposition')}</button>
          <span className="discret">{t('* champs obligatoires')}</span>
        </div>
      </form>
    </div>
  );
}
