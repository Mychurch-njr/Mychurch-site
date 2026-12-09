'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icone from '@/components/Icones';
import { definirLangue, langueActuelle, useLangue } from '@/lib/i18n';

const LANGUES = [
  { id: 'fr', nom: 'Français', drapeau: '🇫🇷', dispo: true },
  { id: 'en', nom: 'English', drapeau: '🇬🇧', dispo: true },
  { id: 'es', nom: 'Español', drapeau: '🇪🇸', dispo: false },
  { id: 'ar', nom: 'العربية', drapeau: '🇸🇦', dispo: false },
  { id: 'pt', nom: 'Português', drapeau: '🇵🇹', dispo: false },
  { id: 'ln', nom: 'Lingála', drapeau: '🇨🇩', dispo: true },
];

export default function Langue() {
  const router = useRouter();
  const { t } = useLangue();
  const [choix, setChoix] = useState('fr');
  useEffect(() => { setChoix(langueActuelle()); }, []);
  function choisir(id) { setChoix(id); definirLangue(id); }

  function continuer() {
    definirLangue(choix);
    try { localStorage.setItem('mc_bienvenue', '1'); } catch {}
    router.push('/');
  }

  return (
    <div className="fond-langue" style={{ position: 'fixed', inset: 0, zIndex: 100, overflow: 'auto', background: 'var(--fond)' }}>
      <div className="conteneur" style={{ maxWidth: 480, padding: '48px 16px 32px', display: 'flex', flexDirection: 'column', gap: 12, minHeight: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: 12 }}>
          <span style={{ color: 'var(--marque-2)' }}><Icone nom="globe" taille={44} /></span>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>{t('Choisissez votre langue')}</h1>
          <p className="discret" style={{ margin: '4px 0 0' }}>Select your language</p>
        </div>
        {LANGUES.map((l) => (
          <button key={l.id} type="button" className="langue-ligne" aria-pressed={choix === l.id} disabled={!l.dispo} onClick={() => choisir(l.id)}>
            <span style={{ fontSize: 26 }} aria-hidden="true">{l.drapeau}</span>
            <span style={{ flex: 1 }}>{l.nom}</span>
            {l.dispo ? (choix === l.id ? <span style={{ color: 'var(--marque-2)' }}><Icone nom="verifie" /></span> : null) : <span className="tag">{t('Bientôt')}</span>}
          </button>
        ))}
        <button type="button" className="bouton plein" style={{ marginTop: 12 }} onClick={continuer}>{t('Continuer')}</button>
      </div>
    </div>
  );
}
