'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLangue } from '@/lib/i18n';

const CLE = 'mc_cookies';

export default function BandeauCookies() {
  const { t } = useLangue();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try { if (!localStorage.getItem(CLE)) setVisible(true); } catch { setVisible(true); }
    const rouvrir = () => setVisible(true);
    window.addEventListener('mc-cookies', rouvrir);
    return () => window.removeEventListener('mc-cookies', rouvrir);
  }, []);
  if (!visible) return null;
  const ok = () => {
    try { localStorage.setItem(CLE, new Date().toISOString().slice(0, 10)); } catch {}
    setVisible(false);
  };
  return (
    <div role="dialog" aria-label={t('Cookies et stockage local')}
      style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(76px + env(safe-area-inset-bottom))', zIndex: 60, background: '#fff', color: '#16202e', border: '1px solid #d5dbe6', borderRadius: 14, boxShadow: '0 8px 28px rgba(0,0,0,.18)', padding: 14, maxWidth: 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <strong>{t('Cookies et stockage local')}</strong>
      <span style={{ fontSize: 14 }}>
        {t('MYCHURCH Kongo utilise uniquement le stockage nécessaire au fonctionnement : votre connexion, votre langue et vos préférences. Aucun cookie publicitaire ni de suivi.')}{' '}
        <Link href="/cookies">{t('En savoir plus')}</Link>
      </span>
      <button type="button" className="bouton" onClick={ok}>{t('Compris')}</button>
    </div>
  );
}
