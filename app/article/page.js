'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import { useLangue } from '@/lib/i18n';
import { CATEGORIES_ARTICLE } from '@/lib/actualites';
import InteractionsArticle from '@/components/InteractionsArticle';
import { statsArticles } from '@/lib/mediaSocial';

function Article() {
  const id = useSearchParams().get('id');
  const { t, locale } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [a, setA] = useState(undefined);
  const [info, setInfo] = useState('');
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!supabase || !id) return;
    supabase.from('articles').select('*, organes_media(nom, type, de_confiance, site_url)').eq('id', id).eq('statut', 'publie').maybeSingle()
      .then(({ data }) => { setA(data || null); if (data) supabase.rpc('compter_vue_article', { p_article: id }).then(() => {}, () => {}); }, () => setA(null));
    statsArticles([id]).then((x) => setStats(x[id] || null), () => setStats(null));
  }, [id]);

  async function signaler() {
    if (!utilisateur) { window.location.href = `/connexion?retour=${encodeURIComponent(`/article?id=${id}`)}`; return; }
    const { error } = await supabase.from('articles_signalements').insert({ article_id: id, utilisateur: utilisateur.id });
    setInfo(error && !/duplicate/i.test(error.message) ? error.message : t('Merci, le signalement a été enregistré.'));
  }
  async function partager() {
    const url = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: a.titre, url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(url); setInfo(t('Lien copié')); } catch { setInfo(url); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (a === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (a === null) return <div className="conteneur section"><div className="vide">{t('Article introuvable.')} <Link href="/actualites">{t('Retour aux actualités')}</Link></div></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/actualites" className="discret">← {t('Retour aux actualités')}</Link>
      <span className="discret">{t(CATEGORIES_ARTICLE[a.categorie])} · <Link href={`/media?id=${a.media_id}`}>{a.organes_media.nom}{a.organes_media.de_confiance ? ' ✓' : ''}</Link> · {new Date(a.publie_le).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
      <h1 style={{ fontSize: 26 }}>{a.titre}</h1>
      {a.photo_url ? <img src={a.photo_url} alt="" style={{ width: '100%', borderRadius: 14 }} /> : null}
      {a.media_url ? <LecteurMedia url={a.media_url} titre={a.titre} /> : null}
      {a.resume ? <p style={{ margin: 0, fontWeight: 600 }}>{a.resume}</p> : null}
      {a.contenu ? <p className="publication-texte" style={{ margin: 0 }}>{a.contenu}</p> : null}
      {a.source_url ? <a className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} href={a.source_url} target="_blank" rel="noopener noreferrer">{t('Source')}</a> : null}
      <div className="ligne">
        <button type="button" className="bouton secondaire petit" onClick={partager}>{t('Partager')}</button>
        <button type="button" className="bouton secondaire petit" onClick={signaler}>{t('Signaler')}</button>
      </div>
      <InteractionsArticle article={a} stats={stats} utilisateur={utilisateur} ouvert />
      {info ? <span role="status" className="discret">{info}</span> : null}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Article /></Suspense>;
}
