'use client';

import PhotoAgrandie from '@/components/PhotoAgrandie';
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { CATEGORIES_ARTICLE, TYPES_MEDIA } from '@/lib/actualites';

function Initiales({ nom, taille }) {
  return <span style={{ width: taille, height: taille, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--marque, #16348C)', color: '#fff', fontWeight: 800, fontSize: taille / 2.4, flex: 'none' }}>{(nom || '?').trim().slice(0, 2).toUpperCase()}</span>;
}
function Logo({ m, taille }) {
  return m.logo_url
    ? <img src={m.logo_url} alt="" style={{ width: taille, height: taille, borderRadius: '50%', objectFit: 'cover', flex: 'none', background: '#fff' }} />
    : <Initiales nom={m.nom} taille={taille} />;
}

function PageMedia() {
  const id = useSearchParams().get('id');
  const { t, langue, locale } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [m, setM] = useState(undefined);
  const [articles, setArticles] = useState([]);
  const [onglet, setOnglet] = useState('tous');
  const [plus, setPlus] = useState(false);
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);

  const charger = useCallback(async () => {
    const r = await supabase.rpc('page_media', { p_id: id });
    setM((r.data && r.data[0]) || null);
  }, [id]);
  useEffect(() => { if (supabase && id) charger(); }, [id, charger, utilisateur]);
  useEffect(() => {
    if (!supabase || !id) return;
    supabase.from('articles').select('id, titre, resume, categorie, photo_url, media_url, publie_le').eq('media_id', id).eq('statut', 'publie').order('publie_le', { ascending: false }).limit(60)
      .then(({ data }) => setArticles(data || []), () => setArticles([]));
  }, [id]);

  async function suivre() {
    if (!utilisateur) { window.location.href = `/connexion?retour=${encodeURIComponent(`/media?id=${id}`)}`; return; }
    setOccupe(true);
    const { error } = m.suis
      ? await supabase.from('media_abonnes').delete().eq('media_id', id).eq('utilisateur', utilisateur.id)
      : await supabase.from('media_abonnes').insert({ media_id: id, utilisateur: utilisateur.id });
    setOccupe(false);
    if (error && !/duplicate/i.test(error.message)) { setInfo(error.message); return; }
    setM({ ...m, suis: !m.suis, nb_abonnes: m.nb_abonnes + (m.suis ? -1 : 1) });
  }
  async function partager() {
    const url = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: m.nom, url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(url); setInfo(t('Lien copié')); } catch { setInfo(url); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (m === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (m === null) return <div className="conteneur section"><div className="vide">{t('Page introuvable.')} <Link href="/actualites">{t('Retour aux actualités')}</Link></div></div>;

  const proprio = utilisateur && utilisateur.id === m.proprietaire;
  const photos = articles.filter((a) => a.photo_url);
  const videos = articles.filter((a) => a.media_url);
  const liste = onglet === 'photos' ? photos : onglet === 'videos' ? videos : articles;
  const desc = m.description || '';

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', paddingBottom: 40 }}>
      <div style={{ position: 'relative', zIndex: 0, aspectRatio: '16 / 6', background: m.couverture_url ? `center / cover no-repeat url(${m.couverture_url})` : 'linear-gradient(135deg, #16348C, #2A4BC0)' }}>
        {m.couverture_url ? <PhotoAgrandie src={m.couverture_url} style={{ position: 'absolute', inset: 0 }}><span style={{ display: 'block', width: '100%', height: '100%', minHeight: 100 }} /></PhotoAgrandie> : null}
        <Link href="/actualites" aria-label={t('Retour aux actualités')} style={{ position: 'absolute', zIndex: 2, top: 10, left: 10, background: 'rgba(0,0,0,.45)', color: '#fff', borderRadius: 999, padding: '4px 12px', textDecoration: 'none' }}>←</Link>
      </div>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 12, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', marginTop: -48 }}>
          <PhotoAgrandie src={m.logo_url} style={{ display: 'inline-block', border: '4px solid var(--fond, #0b1020)', borderRadius: '50%', lineHeight: 0, background: 'var(--fond, #0b1020)', flex: 'none' }}><Logo m={m} taille={92} /></PhotoAgrandie>
          <div style={{ minWidth: 0, paddingBottom: 6 }}>
            <h1 style={{ fontSize: 22, margin: 0, lineHeight: 1.2 }}>{m.nom}{m.de_confiance ? <span title={t('Média de confiance')} style={{ color: '#1877F2' }}> ✓</span> : null}</h1>
          </div>
        </div>
        <div>
          <div className="discret">{t(TYPES_MEDIA[m.type])}</div>
          <div style={{ marginTop: 2 }}><strong>{m.nb_abonnes}</strong> {t('abonnés')} · <strong>{m.nb_articles}</strong> {t('articles')}</div>
        </div>
        {desc ? <p style={{ margin: 0 }}>{plus || desc.length <= 140 ? desc : `${desc.slice(0, 140)}… `}{desc.length > 140 ? <button type="button" className="discret" style={{ background: 'none', border: 0, fontWeight: 700, cursor: 'pointer' }} onClick={() => setPlus(!plus)}>{plus ? t('Voir moins') : t('Voir plus')}</button> : null}</p> : null}
        <div style={{ display: 'grid', gap: 8 }}>
          {proprio
            ? <Link className="bouton" style={{ textAlign: 'center' }} href="/espace-media">{t('Gérer ma page et publier')}</Link>
            : <button type="button" className={`bouton ${m.suis ? 'secondaire' : ''}`} disabled={occupe} onClick={suivre}>{m.suis ? `✓ ${t('Abonné')}` : t('S’abonner')}</button>}
          <div className="ligne" style={{ gap: 8 }}>
            {m.site_url ? <a className="bouton secondaire" style={{ flex: 1, textAlign: 'center' }} href={m.site_url} target="_blank" rel="noopener noreferrer">{t('Site web')}</a> : null}
            <button type="button" className="bouton secondaire" style={{ flex: 1 }} onClick={partager}>{t('Partager')}</button>
          </div>
          {info ? <span role="status" className="discret">{info}</span> : null}
        </div>

        <div role="tablist" style={{ borderTop: '1px solid var(--trait, #ddd)', display: 'flex', gap: 4, overflowX: 'auto', whiteSpace: 'nowrap', margin: '0 -16px', padding: '4px 16px 0' }}>
          {[['tous', 'Tous'], ['photos', 'Photos'], ['videos', 'Vidéos et audio'], ['apropos', 'À propos']].map(([k, nom]) => (
            <button key={k} type="button" role="tab" aria-selected={onglet === k} onClick={() => setOnglet(k)} style={{ background: 'none', border: 0, borderBottom: onglet === k ? '3px solid #1877F2' : '3px solid transparent', color: onglet === k ? '#1877F2' : 'inherit', fontWeight: 700, fontSize: 15, padding: '12px 14px', cursor: 'pointer', flex: 'none' }}>{t(nom)}</button>
          ))}
        </div>

        {onglet === 'apropos' ? (
          <div className="panneau" style={{ display: 'grid', gap: 8 }}>
            <strong>{t('En un coup d’œil')}</strong>
            {m.ville ? <span>📍 {m.ville}</span> : null}
            {m.langues ? <span>🗣 {t('Parle')} {m.langues}</span> : null}
            {m.telephone ? <span>📞 {m.telephone}</span> : null}
            {m.site_url ? <span>🔗 <a href={m.site_url} target="_blank" rel="noopener noreferrer">{m.site_url.replace(/^https?:\/\//, '')}</a></span> : null}
            <span>📅 {t('Page créée le')} {new Date(m.cree_le).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            {desc ? <p style={{ margin: 0 }}>{desc}</p> : null}
          </div>
        ) : onglet === 'photos' ? (
          photos.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>{photos.map((a) => <Link key={a.id} href={`/article?id=${a.id}`}><img src={a.photo_url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover' }} /></Link>)}</div> : <div className="vide">{t('Aucune photo pour le moment.')}</div>
        ) : liste.length ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {onglet === 'tous' && (m.ville || m.langues || m.site_url) ? (
              <div className="panneau" style={{ display: 'grid', gap: 6 }}>
                <strong style={{ fontSize: 18 }}>{t('En un coup d’œil')}</strong>
                {m.ville ? <span>📍 {m.ville}</span> : null}
                {m.langues ? <span>🗣 {t('Parle')} {m.langues}</span> : null}
                {m.site_url ? <span>🔗 <a href={m.site_url} target="_blank" rel="noopener noreferrer">{m.site_url.replace(/^https?:\/\//, '')}</a></span> : null}
                <button type="button" className="bouton secondaire petit" style={{ justifySelf: 'start' }} onClick={() => setOnglet('apropos')}>{t('Voir tout')}</button>
              </div>
            ) : null}
            {liste.map((a) => (
              <article key={a.id} className="panneau" style={{ display: 'grid', gap: 8, padding: 12 }}>
                <div className="ligne" style={{ gap: 10 }}>
                  <Logo m={m} taille={40} />
                  <span><strong>{m.nom}</strong><br /><span className="discret">{ilYa(a.publie_le, langue)} · {t(CATEGORIES_ARTICLE[a.categorie])}{a.media_url ? ' · ▶' : ''}</span></span>
                </div>
                <Link href={`/article?id=${a.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 6 }}>
                  <strong style={{ fontSize: 17 }}>{a.titre}</strong>
                  {a.resume ? <span>{a.resume}</span> : null}
                  {a.photo_url ? <img src={a.photo_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 12 }} /> : null}
                </Link>
                <Link className="bouton secondaire petit" style={{ justifySelf: 'start' }} href={`/article?id=${a.id}`}>{t('Lire la suite')}</Link>
              </article>
            ))}
          </div>
        ) : <div className="vide">{t('Aucune publication pour le moment.')}</div>}
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><PageMedia /></Suspense>;
}
