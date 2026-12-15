'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo from '@/components/Logo';
import { useLangue } from '@/lib/i18n';

export default function Bienvenue() {
  const router = useRouter();
  const { t } = useLangue();
  function commencer() {
    try { localStorage.setItem('mc_bienvenue', '1'); } catch {}
    router.push('/langue');
  }
  return (
    <div className="accueil-plein">
      <div />
      <div>
        <div style={{ margin: '0 auto 18px', width: 110 }}><Logo taille={110} /></div>
        <h1>MYCHURCH <span style={{ color: 'var(--or-clair)' }}>KONGO</span></h1>
        <p>{t('Votre église, où que vous soyez.')}</p>
      </div>
      <div style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <button type="button" className="bouton jaune plein" onClick={commencer}>{t('Commencer')}</button>
        <Link href="/connexion" style={{ color: '#fff', fontWeight: 600 }} onClick={() => { try { localStorage.setItem('mc_bienvenue', '1'); } catch {} }}>{t('Se connecter')}</Link>
      </div>
    </div>
  );
}
