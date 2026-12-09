'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';

export default function Compte() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [roles, setRoles] = useState([]);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/compte'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('roles').select('niveau').eq('utilisateur', utilisateur.id).then(({ data }) => setRoles(data || []));
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;

  async function deconnexion() { await supabase.auth.signOut(); router.replace('/'); }
  const estResponsable = roles.some((r) => r.niveau === 'responsable');
  const estAdmin = roles.some((r) => r.niveau !== 'responsable');
  const nom = utilisateur.email.split('@')[0];
  const Ligne = ({ href, icone, texte, couleur }) => (
    <Link href={href}><span style={{ color: couleur }}><Icone nom={icone} /></span>{texte}<span className="fleche"><Icone nom="chevron" /></span></Link>
  );

  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <div className="avatar">{nom.slice(0, 2).toUpperCase()}</div>
        <h1 style={{ fontSize: 24, marginTop: 8 }}>Mon profil</h1>
        <span className="discret">{utilisateur.email}</span>
      </div>

      <div className="menu-liste">
        <Ligne href="/favoris" icone="coeur" texte="Mes favoris" couleur="#D63A5B" />
        <Ligne href="/favoris?onglet=evenements" icone="calendrier" texte="Mes événements" couleur="#1A7A47" />
        <Ligne href="/mes-avis" icone="etoile" texte="Mes avis" couleur="#E0A410" />
        <Ligne href="/notifications" icone="cloche" texte="Notifications" couleur="#2F7BF5" />
        <Ligne href="/langue" icone="globe" texte="Langue" couleur="#6B7488" />
      </div>

      {estResponsable ? (
        <div className="menu-liste"><Ligne href="/espace-responsable" icone="stats" texte="Espace professionnel" couleur="#16348C" /></div>
      ) : (
        <div className="encadre ligne entre"><span><strong>Vous gérez un lieu de culte ?</strong> Proposez-le pour accéder à l’espace professionnel.</span><Link className="bouton petit" href="/proposer">Proposer mon lieu</Link></div>
      )}
      {estAdmin ? <div className="encadre"><strong>Rôle d’administration détecté.</strong> Le tableau de bord d’administration arrive dans une prochaine version.</div> : null}

      <button type="button" className="bouton secondaire" onClick={deconnexion}>Se déconnecter</button>
    </div>
  );
}
