'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';

// Prévient la personne dont le compte est suspendu ou banni
export default function BandeauSanction() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [s, setS] = useState(null);
  useEffect(() => {
    if (!supabase || !utilisateur) { setS(null); return; }
    supabase.rpc('ma_sanction').then(({ data }) => setS(data && data[0] ? data[0] : null), () => {});
  }, [utilisateur]);
  if (!s) return null;
  const fin = s.type === 'bannissement' ? t('Votre compte a été banni par la modération.') : `${t('Votre compte est suspendu jusqu’au')} ${new Date(s.jusqu_a).toLocaleString()}.`;
  return (
    <div role="alert" style={{ background: '#7F1D1D', color: '#fff', padding: '10px 14px', fontSize: 14, textAlign: 'center' }}>
      {fin} {s.motif ? `${t('Motif')} : ${s.motif}. ` : ''}{t('Vous ne pouvez ni publier, ni commenter, ni écrire.')}
    </div>
  );
}
