'use client';

import { IcWA } from '@/components/Icones';
import { useEffect, useRef, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { formatAudio } from '@/lib/messagerie';

const MAX = 60;
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Touchez le micro pour enregistrer, touchez le carré pour terminer : l'audio est envoyé aussitôt.
export default function EnregistreurVocal({ onEnvoyer, desactive = false }) {
  const { t } = useLangue();
  const [etat, setEtat] = useState('repos'); // repos | demande | enregistre | envoi
  const [sec, setSec] = useState(0);
  const [erreur, setErreur] = useState('');
  const rec = useRef(null); const flux = useRef(null); const morceaux = useRef([]); const debut = useRef(0); const tm = useRef(null); const annule = useRef(false);

  useEffect(() => () => { clearInterval(tm.current); if (flux.current) flux.current.getTracks().forEach((x) => x.stop()); }, []);

  async function demarrer() {
    setErreur('');
    const mime = formatAudio();
    if (mime === null || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setErreur(t('Votre navigateur ne permet pas les messages vocaux.')); return; }
    setEtat('demande');
    try {
      flux.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch { setEtat('repos'); setErreur(t('Autorisez le micro pour envoyer un message vocal.')); return; }
    annule.current = false; morceaux.current = [];
    const r = new MediaRecorder(flux.current, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    rec.current = r;
    r.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.current.push(e.data); };
    r.onstop = async () => {
      clearInterval(tm.current);
      flux.current.getTracks().forEach((x) => x.stop()); flux.current = null;
      const duree = Math.round((Date.now() - debut.current) / 1000);
      if (annule.current || duree < 1) { setEtat('repos'); setSec(0); if (!annule.current) setErreur(t('Message trop court.')); return; }
      const blob = new Blob(morceaux.current, { type: r.mimeType || mime || 'audio/mp4' });
      setEtat('envoi');
      try { await onEnvoyer(blob, duree); } catch (e) { setErreur(e.message); }
      setEtat('repos'); setSec(0);
    };
    debut.current = Date.now(); setSec(0); setEtat('enregistre');
    r.start();
    tm.current = setInterval(() => {
      const s = Math.round((Date.now() - debut.current) / 1000);
      setSec(s);
      if (s >= MAX && r.state === 'recording') r.stop();
    }, 250);
  }
  function terminer() { if (rec.current && rec.current.state === 'recording') rec.current.stop(); }
  function annuler() { annule.current = true; terminer(); }

  if (etat === 'enregistre') {
    return (
      <span className="ligne" style={{ gap: 8, flex: 1, alignItems: 'center' }}>
        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: '#DC2626', animation: 'mc-pulse 1s ease-in-out infinite' }} />
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{mmss(sec)} / {mmss(MAX)}</span>
        <button type="button" className="bouton secondaire petit" onClick={annuler}>{t('Annuler')}</button>
        <button type="button" className="bouton petit" onClick={terminer}>{t('Envoyer')}</button>
      </span>
    );
  }
  return (
    <>
      <button type="button" className="bouton secondaire petit" onClick={demarrer} disabled={desactive || etat !== 'repos'} aria-label={t('Message vocal')}>
        {etat === 'envoi' ? '…' : <IcWA n="micro" t={24} />}
      </button>
      {erreur ? <span role="alert" className="discret" style={{ fontSize: 12, flexBasis: '100%' }}>{erreur}</span> : null}
    </>
  );
}
