'use client';

import { useEffect, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { preparerVideo, compresserVideo, libererVideo } from '@/lib/video';
import { publierStoryVideo } from '@/lib/stories';
import ChoixPublicStory from '@/components/ChoixPublicStory';

const DUREE_STORY = 60;

// Story vidéo : aperçu, légende, public, puis compression dans le navigateur et publication
export default function EditeurStoryVideo({ fichier, eglises, utilisateurId, onFini, onAnnuler }) {
  const { t } = useLangue();
  const [prep, setPrep] = useState(null);
  const [legende, setLegende] = useState('');
  const [lieu, setLieu] = useState('');
  const [audience, setAudience] = useState('amis');
  const [liste, setListe] = useState([]);
  const [cacher, setCacher] = useState([]);
  const [etat, setEtat] = useState('');            // '' | compression | envoi
  const [pct, setPct] = useState(0);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    let vivant = true; let p = null;
    preparerVideo(fichier).then((x) => {
      if (!vivant) { libererVideo(x); return; }
      if (x.duree > DUREE_STORY + 0.5) { libererVideo(x); setErreur(`${t('Vidéo trop longue : 60 secondes maximum pour une story.')} (${Math.round(x.duree)} s)`); return; }
      p = x; setPrep(x);
    }).catch((e) => { if (vivant) setErreur(e.message); });
    return () => { vivant = false; libererVideo(p); };
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  // Doit démarrer directement depuis le toucher (lecture automatique sur iPhone)
  function partager() {
    if (!prep || etat) return;
    if (!lieu && audience === 'perso' && !liste.length) { setErreur(t('Choisissez au moins une personne.')); return; }
    setErreur(''); setEtat('compression'); setPct(0);
    compresserVideo(prep, (x) => setPct(Math.round(x * 100)))
      .then(async (video) => {
        setEtat('envoi'); setPct(100);
        await publierStoryVideo({ utilisateurId, video, legende, lieuId: lieu || null, audience, liste: audience === 'perso' ? liste : [], cacher });
        onFini();
      })
      .catch((e) => { setErreur(e.message); setEtat(''); });
  }

  const occupe = !!etat;
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Nouvelle story vidéo')} style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 'calc(10px + env(safe-area-inset-top)) 12px 8px' }}>
        <button type="button" onClick={onAnnuler} disabled={occupe} aria-label={t('Retour')} style={{ background: 'rgba(60,60,60,.72)', border: 0, color: '#fff', borderRadius: '50%', width: 40, height: 40, fontSize: 22, cursor: 'pointer' }}>‹</button>
        <strong style={{ fontSize: 17 }}>{t('Story vidéo')}</strong>
        {prep ? <span style={{ opacity: 0.7, fontSize: 13 }}>{Math.round(prep.duree)} s / 60 s</span> : null}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 14px 14px', display: 'grid', gap: 12, alignContent: 'start' }}>
        <div style={{ position: 'relative', justifySelf: 'center', width: 'min(100%, 260px)', aspectRatio: '9 / 16', background: '#111', borderRadius: 16, overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
          {prep ? <video src={prep.url} controls={!occupe} muted playsInline preload="metadata" poster={undefined} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ opacity: 0.7, padding: 12, textAlign: 'center' }}>{erreur || t('Chargement…')}</span>}
        </div>
        <input value={legende} onChange={(e) => setLegende(e.target.value)} maxLength={200} placeholder={t('Ajouter une légende…')} aria-label={t('Légende')} disabled={occupe}
          style={{ borderRadius: 12, border: '1px solid rgba(255,255,255,.3)', background: 'rgba(255,255,255,.08)', color: '#fff', padding: 12, fontSize: 16 }} />
        {eglises.length ? (
          <select aria-label={t('Publier en tant que')} value={lieu} onChange={(e) => setLieu(e.target.value)} disabled={occupe} style={{ borderRadius: 12, padding: '10px 12px', background: '#2B2B2E', color: '#fff', border: 0, fontSize: 15 }}>
            <option value="">{t('Mon profil')}</option>
            {eglises.map((e) => <option key={e.lieu_id} value={e.lieu_id}>{e.lieux && e.lieux.nom} · {t('Public')}</option>)}
          </select>
        ) : null}
        {!lieu ? <ChoixPublicStory audience={audience} setAudience={setAudience} liste={liste} setListe={setListe} cacher={cacher} setCacher={setCacher} /> : null}
        {etat ? (
          <div role="status" style={{ display: 'grid', gap: 6 }}>
            <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,.25)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${pct}%`, background: '#fff' }} /></div>
            <span style={{ fontSize: 13 }}>{etat === 'compression' ? `${t('Préparation de la vidéo')} ${pct} % · ${t('gardez l’écran allumé')}` : t('Envoi…')}</span>
          </div>
        ) : null}
        {erreur && prep ? <span role="alert" style={{ background: '#7F1D1D', borderRadius: 10, padding: '8px 12px', fontSize: 13 }}>{erreur}</span> : null}
      </div>
      <div style={{ padding: '10px 14px calc(12px + env(safe-area-inset-bottom))', background: '#000' }}>
        <button type="button" onClick={partager} disabled={!prep || occupe} style={{ width: '100%', background: '#fff', color: '#000', border: 0, borderRadius: 12, padding: '14px', fontWeight: 800, fontSize: 18, cursor: 'pointer', opacity: !prep || occupe ? 0.6 : 1 }}>{occupe ? '…' : t('Partager')}</button>
      </div>
    </div>
  );
}
