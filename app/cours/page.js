'use client';

import { IcWA } from '@/components/Icones';
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import { useLangue } from '@/lib/i18n';
import { NIVEAUX } from '@/lib/formations';

function Cours() {
  const id = useSearchParams().get('id');
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [cours, setCours] = useState(undefined);
  const [lecons, setLecons] = useState([]);
  const [faites, setFaites] = useState(new Set());
  const [quiz, setQuiz] = useState(null);
  const [reponses, setReponses] = useState({});
  const [resultat, setResultat] = useState(null);
  const [res, setRes] = useState(null);   // résultat enregistré
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const [c, l] = await Promise.all([
      supabase.from('cours').select('id, titre, domaine, niveau, description, seuil, lieu_id, lieux(nom)').eq('id', id).maybeSingle(),
      supabase.from('lecons').select('*').eq('cours_id', id).order('ordre').order('cree_le'),
    ]);
    setCours(c.data || null); setLecons(l.data || []);
    if (utilisateur) {
      const [p, r] = await Promise.all([
        supabase.from('progression_lecons').select('lecon_id'),
        supabase.from('resultats_quiz').select('*').eq('cours_id', id).maybeSingle(),
      ]);
      setFaites(new Set((p.data || []).map((x) => x.lecon_id))); setRes(r.data || null);
    }
  }, [id, utilisateur]);
  useEffect(() => { if (supabase && id && charge) charger(); }, [charge, id, charger]);

  async function terminer(l) {
    if (!utilisateur) { window.location.href = `/connexion?retour=${encodeURIComponent(`/cours?id=${id}`)}`; return; }
    if (faites.has(l.id)) await supabase.from('progression_lecons').delete().eq('lecon_id', l.id).eq('utilisateur', utilisateur.id);
    else await supabase.from('progression_lecons').insert({ utilisateur: utilisateur.id, lecon_id: l.id });
    charger();
  }
  async function ouvrirQuiz() {
    setMsg(''); setResultat(null); setReponses({});
    const { data, error } = await supabase.rpc('quiz_cours', { p_cours: id });
    if (error) { setMsg(error.message); return; }
    setQuiz(data || []);
  }
  async function envoyerQuiz(e) {
    e.preventDefault(); setMsg('');
    const { data, error } = await supabase.rpc('soumettre_quiz', { p_cours: id, p_reponses: reponses });
    if (error) { setMsg(error.message); return; }
    setResultat(data[0]); setQuiz(null); charger();
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (cours === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (cours === null) return <div className="conteneur section"><div className="vide">{t('Cours introuvable.')} <Link href="/formations">{t('Retour aux formations')}</Link></div></div>;
  const toutFait = lecons.length > 0 && lecons.every((l) => faites.has(l.id));

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Link href="/formations" className="discret">← {t('Retour aux formations')}</Link>
      <span className="discret">{cours.lieux ? cours.lieux.nom : 'Académie MYCHURCH Kongo'} · {t(cours.domaine)} · {t(NIVEAUX[cours.niveau])}</span>
      <h1 style={{ fontSize: 26 }}>{cours.titre}</h1>
      {cours.description ? <p style={{ margin: 0 }}>{cours.description}</p> : null}
      <div className="liste">
        {lecons.map((l, i) => (
          <details key={l.id} className="pliant">
            <summary>{faites.has(l.id) ? '✓ ' : ''}{i + 1}. {l.titre}</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {l.media_url ? <LecteurMedia url={l.media_url} titre={l.titre} /> : null}
              {l.contenu ? <p className="publication-texte" style={{ margin: 0 }}>{l.contenu}</p> : null}
              {l.document_url ? <a className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} href={l.document_url} target="_blank" rel="noopener noreferrer"><IcWA n="document" t={16} /> {t('Document pédagogique')}</a> : null}
              <button type="button" className={`bouton petit ${faites.has(l.id) ? 'secondaire' : ''}`} style={{ alignSelf: 'flex-start' }} onClick={() => terminer(l)}>{faites.has(l.id) ? t('Marquer comme non terminée') : t('Marquer comme terminée')}</button>
            </div>
          </details>
        ))}
        {lecons.length === 0 ? <p className="discret">{t('Aucune leçon pour le moment.')}</p> : null}
      </div>
      {utilisateur && lecons.length ? <span className="discret">{t('Progression')} : {lecons.filter((l) => faites.has(l.id)).length}/{lecons.length}</span> : null}

      {res && res.reussi ? (
        <div className="verif ok"><strong><IcWA n="diplome" t={18} /> {t('Cours réussi')} ({res.meilleur} %)</strong> <Link className="bouton petit" href={`/certificat?c=${res.code}`}>{t('Voir mon certificat')}</Link></div>
      ) : null}
      {resultat ? (
        <div className={`verif ${resultat.reussi ? 'ok' : 'attente'}`} role="status">
          <strong>{resultat.reussi ? <><IcWA n="diplome" t={18} /> {t('Réussi')}</> : t('Pas encore réussi')} : {resultat.score} % ({t('seuil')} {resultat.seuil} %)</strong>
          {resultat.reussi ? <> <Link className="bouton petit" href={`/certificat?c=${resultat.code}`}>{t('Voir mon certificat')}</Link></> : <p style={{ margin: '6px 0 0' }}>{t('Relisez les leçons puis réessayez.')}</p>}
        </div>
      ) : null}

      {quiz ? (
        <form onSubmit={envoyerQuiz} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ fontSize: 20 }}>{t('Quiz')}</h2>
          {quiz.map((q, i) => (
            <fieldset key={q.id} style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <legend style={{ fontWeight: 600, marginBottom: 6 }}>{i + 1}. {q.question}</legend>
              {q.options.map((o, k) => (
                <label key={k} className="ligne" style={{ gap: 8 }}><input type="radio" name={q.id} checked={reponses[q.id] === k} onChange={() => setReponses({ ...reponses, [q.id]: k })} /> {o}</label>
              ))}
            </fieldset>
          ))}
          <button className="bouton" type="submit" disabled={Object.keys(reponses).length < quiz.length}>{t('Valider mes réponses')}</button>
        </form>
      ) : (
        utilisateur ? (
          toutFait && !(res && res.reussi) ? <button type="button" className="bouton" onClick={ouvrirQuiz}>{res ? t('Repasser le quiz') : t('Passer le quiz')}</button>
            : !toutFait && lecons.length ? <p className="discret" style={{ margin: 0 }}>{t('Terminez toutes les leçons pour débloquer le quiz.')}</p> : null
        ) : <div className="encadre ligne entre"><span>{t('Connectez-vous pour suivre votre progression et obtenir un certificat.')}</span><Link className="bouton petit" href={`/connexion?retour=${encodeURIComponent(`/cours?id=${id}`)}`}>{t('Se connecter')}</Link></div>
      )}
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Cours /></Suspense>;
}
