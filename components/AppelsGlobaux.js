'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import { Appel, envoyerSonnerie, ecouterAppels, demarrerSonnerie } from '@/lib/appel';
import { mesConversationsV2, envoyerMessage, photosDe } from '@/lib/messagerie';
import { IcWA } from '@/components/Icones';
import { Avatar } from '@/components/Publication';

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Gère tous les appels vocaux : sortants (événement mc-appeler), entrants (Realtime) et ouverture depuis la notification
export default function AppelsGlobaux() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [a, setA] = useState(null);
  const [reduit, setReduit] = useState(false);
  const [, setFlux] = useState(0); // { conv, nom, photo, sens, etat, duree, muet, message }
  const appel = useRef(null);
  const sonnerie = useRef(null);
  const minuteur = useRef(null);
  const attente = useRef(null);
  const chrono = useRef(null);
  const occupe = useRef(false);
  const infos = useRef({ conv: null, sens: null, autre: null });

  const arreterSonnerie = () => { if (sonnerie.current) { sonnerie.current(); sonnerie.current = null; } };
  const tout = useCallback(() => { clearTimeout(minuteur.current); clearTimeout(attente.current); clearInterval(chrono.current); arreterSonnerie(); }, []);

  const clore = useCallback((message, delai = 1800) => {
    tout(); occupe.current = false; appel.current = null;
    setA((x) => (x ? { ...x, etat: 'termine', message } : x));
    setTimeout(() => setA(null), delai);
  }, [tout]);

  // Trace de l'appel dans la conversation (envoyée seulement par la personne qui appelle)
  const tracer = useCallback(async (texte) => {
    const { conv, sens } = infos.current;
    if (sens !== 'sortant' || !utilisateur || !conv) return;
    try { await envoyerMessage({ conv, utilisateurId: utilisateur.id, texte }); } catch { /* ignoré */ }
  }, [utilisateur]);

  const surEtat = useCallback((e) => {
    if (typeof e === 'string') {
      if (e === 'en-cours') {
        clearTimeout(minuteur.current); arreterSonnerie();
        chrono.current = setInterval(() => setA((x) => (x ? { ...x, duree: appel.current ? appel.current.duree() : 0 } : x)), 1000);
      }
      setA((x) => (x ? { ...x, etat: e } : x));
      return;
    }
    const { fin, duree } = e;
    if (duree > 0) { tracer(`${infos.current.video ? '📹' : '📞'} ${t(infos.current.video ? 'Appel vidéo' : 'Appel vocal')} · ${mmss(duree)}`); clore(`${t('Appel terminé')} · ${mmss(duree)}`); }
    else if (fin === 'refuse') { tracer(`${infos.current.video ? '📹' : '📞'} ${t('Appel refusé')}`); clore(t('Appel refusé')); }
    else if (fin === 'manque') { tracer(`${infos.current.video ? '📹' : '📞'} ${t('Appel manqué')}`); clore(t('Pas de réponse')); }
    else if (fin === 'echec') clore(t('La connexion a échoué. Réessayez.'));
    else clore(t('Appel terminé'));
  }, [clore, t, tracer]);

  const demarrer = useCallback(async (conv, role, video = false) => {
    const x = new Appel({ conv, role, onEtat: surEtat, video, onFlux: () => setFlux((n) => n + 1) });
    appel.current = x;
    await x.demarrer();
    return x;
  }, [surEtat]);

  // --- Appel sortant ---
  const appeler = useCallback(async ({ conv, autreId, nom, photo, video = false }) => {
    if (occupe.current || !utilisateur) return;
    occupe.current = true; infos.current = { conv, sens: 'sortant', autre: autreId, video };
    setReduit(false);
    setA({ conv, nom, photo, video, sens: 'sortant', etat: 'connexion', duree: 0, muet: false, camera: true });
    try {
      await demarrer(conv, 'appelant', video);
      const { error } = await supabase.rpc('lancer_appel', { p_conv: conv });
      if (error) throw new Error(error.message);
      envoyerSonnerie(autreId, { conv, nom: 'moi', de: utilisateur.id, video }).catch(() => {});
      setA((x) => (x ? { ...x, etat: 'sonne' } : x));
      sonnerie.current = demarrerSonnerie(true);
      minuteur.current = setTimeout(() => { if (appel.current && !appel.current.debut) appel.current.terminer('manque', true); }, 45000);
    } catch (e) {
      if (appel.current) appel.current.terminer('echec', false);
      clore(e.message, 3500);
    }
  }, [utilisateur, demarrer, clore]);
  useEffect(() => {
    const h = (e) => appeler(e.detail);
    window.addEventListener('mc-appeler', h);
    return () => window.removeEventListener('mc-appeler', h);
  }, [appeler]);

  // --- Appel entrant (conversation connue de la personne uniquement) ---
  const recevoir = useCallback(async (conv, video = false) => {
    if (occupe.current || !utilisateur || !conv) return;
    try {
      const cs = await mesConversationsV2();
      const c = cs.find((x) => x.id === conv && x.type === 'prive');
      if (!c) return;
      occupe.current = true; infos.current = { conv, sens: 'entrant', autre: c.autre, video };
      const ph = c.autre ? (await photosDe([c.autre]))[c.autre] : null;
      setReduit(false);
      setA({ conv, nom: c.titre, photo: ph, video, sens: 'entrant', etat: 'sonne', duree: 0, muet: false, camera: true });
      sonnerie.current = demarrerSonnerie(false);
      attente.current = setTimeout(() => clore(t('Appel manqué')), 45000);
    } catch { occupe.current = false; }
  }, [utilisateur, clore, t]);

  useEffect(() => {
    if (!supabase || !utilisateur) return undefined;
    return ecouterAppels(utilisateur.id, (p) => recevoir(p && p.conv, !!(p && p.video)));
  }, [utilisateur, recevoir]);

  // Ouverture depuis la notification « Appel entrant » : /conversation?id=…&appel=1
  useEffect(() => {
    if (!utilisateur || typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    if (p.get('appel') === '1' && p.get('id')) {
      const id = p.get('id');
      p.delete('appel');
      window.history.replaceState({}, '', `${window.location.pathname}?${p.toString()}`);
      recevoir(id);
    }
  }, [utilisateur, recevoir]);

  async function accepter() {
    clearTimeout(attente.current); arreterSonnerie();
    setA((x) => ({ ...x, etat: 'connexion' }));
    try {
      await demarrer(a.conv, 'appele', !!a.video);
      attente.current = setTimeout(() => { if (appel.current && !appel.current.debut) appel.current.terminer('echec', false); }, 20000);
    } catch (e) { if (appel.current) appel.current.terminer('echec', false); clore(e.message, 3500); }
  }
  function refuser() {
    clearTimeout(attente.current); arreterSonnerie();
    // prévient l'appelant via le canal de l'appel
    const canal = supabase.channel(`appel:${a.conv}`);
    canal.subscribe((s) => { if (s === 'SUBSCRIBED') { canal.send({ type: 'broadcast', event: 'refus', payload: {} }).catch(() => {}); setTimeout(() => supabase.removeChannel(canal), 800); } });
    clore(t('Appel refusé'), 300);
  }
  function raccrocher() {
    if (appel.current) appel.current.terminer(appel.current.debut ? 'local' : 'manque', true);
    else clore(t('Appel terminé'), 300);
  }
  function basculerMuet() {
    const m = !a.muet; if (appel.current) appel.current.muet(m); setA({ ...a, muet: m });
  }

  function basculerCamera() {
    const c = !a.camera; if (appel.current) appel.current.camera(c); setA({ ...a, camera: c });
  }
  function retourner() { if (appel.current) appel.current.retourner(); }

  useEffect(() => () => { tout(); }, [tout]);
  if (!a) return null;

  const x = appel.current;
  const enVideo = !!(a.video || (x && x.video));
  const distantVideo = !!(x && x.distant && x.distant.getVideoTracks().length);
  const videoActif = enVideo && a.etat === 'en-cours' && distantVideo;
  const local = enVideo && x && x.micro && x.micro.getVideoTracks().length ? x.micro : null;
  const nomAppel = enVideo ? t('Appel vidéo') : t('Appel vocal');
  const libelle = a.message
    || (a.etat === 'sonne' ? (a.sens === 'entrant' ? `${nomAppel} ${t('entrant…')}` : t('Ça sonne…'))
      : a.etat === 'connexion' ? t('Connexion…') : a.etat === 'en-cours' ? t('Appel en cours') : '');
  if (reduit && a.etat !== 'termine') {
    return <button type="button" className="wa-barre-appel" onClick={() => setReduit(false)}><IcWA n={enVideo ? 'video' : 'telephone'} t={16} /> {a.nom} · {a.etat === 'en-cours' ? mmss(a.duree || 0) : libelle} — {t('Touchez pour revenir à l’appel')}</button>;
  }
  const B = ({ classe = '', icone, label, onClick }) => (
    <button type="button" className={`wa-appel-bouton ${classe}`} onClick={onClick}><span className="b">{icone}</span>{label}</button>
  );
  const flux = (el, f) => { if (el && f && el.srcObject !== f) { el.srcObject = f; el.play().catch(() => {}); } };
  return (
    <div role="dialog" aria-modal="true" aria-label={nomAppel} className={`wa-appel${videoActif ? ' video-actif' : ''}`}>
      {videoActif ? <video className="distant" ref={(el) => flux(el, x.distant)} autoPlay playsInline muted /> : null}
      {local ? <video className="local" ref={(el) => flux(el, local)} autoPlay playsInline muted /> : null}
      <div className="wa-appel-tete" style={{ position: 'relative', zIndex: 2 }}>
        {a.etat !== 'termine' ? <button type="button" className="wa-appel-rond" onClick={() => setReduit(true)} aria-label={t('Réduire')}><IcWA n="reduire" t={34} /></button> : <span style={{ width: 64 }} />}
        <div className="centre">
          <h2 style={{ fontSize: 30, margin: 0, fontWeight: 800 }}>{a.nom}</h2>
          <div style={{ fontSize: 18, opacity: 0.7, marginTop: 4 }}>{libelle}</div>
          {a.etat === 'en-cours' ? <div style={{ fontSize: 18, opacity: 0.9, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{mmss(a.duree || 0)}</div> : null}
        </div>
        <span style={{ width: 64 }} />
      </div>
      {videoActif ? <span style={{ flex: 1 }} /> : <Avatar nom={a.nom} photo={a.photo} taille={Math.min(300, typeof window !== 'undefined' ? window.innerWidth - 90 : 280)} />}
      <div className="wa-appel-panneau">
        {a.sens === 'entrant' && a.etat === 'sonne' ? (
          <>
            <B classe="rouge" icone={<IcWA n="raccrocher" t={34} />} label={t('Refuser')} onClick={refuser} />
            <B classe="vert" icone={<IcWA n={enVideo ? 'video' : 'telephone'} t={32} />} label={t('Répondre')} onClick={accepter} />
          </>
        ) : a.etat === 'termine' ? <span style={{ padding: '14px 0', fontSize: 17, opacity: 0.85 }}>{a.message}</span> : (
          <>
            {local ? <B classe={a.camera ? '' : 'actif'} icone={<IcWA n={a.camera ? 'video' : 'videoCoupee'} t={30} />} label={t('Caméra')} onClick={basculerCamera} /> : null}
            {local ? <B icone={<IcWA n="retourner" t={30} />} label={t('Retourner')} onClick={retourner} /> : null}
            <B classe={a.muet ? 'actif' : ''} icone={<IcWA n={a.muet ? 'microCoupe' : 'micro'} t={30} />} label={t('Silence')} onClick={basculerMuet} />
            <B classe="rouge" icone={<IcWA n="raccrocher" t={34} />} label={t('Terminer')} onClick={raccrocher} />
          </>
        )}
      </div>
    </div>
  );
}
