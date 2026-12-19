'use client';

import { useLangue } from '@/lib/i18n';

const LIGNES = [
  ['Session de connexion (Supabase)', 'Vous garder connecté à votre compte.', 'Nécessaire', 'Jusqu’à la déconnexion'],
  ['mc_langue', 'Mémoriser la langue choisie.', 'Préférence', 'Tant que vous ne l’effacez pas'],
  ['mc_versets, mc:…', 'Versets, notes et lectures de la Bible gardés sur votre appareil.', 'Préférence', 'Tant que vous ne l’effacez pas'],
  ['mc_bienvenue, mc_cookies', 'Ne pas réafficher l’accueil et ce message.', 'Préférence', 'Tant que vous ne l’effacez pas'],
  ['Cache de l’application', 'Charger plus vite et lire hors connexion.', 'Nécessaire', 'Jusqu’à mise à jour'],
];

export default function CookiesPage() {
  const { t } = useLangue();
  const revoir = () => {
    try { localStorage.removeItem('mc_cookies'); } catch {}
    window.dispatchEvent(new Event('mc-cookies'));
  };
  return (
    <div className="conteneur section" style={{ maxWidth: 780, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 30 }}>{t('Cookies et stockage local')}</h1>
      <p style={{ margin: 0 }}>{t('MYCHURCH Kongo n’utilise aucun cookie publicitaire, aucun outil de mesure d’audience tiers et aucun suivi de votre navigation. Nous n’enregistrons que ce qui est indispensable au fonctionnement du site, ou ce que vous choisissez vous-même.')}</p>
      <h2 style={{ fontSize: 20 }}>{t('Ce qui est enregistré sur votre appareil')}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {LIGNES.map(([nom, role, type, duree]) => (
          <div key={nom} className="panneau" style={{ gap: 2 }}>
            <strong>{t(nom)}</strong>
            <span>{t(role)}</span>
            <span className="discret">{t(type)} · {t(duree)}</span>
          </div>
        ))}
      </div>
      <h2 style={{ fontSize: 20 }}>{t('Vos choix')}</h2>
      <p style={{ margin: 0 }}>{t('Vous pouvez effacer ces données à tout moment dans les réglages de votre navigateur. Vous serez alors déconnecté et vos préférences seront réinitialisées.')}</p>
      <div><button type="button" className="bouton" onClick={revoir}>{t('Revoir mon choix')}</button></div>
      <p className="discret" style={{ margin: 0 }}>{t('Si nous ajoutons un jour un outil de mesure d’audience ou de publicité, nous vous demanderons votre accord avant de l’activer.')}</p>
    </div>
  );
}
