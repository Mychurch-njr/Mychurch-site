export const metadata = { title: 'À propos · MYCHURCH' };

export default function APropos() {
  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 30 }}>À propos de MYCHURCH</h1>
      <p>
        MYCHURCH aide chacun à retrouver sa communauté chrétienne, à découvrir les églises autour de lui et à lire la Bible,
        en RD Congo d’abord, puis dans le monde.
      </p>
      <h2 style={{ fontSize: 20 }}>Dénominations</h2>
      <p className="discret" style={{ margin: 0 }}>
        La plateforme référence les églises chrétiennes de toutes les dénominations. Les avis ne servent jamais à classer les
        dénominations entre elles, et le badge de vérification n’est pas une reconnaissance théologique.
      </p>
      <h2 style={{ fontSize: 20 }}>La Bible</h2>
      <p className="discret" style={{ margin: 0 }}>
        Deux versions du domaine public : Louis Segond 1910 (français) et World English Bible (anglais).
      </p>
      <h2 style={{ fontSize: 20 }}>Vos données</h2>
      <p className="discret" style={{ margin: 0 }}>
        Votre position n’est utilisée qu’avec votre accord, pour calculer les distances, et n’est pas enregistrée.
        Les documents de vérification ne sont jamais publiés.
      </p>
      <h2 style={{ fontSize: 20 }}>Publicité</h2>
      <p className="discret" style={{ margin: 0 }}>
        Les contenus sponsorisés sont toujours signalés et séparés des informations officielles des lieux de culte.
      </p>
    </div>
  );
}
