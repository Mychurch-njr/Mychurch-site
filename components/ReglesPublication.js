'use client';

import Link from 'next/link';
import { useLangue } from '@/lib/i18n';

// Rappel des règles AVANT de publier : la publication est immédiate, la case doit être cochée.
export default function ReglesPublication({ accepte, onChange }) {
  const { t } = useLangue();
  return (
    <div className="encadre" style={{ display: 'grid', gap: 6 }}>
      <strong>{t('Avant de publier')}</strong>
      <span className="discret">{t('Votre contenu est publié tout de suite. Il doit respecter la foi chrétienne, les personnes et la loi : pas de haine, de violence, de contenu sexuel, de fraude, de fausses informations ni de propos contre une personne ou une église. Les contenus signalés sont retirés automatiquement et les comptes fautifs sanctionnés.')}</span>
      <label className="ligne" style={{ gap: 8 }}>
        <input type="checkbox" checked={!!accepte} onChange={(e) => onChange(e.target.checked)} />
        <span>{t('J’ai lu et j’accepte les')} <Link href="/conditions">{t('règles de publication')}</Link></span>
      </label>
    </div>
  );
}
