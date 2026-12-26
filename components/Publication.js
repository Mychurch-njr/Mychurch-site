'use client';

import { supabase } from '@/lib/supabase';
import PhotoAgrandie from '@/components/PhotoAgrandie';
import { createPortal } from 'react-dom';
import VideoAuto from '@/components/VideoAuto';
import { useEco } from '@/lib/reglages';
import SponsoriserPublication from '@/components/SponsoriserPublication';
import { IcWA } from '@/components/Icones';
import { useRef, useState } from 'react';
import Link from 'next/link';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { ouvrirConversation } from '@/lib/messagerie';
import { FONDS_PUB, tailleTexteFond } from '@/lib/fondsPublication';
import { REACTIONS, reagir, reactionsPublication, partagerSurProfil, voterSondage, basculerEnregistrement, modifierPublication, bloquer, masquer, silencer, partagerPublication, signaler, supprimerPublication, ilYa } from '@/lib/social';

const TYPES = { publication: null, temoignage: 'Témoignage', annonce: 'Annonce', article: 'Article', opportunite: 'Opportunité', produit: 'Boutique', evenement: 'Événement', pub: 'Publicité' };

export function Avatar({ nom, photo, taille = 42, enLigne = false, agrandir = false }) {
  const rond0 = (
    <span className="avatar" style={{ width: taille, height: taille, fontSize: taille * 0.36, overflow: 'hidden', flex: 'none' }}>
      {photo ? <img loading="lazy" decoding="async" src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (nom || '?').slice(0, 2).toUpperCase()}
    </span>
  );
  const rond = agrandir && photo ? <PhotoAgrandie src={photo} style={{ display: 'inline-block', lineHeight: 0, borderRadius: '50%' }}>{rond0}</PhotoAgrandie> : rond0;
  if (!enLigne) return rond;
  const d = Math.max(10, Math.round(taille * 0.26));
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flex: 'none' }}>
      {rond}
      <span aria-label="En ligne" style={{ position: 'absolute', right: 0, bottom: 0, width: d, height: d, borderRadius: '50%', background: '#22C55E', border: '2px solid var(--surface, #fff)', boxSizing: 'content-box' }} />
    </span>
  );
}

// Carte d'une publication. `onChange(pub)` met à jour la ligne, `onRetire(id)` la retire de la liste.
export default function Publication({ pub, utilisateur, onChange, onRetire, detail = false }) {
  const { t, langue, locale } = useLangue();
  const [menu, setMenu] = useState(false);
  const [sponsor, setSponsor] = useState(false);
  const [info, setInfo] = useState('');
  const [picker, setPicker] = useState(false);
  const [listeReac, setListeReac] = useState(null);
  const [filtreReac, setFiltreReac] = useState('tous');
  const [partageOuvert, setPartageOuvert] = useState(false);
  const [pt, setPt] = useState({ texte: '', audience: 'public' });
  const minuteur = useRef(null);
  const long = useRef(false);
  const [edition, setEdition] = useState(false);
  const [ed, setEd] = useState({ texte: '', audience: 'public', commentaires: 'tous' });
  const connecte = !!utilisateur;
  const retour = encodeURIComponent(`/publication?id=${pub.id}`);

  function appliquer(base, nouveau) {
    const r = { ...(base.reactions || {}) };
    const prev = base.ma_reaction;
    if (prev) { r[prev] = (r[prev] || 1) - 1; if (r[prev] <= 0) delete r[prev]; }
    if (nouveau) r[nouveau] = (r[nouveau] || 0) + 1;
    return { ...base, ma_reaction: nouveau, jaime: !!nouveau, reactions: r, nb_jaimes: Object.values(r).reduce((x, y) => x + y, 0) };
  }
  const [coeur, setCoeur] = useState(false);
  function doubleTap() {
    setCoeur(true); setTimeout(() => setCoeur(false), 900);
    if (!pub.ma_reaction) choisir('jaime');
  }
  async function choisir(type) {
    setPicker(false);
    if (!connecte) { window.location.href = `/connexion?retour=${retour}`; return; }
    const original = pub;
    const nouveau = type === pub.ma_reaction ? null : type;
    onChange(appliquer(pub, nouveau));
    try { await reagir(pub.id, nouveau); } catch (e) { onChange(original); setInfo(e.message); }
  }
  function debutAppui() { long.current = false; clearTimeout(minuteur.current); minuteur.current = setTimeout(() => { long.current = true; setPicker(true); }, 420); }
  function finAppui() { clearTimeout(minuteur.current); }
  function toucherReaction() { if (long.current) { long.current = false; return; } choisir(pub.ma_reaction ? pub.ma_reaction : 'jaime'); }
  async function ouvrirListe() {
    setFiltreReac('tous'); setListeReac([]);
    try { setListeReac(await reactionsPublication(pub.id)); } catch (e) { setListeReac(null); setInfo(e.message); }
  }
  async function publierPartage() {
    try { await partagerSurProfil(pub.id, pt.texte, pt.audience); setPartageOuvert(false); setPt({ texte: '', audience: 'public' }); onChange({ ...pub, nb_partages: (pub.nb_partages || 0) + 1 }); setInfo(t('Publication partagée sur votre profil.')); } catch (e) { setInfo(e.message); }
  }
  async function partager() {
    if (connecte && pub.audience === 'public' && !(pub.programme_le && new Date(pub.programme_le) > new Date())) { setPartageOuvert(true); return; }
    const r = await partagerPublication(pub.id, pub.texte);
    if (r === 'copie') { setInfo(t('Lien copié')); setTimeout(() => setInfo(''), 2000); }
  }
  async function envoyerLien() {
    setPartageOuvert(false);
    const r = await partagerPublication(pub.id, pub.texte);
    if (r === 'copie') { setInfo(t('Lien copié')); setTimeout(() => setInfo(''), 2000); }
  }
  async function actionSignaler() {
    setMenu(false);
    if (!connecte) { window.location.href = `/connexion?retour=${retour}`; return; }
    const motif = window.prompt(t('Pourquoi signalez-vous cette publication ? (facultatif)'));
    if (motif === null) return;
    try { await signaler('publication', pub.id, utilisateur.id, motif.trim()); setInfo(t('Merci, signalement envoyé.')); } catch (e) { setInfo(e.message); }
  }
  async function actionEcrire() {
    setMenu(false);
    try { window.location.href = `/conversation?id=${await ouvrirConversation(pub.auteur)}`; } catch (e) { setInfo(e.message); }
  }
  const [moinsDeCa, setMoinsDeCa] = useState(false);
  const eco = useEco();
  const [voirPhoto, setVoirPhoto] = useState(false);
  function actionMasquer() { setMenu(false); setMoinsDeCa(true); }
  async function masquerAvec(raison) { setMoinsDeCa(false); await masquer(pub.id, utilisateur.id, raison); onRetire(pub.id); }
  async function ne_plus_voir() {
    setMoinsDeCa(false);
    try { await silencer(pub.lieu_id ? 'lieu' : 'personne', pub.lieu_id || pub.auteur); onRetire(pub.id); } catch (e) { setInfo(e.message); }
  }
  async function actionBloquer() {
    setMenu(false);
    if (!window.confirm(t('Bloquer cette personne ? Vous ne verrez plus ses publications ni ses commentaires.'))) return;
    await bloquer(pub.auteur, utilisateur.id);
    onRetire(pub.id);
  }
  async function actionEpingler() {
    setMenu(false);
    const { error } = await supabase.rpc('epingler_publication', { p_pub: pub.id, p_on: true });
    setInfo(error ? error.message : t('Publication épinglée sur votre profil.'));
  }
  async function actionEnregistrer() {
    setMenu(false);
    if (!connecte) { window.location.href = `/connexion?retour=${retour}`; return; }
    try { const on = await basculerEnregistrement(pub.id); onChange({ ...pub, enregistre: on }); setInfo(on ? t('Publication enregistrée.') : t('Retirée de vos enregistrés.')); } catch (e) { setInfo(e.message); }
  }
  function actionModifier() { setMenu(false); setEd({ texte: pub.texte || '', audience: pub.audience || 'public', commentaires: pub.commentaires_mode || 'tous' }); setEdition(true); }
  async function sauverEdition() {
    try {
      await modifierPublication(pub.id, ed.texte, ed.audience, ed.commentaires);
      onChange({ ...pub, texte: ed.texte.trim(), audience: ed.audience, commentaires_mode: ed.commentaires, modifie_le: ed.texte.trim() !== (pub.texte || '') ? new Date().toISOString() : pub.modifie_le });
      setEdition(false);
    } catch (e) { setInfo(e.message); }
  }
  async function actionSupprimer() {
    setMenu(false);
    if (!window.confirm(t('Supprimer cette publication ?'))) return;
    try { await supprimerPublication(pub); onRetire(pub.id); } catch (e) { window.alert(e.message); }
  }

  const etiquette = pub.source === 'pub' ? null : TYPES[pub.type];
  const miroir = pub.source === 'pub' || pub.source === 'article';
  const nom = pub.source === 'pub'
    ? <strong>{t('Publicité')}</strong>
    : pub.lien_auteur
    ? <Link href={pub.lien_auteur} style={{ color: 'inherit', textDecoration: 'none' }}><strong>{pub.auteur_nom}</strong></Link>
    : pub.lieu_id
    ? <Link href={`/lieu?id=${pub.lieu_id}`}><strong>{pub.auteur_nom}</strong></Link>
    : pub.auteur && pub.auteur_nom !== 'Un fidèle'
      ? <Link href={`/personne?id=${pub.auteur}`} style={{ color: 'inherit', textDecoration: 'none' }}><strong>{pub.auteur_nom}</strong></Link>
      : <strong>{pub.auteur_nom === 'Un fidèle' ? t('Un fidèle') : pub.auteur_nom}</strong>;

  return (
    <article className="publication">
      {moinsDeCa ? (
        <div role="dialog" aria-modal="true" aria-label={t('Je ne veux pas voir ça')} onClick={() => setMoinsDeCa(false)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div className="feuille" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 18 }}>{t('Je ne veux pas voir ça')}</h2>
            <p className="discret" style={{ margin: 0, fontSize: 13 }}>{t('Pourquoi ? Cela nous aide à améliorer votre fil.')}</p>
            {[['Pas intéressé(e)'], ['Je vois trop de publications comme celle-ci'], ['Contenu qui me dérange'], ['Spam ou publicité']].map(([r]) => (
              <button key={r} type="button" className="bouton secondaire plein" onClick={() => masquerAvec(r)}>{t(r)}</button>
            ))}
            {!miroir || pub.lieu_id ? <button type="button" className="bouton secondaire plein" onClick={ne_plus_voir}>{pub.lieu_id ? `${t('Ne plus voir')} ${pub.lieu_nom || t('cette église')}` : `${t('Ne plus voir')} ${pub.auteur_nom || t('cette personne')}`}</button> : null}
            <button type="button" className="bouton secondaire plein" onClick={() => { setMoinsDeCa(false); actionSignaler(); }}>{t('Signaler')}</button>
            <button type="button" className="bouton plein" onClick={() => setMoinsDeCa(false)}>{t('Annuler')}</button>
          </div>
        </div>
      ) : null}
      {sponsor ? <SponsoriserPublication publicationId={pub.id} utilisateur={utilisateur} onFerme={() => setSponsor(false)} /> : null}
      <header className="publication-tete">
        <Avatar nom={pub.source === 'pub' ? '📢' : pub.auteur_nom} photo={pub.auteur_photo} agrandir />
        <span className="element-info" style={{ flex: 1, minWidth: 0 }}>
          <span>{nom}{pub.lieu_id && pub.lieu_verifie ? <span className="verifie-icone" title={t('Profil vérifié')} style={{ marginLeft: 4 }}><Icone nom="verifie" taille={16} /></span> : null}</span>
          {pub.humeur || (pub.identifies && pub.identifies.length) || pub.lieu_etiquette ? (
            <span style={{ fontSize: 14 }}>
              {pub.humeur ? <span>{pub.humeur}</span> : null}
              {pub.identifies && pub.identifies.length ? <span> {t('avec')} {pub.identifies.map((x, k) => <span key={x.id}>{k ? ', ' : ''}<Link href={`/personne?id=${x.id}`} style={{ fontWeight: 700 }}>{x.nom}</Link></span>)}</span> : null}
              {pub.lieu_etiquette ? <span> · 📍 {pub.lieu_tag ? <Link href={`/lieu?id=${pub.lieu_tag}`} style={{ fontWeight: 700 }}>{pub.lieu_etiquette}</Link> : pub.lieu_etiquette}</span> : null}
            </span>
          ) : null}
          {pub.programme_le && new Date(pub.programme_le) > new Date() ? <span className="tag" style={{ justifySelf: 'start' }}>🕒 {t('Programmée pour')} {new Date(pub.programme_le).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}</span> : null}
          <span className="discret" style={{ fontSize: 13 }}>{ilYa(pub.cree_le, langue)}{pub.modifie_le ? ` · ${t('modifié')}` : ''}{etiquette ? ` · ${t(etiquette)}` : ''}{pub.audience === 'amis' ? ` · 👥 ${t('Amis')}` : pub.audience === 'moi' ? ` · 🔒 ${t('Moi seul')}` : ''}</span>
        </span>
        <span style={{ position: 'relative' }}>
          <button type="button" className="rond" aria-label={t('Plus d’options')} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>
          {menu ? (
            <ul className="langue-liste" style={{ minWidth: 200 }}>
              {connecte ? <li><button type="button" onClick={actionEnregistrer}>{pub.enregistre ? t('Retirer des enregistrés') : t('Enregistrer')}</button></li> : null}
              {pub.a_moi ? <><li><button type="button" onClick={() => { setMenu(false); setSponsor(true); }}>{t('Sponsoriser')}</button></li>{!pub.lieu_id && !pub.lien ? <li><button type="button" onClick={actionModifier}>{t('Modifier')}</button></li> : null}{!pub.lieu_id && !pub.lien ? <li><button type="button" onClick={actionEpingler}>{t('Épingler sur mon profil')}</button></li> : null}<li><button type="button" onClick={actionSupprimer}>{t('Supprimer')}</button></li></> : (
                <>
                  <li><button type="button" onClick={actionSignaler}>{t('Signaler')}</button></li>
                  {connecte && !pub.lieu_id && !miroir ? <li><button type="button" onClick={actionEcrire}>{t('Écrire un message')}</button></li> : null}
                  {connecte ? <li><button type="button" onClick={actionMasquer}>{t('Je ne veux pas voir ça')}</button></li> : null}
                  {connecte && !miroir ? <li><button type="button" onClick={actionBloquer}>{t('Bloquer cette personne')}</button></li> : null}
                </>
              )}
            </ul>
          ) : null}
        </span>
      </header>

      {edition ? (
        <div style={{ padding: '0 14px 12px', display: 'grid', gap: 8 }}>
          <textarea value={ed.texte} maxLength={pub.fond > 0 ? 250 : 2000} onChange={(e) => setEd({ ...ed, texte: e.target.value })} style={{ width: '100%', minHeight: 100, borderRadius: 12, border: '1px solid var(--trait)', padding: 10, font: 'inherit', background: 'var(--surface)', color: 'inherit' }} />
          <div className="ligne" style={{ flexWrap: 'wrap', gap: 8 }}>
            <select value={ed.audience} onChange={(e) => setEd({ ...ed, audience: e.target.value })} aria-label={t('Qui peut voir ?')}><option value="public">🌍 {t('Public')}</option><option value="amis">👥 {t('Amis')}</option><option value="moi">🔒 {t('Moi seul')}</option></select>
            <select value={ed.commentaires} onChange={(e) => setEd({ ...ed, commentaires: e.target.value })} aria-label={t('Qui peut commenter ?')}><option value="tous">💬 {t('Tous peuvent commenter')}</option><option value="amis">💬 {t('Amis seulement')}</option><option value="personne">🚫 {t('Commentaires désactivés')}</option></select>
          </div>
          <div className="ligne"><button type="button" className="bouton petit" onClick={sauverEdition} disabled={!ed.texte.trim()}>{t('Enregistrer les modifications')}</button><button type="button" className="bouton secondaire petit" onClick={() => setEdition(false)}>{t('Annuler')}</button></div>
        </div>
      ) : null}
      {edition ? null : pub.texte && pub.fond > 0 && !pub.photo_url && !pub.video_url && FONDS_PUB[pub.fond] ? (
        <div style={{ background: FONDS_PUB[pub.fond].c, minHeight: 260, display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
          <p style={{ margin: 0, color: '#fff', fontWeight: 800, fontSize: tailleTexteFond(pub.texte.length), lineHeight: 1.3, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', textShadow: '0 2px 6px rgba(0,0,0,.25)' }}>{pub.texte}</p>
        </div>
        ) : pub.texte && pub.texte !== '↻' ? <p className={`publication-texte${!pub.photo_url && !pub.video_url && pub.texte.length <= 90 ? ' grand' : ''}`}>{pub.texte}</p> : null}
      {pub.partage ? (
        <div style={{ margin: '0 14px 12px', border: '1px solid var(--trait)', borderRadius: 14, overflow: 'hidden' }}>
          {pub.partage.indisponible ? <p className="discret" style={{ margin: 0, padding: 12 }}>{t('Ce contenu n’est plus disponible.')}</p> : (
            <Link href={`/publication?id=${pub.partage.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'grid' }}>
              <span className="ligne" style={{ gap: 8, padding: '10px 12px' }}><Avatar nom={pub.partage.auteur_nom} photo={pub.partage.auteur_photo} taille={32} /><span><strong>{pub.partage.auteur_nom === 'Un fidèle' ? t('Un fidèle') : pub.partage.auteur_nom}</strong><br /><span className="discret" style={{ fontSize: 12 }}>{ilYa(pub.partage.cree_le, langue)}</span></span></span>
              {pub.partage.texte ? <span style={{ padding: '0 12px 10px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{pub.partage.texte}</span> : null}
              {pub.partage.photo_url ? <img src={pub.partage.photo_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 320, objectFit: 'cover' }} /> : null}
            </Link>
          )}
        </div>
      ) : null}
      {eco && !voirPhoto && ((pub.photos && pub.photos.length > 1) || pub.photo_url) ? (
        <button type="button" className="bouton secondaire" style={{ margin: '4px 14px' }} onClick={() => setVoirPhoto(true)}>{t('Afficher la photo (économie de données)')}</button>
      ) : (pub.photos && pub.photos.length > 1) || pub.photo_url ? (
        <div style={{ position: 'relative' }}>
      {pub.photos && pub.photos.length > 1 ? (
        <div style={{ display: 'grid', gap: 3, gridTemplateColumns: pub.photos.length === 2 ? '1fr 1fr' : pub.photos.length === 3 ? '2fr 1fr' : '1fr 1fr', gridAutoRows: pub.photos.length === 3 ? '120px' : '160px' }}>
          {pub.photos.slice(0, 4).map((u, k) => (
            <PhotoAgrandie key={u} src={u} groupe={pub.photos} index={k} onDoubleTap={doubleTap} style={{ position: 'relative', display: 'block', overflow: 'hidden', gridRow: pub.photos.length === 3 && k === 0 ? 'span 2' : undefined }}>
              <img src={u} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              {k === 3 && pub.photos.length > 4 ? <span style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.5)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 28, fontWeight: 800 }}>+{pub.photos.length - 4}</span> : null}
            </PhotoAgrandie>
          ))}
        </div>
      ) : pub.photo_url ? <PhotoAgrandie src={pub.photo_url} onDoubleTap={doubleTap} style={{ display: 'block' }}><img className="publication-photo" src={pub.photo_url} alt="" loading="lazy" decoding="async" /></PhotoAgrandie> : null}
          {coeur ? <span aria-hidden="true" className="coeur-anim">♥</span> : null}
        </div>
      ) : null}
      {pub.sondage && pub.sondage.options ? (
        <div style={{ padding: '0 14px 12px', display: 'grid', gap: 6 }}>
          {pub.sondage.options.map((o, k) => {
            const pct = pub.sondage.total ? Math.round((o.nb * 100) / pub.sondage.total) : 0;
            const mien = pub.sondage.mon_vote === k;
            const voter = async () => {
              if (!connecte) { window.location.href = `/connexion?retour=${retour}`; return; }
              try { onChange({ ...pub, sondage: await voterSondage(pub.id, k) }); } catch (e) { setInfo(e.message); }
            };
            return (
              <button key={k} type="button" onClick={voter} style={{ position: 'relative', textAlign: 'left', border: mien ? '2px solid #1877F2' : '1px solid var(--trait)', borderRadius: 12, padding: '10px 12px', background: 'var(--surface)', color: 'inherit', cursor: 'pointer', overflow: 'hidden' }}>
                {pub.sondage.mon_vote !== null && pub.sondage.mon_vote !== undefined ? <span style={{ position: 'absolute', inset: 0, width: `${pct}%`, background: 'rgba(24,119,242,.18)' }} /> : null}
                <span style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{mien ? '✓ ' : ''}{o.texte}</span>{pub.sondage.mon_vote !== null && pub.sondage.mon_vote !== undefined ? <strong>{pct} %</strong> : null}</span>
              </button>
            );
          })}
          <span className="discret" style={{ fontSize: 13 }}>{pub.sondage.total} {t('votes')}</span>
        </div>
      ) : null}
      {pub.lien ? (/^https?:\/\//i.test(pub.lien)
        ? <a className="bouton secondaire petit" style={{ margin: '0 14px 10px', display: 'inline-block' }} href={pub.lien} target="_blank" rel="noopener noreferrer">{t('Voir')}</a>
        : <Link className="bouton secondaire petit" style={{ margin: '0 14px 10px', display: 'inline-block' }} href={pub.lien}>{t('Voir')}</Link>) : null}
      {pub.video_url ? <VideoAuto className="publication-video" src={pub.video_url} poster={pub.video_poster} /> : null}

      {pub.nb_jaimes > 0 || pub.nb_commentaires > 0 || pub.nb_partages > 0 ? (
        <div className="publication-compteurs">
          <button type="button" onClick={ouvrirListe} style={{ background: 'none', border: 0, padding: 0, color: 'inherit', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {pub.nb_jaimes > 0 ? <>
              <span aria-hidden="true" style={{ display: 'inline-flex' }}>{Object.entries(pub.reactions || {}).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => <span key={k} style={{ fontSize: 15, marginRight: -3 }}>{REACTIONS[k] ? REACTIONS[k].e : '👍'}</span>)}</span>
              <span style={{ marginLeft: 6 }}>{pub.nb_jaimes}</span></> : null}
          </button>
          <span>{pub.nb_commentaires > 0 ? `${pub.nb_commentaires} ${t('commentaires')}` : null}{pub.nb_partages > 0 ? ` · ${pub.nb_partages} ${t('partages')}` : ''}</span>
        </div>
      ) : null}
      <footer className="publication-actions">
        <span style={{ position: 'relative', flex: 1, display: 'flex' }}>
          {picker ? (
            <span role="menu" style={{ position: 'absolute', bottom: 52, left: 0, zIndex: 20, display: 'flex', gap: 4, background: 'var(--surface)', border: '1px solid var(--trait)', borderRadius: 999, padding: '6px 10px', boxShadow: '0 4px 18px rgba(0,0,0,.25)' }}>
              {Object.entries(REACTIONS).map(([k, r]) => <button key={k} type="button" aria-label={t(r.l)} title={t(r.l)} onClick={() => choisir(k)} style={{ background: 'none', border: 0, fontSize: 30, cursor: 'pointer', padding: '0 3px', transition: 'transform .12s' }}>{r.e}</button>)}
            </span>
          ) : null}
          <button type="button" aria-pressed={!!pub.ma_reaction} onPointerDown={debutAppui} onPointerUp={finAppui} onPointerLeave={finAppui} onPointerCancel={finAppui} onContextMenu={(e) => e.preventDefault()} onClick={toucherReaction}
            style={{ flex: 1, color: pub.ma_reaction && REACTIONS[pub.ma_reaction] ? REACTIONS[pub.ma_reaction].c : undefined, fontWeight: pub.ma_reaction ? 800 : undefined, userSelect: 'none', WebkitUserSelect: 'none' }}>
            {pub.ma_reaction && REACTIONS[pub.ma_reaction] ? <span style={{ fontSize: 20 }}>{REACTIONS[pub.ma_reaction].e}</span> : <Icone nom="coeur" taille={20} contour />} <span>{pub.ma_reaction && REACTIONS[pub.ma_reaction] ? t(REACTIONS[pub.ma_reaction].l) : t('J’aime')}</span>
          </button>
        </span>
        {detail ? (
          <span className="discret" style={{ flex: 1, textAlign: 'center', alignSelf: 'center' }}>{t('Commenter')} ↓</span>
        ) : (
          <Link href={`/publication?id=${pub.id}`}><Icone nom="message" taille={20} /> <span>{t('Commenter')}</span></Link>
        )}
        <button type="button" onClick={partager}><Icone nom="partage" taille={20} /> <span>{t('Partager')}</span></button>
      </footer>
      {picker ? <button type="button" aria-label={t('Fermer')} onClick={() => setPicker(false)} style={{ position: 'fixed', inset: 0, zIndex: 10, background: 'transparent', border: 0 }} /> : null}
      {listeReac && typeof document !== 'undefined' ? createPortal(
        <div role="dialog" aria-modal="true" onClick={() => setListeReac(null)} style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(0,0,0,.6)', display: 'grid', alignItems: 'end' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface, #fff)', color: 'var(--texte, #111)', borderRadius: '18px 18px 0 0', maxHeight: '75vh', overflowY: 'auto', padding: 14, display: 'grid', gap: 10, maxWidth: 680, width: '100%', margin: '0 auto' }}>
            <div className="ligne entre"><strong>{t('Réactions')}</strong><button type="button" aria-label={t('Fermer')} onClick={() => setListeReac(null)} style={{ background: 'none', border: 0, fontSize: 26, cursor: 'pointer', color: 'inherit' }}>×</button></div>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
              {['tous', ...Object.keys(REACTIONS).filter((k) => listeReac.some((x) => x.reaction === k))].map((k) => (
                <button key={k} type="button" onClick={() => setFiltreReac(k)} style={{ flex: 'none', border: 0, borderBottom: filtreReac === k ? '3px solid #1877F2' : '3px solid transparent', background: 'none', color: 'inherit', fontWeight: 700, padding: '8px 10px', cursor: 'pointer' }}>
                  {k === 'tous' ? `${t('Tous')} ${listeReac.length}` : `${REACTIONS[k].e} ${listeReac.filter((x) => x.reaction === k).length}`}
                </button>
              ))}
            </div>
            {listeReac.length === 0 ? <span className="discret">{t('Chargement…')}</span> : listeReac.filter((x) => filtreReac === 'tous' || x.reaction === filtreReac).map((x) => (
              <Link key={x.utilisateur} href={`/personne?id=${x.utilisateur}`} className="ligne" style={{ gap: 10, textDecoration: 'none', color: 'inherit' }}>
                <span style={{ position: 'relative' }}><Avatar nom={x.nom} photo={x.photo_url} taille={40} /><span style={{ position: 'absolute', right: -4, bottom: -4, fontSize: 16 }}>{REACTIONS[x.reaction] ? REACTIONS[x.reaction].e : '👍'}</span></span>
                <strong>{x.nom === 'Un fidèle' ? t('Un fidèle') : x.nom}</strong>
              </Link>
            ))}
          </div>
        </div>, document.body) : null}
      {partageOuvert && typeof document !== 'undefined' ? createPortal(
        <div role="dialog" aria-modal="true" onClick={() => setPartageOuvert(false)} style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(0,0,0,.6)', display: 'grid', alignItems: 'end' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface, #fff)', color: 'var(--texte, #111)', borderRadius: '18px 18px 0 0', padding: 14, display: 'grid', gap: 10, maxWidth: 680, width: '100%', margin: '0 auto' }}>
            <div className="ligne entre"><strong>{t('Partager cette publication')}</strong><button type="button" aria-label={t('Fermer')} onClick={() => setPartageOuvert(false)} style={{ background: 'none', border: 0, fontSize: 26, cursor: 'pointer', color: 'inherit' }}>×</button></div>
            <textarea value={pt.texte} maxLength={2000} placeholder={t('Dites quelque chose à ce sujet…')} onChange={(e) => setPt({ ...pt, texte: e.target.value })} style={{ minHeight: 80, borderRadius: 12, border: '1px solid var(--trait)', padding: 10, font: 'inherit', background: 'var(--fond)', color: 'inherit' }} />
            <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
              <select value={pt.audience} onChange={(e) => setPt({ ...pt, audience: e.target.value })} aria-label={t('Qui peut voir ?')}><option value="public">🌍 {t('Public')}</option><option value="amis">👥 {t('Amis')}</option><option value="moi">🔒 {t('Moi seul')}</option></select>
              <button type="button" className="bouton" onClick={publierPartage}>{t('Partager sur mon profil')}</button>
            </div>
            <button type="button" className="bouton secondaire" onClick={envoyerLien}>{t('Envoyer le lien')}</button>
          </div>
        </div>, document.body) : null}
      {info ? <span role="status" className="discret" style={{ padding: '0 14px 10px', fontSize: 13 }}>{info}</span> : null}
    </article>
  );
}
