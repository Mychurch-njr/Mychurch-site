'use client';

import { IcWA } from '@/components/Icones';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { Avatar } from '@/components/Publication';
import { storiesActives, storiesGroupe, voirStory, supprimerStory, purgerStories } from '@/lib/stories';
import EditeurStory from '@/components/EditeurStory';
import EditeurStoryVideo from '@/components/EditeurStoryVideo';
import { ouvrirConversation, contacterEglise, envoyerMessage } from '@/lib/messagerie';
import { signaler } from '@/lib/social';

const DUREE = 6000;

const RAPIDES = ['Trop belle 😍', '🙏', '🔥', 'Amen !', 'Gloire à Dieu 🙌'];

export function Visionneuse({ groupes, depart, onFermer, onChange }) {
  const { t, langue } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [g, setG] = useState(depart);
  const [items, setItems] = useState(null);
  const [i, setI] = useState(0);
  const [info, setInfo] = useState('');
  const [pause, setPause] = useState(false);
  const [menu, setMenu] = useState(false);
  const [texte, setTexte] = useState('');
  const [focus, setFocus] = useState(false);
  const [envoye, setEnvoye] = useState('');
  const [vues, setVues] = useState(null);      // liste des vues (auteur seulement) : null = fermée
  const [reaction, setReaction] = useState({}); // ma réaction par story
  const [glisse, setGlisse] = useState(null);   // { x, y, dx, dy } pendant un geste
  const audio = useRef(null);
  const lecteur = useRef(null);
  const [videoMuet, setVideoMuet] = useState(false);
  const [sonBloque, setSonBloque] = useState(false);
  const tm = useRef(null);
  const reste = useRef(DUREE);
  const debut = useRef(0);
  const groupe = groupes[g];
  const stop = pause || menu || focus || vues !== null || glisse !== null;

  useEffect(() => {
    let vivant = true; setItems(null); setI(0); setInfo(''); setMenu(false);
    storiesGroupe(groupe.cle).then((d) => {
      if (!vivant) return;
      if (!d.length) { suivantGroupe(); return; }
      setItems(d);
      const premier = d.findIndex((x) => !x.vu);
      setI(premier > 0 ? premier : 0);
    }).catch((e) => { if (vivant) setInfo(e.message); });
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);

  const courant = items && items[i];
  const dureeDe = (x) => (x && x.video_url ? Math.min(3600, Math.max(1, x.duree || 15)) * 1000 : DUREE);
  const suivantGroupe = useCallback(() => { if (g < groupes.length - 1) setG(g + 1); else onFermer(); }, [g, groupes.length, onFermer]);
  const suivant = useCallback(() => { if (items && i < items.length - 1) setI(i + 1); else suivantGroupe(); }, [items, i, suivantGroupe]);
  const precedent = () => { if (i > 0) setI(i - 1); else if (g > 0) setG(g - 1); };

  useEffect(() => { if (courant) { reste.current = dureeDe(courant); voirStory(courant.id).catch(() => {}); } }, [courant]);
  useEffect(() => {
    if (!courant || stop) return undefined;
    debut.current = Date.now();
    tm.current = setTimeout(suivant, reste.current);
    return () => { clearTimeout(tm.current); reste.current = Math.max(300, reste.current - (Date.now() - debut.current)); };
  }, [courant, suivant, stop]);

  // Vidéo de la story : lecture avec le son (sinon sans son, toucher pour l'activer), pause avec la story
  const aVideo = !!(courant && courant.video_url);
  useEffect(() => {
    const v = lecteur.current; if (!v) return;
    if (!aVideo || stop) { v.pause(); return; }
    v.muted = videoMuet;
    const p = v.play();
    if (p && p.catch) p.catch(() => { v.muted = true; setVideoMuet(true); v.play().catch(() => {}); });
  }, [aVideo, stop, courant, videoMuet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (lecteur.current && aVideo) lecteur.current.currentTime = 0; }, [courant]); // eslint-disable-line react-hooks/exhaustive-deps

  // Musique de la story : lecture quand la story avance, pause avec elle
  const musique = courant && !courant.video_url && courant.musique && courant.musique.url ? courant.musique : null;
  useEffect(() => {
    const a = audio.current; if (!a) return;
    if (!musique || stop) { a.pause(); return; }
    const p = a.play(); if (p && p.catch) p.then(() => setSonBloque(false)).catch(() => setSonBloque(true));
  }, [musique, stop, courant]); // eslint-disable-line react-hooks/exhaustive-deps

  async function supprimer() {
    setMenu(false);
    if (!window.confirm(t('Supprimer cette story ?'))) return;
    try { await supprimerStory(courant.id); onChange(); const rest = items.filter((x) => x.id !== courant.id); if (rest.length) { setItems(rest); setI(Math.min(i, rest.length - 1)); } else suivantGroupe(); }
    catch (e) { setInfo(e.message); }
  }

  async function signalerStory() {
    setMenu(false);
    const motif = window.prompt(t('Pourquoi signalez-vous cette story ?'));
    if (motif === null || !utilisateur) return;
    try { await signaler('story', courant.id, utilisateur.id, motif.trim()); setInfo(t('Merci, signalement envoyé.')); } catch (e) { setInfo(e.message); }
  }
  async function reagir(emoji) {
    if (!courant) return;
    const deja = reaction[courant.id] === emoji;
    setReaction((r) => ({ ...r, [courant.id]: deja ? null : emoji }));
    setEnvoye(deja ? '' : emoji); setTimeout(() => setEnvoye(''), 1500);
    try { await supabase.rpc('reagir_story', { p_id: courant.id, p_emoji: deja ? null : emoji }); } catch (e) { setInfo(e.message); }
  }
  async function ouvrirVues() {
    setVues([]);
    const r = await supabase.rpc('vues_story', { p_id: courant.id });
    setVues(r.error ? [] : r.data || []);
  }
  // Gestes : glisser vers le bas = fermer ; glisser à gauche/droite = personne suivante/précédente
  const toucheDebut = (e) => { const p = e.touches[0]; setGlisse({ x: p.clientX, y: p.clientY, dx: 0, dy: 0 }); };
  const toucheBouge = (e) => { if (!glisse) return; const p = e.touches[0]; setGlisse({ ...glisse, dx: p.clientX - glisse.x, dy: p.clientY - glisse.y }); };
  const toucheFin = () => {
    if (!glisse) return;
    const { dx, dy } = glisse; setGlisse(null);
    if (dy > 110 && dy > Math.abs(dx)) onFermer();
    else if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) suivantGroupe(); else if (g > 0) setG(g - 1); }
  };
  const monCompte = !groupe.est_eglise && !groupe.une && utilisateur && groupe.auteur === utilisateur.id;
  const soiUne = !!(groupe.une && utilisateur && groupe.auteur === utilisateur.id);
  async function repondre(message) {
    const m = (message || '').trim();
    if (!m || !utilisateur) return;
    setInfo('');
    try {
      const conv = groupe.est_eglise ? await contacterEglise(groupe.lieu_id) : await ouvrirConversation(groupe.auteur);
      await envoyerMessage({ conv: conv && conv.id ? conv.id : conv, utilisateurId: utilisateur.id, texte: `${t('Réponse à votre story')} : ${m}` });
      setTexte(''); setFocus(false); setEnvoye(t('Envoyé'));
      setTimeout(() => setEnvoye(''), 1800);
    } catch (e) { setInfo(e.message); }
  }

  const bouton = { background: 'none', border: 0, color: '#fff', cursor: 'pointer', padding: '0 8px' };
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Story')} onTouchStart={toucheDebut} onTouchMove={toucheBouge} onTouchEnd={toucheFin} onTouchCancel={() => setGlisse(null)}
      style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column', touchAction: 'pan-x', transform: glisse && glisse.dy > 0 && glisse.dy > Math.abs(glisse.dx) ? `translateY(${glisse.dy}px) scale(${Math.max(0.85, 1 - glisse.dy / 1500)})` : 'none', borderRadius: glisse && glisse.dy > 20 ? 18 : 0, opacity: glisse && glisse.dy > 0 ? Math.max(0.5, 1 - glisse.dy / 600) : 1 }}>
      <div style={{ display: 'flex', gap: 4, padding: 'calc(10px + env(safe-area-inset-top)) 10px 6px' }}>
        {(items || []).map((x, k) => (
          <span key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,.3)', overflow: 'hidden' }}>
            <span key={k === i ? `a${i}${g}` : `b${k}`} style={{ display: 'block', height: '100%', background: '#fff', width: k < i ? '100%' : '0%', animation: k === i ? `mc-story ${dureeDe(x)}ms linear forwards` : 'none', animationPlayState: stop ? 'paused' : 'running' }} />
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 12px', position: 'relative', zIndex: 3 }}>
        <Avatar nom={groupe.nom} photo={groupe.photo} taille={38} />
        <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{groupe.nom}{courant ? <span style={{ fontWeight: 400, opacity: 0.75, marginLeft: 8, fontSize: 13 }}>{ilYa(courant.cree_le, langue)}</span> : null}</strong>
        </span>
        {courant && (courant.peut_gerer || utilisateur) ? <button type="button" onClick={() => setMenu(!menu)} aria-label={t('Options')} style={{ ...bouton, fontSize: 26 }}><IcWA n="pointsH" t={26} /></button> : null}
        <button type="button" onClick={onFermer} aria-label={t('Fermer')} style={{ ...bouton, fontSize: 30 }}>×</button>
        {menu ? (
          <div style={{ position: 'absolute', right: 48, top: 40, background: '#262628', borderRadius: 12, padding: 6, boxShadow: '0 6px 20px rgba(0,0,0,.5)' }}>
            {courant && courant.peut_gerer ? <button type="button" onClick={supprimer} style={{ ...bouton, padding: '10px 16px', fontSize: 15 }}><IcWA n="corbeille" t={18} /> {t('Supprimer')}</button> : null}
            {courant && !courant.peut_gerer ? <button type="button" onClick={signalerStory} style={{ ...bouton, padding: '10px 16px', fontSize: 15 }}><IcWA n="drapeau" t={18} /> {t('Signaler')}</button> : null}
          </div>
        ) : null}
      </div>
      <div style={{ flex: 1, position: 'relative', display: 'grid', placeItems: 'center', minHeight: 0, margin: '6px 0', borderRadius: 16, overflow: 'hidden' }}>
        {musique ? <audio ref={audio} key={musique.url} src={musique.url} loop preload="auto" /> : null}
        {musique ? <button type="button" onClick={() => { if (audio.current) audio.current.play().then(() => setSonBloque(false)).catch(() => {}); }} style={{ position: 'absolute', left: 12, top: 8, zIndex: 4, maxWidth: '75%', background: 'rgba(0,0,0,.55)', color: '#fff', border: 0, borderRadius: 999, padding: '6px 12px', fontSize: 13, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sonBloque ? '🔇' : '🎵'} {musique.titre}{musique.artiste ? ` — ${musique.artiste}` : ''}{sonBloque ? ` · ${t('Toucher pour le son')}` : ''}</button> : null}
        {courant && courant.video_url ? <video key={courant.id} ref={lecteur} src={courant.video_url} poster={courant.url} playsInline preload="auto" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : null}
        {courant && courant.video_url && videoMuet ? <button type="button" onClick={() => setVideoMuet(false)} style={{ position: 'absolute', left: 12, top: 8, zIndex: 4, background: 'rgba(0,0,0,.55)', color: '#fff', border: 0, borderRadius: 999, padding: '6px 12px', fontSize: 13, cursor: 'pointer' }}>🔇 {t('Toucher pour le son')}</button> : null}
        {courant && !courant.video_url ? <img src={courant.url} alt="" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ opacity: 0.7 }}>{info || t('Chargement…')}</span>}
        <button type="button" aria-label={t('Précédent')} onClick={precedent}
          onPointerDown={() => setPause(true)} onPointerUp={() => setPause(false)} onPointerLeave={() => setPause(false)} onPointerCancel={() => setPause(false)}
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '35%', background: 'transparent', border: 0 }} />
        <button type="button" aria-label={t('Suivant')} onClick={suivant}
          onPointerDown={() => setPause(true)} onPointerUp={() => setPause(false)} onPointerLeave={() => setPause(false)} onPointerCancel={() => setPause(false)}
          style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '65%', background: 'transparent', border: 0 }} />
        {courant && courant.legende ? <p style={{ position: 'absolute', left: 0, right: 0, bottom: 8, margin: 0, textAlign: 'center', textShadow: '0 1px 4px #000', padding: '0 16px', pointerEvents: 'none' }}>{courant.legende}</p> : null}
      </div>
      <div style={{ padding: '4px 12px calc(12px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {monCompte || (courant && courant.peut_gerer) ? (
          <button type="button" onClick={ouvrirVues} style={{ ...bouton, fontSize: 15, justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 4px' }}><IcWA n="oeil" t={18} /> {(courant && courant.nb_vues) || 0} {t('vues')} ▴</button>
        ) : soiUne ? null : (
          <>
            {focus || !texte ? (
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                {RAPIDES.map((r) => <button key={r} type="button" onClick={() => repondre(r)} style={{ flex: 'none', borderRadius: 999, border: '1px solid rgba(255,255,255,.5)', background: 'rgba(255,255,255,.12)', color: '#fff', padding: '8px 14px', fontSize: 15, cursor: 'pointer' }}>{r}</button>)}
              </div>
            ) : null}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input value={texte} onChange={(e) => setTexte(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} maxLength={500} placeholder={t('Envoyer un message…')} aria-label={t('Envoyer un message…')}
                onKeyDown={(e) => { if (e.key === 'Enter') repondre(texte); }}
                style={{ flex: 1, minWidth: 0, borderRadius: 999, border: '1px solid rgba(255,255,255,.5)', background: 'transparent', color: '#fff', padding: '11px 16px', fontSize: 16 }} />
              {texte.trim() ? <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => repondre(texte)} style={{ ...bouton, fontWeight: 800, fontSize: 15 }}>{t('Envoyer')}</button>
                : groupe.une ? null : ['❤️', '🙏', '👍', '😆', '😮'].map((e) => <button key={e} type="button" onClick={() => reagir(e)} aria-label={e} aria-pressed={courant && reaction[courant.id] === e} style={{ ...bouton, fontSize: 26, padding: '0 3px', opacity: courant && reaction[courant.id] && reaction[courant.id] !== e ? 0.45 : 1, transform: courant && reaction[courant.id] === e ? 'scale(1.25)' : 'none' }}>{e}</button>)}
            </div>
          </>
        )}
        {envoye ? <span style={{ textAlign: 'center', fontSize: 13 }}>✓ {envoye}</span> : null}
        {info && courant ? <span role="alert" style={{ fontSize: 12 }}>{info}</span> : null}
      </div>
      {vues !== null ? (
        <div role="dialog" aria-modal="true" aria-label={t('Vues')} onClick={() => setVues(null)} style={{ position: 'absolute', inset: 0, zIndex: 5, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxHeight: '65%', overflowY: 'auto', background: '#1C1C1E', borderRadius: '18px 18px 0 0', padding: '14px 16px calc(16px + env(safe-area-inset-bottom))' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 17 }}>{t('Vues')} · {vues.length}</strong>
              <button type="button" onClick={() => setVues(null)} aria-label={t('Fermer')} style={{ ...bouton, fontSize: 26 }}>×</button>
            </div>
            {vues.length ? vues.map((v) => (
              <div key={v.utilisateur} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
                <Avatar nom={v.nom} photo={v.photo} taille={40} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700 }}>{v.nom}</span>
                {v.emoji ? <span style={{ fontSize: 24 }}>{v.emoji}</span> : null}
              </div>
            )) : <span style={{ opacity: 0.7 }}>{t('Personne n’a encore vu cette story.')}</span>}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Barre de stories façon réseau social : cartes verticales, « Créer une story » en premier
export default function StoriesBarre() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [groupes, setGroupes] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [editeur, setEditeur] = useState(null); // { fichier: File | null }
  const [editeurVideo, setEditeurVideo] = useState(null); // { fichier: File }
  const [choix, setChoix] = useState(false);
  const [eglises, setEglises] = useState([]);
  const [info, setInfo] = useState('');
  const [moiPhoto, setMoiPhoto] = useState(null);
  const [directs, setDirects] = useState([]);
  useEffect(() => { if (supabase) supabase.rpc('directs_actifs').then((r) => setDirects(r.error ? [] : r.data || []), () => {}); }, []);
  useEffect(() => { if (utilisateur && new URLSearchParams(window.location.search).get('story')) setChoix(true); }, [utilisateur]);

  const charger = useCallback(() => { if (supabase) storiesActives().then(setGroupes).catch(() => setGroupes([])); }, []);
  useEffect(() => { if (supabase) { purgerStories().catch(() => {}); } charger(); }, [charger, utilisateur]);
  useEffect(() => {
    if (!supabase || !utilisateur) { setEglises([]); setMoiPhoto(null); return; }
    supabase.from('roles').select('lieu_id, lieux(nom)').eq('utilisateur', utilisateur.id).eq('niveau', 'responsable').not('lieu_id', 'is', null)
      .then(({ data }) => setEglises(data || []));
    supabase.rpc('restaurer_photo_si_expiree', { p_id: utilisateur.id }).then(() => {}, () => {});
    supabase.from('profils').select('photo_url').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setMoiPhoto((data && data.photo_url) || null), () => {});
  }, [utilisateur]);

  if (!supabase) return null;
  const liste = groupes || [];
  if (!utilisateur && !liste.length && !directs.length) return null;
  const moi = utilisateur ? `u:${utilisateur.id}` : null;
  const W = 112; const Ht = 190;
  const carte = { position: 'relative', flex: 'none', width: W, height: Ht, borderRadius: 14, overflow: 'hidden', border: 0, padding: 0, cursor: 'pointer', color: '#fff', background: '#1B2647', boxShadow: '0 2px 8px rgba(0,0,0,.18)', textAlign: 'left' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '2px 2px 8px', scrollbarWidth: 'none' }}>
        {utilisateur ? (
          <button type="button" onClick={() => setChoix(true)} style={{ ...carte, color: 'inherit', background: 'var(--surface)', border: '1px solid var(--trait)', display: 'flex', flexDirection: 'column' }} aria-label={t('Créer une story')}>
            <span style={{ flex: 1, background: '#16348C', display: 'block', position: 'relative' }}>
              {moiPhoto ? <img src={moiPhoto} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ display: 'grid', placeItems: 'center', height: '100%', fontSize: 38, opacity: 0.5 }}><IcWA n="amis" t={44} /></span>}
            </span>
            <span style={{ position: 'absolute', left: '50%', top: Ht * 0.62 - 20, transform: 'translateX(-50%)', width: 40, height: 40, borderRadius: '50%', background: '#2F5BD6', color: '#fff', border: '3px solid var(--surface)', display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 700 }} aria-hidden="true">+</span>
            <span style={{ height: Ht * 0.38, display: 'grid', placeItems: 'end center', paddingBottom: 8, fontSize: 12, fontWeight: 700 }}>{t('Créer une story')}</span>
          </button>
        ) : null}
        {directs.map((d) => (
          <a key={`d${d.id}`} href={`/direct?id=${d.id}`} style={{ ...carte, textDecoration: 'none', display: 'block', outline: '3px solid #D92D20', outlineOffset: -3 }} aria-label={`${t('En direct')} : ${d.lieu_nom}`}>
            {d.lieu_photo ? <img src={d.lieu_photo} alt="" loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
            <span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 35%, transparent 55%, rgba(0,0,0,.7) 100%)' }} />
            <span style={{ position: 'absolute', left: 8, top: 8, background: '#D92D20', color: '#fff', borderRadius: 6, padding: '1px 7px', fontSize: 11, fontWeight: 800 }}>● {t('DIRECT')}</span>
            <span style={{ position: 'absolute', left: 8, right: 8, bottom: 8, fontSize: 12, fontWeight: 700, lineHeight: 1.2 }}>{d.lieu_nom}</span>
          </a>
        ))}
        {liste.map((gr, k) => (
          <button key={gr.cle} type="button" onClick={() => setOuvert(k)} style={carte} aria-label={gr.nom}>
            {gr.miniature ? <img src={gr.miniature} alt="" loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
            <span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 35%, transparent 55%, rgba(0,0,0,.7) 100%)' }} />
            <span style={{ position: 'absolute', left: 8, top: 8, width: 38, height: 38, borderRadius: '50%', padding: 2, background: gr.tout_vu ? 'rgba(255,255,255,.55)' : 'linear-gradient(135deg, #2F5BD6, #60A5FA)', display: 'grid', placeItems: 'center' }}>
              <span style={{ width: 32, height: 32, borderRadius: '50%', overflow: 'hidden', border: '2px solid #0B0F1A', display: 'block' }}><Avatar nom={gr.nom} photo={gr.photo} taille={32} /></span>
            </span>
            <span style={{ position: 'absolute', left: 8, right: 8, bottom: 8, fontSize: 12, fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>{gr.cle === moi ? t('Votre story') : gr.nom}</span>
          </button>
        ))}
      </div>
      {info ? <span role="status" className="discret">{info}</span> : null}

      {choix ? (
        <div role="dialog" aria-modal="true" onClick={() => setChoix(false)} style={{ position: 'fixed', inset: 0, zIndex: 290, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} className="panneau" style={{ width: '100%', maxWidth: 480, borderRadius: '20px 20px 0 0', gap: 10, paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
            <h2 style={{ fontSize: 18 }}>{t('Créer une story')}</h2>
            <label className="bouton plein" style={{ cursor: 'pointer' }}>
              <IcWA n="camera" t={20} /> {t('Photo')}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { setChoix(false); setInfo(''); setEditeur({ fichier: f }); } }} />
            </label>
            <label className="bouton secondaire plein" style={{ cursor: 'pointer' }}>
              🎬 {t('Vidéo (50 Mo maximum)')}
              <input type="file" accept="video/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { setChoix(false); setInfo(''); setEditeurVideo({ fichier: f }); } }} />
            </label>
            <button type="button" className="bouton secondaire plein" onClick={() => { setChoix(false); setInfo(''); setEditeur({ fichier: null }); }}>Aa {t('Texte')}</button>
            <button type="button" className="bouton secondaire plein" onClick={() => setChoix(false)}>{t('Annuler')}</button>
          </div>
        </div>
      ) : null}
      {editeurVideo ? <EditeurStoryVideo fichier={editeurVideo.fichier} eglises={eglises} utilisateurId={utilisateur.id} onAnnuler={() => setEditeurVideo(null)} onFini={() => { setEditeurVideo(null); setInfo(t('Story publiée pour 24 h.')); charger(); }} /> : null}
      {editeur ? <EditeurStory fichier={editeur.fichier} eglises={eglises} utilisateurId={utilisateur.id} onAnnuler={() => setEditeur(null)} onFini={() => { setEditeur(null); setInfo(t('Story publiée pour 24 h.')); charger(); }} /> : null}
      {ouvert !== null && liste[ouvert] ? <Visionneuse groupes={liste} depart={ouvert} onFermer={() => { setOuvert(null); charger(); }} onChange={charger} /> : null}
    </div>
  );
}
