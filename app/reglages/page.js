'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import { lire, ecrire } from '@/lib/reglages';
import { useLectureAuto } from '@/lib/lecture';

function Choix({ valeur, options, onChange, nom }) {
  const { t } = useLangue();
  return (
    <div className="puces" role="radiogroup" aria-label={nom}>
      {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={valeur === v} className="puce" aria-pressed={valeur === v} onClick={() => onChange(v)}>{t(l)}</button>)}
    </div>
  );
}

// Réglages d'affichage : thème, taille du texte, économie de données, lecture automatique, personnes et églises masquées
export default function Reglages() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [theme, setTheme] = useState('auto');
  const [texte, setTexte] = useState('normal');
  const [eco, setEco] = useState(false);
  const [silences, setSilences] = useState([]);
  const { reglage, changer } = useLectureAuto();
  useEffect(() => { setTheme(lire('theme', '') || 'auto'); setTexte(lire('texte', '') || 'normal'); setEco(lire('eco', '') === '1'); }, []);
  const charger = useCallback(() => {
    if (supabase && utilisateur) supabase.rpc('mes_silences').then((r) => setSilences(r.error ? [] : r.data || []), () => {});
  }, [utilisateur]);
  useEffect(() => { charger(); }, [charger]);
  async function reactiver(s) { await supabase.rpc('reactiver', { p_type: s.cible_type, p_cible: s.cible }); charger(); }

  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Réglages')}</h1>
      <section className="panneau" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Apparence')}</h2>
        <Choix nom={t('Thème')} valeur={theme} options={[['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']]} onChange={(v) => { setTheme(v); ecrire('theme', v === 'auto' ? '' : v); }} />
        <h2 style={{ fontSize: 18 }}>{t('Taille du texte')}</h2>
        <Choix nom={t('Taille du texte')} valeur={texte} options={[['petit', 'Petit'], ['normal', 'Normal'], ['grand', 'Grand']]} onChange={(v) => { setTexte(v); ecrire('texte', v === 'normal' ? '' : v); }} />
      </section>
      <section className="panneau" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Données mobiles')}</h2>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={eco} onChange={(e) => { setEco(e.target.checked); ecrire('eco', e.target.checked ? '1' : ''); }} style={{ marginTop: 4 }} />
          <span><strong>{t('Mode économie de données')}</strong><br /><span className="discret" style={{ fontSize: 13 }}>{t('Les photos du fil s’affichent au toucher et les vidéos ne démarrent jamais seules.')}</span></span>
        </label>
        <h2 style={{ fontSize: 18 }}>{t('Lecture automatique des vidéos')}</h2>
        <Choix nom={t('Lecture automatique des vidéos')} valeur={reglage} options={[['wifi', 'Wi-Fi seulement'], ['toujours', 'Toujours'], ['jamais', 'Jamais (au toucher)']]} onChange={changer} />
      </section>
      {utilisateur ? (
        <section className="panneau" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 18 }}>{t('Personnes et églises que je ne veux plus voir')}</h2>
          {silences.map((s) => (
            <div key={`${s.cible_type}${s.cible}`} className="element">
              <span className="element-info"><strong>{s.nom || '—'}</strong><span className="discret">{s.cible_type === 'lieu' ? t('Église') : t('Personne')}</span></span>
              <button type="button" className="bouton secondaire petit" onClick={() => reactiver(s)}>{t('Réactiver')}</button>
            </div>
          ))}
          {!silences.length ? <p className="discret" style={{ margin: 0 }}>{t('Personne pour le moment. Utilisez « Je ne veux pas voir ça » dans le menu d’une publication.')}</p> : null}
          <Link href="/compte/donnees" className="discret" style={{ fontSize: 13 }}>{t('Mes données et mon compte')}</Link>
        </section>
      ) : null}
    </div>
  );
}
