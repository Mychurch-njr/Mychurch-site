import Link from 'next/link';

export default function Introuvable() {
  return (
    <div className="conteneur section">
      <h1>Page introuvable</h1>
      <p><Link href="/">Retour à l’accueil</Link></p>
    </div>
  );
}
