'use client';

import { IcWA } from '@/components/Icones';
import { useRef, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { ecouterAudio, finirEcouteAudio } from '@/lib/messagerie';

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// État : a_ecouter | ecoute | efface | envoye. Un vocal ne s'écoute qu'une fois, puis le fichier est supprimé.
export default function MessageVocal({ message, moi, onChange }) {
  const { t } = useLangue();
  const [lecture, setLecture] = useState(false);
  const [pos, setPos] = useState(0);
  const [info, setInfo] = useState('');
  const audio = useRef(null);
  const duree = message.audio_duree || 0;
  const couleur = moi ? '#fff' : 'inherit';

  async function lire() {
    setInfo('');
    try {
      const url = await ecouterAudio(message.id);
      const a = new Audio(url); audio.current = a;
      a.ontimeupdate = () => setPos(Math.floor(a.currentTime));
      a.onended = async () => { setLecture(false); try { await finirEcouteAudio(message.id); } catch {} onChange && onChange(); };
      a.onerror = () => { setLecture(false); setInfo(t('Lecture impossible.')); onChange && onChange(); };
      setLecture(true);
      await a.play();
    } catch (e) { setLecture(false); setInfo(e.message); onChange && onChange(); }
  }
  function stop() { if (audio.current) { audio.current.pause(); audio.current = null; } setLecture(false); finirEcouteAudio(message.id).catch(() => {}); onChange && onChange(); }

  let libelle; let action = null;
  if (message.audio_etat === 'a_ecouter') {
    libelle = lecture ? `${mmss(pos)} / ${mmss(duree)}` : `${t('Message vocal')} · ${mmss(duree)}`;
    action = lecture ? <button type="button" onClick={stop} aria-label={t('Arrêter')} style={{ ...bt, background: '#DC2626' }}><IcWA n="arret" t={18} /></button>
      : <button type="button" onClick={lire} aria-label={t('Écouter')} style={{ ...bt, background: '#F2A93B', color: '#1B1000' }}><IcWA n="lecture" t={22} /></button>;
  } else if (message.audio_etat === 'envoye') {
    libelle = `${t('Message vocal envoyé')} · ${mmss(duree)}`;
  } else {
    libelle = t('Message vocal écouté · disparu');
  }
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 10, color: couleur, minWidth: 190, opacity: message.audio_etat === 'efface' || message.audio_etat === 'ecoute' ? 0.7 : 1 }}>
      {action || <span aria-hidden="true" style={{ ...bt, background: 'transparent', border: `1px dashed ${moi ? '#fff' : 'var(--trait)'}` }}><IcWA n="micro" t={18} /></span>}
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontWeight: 600 }}>{libelle}</span>
        {message.audio_etat === 'a_ecouter' && !lecture ? <span style={{ fontSize: 11, opacity: 0.8 }}>{t('Une seule écoute, puis le message disparaît.')}</span> : null}
        {info ? <span style={{ fontSize: 11 }}>{info}</span> : null}
      </span>
    </span>
  );
}
const bt = { width: 38, height: 38, borderRadius: '50%', border: 0, color: '#fff', fontSize: 16, cursor: 'pointer', display: 'grid', placeItems: 'center', flex: 'none' };
