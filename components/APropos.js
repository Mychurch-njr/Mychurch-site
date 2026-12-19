'use client';

import Link from 'next/link';
import { useLangue } from '@/lib/i18n';

const FIDELES = [
  'Trouver une église près de vous : carte, recherche, distances et itinéraires.',
  'Suivre les cultes et événements, vous y inscrire, recevoir un billet avec code QR et un rappel.',
  'Lire la Bible en français et en anglais, avec plans de lecture, notes personnelles, audio et lecture hors connexion.',
  'Échanger dans la communauté : publications, témoignages, sujets de prière, amis et messagerie privée.',
  'Écouter de la musique gospel, créer vos playlists et découvrir les chorales des églises.',
  'Vous former grâce aux cours, quiz et certificats numériques vérifiables.',
  'Découvrir des opportunités d’emploi, de stage et de bénévolat, et le marché chrétien.',
];
const RESPONSABLES = [
  'Une fiche publique complète et un mini-site propre à votre église.',
  'La gestion des membres, des présences, des missions et des bénévoles.',
  'Le suivi des finances de l’église, avec double validation des dépenses.',
  'Des cartes de membre numériques, des chorales et des formations.',
  'La hiérarchie des églises (diocèses, paroisses, annexes) et le badge « Église vérifiée ».',
];
const ENGAGEMENTS = [
  ['Protection des enfants', 'L’espace jeunesse est modéré, sans échange libre, et les comptes de moins de 18 ans n’ont ni messagerie privée ni suggestions.'],
  ['Vie privée', 'Vous choisissez ce qui est visible sur votre profil. Vous pouvez télécharger vos données et supprimer votre compte à tout moment.'],
  ['Respect et modération', 'Signalements, blocage et modération protègent la communauté contre les abus.'],
  ['Neutralité', 'Les avis ne classent jamais les dénominations entre elles, et le badge de vérification n’est pas une reconnaissance théologique.'],
  ['Transparence publicitaire', 'Les contenus sponsorisés sont toujours signalés et séparés des informations officielles des églises.'],
];

export default function APropos() {
  const { t } = useLangue();
  return (
    <div className="conteneur section" style={{ maxWidth: 780, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 style={{ fontSize: 32 }}>{t('À propos de MYCHURCH Kongo')}</h1>
        <p style={{ fontSize: 18, margin: 0 }}><strong>{t('Votre église, où que vous soyez.')}</strong></p>
      </header>

      <p>
        {t('MYCHURCH Kongo est une plateforme chrétienne qui rassemble, au même endroit, les églises, les fidèles et les responsables. Elle aide chacun à retrouver sa communauté, à découvrir les églises autour de lui, à lire la Bible, à prier et à grandir dans la foi, et elle donne aux églises des outils simples pour se faire connaître et s’organiser.')}
      </p>
      <p className="discret" style={{ margin: 0 }}>
        {t('Lancée en République démocratique du Congo, MYCHURCH Kongo a vocation à servir ensuite les communautés chrétiennes du monde entier. Elle est disponible en français, en anglais et en lingala.')}
      </p>

      <h2 style={{ fontSize: 22 }}>{t('Notre mission')}</h2>
      <p style={{ margin: 0 }}>
        {t('Rapprocher les chrétiens de leur église et les églises de leurs fidèles, dans le respect de toutes les dénominations, avec des outils gratuits, sûrs et accessibles même avec une connexion limitée.')}
      </p>

      <h2 style={{ fontSize: 22 }}>{t('Pour les fidèles')}</h2>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {FIDELES.map((x) => <li key={x}>{t(x)}</li>)}
      </ul>

      <h2 style={{ fontSize: 22 }}>{t('Pour les responsables d’église')}</h2>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {RESPONSABLES.map((x) => <li key={x}>{t(x)}</li>)}
      </ul>

      <h2 style={{ fontSize: 22 }}>{t('Nos engagements')}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {ENGAGEMENTS.map(([titre, texte]) => (
          <div key={titre} className="panneau" style={{ gap: 4 }}>
            <strong>{t(titre)}</strong>
            <span className="discret">{t(texte)}</span>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: 22 }}>{t('La Bible')}</h2>
      <p className="discret" style={{ margin: 0 }}>
        {t('Deux versions du domaine public : Louis Segond 1910 (français) et World English Bible (anglais).')}
      </p>

      <h2 style={{ fontSize: 22 }}>{t('Le créateur de la plateforme')}</h2>
      <div className="panneau" style={{ gap: 6 }}>
        <strong style={{ fontSize: 18 }}>Sayrus Emmanuel Mbole Mayembe</strong>
        <span className="discret">{t('Fondateur et créateur de MYCHURCH Kongo. Entrepreneur et innovateur congolais, basé à Kinshasa, il a conçu cette plateforme pour mettre la technologie au service des communautés chrétiennes.')}</span>
      </div>

      <p className="discret" style={{ margin: 0 }}>
        {t('Une question, une suggestion ou un partenariat ?')} <Link href="/contact">{t('Contactez-nous')}</Link>
      </p>
    </div>
  );
}
