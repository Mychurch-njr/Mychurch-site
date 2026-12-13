'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { CATEGORIES_MISSION, STATUTS_CANDIDATURE, dateCourte } from '@/lib/missions';

function CarteMission({ m, utilisateur, onChange }) {
  const { t, locale } = useLangue();
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState('');
  const [msg, setMsg] = useState('');
  const complet = m.places != null && m.pris >= m.places;

  async function postuler(e) {
    e.preventDefault(); setMsg('');
    if (!utilisateur) { window.location.href = '/connexion?retour=/missions'; return; }
    const { error } = await supabase.from('candidatures').insert({ mission_id: m.id, utilisateur: utilisateur.id, message: message.trim() || null });
    if (error) { setMsg(error.message); return; }
    setOuvert(false); onChange();
  }
  async function retirer() {
    await supabase.from('candidatures').delete().eq('mission_id', m.id).eq('utilisateur', utilisateur.id); onChange();
  }

  return (
    <article className="publication">
      <span className="discret">{t(CATEGORIES_MISSION[m.categorie])}</span>
      <h2 style={{ fontSize: 18 }}>{m.titre}</h2>
      <Link href={`/lieu?id=${m.lieu_id}`} className="discret">{m.lieu_nom}{m.lieu_verifie ? ' ✓' : ''}</Link>
      <span className="discret">{[m.endroit, m.debut ? `${dateCourte(m.debut, locale)}${m.fin ? ` → ${dateCourte(m.fin, locale)}` : ''}` : null, m.places ? `${m.pris}/${m.places} ${t('places')}` : null].filter(Boolean).join(' · ')}</span>
      {m.description ? <p className="publication-texte">{m.description}</p> : null}
      {m.competences ? <span><strong>{t('Compétences recherchées')} :</strong> {m.competences}</span> : null}
      {m.ma_candidature ? (
        <div className="ligne" style={{ flexWrap: 'wrap' }}>
          <span className="tag tag-ok">{t(STATUTS_CANDIDATURE[m.ma_candidature])}</span>
          {m.ma_candidature === 'en_attente' ? <button type="button" className="bouton secondaire petit" onClick={retirer}>{t('Retirer ma candidature')}</button> : null}
          {m.ma_candidature === 'terminee' ? <Link className="bouton petit" href={`/attestation?m=${m.id}&u=${utilisateur.id}`}>{t('Mon attestation')}</Link> : null}
        </div>
      ) : complet ? <span className="tag">{t('Complet')}</span> : (
        ouvert ? (
          <form onSubmit={postuler} className="ligne" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <textarea aria-label={t('Votre message')} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('Pourquoi souhaitez-vous participer ? (facultatif)')} style={{ minHeight: 70, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 15, background: 'var(--fond)', color: 'var(--texte)' }} />
            <div className="ligne"><button className="bouton petit" type="submit">{t('Envoyer ma candidature')}</button><button type="button" className="bouton secondaire petit" onClick={() => setOuvert(false)}>{t('Annuler')}</button></div>
          </form>
        ) : <button type="button" className="bouton petit" style={{ alignSelf: 'flex-start' }} onClick={() => (utilisateur ? setOuvert(true) : (window.location.href = '/connexion?retour=/missions'))}>{t('Je veux participer')}</button>
      )}
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </article>
  );
}

export default function Missions() {
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [cat, setCat] = useState('');
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');
  const [comp, setComp] = useState({ competences: '', disponibilites: '' });
  const [msgComp, setMsgComp] = useState('');

  const recharger = useCallback(async () => {
    const { data, error } = await supabase.rpc('missions_ouvertes', { p_categorie: cat || null, p_limite: 60 });
    if (error) { setErreur(error.message); setListe([]); return; }
    setErreur(''); setListe(data || []);
  }, [cat]);
  useEffect(() => { if (supabase && charge) { setListe(null); recharger(); } }, [charge, recharger, utilisateur]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('competences_benevole').select('competences, disponibilites').eq('utilisateur', utilisateur.id).maybeSingle()
      .then(({ data }) => { if (data) setComp({ competences: data.competences || '', disponibilites: data.disponibilites || '' }); });
  }, [utilisateur]);

  async function enregistrerComp(e) {
    e.preventDefault();
    const { error } = await supabase.from('competences_benevole').upsert({ utilisateur: utilisateur.id, competences: comp.competences.trim() || null, disponibilites: comp.disponibilites.trim() || null, maj_le: new Date().toISOString() });
    setMsgComp(error ? error.message : t('Profil de compétences enregistré.'));
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Bénévolat et missions')}</h1>
      <p className="discret" style={{ margin: 0 }}>{t('Les églises proposent des missions : proposez votre aide et suivez votre participation.')}</p>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={`bouton petit ${cat === '' ? '' : 'secondaire'}`} onClick={() => setCat('')}>{t('Toutes')}</button>
        {Object.entries(CATEGORIES_MISSION).map(([k, nom]) => <button key={k} type="button" className={`bouton petit ${cat === k ? '' : 'secondaire'}`} onClick={() => setCat(k)}>{t(nom)}</button>)}
      </div>
      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">{liste.map((m) => <CarteMission key={m.id} m={m} utilisateur={utilisateur} onChange={recharger} />)}</div>
      ) : <div className="vide">{t('Aucune mission ouverte pour le moment.')}</div>}

      {utilisateur ? (
        <form onSubmit={enregistrerComp} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>{t('Mon profil de compétences')}</h2>
          <p className="discret" style={{ margin: 0 }}>{t('Visible uniquement par les églises auprès desquelles vous postulez.')}</p>
          <div className="champ"><label htmlFor="comp">{t('Compétences')}</label><textarea id="comp" maxLength={500} value={comp.competences} onChange={(e) => setComp({ ...comp, competences: e.target.value })} placeholder={t('Enseignement, santé, informatique, musique, cuisine…')} /></div>
          <div className="champ"><label htmlFor="dispo">{t('Disponibilités')}</label><input id="dispo" maxLength={300} value={comp.disponibilites} onChange={(e) => setComp({ ...comp, disponibilites: e.target.value })} placeholder={t('Week-ends, vacances…')} /></div>
          <button className="bouton petit" type="submit" style={{ alignSelf: 'flex-start' }}>{t('Enregistrer')}</button>
          {msgComp ? <span role="status" className="discret">{msgComp}</span> : null}
        </form>
      ) : null}
    </div>
  );
}
