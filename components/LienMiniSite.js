'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

export default function LienMiniSite({ lieuId }) {
  const { t } = useLangue();
  const [s, setS] = useState(null);
  useEffect(() => { supabase.rpc('slug_minisite', { p_lieu: lieuId }).then(({ data }) => setS(data || null), () => {}); }, [lieuId]);
  if (!s) return null;
  return <Link className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} href={`/mini-site?e=${s}`}>{t('Voir le mini-site de l’église')}</Link>;
}
