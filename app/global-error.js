'use client';

export default function ErreurGlobale({ reset }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
        <h1>MYCHURCH Kongo</h1>
        <p>Un problème est survenu. Vérifiez votre connexion puis réessayez.</p>
        <button onClick={() => reset()} style={{ padding: '10px 18px', fontSize: 16 }}>Réessayer</button>
      </body>
    </html>
  );
}
