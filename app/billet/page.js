'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';

function extraire(v) {
  const m = /[?&]c=([A-Za-z0-9]+)/.exec(v);
  return (m ? m[1] : v).trim().toUpperCase();
}

function Controle() {
  const params = useSearchParams();
  const { t, locale } = useLangue();
  const [code, setCode] = useState(params.get('c') || '');
  const [res, setRes] = useState(undefined);
  const [attente, setAttente] = useState(false);

  async function controler(c, valider = false) {
    const v = extraire(c ?? code);
    if (!v) return;
    setAttente(true);
    const { data, error } = await supabase.rpc('controler_billet', { p_code: v, p_valider: valider });
    setRes(error ? { statut: 'erreur', message: error.message } : (data && data[0]) || null);
    setAttente(false);
  }
  useEffect(() => { if (supabase && params.get('c')) controler(params.get('c')); /* eslint-disable-next-line */ }, []);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const s = res && res.statut;
  return (
    <div className="conteneur section" style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Contrôler un billet')}</h1>
      <p className="discret" style={{ margin: 0 }}>{t('Réservé aux responsables de l’église. Scannez le QR du billet avec l’appareil photo du téléphone, ou saisissez le code.')}</p>
      <form className="ligne" onSubmit={(e) => { e.preventDefault(); controler(); }}>
        <label htmlFor="bc" style={{ position: 'absolute', left: -9999 }}>{t('Code du billet')}</label>
        <input id="bc" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('Code du billet')} autoCapitalize="characters" style={{ flex: 1 }} />
        <button className="bouton petit" type="submit" disabled={attente}>{t('Vérifier')}</button>
      </form>
      {res === null || s === 'introuvable' ? <div className="encadre" role="alert">{t('Billet introuvable.')}</div> : null}
      {s === 'non_autorise' ? <div className="encadre" role="alert">{t('Vous ne gérez pas cet événement. Connectez-vous avec un compte responsable.')}</div> : null}
      {s === 'erreur' ? <div className="encadre" role="alert">{res.message}</div> : null}
      {s === 'a_valider' || s === 'valide' || s === 'deja_utilise' ? (
        <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong>{res.titre}</strong>
          <span className="discret">{new Date(res.debut).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
          <span>{[res.prenom, res.nom].filter(Boolean).join(' ') || '—'}</span>
          {s === 'a_valider' ? <button type="button" className="bouton" disabled={attente} onClick={() => controler(code, true)}>{t('Valider l’entrée')}</button> : null}
          {s === 'valide' ? <span className="tag tag-ok">{t('Entrée validée ✔')}</span> : null}
          {s === 'deja_utilise' ? <span className="tag tag-attente">{t('Billet déjà utilisé')}</span> : null}
        </section>
      ) : null}
    </div>
  );
}

export default function PageBillet() { return <Suspense fallback={null}><Controle /></Suspense>; }
