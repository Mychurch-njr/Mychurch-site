'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import GrilleMenu from '@/components/GrilleMenu';

// Onglet « Menu » (façon Facebook) : profil en haut, puis toutes les rubriques en grille.

export default function Menu() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [profil, setProfil] = useState(null);
  useEffect(() => {
    if (!supabase || !utilisateur) { setProfil(null); return; }
    supabase.from('profils').select('prenom, nom, photo_url').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setProfil(data || null), () => {});
  }, [utilisateur]);
  const nom = profil ? `${profil.prenom || ''} ${profil.nom || ''}`.trim() : '';
  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Menu')}</h1>
      <Link href={utilisateur ? '/compte' : '/connexion'} className="panneau" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit' }}>
        {profil && profil.photo_url
          ? <img src={profil.photo_url} alt="" width={52} height={52} style={{ borderRadius: '50%', objectFit: 'cover' }} />
          : <span style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--trait)', display: 'grid', placeItems: 'center' }}><Icone nom="profil" /></span>}
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <strong>{utilisateur ? (nom || t('Mon profil')) : t('Se connecter')}</strong>
          <span className="discret" style={{ fontSize: 13 }}>{utilisateur ? t('Voir et modifier mon profil') : t('Pour publier, aimer et écrire')}</span>
        </span>
      </Link>
      <GrilleMenu />
    </div>
  );
}
