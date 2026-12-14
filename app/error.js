'use client';

export default function Erreur({ reset }) {
  return (
    <div className="conteneur section" role="alert">
      <h1>Un problème est survenu</h1>
      <p className="discret">La page n’a pas pu s’afficher. Vérifiez votre connexion puis réessayez.</p>
      <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="bouton" onClick={() => reset()}>Réessayer</button>
        <a className="bouton secondaire" href="/">Retour à l’accueil</a>
      </p>
    </div>
  );
}
