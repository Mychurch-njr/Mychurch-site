import Link from 'next/link';

export const metadata = { title: 'Confidentialité · MYCHURCH Kongo' };

export default function Confidentialite() {
  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1 style={{ fontSize: 30 }}>Confidentialité</h1>
      <p className="discret" style={{ margin: 0 }}>Version provisoire de lancement. Elle sera revue avec un juriste avant l’ouverture au public.</p>
      <h2 style={{ fontSize: 20 }}>Ce que nous collectons</h2>
      <p style={{ margin: 0 }}>Votre adresse e-mail si vous créez un compte, les lieux que vous suivez, les avis que vous publiez et les lieux que vous proposez.</p>
      <h2 style={{ fontSize: 20 }}>Votre position</h2>
      <p style={{ margin: 0 }}>Elle n’est utilisée qu’avec votre accord, uniquement pour classer les lieux par distance, et n’est pas enregistrée.</p>
      <h2 style={{ fontSize: 20 }}>Données sensibles</h2>
      <p style={{ margin: 0 }}>Suivre une église peut révéler une appartenance religieuse. Les versets enregistrés dans la Bible restent uniquement sur votre appareil. Vos lieux suivis ne sont visibles que de vous, jamais publiés, jamais vendus.</p>
      <h2 style={{ fontSize: 20 }}>Cookies</h2>
      <p style={{ margin: 0 }}>Nous n’utilisons aucun cookie publicitaire ni de suivi. Détails sur la page <Link href="/cookies">Cookies</Link>.</p>
      <h2 style={{ fontSize: 20 }}>Vos droits</h2>
      <p style={{ margin: 0 }}>Vous pouvez demander l’accès, la correction ou la suppression de vos données via la page <Link href="/contact">Contact</Link>.</p>
    </div>
  );
}
