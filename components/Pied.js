'use client';

import Link from 'next/link';
import { useLangue } from '@/lib/i18n';

export default function Pied() {
  const { t } = useLangue();
  return (
    <footer className="pied">
      <div className="conteneur pied-ligne">
        <span><strong>MYCHURCH Kongo</strong> · {t('Votre église, où que vous soyez.')}</span>
        <nav className="pied-liens" aria-label="Informations">
          <Link href="/a-propos">{t('À propos')}</Link>
          <Link href="/confidentialite">{t('Confidentialité')}</Link>
          <Link href="/cookies">{t('Cookies')}</Link>
          <Link href="/conditions">{t('Conditions')}</Link>
          <Link href="/contact">{t('Contact')}</Link>
        </nav>
        <span className="discret">{t('Carte © contributeurs OpenStreetMap')}</span>
      </div>
    </footer>
  );
}
