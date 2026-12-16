'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo from '@/components/Logo';
import { useLangue } from '@/lib/i18n';
import { useUtilisateur } from '@/lib/auth';

function marquerVu() {
  try { sessionStorage.setItem('mc_accueil', '1'); } catch {}
}

export default function Bienvenue() {
  const router = useRouter();
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();

  function commencer() {
    let dejaVu = false;
    try { dejaVu = !!localStorage.getItem('mc_bienvenue'); localStorage.setItem('mc_bienvenue', '1'); } catch {}
    marquerVu();
    // Première ouverture : choix de la langue ; ensuite, accès direct à l'accueil
    router.push(utilisateur || dejaVu ? '/' : '/langue');
  }

  return (
    <div className="accueil-plein">
      <div />
      <div>
        <div style={{ margin: '0 auto 18px', width: 110 }} className={charge ? undefined : 'logo-pulse'}><Logo taille={110} /></div>
        <h1>MYCHURCH <span style={{ color: 'var(--or-clair)' }}>KONGO</span></h1>
        <p>{t('Votre église, où que vous soyez.')}</p>
      </div>
      <div style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 14, minHeight: 112, justifyContent: 'flex-end' }}>
        {!charge ? (
          <div role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingBottom: 8 }}>
            <span className="chargeur" aria-hidden="true" />
            <span style={{ fontWeight: 600 }}>{t('Chargement…')}</span>
          </div>
        ) : (
          <>
            <button type="button" className="bouton jaune plein" onClick={commencer}>{t('Commencer')}</button>
            {!utilisateur ? (
              <Link href="/connexion" style={{ color: '#fff', fontWeight: 600 }} onClick={() => { try { localStorage.setItem('mc_bienvenue', '1'); } catch {} marquerVu(); }}>{t('Se connecter')}</Link>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
