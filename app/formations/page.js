'use client';

import { IcWA } from '@/components/Icones';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { DOMAINES, NIVEAUX } from '@/lib/formations';

export default function Formations() {
  const { t } = useLangue();
  const { charge, utilisateur } = useUtilisateur();
  const [domaine, setDomaine] = useState('');
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!supabase || !charge) return;
    setListe(null);
    supabase.rpc('catalogue_cours', { p_domaine: domaine || null }).then(({ data, error }) => {
      if (error) { setErreur(error.message); setListe([]); } else { setErreur(''); setListe(data || []); }
    });
  }, [charge, utilisateur, domaine]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Formations et Académie')}</h1>
      <p className="discret" style={{ margin: 0 }}>{t('Suivez des cours, passez le quiz et obtenez un certificat numérique vérifiable. Gratuit pour le moment.')}</p>
      <select aria-label={t('Domaine')} value={domaine} onChange={(e) => setDomaine(e.target.value)} style={{ minHeight: 44, alignSelf: 'flex-start' }}>
        <option value="">{t('Tous les domaines')}</option>
        {DOMAINES.map((d) => <option key={d} value={d}>{t(d)}</option>)}
      </select>
      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">
          {liste.map((c) => (
            <Link key={c.id} href={`/cours?id=${c.id}`} className="element" style={{ textDecoration: 'none', flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
              <span className="discret">{c.organisateur} · {t(c.domaine)} · {t(NIVEAUX[c.niveau])}</span>
              <strong>{c.titre}</strong>
              <span className="discret">{c.nb_lecons} {t('leçons')}{c.nb_questions ? ` · ${t('quiz')}` : ''}{utilisateur && c.nb_lecons ? ` · ${c.nb_faites}/${c.nb_lecons}` : ''}</span>
              {c.reussi ? <span className="tag tag-ok" style={{ alignSelf: 'flex-start' }}><IcWA n="diplome" t={16} /> {t('Certificat obtenu')}</span> : null}
            </Link>
          ))}
        </div>
      ) : <div className="vide">{t('Aucune formation pour le moment.')}</div>}
    </div>
  );
}
