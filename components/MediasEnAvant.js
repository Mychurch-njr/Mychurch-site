'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import Icone from '@/components/Icones';
import { TYPES_MEDIA } from '@/lib/actualites';

// Pages média mises en avant par l'administration (accueil, actualités, recherche, fil)
export default function MediasEnAvant({ emplacement, limite = 8 }) {
  const { t } = useLangue();
  const [liste, setListe] = useState([]);
  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('medias_en_avant', { p_emplacement: emplacement, p_limite: limite }).then(({ data }) => setListe(data || []), () => setListe([]));
  }, [emplacement, limite]);
  if (!liste.length) return null;
  return (
    <section className="section" style={{ paddingTop: 8, paddingBottom: 8 }}>
      <div className="conteneur" style={{ display: 'grid', gap: 8 }}>
        <div className="discret" style={{ fontWeight: 700, fontSize: 13 }}>{t('Médias mis en avant')}</div>
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
          {liste.map((p) => (
            <Link key={p.id} href={`/media?id=${p.id}`} className="panneau" style={{ textDecoration: 'none', color: 'inherit', width: 150, flex: 'none', textAlign: 'center', display: 'grid', gap: 4, justifyItems: 'center', padding: 12 }}>
              {p.logo_url ? <img src={p.logo_url} alt="" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover' }} /> : <span style={{ width: 56, height: 56, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--marque, #16348C)', color: '#fff', fontWeight: 800 }}>{(p.nom || '?').slice(0, 2).toUpperCase()}</span>}
              <strong style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>{p.nom}{p.de_confiance ? <span style={{ color: '#1877F2' }}> <Icone nom="verifie" taille={14} /></span> : null}</strong>
              <span className="discret" style={{ fontSize: 12 }}>{t(TYPES_MEDIA[p.type])} · {p.nb_abonnes} {t('abonnés')}</span>
              <span className="bouton petit secondaire" style={{ marginTop: 2 }}>{p.suis ? `✓ ${t('Abonné')}` : t('Découvrir')}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
