'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icone from '@/components/Icones';

export default function Bienvenue() {
  const router = useRouter();
  function commencer() {
    try { localStorage.setItem('mc_bienvenue', '1'); } catch {}
    router.push('/langue');
  }
  return (
    <div className="accueil-plein">
      <div />
      <div>
        <div className="logo-marque" style={{ width: 76, height: 76, borderRadius: 24, margin: '0 auto 18px', background: 'rgba(255,255,255,.18)' }}><Icone nom="pin" taille={42} /></div>
        <h1>MYCHURCH</h1>
        <p>Votre lieu de culte, où que vous soyez.</p>
      </div>
      <div style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <button type="button" className="bouton jaune plein" onClick={commencer}>Commencer</button>
        <Link href="/connexion" style={{ color: '#fff', fontWeight: 600 }} onClick={() => { try { localStorage.setItem('mc_bienvenue', '1'); } catch {} }}>Se connecter</Link>
      </div>
    </div>
  );
}
