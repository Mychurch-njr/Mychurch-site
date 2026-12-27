'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { chargerFil, mesEnregistrements } from '@/lib/social';
import { mesArticlesEnregistres } from '@/lib/mediaSocial';

export default function Enregistres() {
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [arts, setArts] = useState([]);

  useEffect(() => {
    if (!supabase || !charge || !utilisateur) return;
    mesEnregistrements()
      .then((ids) => Promise.all(ids.map((x) => chargerFil({ id: x, limite: 1 }).then((d) => d[0]).catch(() => null))))
      .then((l) => setListe(l.filter(Boolean)), () => setListe([]));
    mesArticlesEnregistres().then((l) => setArts(l || []), () => setArts([]));
  }, [charge, utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (charge && !utilisateur) return <div className="conteneur section"><div className="vide">{t('Connectez-vous pour voir vos publications enregistrées.')} <Link href="/connexion?retour=/enregistres">{t('Se connecter')}</Link></div></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/compte" className="discret">← {t('Mon profil')}</Link>
      <h1 style={{ fontSize: 24 }}>{t('Mes enregistrés')}</h1>
      {liste === null ? <div className="discret">{t('Chargement…')}</div> : liste.length === 0 ? <div className="vide">{t('Aucune publication enregistrée. Utilisez ⋯ puis « Enregistrer » sur une publication.')}</div> : liste.map((x) => (
        <Publication key={x.id} pub={x} utilisateur={utilisateur}
          onChange={(n) => setListe((l) => l.map((y) => (y.id === n.id ? n : y)).filter((y) => y.enregistre !== false))}
          onRetire={(pid) => setListe((l) => l.filter((y) => y.id !== pid))} />
      ))}
      {arts.length ? (
        <>
          <h2 style={{ fontSize: 18 }}>{t('Contenus de médias enregistrés')}</h2>
          {arts.map((x) => (
            <Link key={x.id} href={`/article?id=${x.id}`} className="panneau" style={{ display: 'flex', gap: 12, alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>
              {x.photo_url ? <img src={x.photo_url} alt="" loading="lazy" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, flex: 'none' }} /> : null}
              <span style={{ minWidth: 0 }}><strong>{x.titre}</strong><br /><span className="discret">{x.media_nom}</span></span>
            </Link>
          ))}
        </>
      ) : null}
    </div>
  );
}
