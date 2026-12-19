'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';

export default function MesDonnees() {
  const router = useRouter();
  const { t, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [echeance, setEcheance] = useState(null); // date de suppression prévue
  const [saisie, setSaisie] = useState('');
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/compte/donnees'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('statut_suppression_compte').then(({ data }) => setEcheance(data || null), () => {});
  }, [utilisateur]);

  async function exporter() {
    setMsg(''); setOccupe(true);
    try {
      const { data, error } = await supabase.rpc('exporter_mes_donnees');
      if (error) throw new Error(error.message);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `mychurch-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setMsg(t('Fichier téléchargé.'));
    } catch (e) { setMsg(e.message); }
    setOccupe(false);
  }

  async function demander() {
    setMsg(''); setOccupe(true);
    const { data, error } = await supabase.rpc('demander_suppression_compte');
    if (error) setMsg(error.message); else { setEcheance(data); setSaisie(''); }
    setOccupe(false);
  }
  async function annuler() {
    setMsg(''); setOccupe(true);
    const { error } = await supabase.rpc('annuler_suppression_compte');
    if (error) setMsg(error.message); else setEcheance(null);
    setOccupe(false);
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ligne"><Link className="rond" href="/compte" aria-label={t('Retour')}>←</Link><h1 style={{ fontSize: 24 }}>{t('Mes données et mon compte')}</h1></div>

      <section className="panneau" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Télécharger mes données')}</h2>
        <p className="discret" style={{ margin: 0 }}>{t('Un fichier avec tout ce que MYCHURCH Kongo conserve à votre sujet : profil, publications, messages envoyés, inscriptions, notes, etc.')}</p>
        <button type="button" className="bouton secondaire" style={{ alignSelf: 'flex-start' }} disabled={occupe} onClick={exporter}>{t('Télécharger le fichier')}</button>
      </section>

      <section className="panneau" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Supprimer mon compte')}</h2>
        {echeance ? (
          <>
            <div className="encadre">
              {t('Suppression programmée le')} <strong>{new Date(echeance).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>. {t('Votre profil est déjà masqué. Vous pouvez annuler jusqu’à cette date.')}
            </div>
            <button type="button" className="bouton" style={{ alignSelf: 'flex-start' }} disabled={occupe} onClick={annuler}>{t('Annuler la suppression')}</button>
          </>
        ) : (
          <>
            <p className="discret" style={{ margin: 0 }}>
              {t('Votre profil est masqué tout de suite. Après 30 jours, votre compte et vos données personnelles (publications, messages, notes, inscriptions…) sont supprimés définitivement. Pendant ces 30 jours, vous pouvez changer d’avis.')}
            </p>
            <label htmlFor="conf" className="discret">{t('Pour confirmer, écrivez SUPPRIMER')}</label>
            <input id="conf" value={saisie} onChange={(e) => setSaisie(e.target.value)} autoCapitalize="characters" style={{ maxWidth: 260 }} />
            <button type="button" className="bouton secondaire" style={{ alignSelf: 'flex-start', color: '#B42318' }} disabled={occupe || saisie.trim().toUpperCase() !== 'SUPPRIMER'} onClick={demander}>{t('Supprimer mon compte')}</button>
          </>
        )}
      </section>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
