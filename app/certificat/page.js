'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import CodeQR from '@/components/CodeQR';
import { useLangue } from '@/lib/i18n';

function Certificat() {
  const params = useSearchParams();
  const { t, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [code, setCode] = useState(params.get('c') || '');
  const [c, setC] = useState(undefined);
  const [nom, setNom] = useState(null);

  async function verifier(v) {
    const val = (v ?? code).trim();
    if (!val) return;
    const { data } = await supabase.rpc('verifier_certificat', { p_code: val });
    setC(data && data[0] ? data[0] : null);
    if (utilisateur) { const r = await supabase.rpc('mon_nom_certificat', { p_code: val }); setNom(r.data || null); }
  }
  useEffect(() => { if (supabase && charge && params.get('c')) verifier(params.get('c')); /* eslint-disable-next-line */ }, [charge, utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const origine = typeof window !== 'undefined' ? window.location.origin : 'https://mychurch-site.pages.dev';
  return (
    <div className="conteneur section" style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={(e) => { e.preventDefault(); verifier(); }} className="ligne">
        <input aria-label={t('Code du certificat')} placeholder={t('Code du certificat')} value={code} maxLength={14} onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ flex: 1, minWidth: 0, fontFamily: 'monospace' }} />
        <button className="bouton petit" type="submit">{t('Vérifier')}</button>
      </form>
      {c === null ? <div className="encadre" role="alert"><strong>✗ {t('Certificat inconnu')}</strong></div> : null}
      {c ? (
        <>
          <article className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', padding: 28 }}>
            <strong style={{ letterSpacing: 2 }}>MYCHURCH Kongo</strong>
            <h1 style={{ fontSize: 24 }}>{t('Certificat de réussite')}</h1>
            <p style={{ margin: 0 }}>{t('Il est attesté que')}</p>
            <h2 style={{ fontSize: 26 }}>{nom || c.titulaire}</h2>
            <p style={{ margin: 0 }}>{t('a suivi avec succès la formation')} <strong>« {c.titre} »</strong> ({t(c.domaine)})</p>
            <p style={{ margin: 0 }}>{t('proposée par')} <strong>{c.organisateur}</strong>{c.organisateur_verifie ? ' ✓' : ''} — {c.score} %</p>
            <p className="discret" style={{ margin: 0 }}>{t('Délivré le')} {new Date(c.delivre_le).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <div style={{ alignSelf: 'center' }}><CodeQR texte={`${origine}/certificat?c=${code.trim()}`} taille={120} etiquette={t('QR code du certificat')} /></div>
            <span style={{ fontFamily: 'monospace', letterSpacing: 2 }}>{code.trim()}</span>
            <p className="discret" style={{ margin: 0, fontSize: 12 }}>{t('Certificat de réussite d’une formation en ligne. Il ne constitue pas un diplôme officiel ni une reconnaissance religieuse ou administrative.')}</p>
          </article>
          <button type="button" className="bouton" onClick={() => window.print()}>{t('Imprimer ou enregistrer en PDF')}</button>
        </>
      ) : null}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Certificat /></Suspense>;
}
