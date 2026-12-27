'use client';

import EnteteProfil from '@/components/EnteteProfil';
import ChangerImageMedia from '@/components/ChangerImageMedia';
import LecteurMedia from '@/components/LecteurMedia';
import AlbumsMedia from '@/components/AlbumsMedia';
import DirectProgramme from '@/components/DirectProgramme';
import MessagerieMedia from '@/components/MessagerieMedia';
import CloucheMedia from '@/components/CloucheMedia';
import DonMedia from '@/components/DonMedia';
import EncartPub from '@/components/EncartPub';
import AvisMedia, { Etoiles } from '@/components/AvisMedia';
import InteractionsArticle from '@/components/InteractionsArticle';
import { statsArticles, estAudio, estVideo } from '@/lib/mediaSocial';
import Icone from '@/components/Icones';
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
  const params = useSearchParams();
  const id = params.get('id');
  const ongletUrl = params.get('onglet');
  const { t, langue, locale } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [m, setM] = useState(undefined);
  const [articles, setArticles] = useState([]);
  const [onglet, setOnglet] = useState('tous');
  const [plus, setPlus] = useState(false);
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [modifImg, setModifImg] = useState(null);   // 'couverture' | 'logo'
  const [perso, setPerso] = useState(false);
  const [series, setSeries] = useState([]);
  const [serieFiltre, setSerieFiltre] = useState('');
  const [stats, setStats] = useState({});
  const [directEnCours, setDirectEnCours] = useState(null);
  const [resumeAvis, setResumeAvis] = useState(null);
  const [boite, setBoite] = useState(false);
  const [donOuvert, setDonOuvert] = useState(false);
  const [donsActifs, setDonsActifs] = useState(false);
  useEffect(() => {
    if (!supabase || !id) return;
    supabase.rpc('dons_actifs_media', { p_media: id }).then(({ data }) => setDonsActifs(!!data), () => setDonsActifs(false));
  }, [id]);
  const [monRole, setMonRole] = useState(null);
  useEffect(() => { if (params.get('message') === '1') setBoite(true); }, [params]);
  useEffect(() => {
    if (!supabase || !id || !utilisateur) { setMonRole(null); return; }
    supabase.rpc('role_media', { p_media: id }).then(({ data }) => setMonRole(data || null), () => setMonRole(null));
  }, [id, utilisateur]);
  useEffect(() => { if (ongletUrl === 'direct' || ongletUrl === 'avis') setOnglet(ongletUrl); }, [ongletUrl]);
  useEffect(() => {
    if (!supabase || !id) return;
    supabase.rpc('activer_articles_programmes').then(() => {}, () => {});
    supabase.rpc('avis_resume', { p_media: id }).then(({ data }) => setResumeAvis((data && data[0]) || null), () => setResumeAvis(null));
  }, [id]);
  useEffect(() => {
    if (!supabase || !id) return;
    supabase.from('media_directs').select('id, titre').eq('media_id', id).eq('statut', 'en_cours').limit(1)
      .then(({ data }) => setDirectEnCours((data && data[0]) || null), () => setDirectEnCours(null));
  }, [id, onglet]);

  const charger = useCallback(async () => {
    const r = await supabase.rpc('page_media', { p_id: id });
    setM((r.data && r.data[0]) || null);
  }, [id]);
  useEffect(() => { if (supabase && id) charger(); }, [id, charger, utilisateur]);
  useEffect(() => {
    if (!supabase || !id) return;
    supabase.from('articles').select('id, titre, resume, categorie, photo_url, media_url, publie_le, serie_id').eq('media_id', id).eq('statut', 'publie').order('publie_le', { ascending: false }).limit(60)
      .then(async ({ data, error }) => {
        // avant l'exécution du SQL 085, la colonne serie_id n'existe pas : on relit sans elle
        let liste = data;
        if (error) { const r = await supabase.from('articles').select('id, titre, resume, categorie, photo_url, media_url, publie_le').eq('media_id', id).eq('statut', 'publie').order('publie_le', { ascending: false }).limit(60); liste = r.data; }
        setArticles(liste || []);
        statsArticles((liste || []).map((x) => x.id)).then(setStats, () => setStats({}));
      }, () => setArticles([]));
    supabase.from('media_series').select('id, titre').eq('media_id', id).order('cree_le').then(({ data }) => setSeries(data || []), () => setSeries([]));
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
  async function majPage(champs) {
    const { error } = await supabase.from('organes_media').update(champs).eq('id', id);
    if (error) { setInfo(error.message); return false; }
    setM((x) => ({ ...x, ...champs })); return true;
  }
  function epingler(a) {
    const actuelles = (m.epingles || []).filter((x) => articles.some((y) => y.id === x));
    if (actuelles.includes(a.id)) { majPage({ epingles: actuelles.filter((x) => x !== a.id) }); return; }
    if (actuelles.length >= 3) { setInfo(t('Trois publications épinglées au maximum. Désépinglez-en une d’abord.')); return; }
    majPage({ epingles: [...actuelles, a.id] });
  }
  function vedette(a) { majPage({ vedette_id: m.vedette_id === a.id ? null : a.id }); }
  function basculerOnglet(k) {
    const masques = m.onglets_masques || [];
    if (!masques.includes(k) && onglet === k) setOnglet('tous');
    majPage({ onglets_masques: masques.includes(k) ? masques.filter((x) => x !== k) : [...masques, k] });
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
  const videos = articles.filter(estVideo);
  const audios = articles.filter(estAudio);
  const masques = m.onglets_masques || [];
  const epingleesIds = (m.epingles || []).filter((x) => articles.some((y) => y.id === x));
  const epinglees = epingleesIds.map((x) => articles.find((y) => y.id === x));
  const enVedette = m.vedette_id ? articles.find((y) => y.id === m.vedette_id) : null;
  const reste = articles.filter((a) => !epingleesIds.includes(a.id) && !(enVedette && enVedette.id === a.id));
  const filtreSerie = (a) => !serieFiltre || a.serie_id === serieFiltre;
  const liste = onglet === 'photos' ? photos : onglet === 'videos' ? videos.filter(filtreSerie) : onglet === 'audio' ? audios.filter(filtreSerie) : [...epinglees, ...reste];
  const desc = m.description || '';

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', paddingBottom: 40, position: 'relative' }}>
      <Link href="/actualites" aria-label={t('Retour aux actualités')} style={{ position: 'absolute', zIndex: 3, top: 10, left: 10, background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 999, padding: '4px 12px', textDecoration: 'none' }}>←</Link>
      <EnteteProfil couverture={m.couverture_url} photo={m.logo_url} nom={m.nom}
        badge={m.de_confiance ? <span title={t('Média de confiance')} style={{ color: '#1877F2', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 700 }}><Icone nom="verifie" taille={16} /> {t('Média de confiance')}</span> : null}
        onAvatar={proprio ? () => setModifImg('logo') : null}
        onModifierCouverture={proprio ? () => setModifImg('couverture') : null}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <div>
          <div className="discret">{t(TYPES_MEDIA[m.type])}</div>
          <div style={{ marginTop: 2 }}><strong>{m.nb_abonnes}</strong> {t('abonnés')} · <strong>{m.nb_articles}</strong> {t('articles')}</div>
          {resumeAvis && resumeAvis.nb > 0 ? <button type="button" onClick={() => setOnglet('avis')} style={{ background: 'none', border: 0, padding: 0, marginTop: 2, cursor: 'pointer', color: 'inherit', textAlign: 'left' }}><Etoiles note={Number(resumeAvis.moyenne)} taille={15} /> <strong>{Number(resumeAvis.moyenne).toFixed(1)}</strong> <span className="discret">({resumeAvis.nb} {t('avis')})</span></button> : null}
        </div>
        {desc ? <p style={{ margin: 0 }}>{plus || desc.length <= 140 ? desc : `${desc.slice(0, 140)}… `}{desc.length > 140 ? <button type="button" className="discret" style={{ background: 'none', border: 0, fontWeight: 700, cursor: 'pointer' }} onClick={() => setPlus(!plus)}>{plus ? t('Voir moins') : t('Voir plus')}</button> : null}</p> : null}
        <div style={{ display: 'grid', gap: 8 }}>
          {directEnCours ? <button type="button" className="bouton" style={{ background: '#DC2626' }} onClick={() => setOnglet('direct')}>🔴 {m.type === 'webradio' ? t('Écouter en direct') : t('Regarder en direct')}</button> : null}
          {proprio
            ? <Link className="bouton" style={{ textAlign: 'center' }} href="/espace-media">{t('Gérer ma page et publier')}</Link>
            : <div className="ligne" style={{ gap: 8 }}><button type="button" className={`bouton ${m.suis ? 'secondaire' : ''}`} style={{ flex: 1 }} disabled={occupe} onClick={suivre}>{m.suis ? `✓ ${t('Abonné')}` : t('S’abonner')}</button>{m.suis ? <CloucheMedia mediaId={m.id} /> : null}</div>}
          <div className="ligne" style={{ gap: 8 }}>
            {m.site_url ? <a className="bouton secondaire" style={{ flex: 1, textAlign: 'center' }} href={m.site_url} target="_blank" rel="noopener noreferrer">{t('Site web')}</a> : null}
            <button type="button" className="bouton secondaire" style={{ flex: 1 }} onClick={partager}>{t('Partager')}</button>
            {donsActifs && !proprio ? <button type="button" className="bouton secondaire" aria-expanded={donOuvert} style={{ flex: 1 }} onClick={() => (utilisateur ? setDonOuvert(!donOuvert) : (window.location.href = `/connexion?retour=${encodeURIComponent(`/media?id=${id}`)}`))}>💛 {t('Soutenir')}</button> : null}
            {!proprio && utilisateur && !monRole ? <button type="button" className="bouton secondaire" aria-expanded={boite} style={{ flex: 1 }} onClick={() => setBoite(!boite)}>{t('Message')}</button> : null}
            {monRole ? <Link className="bouton secondaire" style={{ flex: 1, textAlign: 'center' }} href={`/equipe-media?id=${m.id}`}>{t('Équipe et messages')}</Link> : null}
            {proprio ? <button type="button" className="bouton secondaire" aria-expanded={perso} style={{ flex: 1 }} onClick={() => setPerso(!perso)}>{t('Personnaliser')}</button> : null}
          </div>
          {proprio && perso ? (
            <div className="panneau" style={{ display: 'grid', gap: 8 }}>
              <strong>{t('Onglets visibles sur ma page')}</strong>
              {[['videos', 'Vidéos'], ['photos', 'Photos et albums'], ['audio', 'Audio et émissions'], ['direct', 'Direct et programme'], ['avis', 'Avis'], ['apropos', 'À propos']].map(([k, nom]) => (
                <label key={k} className="ligne" style={{ gap: 10 }}><input type="checkbox" checked={!masques.includes(k)} onChange={() => basculerOnglet(k)} /> {t(nom)}</label>
              ))}
              <span className="discret" style={{ fontSize: 13 }}>{t('Pour épingler (3 au maximum) ou mettre un contenu en vedette, utilisez les boutons sous chaque contenu.')}</span>
            </div>
          ) : null}
          {donOuvert && utilisateur ? <DonMedia mediaId={m.id} nomMedia={m.nom} onFerme={() => setDonOuvert(false)} /> : null}
          {boite && utilisateur && !monRole ? <MessagerieMedia mediaId={m.id} nomMedia={m.nom} /> : null}
          {info ? <span role="status" className="discret">{info}</span> : null}
        </div>

        <div role="tablist" style={{ borderTop: '1px solid var(--trait, #ddd)', display: 'flex', gap: 4, overflowX: 'auto', whiteSpace: 'nowrap', margin: '0 -16px', padding: '4px 16px 0' }}>
          {[['tous', 'Publications'], ['videos', 'Vidéos'], ['photos', 'Photos et albums'], ['audio', 'Audio et émissions'], ['direct', 'Direct et programme'], ['avis', 'Avis'], ['apropos', 'À propos']].filter(([k]) => !masques.includes(k)).map(([k, nom]) => (
            <button key={k} type="button" role="tab" aria-selected={onglet === k} onClick={() => { setOnglet(k); setSerieFiltre(''); }} style={{ background: 'none', border: 0, borderBottom: onglet === k ? '3px solid #1877F2' : '3px solid transparent', color: onglet === k ? '#1877F2' : 'inherit', fontWeight: 700, fontSize: 15, padding: '12px 14px', cursor: 'pointer', flex: 'none' }}>{t(nom)}</button>
          ))}
        </div>

        <EncartPub />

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
        ) : onglet === 'avis' ? (
          <AvisMedia mediaId={m.id} proprio={!!proprio} utilisateur={utilisateur} onResume={setResumeAvis} />
        ) : onglet === 'direct' ? (
          <DirectProgramme mediaId={m.id} proprio={!!proprio} onChange={(l) => setDirectEnCours(l.find((x) => x.statut === 'en_cours') || null)} />
        ) : onglet === 'photos' ? (
          <AlbumsMedia mediaId={m.id} proprio={!!proprio} utilisateurId={utilisateur ? utilisateur.id : null} photosArticles={photos} />
        ) : (liste.length || (onglet === 'tous' && enVedette)) ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {onglet === 'tous' && (m.ville || m.langues || m.site_url) ? (
              <div className="panneau" style={{ display: 'grid', gap: 6 }}>
                <strong style={{ fontSize: 18 }}>{t('En un coup d’œil')}</strong>
                {m.ville ? <span>📍 {m.ville}</span> : null}
                {m.langues ? <span>🗣 {t('Parle')} {m.langues}</span> : null}
                {m.site_url ? <span>🔗 <a href={m.site_url} target="_blank" rel="noopener noreferrer">{m.site_url.replace(/^https?:\/\//, '')}</a></span> : null}
                {masques.includes('apropos') ? null : <button type="button" className="bouton secondaire petit" style={{ justifySelf: 'start' }} onClick={() => setOnglet('apropos')}>{t('Voir tout')}</button>}
              </div>
            ) : null}
            {(onglet === 'videos' || onglet === 'audio') && series.length ? (
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }} role="group" aria-label={t('Émissions')}>
                {[{ id: '', titre: t('Toutes') }, ...series].map((x) => (
                  <button key={x.id || 'toutes'} type="button" aria-pressed={serieFiltre === x.id} onClick={() => setSerieFiltre(x.id)} style={{ whiteSpace: 'nowrap', borderRadius: 999, padding: '6px 14px', border: '1px solid var(--trait, #ddd)', cursor: 'pointer', fontWeight: 700, background: serieFiltre === x.id ? '#1877F2' : 'transparent', color: serieFiltre === x.id ? '#fff' : 'inherit' }}>{x.titre}</button>
                ))}
              </div>
            ) : null}
            {onglet === 'tous' && enVedette ? (
              <article className="panneau" style={{ display: 'grid', gap: 8, padding: 12, border: '2px solid #F2A93B' }}>
                <div className="ligne entre" style={{ gap: 8 }}>
                  <strong style={{ color: '#F2A93B' }}>⭐ {t('En vedette')}</strong>
                  {proprio ? <button type="button" className="bouton secondaire petit" onClick={() => vedette(enVedette)}>{t('Retirer de la vedette')}</button> : null}
                </div>
                {enVedette.media_url ? <LecteurMedia url={enVedette.media_url} titre={enVedette.titre} pochette={enVedette.photo_url} /> : enVedette.photo_url ? <img src={enVedette.photo_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 12 }} /> : null}
                <Link href={`/article?id=${enVedette.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 4 }}>
                  <strong style={{ fontSize: 18 }}>{enVedette.titre}</strong>
                  {enVedette.resume ? <span>{enVedette.resume}</span> : null}
                </Link>
                <InteractionsArticle article={enVedette} stats={stats[enVedette.id]} utilisateur={utilisateur} onStats={(i, n) => setStats((x) => ({ ...x, [i]: n }))} />
              </article>
            ) : null}
            {liste.map((a) => (
              <article key={a.id} className="panneau" style={{ display: 'grid', gap: 8, padding: 12 }}>
                <div className="ligne" style={{ gap: 10 }}>
                  <Logo m={m} taille={40} />
                  <span><strong>{m.nom}</strong><br /><span className="discret">{epingleesIds.includes(a.id) ? `📌 ${t('Épinglée')} · ` : ''}{ilYa(a.publie_le, langue)} · {t(CATEGORIES_ARTICLE[a.categorie])}{a.media_url ? ' · ▶' : ''}</span></span>
                </div>
                <Link href={`/article?id=${a.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 6 }}>
                  <strong style={{ fontSize: 17 }}>{a.titre}</strong>
                  {a.resume ? <span>{a.resume}</span> : null}
                  {onglet === 'tous' && a.photo_url ? <img src={a.photo_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 12 }} /> : null}
                </Link>
                {(onglet === 'videos' || onglet === 'audio') && a.media_url ? <LecteurMedia url={a.media_url} titre={a.titre} pochette={a.photo_url} audioSeul={onglet === 'audio'} /> : null}
                <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Link className="bouton secondaire petit" href={`/article?id=${a.id}`}>{t('Lire la suite')}</Link>
                  {proprio ? <button type="button" className="bouton secondaire petit" onClick={() => epingler(a)}>📌 {epingleesIds.includes(a.id) ? t('Désépingler') : t('Épingler')}</button> : null}
                  {proprio ? <button type="button" className="bouton secondaire petit" onClick={() => vedette(a)}>⭐ {m.vedette_id === a.id ? t('Retirer de la vedette') : t('Mettre en vedette')}</button> : null}
                </div>
                <InteractionsArticle article={a} stats={stats[a.id]} utilisateur={utilisateur} onStats={(i, n) => setStats((x) => ({ ...x, [i]: n }))} />
              </article>
            ))}
          </div>
        ) : <div className="vide">{t('Aucune publication pour le moment.')}</div>}
      </div>
      </EnteteProfil>
      {modifImg ? <ChangerImageMedia mode={modifImg} mediaId={m.id} utilisateurId={utilisateur.id} onFerme={() => setModifImg(null)} onChange={(url) => setM((x) => ({ ...x, [modifImg === 'logo' ? 'logo_url' : 'couverture_url']: url }))} /> : null}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><PageMedia /></Suspense>;
}
