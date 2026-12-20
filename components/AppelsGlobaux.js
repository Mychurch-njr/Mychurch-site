'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import { Appel, envoyerSonnerie, ecouterAppels, demarrerSonnerie } from '@/lib/appel';
import { mesConversationsV2, envoyerMessage, photosDe } from '@/lib/messagerie';
import { Avatar } from '@/components/Publication';

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Gère tous les appels vocaux : sortants (événement mc-appeler), entrants (Realtime) et ouverture depuis la notification
export default function AppelsGlobaux() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [a, setA] = useState(null); // { conv, nom, photo, sens, etat, duree, muet, message }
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
    if (duree > 0) { tracer(`📞 ${t('Appel vocal')} · ${mmss(duree)}`); clore(`${t('Appel terminé')} · ${mmss(duree)}`); }
    else if (fin === 'refuse') { tracer(`📞 ${t('Appel refusé')}`); clore(t('Appel refusé')); }
    else if (fin === 'manque') { tracer(`📞 ${t('Appel manqué')}`); clore(t('Pas de réponse')); }
    else if (fin === 'echec') clore(t('La connexion a échoué. Réessayez.'));
    else clore(t('Appel terminé'));
  }, [clore, t, tracer]);

  const demarrer = useCallback(async (conv, role) => {
    const x = new Appel({ conv, role, onEtat: surEtat });
    appel.current = x;
    await x.demarrer();
    return x;
  }, [surEtat]);

  // --- Appel sortant ---
  const appeler = useCallback(async ({ conv, autreId, nom, photo }) => {
    if (occupe.current || !utilisateur) return;
    occupe.current = true; infos.current = { conv, sens: 'sortant', autre: autreId };
    setA({ conv, nom, photo, sens: 'sortant', etat: 'connexion', duree: 0, muet: false });
    try {
      await demarrer(conv, 'appelant');
      const { error } = await supabase.rpc('lancer_appel', { p_conv: conv });
      if (error) throw new Error(error.message);
      envoyerSonnerie(autreId, { conv, nom: 'moi', de: utilisateur.id }).catch(() => {});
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
  const recevoir = useCallback(async (conv) => {
    if (occupe.current || !utilisateur || !conv) return;
    try {
      const cs = await mesConversationsV2();
      const c = cs.find((x) => x.id === conv && x.type === 'prive');
      if (!c) return;
      occupe.current = true; infos.current = { conv, sens: 'entrant', autre: c.autre };
      const ph = c.autre ? (await photosDe([c.autre]))[c.autre] : null;
      setA({ conv, nom: c.titre, photo: ph, sens: 'entrant', etat: 'sonne', duree: 0, muet: false });
      sonnerie.current = demarrerSonnerie(false);
      attente.current = setTimeout(() => clore(t('Appel manqué')), 45000);
    } catch { occupe.current = false; }
  }, [utilisateur, clore, t]);

  useEffect(() => {
    if (!supabase || !utilisateur) return undefined;
    return ecouterAppels(utilisateur.id, (p) => recevoir(p && p.conv));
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
      await demarrer(a.conv, 'appele');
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

  useEffect(() => () => { tout(); }, [tout]);
  if (!a) return null;

  const bouton = (couleur) => ({ width: 68, height: 68, borderRadius: '50%', border: 0, background: couleur, color: '#fff', fontSize: 28, cursor: 'pointer', display: 'grid', placeItems: 'center' });
  const libelle = a.message
    || (a.etat === 'sonne' ? (a.sens === 'entrant' ? t('Appel vocal entrant…') : t('Ça sonne…'))
      : a.etat === 'connexion' ? t('Connexion…') : a.etat === 'en-cours' ? mmss(a.duree || 0) : '');
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Appel vocal')} style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'linear-gradient(180deg,#0B1B4D,#16348C)', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(60px + env(safe-area-inset-top)) 24px calc(48px + env(safe-area-inset-bottom))' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
        <Avatar nom={a.nom} photo={a.photo} taille={132} />
        <h2 style={{ fontSize: 28, margin: 0 }}>{a.nom}</h2>
        <span style={{ fontSize: 18, opacity: 0.85 }}>{libelle}</span>
      </div>
      <div style={{ display: 'flex', gap: 36, alignItems: 'center' }}>
        {a.sens === 'entrant' && a.etat === 'sonne' ? (
          <>
            <button type="button" onClick={refuser} aria-label={t('Refuser')} style={bouton('#DC2626')}>✕</button>
            <button type="button" onClick={accepter} aria-label={t('Répondre')} style={bouton('#16A34A')}>📞</button>
          </>
        ) : a.etat === 'termine' ? null : (
          <>
            {a.etat === 'en-cours' ? <button type="button" onClick={basculerMuet} aria-label={t('Couper le micro')} style={bouton(a.muet ? '#F2A93B' : 'rgba(255,255,255,.2)')}>{a.muet ? '🔇' : '🎤'}</button> : null}
            <button type="button" onClick={raccrocher} aria-label={t('Raccrocher')} style={bouton('#DC2626')}>📵</button>
          </>
        )}
      </div>
    </div>
  );
}
