'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { CATEGORIES_MISSION, dateCourte } from '@/lib/missions';

function Attestation() {
  const params = useSearchParams();
  const { t, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [a, setA] = useState(undefined);

  useEffect(() => {
    if (!supabase || !charge || !utilisateur) return;
    supabase.rpc('attestation', { p_mission: params.get('m'), p_utilisateur: params.get('u') })
      .then(({ data }) => setA(data && data[0] ? data[0] : null), () => setA(null));
  }, [charge, utilisateur, params]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (charge && !utilisateur) return <div className="conteneur section"><div className="encadre">{t('Connectez-vous pour voir cette attestation.')}</div></div>;
  if (a === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (a === null) return <div className="conteneur section"><div className="vide">{t('Attestation introuvable.')}</div></div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <article className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', padding: 28 }}>
        <strong style={{ letterSpacing: 2 }}>MYCHURCH Kongo</strong>
        <h1 style={{ fontSize: 24 }}>{t('Attestation de participation')}</h1>
        <p style={{ margin: 0 }}>{t('Il est attesté que')}</p>
        <h2 style={{ fontSize: 26 }}>{a.titulaire}</h2>
        <p style={{ margin: 0 }}>{t('a participé à la mission')} <strong>« {a.titre} »</strong> ({t(CATEGORIES_MISSION[a.categorie])}) {t('organisée par')} <strong>{a.lieu_nom}</strong>{a.lieu_verifie ? ' ✓' : ''}.</p>
        <p className="discret" style={{ margin: 0 }}>
          {[a.endroit, a.debut ? `${dateCourte(a.debut, locale)}${a.fin ? ` → ${dateCourte(a.fin, locale)}` : ''}` : null, a.heures != null ? `${a.heures} ${t('heures')}` : null].filter(Boolean).join(' · ')}
        </p>
        <p className="discret" style={{ margin: 0 }}>{t('Délivrée le')} {new Date(a.delivree_le).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <p className="discret" style={{ margin: 0, fontSize: 12 }}>{t('Cette attestation est délivrée par l’église organisatrice via MYCHURCH Kongo. Elle ne constitue pas une reconnaissance religieuse ou administrative officielle.')}</p>
      </article>
      <button type="button" className="bouton" onClick={() => window.print()}>{t('Imprimer ou enregistrer en PDF')}</button>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Attestation /></Suspense>;
}
