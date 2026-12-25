'use client';

import PhotoAgrandie from '@/components/PhotoAgrandie';
import EnteteProfil from '@/components/EnteteProfil';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { usePresences, libelleVu } from '@/lib/presence';
import { ilYa } from '@/lib/social';
import { bloquer, chargerFil, signaler } from '@/lib/social';
import { ouvrirConversation } from '@/lib/messagerie';
import { Avatar } from '@/components/Publication';
import EditeurPublication from '@/components/EditeurPublication';
import PartageProfil from '@/components/PartageProfil';
import ChangerCouverture from '@/components/ChangerCouverture';
import ChangerPhotoProfil from '@/components/ChangerPhotoProfil';
import { Visionneuse } from '@/components/StoriesBarre';
import { storiesActives } from '@/lib/stories';
import StoriesUne from '@/components/StoriesUne';
import StatsProfil from '@/components/StatsProfil';
import GererALaUne from '@/components/GererALaUne';
import { demanderAmi, repondreAmi, retirerAmi, profilVu } from '@/lib/amis';

function Fiche({ id }) {
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [p, setP] = useState(null); // null = chargement, false = introuvable
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [posts, setPosts] = useState(null);
  const [epingles, setEpingles] = useState([]);
  const [onglet, setOnglet] = useState('publications');
  const [amisListe, setAmisListe] = useState(null);
  const [abonnesListe, setAbonnesListe] = useState(null);
  const [badge, setBadge] = useState(null);
  const [menu, setMenu] = useState(false);
  const [bioPlus, setBioPlus] = useState(false);
  const [story, setStory] = useState(null);          // groupe de stories actives de cette personne
  const [feuillePhoto, setFeuillePhoto] = useState(false);
  const [changerPhoto, setChangerPhoto] = useState(false);
  const [cadre, setCadre] = useState(null);
  const [changerCouv, setChangerCouv] = useState(false);
  const [couvPub, setCouvPub] = useState(null);
  const [albums, setAlbums] = useState(null);
  const [album, setAlbum] = useState(null);
  const [photoGrande, setPhotoGrande] = useState(false);
  const [lectureStory, setLectureStory] = useState(false);
  const chargerStory = () => { if (supabase) storiesActives(id).then((l) => setStory(l.find((g) => g.cle === `u:${id}`) || null)).catch(() => {}); };
  useEffect(() => { if (utilisateur && id) chargerStory(); }, [utilisateur, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pseudo, setPseudo] = useState('');
  const [partage, setPartage] = useState(false);
  const [vue, setVue] = useState('liste');
  const [annee, setAnnee] = useState('');
  const [typeF, setTypeF] = useState('');
  const [editeur, setEditeur] = useState(null);
  const [une, setUne] = useState(null);
  const [gererUne, setGererUne] = useState(false);
  const presences = usePresences(p && p.relation === 'amis' ? [id] : []);


  async function charger() {
    try { setP((await profilVu(id)) || false); } catch (e) { setInfo(e.message); setP(false); }
  }
  useEffect(() => { if (supabase && utilisateur && id) charger(); }, [utilisateur, id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Publications : seulement si le nom de la personne est visible (sinon ses publications anonymes seraient reliées à elle)
  useEffect(() => {
    if (!p || p.nom === 'Un fidèle') { setPosts([]); return; }
    chargerFil({ auteur: id, limite: 20 }).then((d) => setPosts(d.filter((x) => !x.lieu_id))).catch(() => setPosts([]));
  }, [p, id]);

  useEffect(() => {
    const ids = (p && p.details && p.details.epingles) || [];
    if (!ids.length) { setEpingles([]); return; }
    Promise.all(ids.map((x) => chargerFil({ id: x, limite: 1 }).then((d) => d[0]).catch(() => null))).then((l) => setEpingles(l.filter(Boolean)));
  }, [p]);
  useEffect(() => {
    if (!supabase || !utilisateur || !id || amisListe !== null) return;
    supabase.rpc('amis_de', { p_id: id }).then(({ data }) => setAmisListe(data || []), () => setAmisListe([]));
  }, [utilisateur, id, amisListe]);
  useEffect(() => {
    if (onglet !== 'abonnes' || abonnesListe !== null) return;
    supabase.rpc('abonnes_de', { p_id: id }).then(({ data }) => setAbonnesListe(data || []), () => setAbonnesListe([]));
  }, [onglet, abonnesListe, id]);
  useEffect(() => {
    if (!supabase || !utilisateur || !id) return;
    supabase.rpc('couverture_info', { p_id: id }).then(({ data }) => setCouvPub(data || null), () => {});
    supabase.rpc('cadre_profil', { p_id: id }).then(({ data }) => setCadre(data || null), () => {});
    supabase.rpc('restaurer_photo_si_expiree', { p_id: id }).then(({ data }) => { if (data) profilVu(id).then((x) => { if (x) setP(x); }, () => {}); }, () => {});
    supabase.rpc('une_de', { p_id: id }).then(({ data }) => setUne(data || null), () => {});
    try { const cle = `mc-visite-${id}`; if (!sessionStorage.getItem(cle)) { sessionStorage.setItem(cle, '1'); supabase.rpc('compter_visite_profil', { p_id: id }).then(() => {}, () => {}); } } catch { /* stockage indisponible */ }
    supabase.rpc('pseudo_de', { p_id: id }).then(({ data }) => setPseudo(data || ''), () => {});
    supabase.rpc('badge_profil', { p_id: id }).then(({ data }) => setBadge(data && data[0] ? data[0] : null), () => setBadge(null));
  }, [utilisateur, id]);
  useEffect(() => {
    if (onglet !== 'photos' || albums !== null || !supabase || !id) return;
    supabase.rpc('albums_de', { p_id: id }).then(({ data }) => setAlbums(data || { profil: [], couverture: [], stories: [] }), () => setAlbums({ profil: [], couverture: [], stories: [] }));
  }, [onglet, albums, id]);
  const lienProfil = () => `${window.location.origin}/personne?${pseudo ? `u=${pseudo}` : `id=${id}`}`;
  async function partagerProfil() {
    setMenu(false);
    if (p && p.relation === 'soi') { setPartage(true); return; }
    const url = lienProfil();
    if (navigator.share) { try { await navigator.share({ title: 'MYCHURCH Kongo', url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(url); setInfo(t('Lien copié.')); } catch { window.prompt(t('Copiez le lien :'), url); }
  }
  async function inviter() {
    setMenu(false);
    try { const nom = await supabase.rpc('inviter_eglise', { p_dest: id }); if (nom.error) throw new Error(nom.error.message); setInfo(`${t('Invitation envoyée pour')} ${nom.data}.`); } catch (e) { setInfo(e.message); }
  }
  async function neplusvoir() {
    setMenu(false);
    try { const r = await supabase.rpc('silencer', { p_type: 'personne', p_cible: id }); if (r.error) throw new Error(r.error.message); setInfo(t('Vous ne verrez plus ses publications dans votre fil. Réactivation : Menu > Réglages.')); } catch (e) { setInfo(e.message); }
  }
  async function suivre() {
    try { const { data, error } = await supabase.rpc('basculer_suivi_profil', { p_id: id }); if (error) throw error; setP((x) => ({ ...x, details: { ...x.details, suis: data, nb_abonnes: x.details.nb_abonnes + (data ? 1 : -1) } })); } catch (e) { setInfo(e.message); }
  }
  async function desepingler(pid) {
    try { const { error } = await supabase.rpc('epingler_publication', { p_pub: pid, p_on: false }); if (error) throw error; setEpingles((l) => l.filter((y) => y.id !== pid)); } catch (e) { setInfo(e.message); }
  }

  async function agir(fn) {
    setOccupe(true); setInfo('');
    try { await fn(); await charger(); } catch (e) { setInfo(e.message); }
    setOccupe(false);
  }
  async function ecrire() {
    try { window.location.href = `/conversation?id=${await ouvrirConversation(id)}`; } catch (e) { setInfo(e.message); }
  }
  async function signalerProfil() {
    const motif = window.prompt(t('Pourquoi signalez-vous ce profil ?'));
    if (motif === null) return;
    try { await signaler('profil', id, utilisateur.id, motif.trim()); window.alert(t('Merci, signalement envoyé.')); } catch (e) { window.alert(e.message); }
  }
  async function bloquerPersonne() {
    if (!window.confirm(t('Bloquer cette personne ? Vous ne verrez plus ses publications ni ses commentaires.'))) return;
    await bloquer(id, utilisateur.id);
    router.replace('/amis');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || p === null) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (p === false) return <div className="conteneur section"><div className="vide">{t('Profil introuvable ou non disponible.')} <Link href="/communaute">{t('Retour à la Communauté')}</Link></div></div>;

  const soi = p.relation === 'soi';
  const d = p.details || {};
  const SITUATIONS = { celibataire: 'Célibataire', fiance: 'Fiancé(e)', marie: 'Marié(e)', veuf: 'Veuf / veuve', divorce: 'Divorcé(e)' };
  const nomAffiche = p.nom === 'Un fidèle' ? t('Un fidèle') : p.nom;
  const idsEp = new Set(epingles.map((x) => x.id));
  const anneesDispo = [...new Set((posts || []).map((x) => new Date(x.cree_le).getFullYear()))].sort((a, b) => b - a);
  const filtrer = (x) => (!annee || String(new Date(x.cree_le).getFullYear()) === annee)
    && (!typeF || (typeF === 'photo' ? !!(x.photo_url || (x.photos && x.photos.length)) : typeF === 'video' ? !!x.video_url : !(x.photo_url || x.video_url || (x.photos && x.photos.length))));
  const autres = (posts || []).filter((x) => !idsEp.has(x.id)).filter(filtrer);
  const photos = (posts || []).filter((x) => x.photo_url);
  const videos = (posts || []).filter((x) => x.video_url);
  const rendu = (x, ep) => (
    <div key={x.id} style={{ display: 'grid', gap: 4 }}>
      {ep && soi ? <button type="button" className="discret" style={{ background: 'none', border: 0, justifySelf: 'end', cursor: 'pointer' }} onClick={() => desepingler(x.id)}>📌 {t('Désépingler')}</button> : ep ? <span className="discret" style={{ fontSize: 13 }}>📌 {t('Publication épinglée')}</span> : null}
      <Publication pub={x} utilisateur={utilisateur}
        onChange={(n) => setPosts((l) => l.map((y) => (y.id === n.id ? n : y)))}
        onRetire={(pid) => { setPosts((l) => l.filter((y) => y.id !== pid)); setEpingles((l) => l.filter((y) => y.id !== pid)); }} />
    </div>
  );
  const infos = [
    d.metier ? ['💼', d.metier] : null, p.fonction ? ['🙏', p.fonction] : null, d.ministere ? ['✝️', d.ministere] : null,
    p.eglise ? ['⛪', p.lieu_id ? <Link key="e" href={`/lieu?id=${p.lieu_id}`}>{p.eglise}</Link> : p.eglise] : null,
    d.etudes ? ['🎓', d.etudes] : null, p.ville ? ['📍', `${t('Habite à')} ${p.ville}`] : null, d.ville_origine ? ['🏠', `${t('Originaire de')} ${d.ville_origine}`] : null,
    d.situation ? ['💍', t(SITUATIONS[d.situation])] : null, d.telephone ? ['📞', d.telephone] : null, d.email ? ['✉️', d.email] : null,
  ].filter(Boolean);
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', paddingBottom: 40, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <EnteteProfil lienCouverture={couvPub ? `/publication?id=${couvPub}` : null} onModifierCouverture={soi ? () => setChangerCouv(true) : null} cadre={cadre} anneau={story ? { vue: !!story.tout_vu } : null} onAvatar={(soi || story) ? () => setFeuillePhoto(true) : null} sousNom={<span style={{ fontSize: 15 }}><button type="button" onClick={() => setOnglet('amis')} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit' }}><strong>{p.nb_amis}</strong> {p.nb_amis > 1 ? t('amis') : t('ami')}</button> · <button type="button" onClick={() => setOnglet('abonnes')} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit' }}><strong>{d.nb_abonnes || 0}</strong> {t('abonnés')}</button></span>} couverture={p.couverture_url} photo={p.photo_url} nom={nomAffiche} enLigne={!!(presences[id] && presences[id].en_ligne)} modifierCouverture={soi ? '/compte/profil' : null}
        badge={badge ? <Link href={`/lieu?id=${badge.lieu_id}`} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13, textDecoration: 'none' }}><span style={{ background: '#F2A93B', color: '#1B1000', borderRadius: 6, padding: '1px 7px', fontWeight: 800, fontSize: 11 }}>{t('Responsable')}</span><span className="discret">{badge.lieu_nom}</span></Link> : null}>
        <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          {presences[id] && !presences[id].en_ligne ? <span className="discret" style={{ fontSize: 14 }}>{libelleVu(presences[id], t, ilYa, langue)}</span> : null}
          {d.bio ? (
            <span style={{ fontSize: 16, lineHeight: 1.4 }}>
              {bioPlus || d.bio.length <= 110 ? d.bio : `${d.bio.slice(0, 110)}… `}
              {d.bio.length > 110 ? <button type="button" onClick={() => setBioPlus((v) => !v)} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--marque-2)', font: 'inherit', fontWeight: 700 }}>{bioPlus ? t('Voir moins') : t('Voir plus')}</button> : null}
            </span>
          ) : null}
          {(() => {
            const puces = infos.filter(([ic]) => ['💼', '⛪', '🎓', '📍'].includes(ic)).slice(0, 4);
            return puces.length ? <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 15, fontWeight: 700 }}>{puces.map(([ic, txt], k) => <span key={k}>{ic} {txt}</span>)}</span> : null;
          })()}
          {amisListe && amisListe.length ? (
            <button type="button" onClick={() => setOnglet('amis')} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit', textAlign: 'left' }}>
              <span style={{ display: 'inline-flex' }}>{amisListe.slice(0, 3).map((a, k) => <span key={a.id} style={{ marginLeft: k ? -12 : 0, border: '2px solid var(--fond)', borderRadius: '50%', lineHeight: 0 }}><Avatar nom={a.nom} photo={a.photo_url} taille={36} /></span>)}</span>
              <span className="discret" style={{ fontSize: 15 }}>{soi ? t('Mes amis') : t('Amis')}</span>
            </button>
          ) : null}
        </div>
      </EnteteProfil>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {soi ? <StatsProfil /> : null}
      {soi ? (
        <div className="ligne" style={{ gap: 8, alignItems: 'stretch' }}>
          <Link className="bouton" style={{ flex: 1, textAlign: 'center' }} href="/communaute?story=1">+ {t('Ma story')}</Link>
          <Link className="bouton secondaire" style={{ flex: 1, textAlign: 'center' }} href="/compte/profil">✎ {t('Modifier')}</Link>
          <span style={{ position: 'relative' }}>
            <button type="button" className="bouton secondaire" aria-label={t('Plus d’options')} aria-expanded={menu} onClick={() => setMenu((m) => !m)} style={{ height: '100%' }}>⋯</button>
            {menu ? (
              <ul className="langue-liste" style={{ position: 'absolute', right: 0, top: '110%', zIndex: 20, minWidth: 230 }}>
                <li><Link href="/menu" style={{ display: 'block', padding: '10px 14px' }}>☰ {t('Menu')}</Link></li>
                <li><button type="button" onClick={partagerProfil}>{t('Partager mon profil')}</button></li>
                <li><Link href={`/personne?id=${id}&visiteur=1`} style={{ display: 'block', padding: '10px 14px' }}>{t('Voir comme un visiteur')}</Link></li>
                <li><Link href="/amis" style={{ display: 'block', padding: '10px 14px' }}>{t('Mes amis')}</Link></li>
                <li><Link href="/archive-stories" style={{ display: 'block', padding: '10px 14px' }}>{t('Archive des stories')}</Link></li>
              </ul>
            ) : null}
          </span>
        </div>
      ) : (
        <div className="ligne" style={{ gap: 8, alignItems: 'stretch' }}>
          {p.relation === 'aucune' ? <button type="button" className="bouton" style={{ flex: 1 }} disabled={occupe} onClick={() => agir(() => demanderAmi(id))}>+ {t('Ajouter')}</button> : null}
          {p.relation === 'envoyee' ? <button type="button" className="bouton secondaire" style={{ flex: 1 }} disabled={occupe} onClick={() => agir(() => retirerAmi(id))}>{t('Demande envoyée · Annuler')}</button> : null}
          {p.relation === 'recue' ? <button type="button" className="bouton" style={{ flex: 1 }} disabled={occupe} onClick={() => agir(() => repondreAmi(id, true))}>{t('Accepter')}</button> : null}
          {p.relation === 'amis' ? <button type="button" className="bouton secondaire" style={{ flex: 1 }} disabled={occupe} onClick={() => { if (window.confirm(t('Retirer cet ami ?'))) agir(() => retirerAmi(id)); }}>{t('Amis ✓ · Retirer')}</button> : null}
          <button type="button" className={p.relation === 'amis' ? 'bouton' : 'bouton secondaire'} style={{ flex: 1 }} onClick={ecrire}>{t('Message')}</button>
          <span style={{ position: 'relative' }}>
            <button type="button" className="bouton secondaire" aria-label={t('Plus d’options')} aria-expanded={menu} onClick={() => setMenu((m) => !m)} style={{ height: '100%' }}>⋯</button>
            {menu ? (
              <ul className="langue-liste" style={{ position: 'absolute', right: 0, top: '110%', zIndex: 20, minWidth: 250 }}>
                {p.relation === 'recue' ? <li><button type="button" onClick={() => { setMenu(false); agir(() => repondreAmi(id, false)); }}>{t('Refuser')}</button></li> : null}
                <li><button type="button" onClick={() => { setMenu(false); suivre(); }}>{d.suis ? `✓ ${t('Abonné')}` : t('Suivre')}</button></li>
                <li><button type="button" onClick={() => { setMenu(false); inviter(); }}>{t('Inviter à mon église')}</button></li>
                <li><button type="button" onClick={partagerProfil}>{t('Partager ce profil')}</button></li>
                <li><button type="button" onClick={neplusvoir}>{t('Ne plus voir ses publications')}</button></li>
                <li><button type="button" onClick={() => { setMenu(false); signalerProfil(); }}>{t('Signaler')}</button></li>
                <li><button type="button" onClick={() => { setMenu(false); bloquerPersonne(); }}>{t('Bloquer')}</button></li>
              </ul>
            ) : null}
          </span>
        </div>
      )}
      {info ? <span role="alert" className="discret">{info}</span> : null}

      {(() => {
        const introInfos = infos.filter(([ic]) => ic !== '📞' && ic !== '✉️');
        const urls = (posts || []).flatMap((x) => ((x.photos && x.photos.length) ? x.photos : [x.photo_url]).filter(Boolean).map((u) => ({ id: x.id, u }))).slice(0, 6);
        const voirAmis = amisListe && amisListe.length > 0;
        const entete = (titre, onVoir) => <div className="ligne" style={{ justifyContent: 'space-between' }}><strong style={{ fontSize: 18 }}>{titre}</strong>{onVoir ? <button type="button" onClick={onVoir} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--marque-2)', font: 'inherit' }}>{t('Voir tout ›')}</button> : null}</div>;
        const voirOnglet = (k) => () => { setOnglet(k); document.getElementById('profil-onglets')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
        return (
          <>
            {(introInfos.length || d.verset) ? (
              <section className="panneau" style={{ display: 'grid', gap: 8 }}>
                <div className="ligne" style={{ justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 20 }}>{t('Informations personnelles')}</strong>
                  {soi ? <Link href="/compte/profil" aria-label={t('Modifier')} style={{ textDecoration: 'none', fontSize: 18 }}>✎</Link> : null}
                </div>
                {introInfos.map(([ic, txt], k) => <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 16, padding: '4px 0' }}><span style={{ width: 28, textAlign: 'center', fontSize: 20 }}>{ic}</span><span>{txt}</span></span>)}
                {d.verset ? <blockquote style={{ margin: '4px 0 0', paddingLeft: 12, borderLeft: '3px solid #1877F2' }}><span className="discret">{t('Verset préféré')}</span><br />{d.verset}</blockquote> : null}
              </section>
            ) : null}
            {urls.length ? (
              <section className="panneau" style={{ display: 'grid', gap: 8 }}>
                {entete(t('Photos'), voirOnglet('photos'))}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, borderRadius: 10, overflow: 'hidden' }}>
                  {urls.map((x, k) => <Link key={`${x.id}${k}`} href={`/publication?id=${x.id}`}><img src={x.u} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} /></Link>)}
                </div>
              </section>
            ) : null}
            {voirAmis ? (
              <section className="panneau" style={{ display: 'grid', gap: 8 }}>
                {entete(t('Amis'), voirOnglet('amis'))}
                <span className="discret" style={{ marginTop: -4 }}>{p.nb_amis} {p.nb_amis > 1 ? t('amis') : t('ami')}</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {amisListe.slice(0, 6).map((a) => (
                    <Link key={a.id} href={`/personne?id=${a.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'grid', gap: 4 }}>
                      {a.photo_url ? <img src={a.photo_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} /> : <span style={{ aspectRatio: '1', borderRadius: 10, background: '#16348C', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 26 }}>{(a.nom || '?').slice(0, 2).toUpperCase()}</span>}
                      <span style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nom}</span>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
            <StoriesUne profilId={id} soi={soi} />
            {(epingles.length || soi || (une && (une.temoignage || (une.photos && une.photos.length) || (une.souvenirs && une.souvenirs.length)))) ? (
              <section style={{ display: 'grid', gap: 8 }}>
                <div className="ligne" style={{ justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 18 }}>{t('À la une')}</strong>
                  {soi ? <button type="button" onClick={() => setGererUne(true)} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--marque-2)', font: 'inherit' }}>{t('Gérer')}</button> : null}
                </div>
                {une && une.temoignage ? <blockquote className="panneau" style={{ margin: 0, fontSize: 20, lineHeight: 1.4, fontFamily: 'var(--titre)', borderLeft: '4px solid #F2A93B' }}>{une.temoignage}</blockquote> : null}
                {une && une.photos && une.photos.length ? (
                  <div style={{ display: 'grid', gridTemplateColumns: une.photos.length === 1 ? '1fr' : 'repeat(3, 1fr)', gap: 4, borderRadius: 10, overflow: 'hidden' }}>
                    {une.photos.map((u) => <PhotoAgrandie key={u} src={u} groupe={une.photos} index={une.photos.indexOf(u)} style={{ display: 'block' }}><img src={u} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: une.photos.length === 1 ? '16 / 9' : '1', objectFit: 'cover', display: 'block' }} /></PhotoAgrandie>)}
                  </div>
                ) : null}
                {une && une.souvenirs && une.souvenirs.length ? (
                  <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
                    {une.souvenirs.map((x) => <PhotoAgrandie key={x.id} src={x.url} style={{ flex: 'none', display: 'block', width: 84 }}><img src={x.url} alt="" loading="lazy" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: '50%', border: '3px solid #F2A93B', display: 'block' }} /></PhotoAgrandie>)}
                  </div>
                ) : null}
                {epingles.map((x) => rendu(x, true))}
                {soi && !epingles.length && !(une && (une.temoignage || (une.photos && une.photos.length) || (une.souvenirs && une.souvenirs.length))) ? <span className="discret" style={{ fontSize: 13 }}>{t('Mettez en avant un témoignage, des photos ou des stories gardées.')}</span> : null}
              </section>
            ) : null}
          </>
        );
      })()}

      <div id="profil-onglets" role="tablist" style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--fond)', display: 'flex', gap: 6, overflowX: 'auto', whiteSpace: 'nowrap', margin: '0 -16px', padding: '8px 16px' , scrollMarginTop: 8 }}>
        {[['publications', 'Tous'], ['photos', 'Photos'], ['videos', 'Vidéos'], ['amis', 'Amis'], ['apropos', 'À propos']].map(([k, nom]) => (
          <button key={k} type="button" role="tab" aria-selected={onglet === k} onClick={() => setOnglet(k)} style={{ background: onglet === k ? 'rgba(24,119,242,.18)' : 'none', border: 0, borderRadius: 999, color: onglet === k ? '#4A9BFF' : 'inherit', fontWeight: 700, fontSize: 16, padding: '9px 16px', cursor: 'pointer', flex: 'none' }}>{t(nom)}</button>
        ))}
      </div>

      {onglet === 'apropos' ? (
        <div className="panneau" style={{ display: 'grid', gap: 8 }}>
          <strong style={{ fontSize: 18 }}>{t('En un coup d’œil')}</strong>
          {infos.length ? infos.map(([ic, txt], k) => <span key={k}>{ic} {txt}</span>) : <span className="discret">{t('Aucune information à afficher.')}</span>}
          {d.verset ? <blockquote style={{ margin: '6px 0 0', paddingLeft: 12, borderLeft: '3px solid #1877F2' }}><span className="discret">{t('Verset préféré')}</span><br />{d.verset}</blockquote> : null}
        </div>
      ) : onglet === 'amis' ? (
        amisListe === null ? <div className="discret">{t('Chargement…')}</div>
        : amisListe.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {amisListe.map((a) => (
              <Link key={a.id} href={`/personne?id=${a.id}`} className="panneau" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: 'inherit', padding: 10 }}>
                <Avatar nom={a.nom} photo={a.photo_url} taille={44} /><strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.nom}</strong>
              </Link>
            ))}
          </div>
        ) : <div className="vide">{soi || d.montrer_amis ? t('Aucun ami pour le moment.') : t('La liste d’amis n’est pas visible.')}</div>
      ) : onglet === 'abonnes' ? (
        abonnesListe === null ? <div className="discret">{t('Chargement…')}</div>
        : abonnesListe.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {abonnesListe.map((a) => (
              <Link key={a.id} href={`/personne?id=${a.id}`} className="panneau" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: 'inherit', padding: 10 }}>
                <Avatar nom={a.nom} photo={a.photo_url} taille={44} /><strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.nom}</strong>
              </Link>
            ))}
          </div>
        ) : <div className="vide">{t('Aucun abonné pour le moment.')}</div>
      ) : onglet === 'photos' ? (() => {
        const pubs = (posts || []).flatMap((x) => ((x.photos && x.photos.length) ? x.photos : [x.photo_url]).filter(Boolean).map((u) => ({ u, id: x.id })));
        const al = albums || { profil: [], couverture: [], stories: [] };
        const liste = [
          { k: 'publications', nom: t('Publications'), ic: '📰', urls: pubs.map((x) => x.u), pubs },
          { k: 'profil', nom: t('Photos de profil'), ic: '🧑', urls: al.profil },
          { k: 'couverture', nom: t('Couvertures'), ic: '🖼️', urls: al.couverture },
          { k: 'stories', nom: t('Stories'), ic: '⭕', urls: al.stories },
        ];
        const cur = liste.find((x) => x.k === album);
        if (cur) {
          return (
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="ligne" style={{ gap: 8, alignItems: 'center' }}>
                <button type="button" className="bouton secondaire petit" onClick={() => setAlbum(null)}>‹ {t('Albums')}</button>
                <strong style={{ fontSize: 18 }}>{cur.nom}</strong><span className="discret">{cur.urls.length}</span>
              </div>
              {cur.urls.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  {cur.urls.map((u, k) => cur.pubs
                    ? <Link key={`${cur.pubs[k].id}${k}`} href={`/publication?id=${cur.pubs[k].id}`}><img src={u} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} /></Link>
                    : <PhotoAgrandie key={`${u}${k}`} src={u} groupe={cur.urls} index={k} style={{ display: 'block' }}><img src={u} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} /></PhotoAgrandie>)}
                </div>
              ) : <div className="vide">{t('Aucune photo pour le moment.')}</div>}
            </div>
          );
        }
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {liste.map((x) => (
              <button key={x.k} type="button" onClick={() => setAlbum(x.k)} className="panneau" style={{ padding: 0, overflow: 'hidden', cursor: 'pointer', textAlign: 'left', color: 'inherit', font: 'inherit', border: '1px solid var(--trait)' }}>
                {x.urls[0] ? <img src={x.urls[0]} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} /> : <span style={{ width: '100%', aspectRatio: '4 / 3', display: 'grid', placeItems: 'center', fontSize: 34, background: 'var(--trait)' }}>{x.ic}</span>}
                <span style={{ display: 'grid', padding: '8px 10px' }}><strong>{x.nom}</strong><span className="discret" style={{ fontSize: 13 }}>{x.urls.length} {x.urls.length > 1 ? t('photos') : t('photo')}</span></span>
              </button>
            ))}
          </div>
        );
      })() : onglet === 'videos' ? (
        videos.length ? <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{videos.map((x) => rendu(x, false))}</section> : <div className="vide">{t('Aucune vidéo pour le moment.')}</div>
      ) : (
        <>
        {soi ? (
          <section className="panneau" style={{ display: 'grid', gap: 10 }}>
            <button type="button" onClick={() => setEditeur('')} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }}>
              <Avatar nom={nomAffiche} photo={p.photo_url} taille={40} /><span className="discret" style={{ flex: 1, border: '1px solid var(--trait)', borderRadius: 999, padding: '10px 14px' }}>{t('Quoi de neuf ?')}</span>
            </button>
            <div className="ligne" style={{ justifyContent: 'space-around' }}>
              <button type="button" className="bouton secondaire petit" onClick={() => setEditeur('')}>🖼️ {t('Photo')}</button>
              <button type="button" className="bouton secondaire petit" onClick={() => setEditeur('')}>🎥 {t('Vidéo')}</button>
              <button type="button" className="bouton secondaire petit" onClick={() => setEditeur('humeur')}>🙂 {t('Humeur')}</button>
            </div>
          </section>
        ) : null}
        {editeur !== null ? <EditeurPublication key={`ed${editeur}`} utilisateurId={utilisateur.id} eglises={[]} section0={editeur} onAnnuler={() => setEditeur(null)} onFini={() => { setEditeur(null); chargerFil({ auteur: id, limite: 20 }).then((dd) => setPosts(dd.filter((x) => !x.lieu_id))).catch(() => {}); }} /> : null}
        <div className="ligne" style={{ gap: 8, justifyContent: 'space-between' }}>
          <div className="ligne" style={{ gap: 8 }}>
            <select className="champ" aria-label={t('Année')} value={annee} onChange={(e) => setAnnee(e.target.value)} style={{ minHeight: 36, padding: '0 8px', width: 'auto' }}>
              <option value="">{t('Toutes les années')}</option>
              {anneesDispo.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <select className="champ" aria-label={t('Type')} value={typeF} onChange={(e) => setTypeF(e.target.value)} style={{ minHeight: 36, padding: '0 8px', width: 'auto' }}>
              <option value="">{t('Tout type')}</option>
              <option value="photo">{t('Photos')}</option>
              <option value="video">{t('Vidéos')}</option>
              <option value="texte">{t('Texte seul')}</option>
            </select>
          </div>
          <div className="ligne" style={{ gap: 4 }}>
            <button type="button" aria-label={t('Vue liste')} aria-pressed={vue === 'liste'} className={`bouton petit ${vue === 'liste' ? '' : 'secondaire'}`} onClick={() => setVue('liste')}>☰</button>
            <button type="button" aria-label={t('Vue grille')} aria-pressed={vue === 'grille'} className={`bouton petit ${vue === 'grille' ? '' : 'secondaire'}`} onClick={() => setVue('grille')}>▦</button>
          </div>
        </div>
        {vue === 'grille' ? (
          autres.length ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3 }}>
              {autres.map((x) => {
                const u = (x.photos && x.photos[0]) || x.photo_url || x.video_poster;
                return <Link key={x.id} href={`/publication?id=${x.id}`} style={{ aspectRatio: '1', overflow: 'hidden', background: 'var(--doux)', display: 'grid', placeItems: 'center', textDecoration: 'none', color: 'inherit', position: 'relative' }}>
                  {u ? <img src={u} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ padding: 6, fontSize: 12, overflow: 'hidden', maxHeight: '100%' }}>{(x.texte || '').slice(0, 60)}</span>}
                  {x.video_url ? <span style={{ position: 'absolute', right: 4, top: 4, color: '#fff', textShadow: '0 1px 3px #000' }}>▶</span> : null}
                </Link>;
              })}
            </div>
          ) : <div className="vide">{t('Aucune publication pour le moment.')}</div>
        ) : null}
        {vue === 'liste' ? (
        posts && (posts.length || epingles.length) ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {autres.map((x) => rendu(x, false))}
          </section>
        ) : <div className="vide">{t('Aucune publication pour le moment.')}</div>
        ) : null}
        </>
      )}
      {feuillePhoto ? (
        <div role="dialog" aria-modal="true" aria-label={t('Photo de profil')} onClick={() => setFeuillePhoto(false)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div className="feuille" onClick={(e) => e.stopPropagation()}>
            {story ? <button type="button" className="bouton plein" onClick={() => { setFeuillePhoto(false); setLectureStory(true); }}>▶ {t('Voir la story')}</button> : null}
            {p.photo_url ? <button type="button" className="bouton secondaire plein" onClick={() => { setFeuillePhoto(false); setPhotoGrande(true); }}>{t('Voir la photo de profil')}</button> : null}
            {soi ? <button type="button" className="bouton secondaire plein" onClick={() => { setFeuillePhoto(false); setChangerPhoto(true); }}>📷 {t('Changer la photo de profil')}</button> : null}
            <button type="button" className="bouton secondaire plein" onClick={() => setFeuillePhoto(false)}>{t('Annuler')}</button>
          </div>
        </div>
      ) : null}
      {photoGrande ? <div role="dialog" aria-modal="true" onClick={() => setPhotoGrande(false)} style={{ position: 'fixed', inset: 0, zIndex: 210, background: 'rgba(0,0,0,.92)', display: 'grid', placeItems: 'center', padding: 16 }}><img src={p.photo_url} alt="" style={{ maxWidth: '100%', maxHeight: '90vh', borderRadius: 12 }} /><button type="button" aria-label={t('Fermer')} style={{ position: 'absolute', top: 12, right: 14, background: 'none', border: 0, color: '#fff', fontSize: 34, cursor: 'pointer' }}>×</button></div> : null}
      {lectureStory && story ? <Visionneuse groupes={[story]} depart={0} onFermer={() => { setLectureStory(false); chargerStory(); }} onChange={chargerStory} /> : null}
      {changerCouv ? <ChangerCouverture utilisateurId={utilisateur.id} photosPossibles={[...new Set((posts || []).flatMap((x) => ((x.photos && x.photos.length) ? x.photos : [x.photo_url]).filter(Boolean)))].slice(0, 24)} onFerme={() => setChangerCouv(false)} onChange={(url, pub) => { setP((x) => ({ ...x, couverture_url: url })); setCouvPub(pub); }} /> : null}
      {changerPhoto ? <ChangerPhotoProfil utilisateurId={utilisateur.id} photoActuelle={p.photo_url} cadre={cadre} onCadre={setCadre} onFerme={() => setChangerPhoto(false)} onChange={(url) => setP((x) => ({ ...x, photo_url: url }))} /> : null}
      {gererUne ? <GererALaUne utilisateurId={utilisateur.id} photosPossibles={[...new Set((posts || []).flatMap((x) => ((x.photos && x.photos.length) ? x.photos : [x.photo_url]).filter(Boolean)))].slice(0, 24)} une={une} onFerme={() => setGererUne(false)} onChange={(n) => setUne(n)} /> : null}
      {partage ? <PartageProfil url={lienProfil()} onFerme={() => setPartage(false)} /> : null}
      </div>
    </div>
  );
}

// Ce que voit un inconnu : photo, couverture, nom, bio et publications publiques
function Visiteur({ id, apercu }) {
  const { t } = useLangue();
  const [p, setP] = useState(undefined);
  const [posts, setPosts] = useState(null);
  useEffect(() => {
    supabase.rpc('profil_inconnu', { p_id: id }).then((r) => setP(r.error || !r.data || !r.data[0] ? false : r.data[0]), () => setP(false));
    chargerFil({ auteur: id, limite: 20 }).then((d) => setPosts(d.filter((x) => !x.lieu_id && (!x.audience || x.audience === 'public')))).catch(() => setPosts([]));
  }, [id]);
  if (p === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (p === false) return <div className="conteneur section"><div className="vide">{t('Profil introuvable ou non disponible.')} <Link href="/communaute">{t('Retour à la Communauté')}</Link></div></div>;
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', paddingBottom: 40, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {apercu ? (
        <div className="encadre ligne entre" role="status" style={{ position: 'sticky', top: 0, zIndex: 10 }}>
          <span>{t('Aperçu : voici votre profil vu par un inconnu.')}</span>
          <Link className="bouton petit" href={`/personne?id=${id}`}>{t('Quitter l’aperçu')}</Link>
        </div>
      ) : null}
      <EnteteProfil couverture={p.couverture_url} photo={p.photo_url} nom={p.nom}>
        {p.bio ? <p style={{ margin: '10px 0 0', fontSize: 16 }}>{p.bio}</p> : null}
      </EnteteProfil>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!apercu ? <div className="encadre ligne entre"><span>{t('Connectez-vous pour ajouter cette personne, lui écrire et voir plus.')}</span><Link className="bouton petit" href={`/connexion?retour=${encodeURIComponent(`/personne?id=${id}`)}`}>{t('Se connecter')}</Link></div> : null}
        <strong style={{ fontSize: 18 }}>{t('Publications')}</strong>
        {posts === null ? <div className="discret">{t('Chargement…')}</div> : posts.length ? posts.map((x) => <Publication key={x.id} pub={x} utilisateur={null} onChange={() => {}} onRetire={() => {}} />) : <div className="vide">{t('Aucune publication publique pour le moment.')}</div>}
      </div>
    </div>
  );
}

function Racine() {
  const params = useSearchParams();
  const { utilisateur, charge } = useUtilisateur();
  const [id, setId] = useState(params.get('id'));
  const u = params.get('u');
  useEffect(() => {
    if (u && supabase) supabase.rpc('id_par_pseudo', { p_pseudo: u }).then((r) => setId(r.data || 'introuvable'), () => setId('introuvable'));
  }, [u]);
  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!id || id === 'introuvable') return <div className="conteneur section"><div className="vide">Profil introuvable ou non disponible. <Link href="/communaute">Retour à la Communauté</Link></div></div>;
  if (!charge) return <div className="conteneur section discret">…</div>;
  if (!utilisateur) return <Visiteur id={id} apercu={false} />;
  if (params.get('visiteur') === '1' && utilisateur.id === id) return <Visiteur id={id} apercu />;
  return <Fiche id={id} />;
}

export default function Personne() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Racine /></Suspense>;
}
