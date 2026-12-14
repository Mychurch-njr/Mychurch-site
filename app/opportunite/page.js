'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ouvrirConversation } from '@/lib/messagerie';
import { TYPES_OPP, AVERTISSEMENT } from '@/lib/opportunites';
import { lienSur } from '@/lib/securite';

function Detail() {
  const id = useSearchParams().get('id');
  const { t, locale } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [o, setO] = useState(undefined);
  const [cand, setCand] = useState(null);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState('');
  const [info, setInfo] = useState('');

  const charger = useCallback(async () => {
    const { data } = await supabase.from('opportunites').select('*').eq('id', id).maybeSingle();
    setO(data || null);
    if (utilisateur) { const c = await supabase.from('candidatures_opportunites').select('statut').eq('opportunite_id', id).eq('utilisateur', utilisateur.id).maybeSingle(); setCand(c.data || null); }
  }, [id, utilisateur]);
  useEffect(() => { if (supabase && id) charger(); }, [id, charger]);

  const connexion = () => { window.location.href = `/connexion?retour=${encodeURIComponent(`/opportunite?id=${id}`)}`; };
  async function postuler(e) {
    e.preventDefault(); setInfo('');
    const { error } = await supabase.from('candidatures_opportunites').insert({ opportunite_id: id, utilisateur: utilisateur.id, message: message.trim() || null });
    if (error) { setInfo(error.message); return; }
    setOuvert(false); charger();
  }
  async function retirer() { await supabase.from('candidatures_opportunites').delete().eq('opportunite_id', id).eq('utilisateur', utilisateur.id); charger(); }
  async function contacter() {
    try { window.location.href = `/conversation?id=${await ouvrirConversation(o.auteur)}`; } catch (e) { setInfo(e.message); }
  }
  async function signaler() {
    const { error } = await supabase.from('opportunites_signalements').insert({ opportunite_id: id, utilisateur: utilisateur.id });
    setInfo(error && !/duplicate/i.test(error.message) ? error.message : t('Merci, le signalement a été enregistré.'));
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (o === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (o === null) return <div className="conteneur section"><div className="vide">{t('Annonce introuvable.')} <Link href="/opportunites">{t('Retour aux annonces')}</Link></div></div>;
  const fermee = o.statut !== 'publiee' || (o.date_limite && new Date(`${o.date_limite}T23:59:59`) < new Date());
  const mienne = utilisateur && utilisateur.id === o.auteur;

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/opportunites" className="discret">← {t('Retour aux annonces')}</Link>
      <span className="discret">{t(TYPES_OPP[o.type])} · {o.organisation}{o.verifiee ? ` · ✓ ${t('Annonce vérifiée')}` : ''}</span>
      <h1 style={{ fontSize: 26 }}>{o.titre}</h1>
      <span className="discret">{[o.endroit, o.remuneration, o.date_limite ? `${t('Avant le')} ${new Date(`${o.date_limite}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}` : null].filter(Boolean).join(' · ')}</span>
      <p className="publication-texte" style={{ margin: 0 }}>{o.description}</p>
      {o.lien_externe ? <a className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} href={lienSur(o.lien_externe)} target="_blank" rel="noopener noreferrer">{t('Lien de l’annonce')}</a> : null}
      <div className="encadre">⚠️ {t(AVERTISSEMENT)}</div>
      {fermee ? <span className="tag" style={{ alignSelf: 'flex-start' }}>{t('Clôturée')}</span> : mienne ? <span className="discret">{t('Ceci est votre annonce.')} <Link href="/mes-annonces">{t('Gérer mes annonces')}</Link></span> : cand ? (
        <div className="ligne" style={{ flexWrap: 'wrap' }}><span className="tag tag-ok">{t('Candidature envoyée')}</span>{cand.statut === 'envoyee' ? <button type="button" className="bouton secondaire petit" onClick={retirer}>{t('Retirer ma candidature')}</button> : <span className="tag">{cand.statut}</span>}</div>
      ) : ouvert ? (
        <form onSubmit={postuler} className="ligne" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <p className="discret" style={{ margin: 0 }}>{t('Votre CV numérique sera transmis à l’annonceur avec votre message.')} <Link href="/mon-cv">{t('Modifier mon CV')}</Link></p>
          <textarea aria-label={t('Votre message')} maxLength={800} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('Présentez-vous en quelques mots')} style={{ minHeight: 90, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 15, background: 'var(--fond)', color: 'var(--texte)' }} />
          <div className="ligne"><button className="bouton petit" type="submit">{t('Envoyer ma candidature')}</button><button type="button" className="bouton secondaire petit" onClick={() => setOuvert(false)}>{t('Annuler')}</button></div>
        </form>
      ) : <button type="button" className="bouton" onClick={() => (utilisateur ? setOuvert(true) : connexion())}>{t('Postuler')}</button>}
      {!mienne ? <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="bouton secondaire petit" onClick={() => (utilisateur ? contacter() : connexion())}>{t('Écrire à l’annonceur')}</button>
        <button type="button" className="bouton secondaire petit" onClick={() => (utilisateur ? signaler() : connexion())}>{t('Signaler')}</button>
      </div> : null}
      {info ? <span role="status" className="discret">{info}</span> : null}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Detail /></Suspense>;
}
