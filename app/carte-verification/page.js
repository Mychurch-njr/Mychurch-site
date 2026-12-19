'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';

const TYPES = { fidele: 'Carte de fidèle', membre_verifie: 'Membre vérifié', benevole: 'Bénévole', serviteur: 'Serviteur', responsable: 'Responsable religieux' };

function Verification() {
  const params = useSearchParams();
  const { t, locale } = useLangue();
  const [code, setCode] = useState(params.get('c') || '');
  const [res, setRes] = useState(undefined);   // undefined = pas encore cherché, null = introuvable
  const [attente, setAttente] = useState(false);

  async function verifier(c) {
    const v = (c ?? code).trim();
    if (!v) return;
    setAttente(true);
    const { data } = await supabase.rpc('verifier_carte', { p_code: v });
    setRes(data && data[0] ? data[0] : null); setAttente(false);
  }
  useEffect(() => { if (supabase && params.get('c')) verifier(params.get('c')); /* eslint-disable-next-line */ }, []);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Vérifier une carte')}</h1>
      <form onSubmit={(e) => { e.preventDefault(); verifier(); }} className="ligne">
        <input aria-label={t('Code de la carte')} placeholder={t('Code de la carte (12 caractères)')} value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ flex: 1, minWidth: 0, fontFamily: 'monospace' }} />
        <button className="bouton petit" type="submit" disabled={attente}>{t('Vérifier')}</button>
      </form>
      {res === null ? <div className="encadre" role="alert"><strong>✗ {t('Carte inconnue')}</strong><p style={{ margin: '6px 0 0' }}>{t('Aucune carte MYCHURCH Kongo ne correspond à ce code.')}</p></div> : null}
      {res ? (
        <div className={`verif ${res.valide ? 'ok' : 'attente'}`} role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong style={{ fontSize: 20 }}>{res.valide ? `✓ ${t('Carte valide')}` : `✗ ${res.active ? t('Carte expirée') : t('Carte désactivée')}`}</strong>
          <span>{t(TYPES[res.type])}</span>
          <span><strong>{res.titulaire}</strong></span>
          {res.lieu_nom ? <span>{res.lieu_nom}{res.lieu_verifie ? ` · ${t('Église vérifiée')}` : ''}</span> : null}
          <span className="discret">{t('Valable jusqu’au')} {new Date(`${res.expire_le}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
      ) : null}
      <p className="discret" style={{ margin: 0 }}>{t('Une carte MYCHURCH Kongo ne constitue pas une reconnaissance religieuse ou administrative officielle. Elle permet seulement de vérifier une identité sur MYCHURCH Kongo.')}</p>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Verification /></Suspense>;
}
