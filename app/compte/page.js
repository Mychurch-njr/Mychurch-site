'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { ElementLieu, NonConfigure } from '@/components/Elements';

export default function Compte() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [favoris, setFavoris] = useState(null);
  const [roles, setRoles] = useState([]);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/compte'); }, [charge, utilisateur, router]);

  useEffect(() => {
    if (!supabase || !utilisateur) return;
    (async () => {
      const [{ data: abo }, { data: r }] = await Promise.all([
        supabase.from('abonnements').select('lieu_id').eq('utilisateur', utilisateur.id),
        supabase.from('roles').select('niveau, pays, zone, lieu_id').eq('utilisateur', utilisateur.id),
      ]);
      setRoles(r || []);
      const ids = (abo || []).map((a) => a.lieu_id);
      if (!ids.length) { setFavoris([]); return; }
      const { data: lieux } = await supabase.from('lieux_publics').select('*').in('id', ids);
      setFavoris(lieux || []);
    })();
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;

  async function deconnexion() { await supabase.auth.signOut(); router.replace('/'); }
  const estResponsable = roles.some((r) => r.niveau === 'responsable');
  const estAdmin = roles.some((r) => r.niveau !== 'responsable');

  return (
    <div className="conteneur section" style={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="ligne" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 30 }}>Mon compte</h1>
          <span className="discret">{utilisateur.email}</span>
        </div>
        <button className="bouton secondaire petit" type="button" onClick={deconnexion}>Se déconnecter</button>
      </div>

      {estResponsable ? (
        <div className="encadre ligne" style={{ justifyContent: 'space-between' }}>
          <span><strong>Vous gérez un lieu de culte.</strong> Mettez à jour ses informations et ses événements.</span>
          <Link className="bouton petit" href="/espace-responsable">Espace responsable</Link>
        </div>
      ) : null}
      {estAdmin ? (
        <div className="encadre"><strong>Rôle d’administration détecté.</strong> Le tableau de bord d’administration arrive dans une prochaine version.</div>
      ) : null}

      <section>
        <h2 style={{ fontSize: 20, marginBottom: 12 }}>Mes lieux suivis</h2>
        {favoris === null ? <p className="discret">Chargement…</p> : favoris.length ? (
          <div className="liste">{favoris.map((l) => <ElementLieu key={l.id} lieu={l} />)}</div>
        ) : (
          <div className="vide">Vous ne suivez aucun lieu. Ouvrez une fiche et touchez « Suivre ».<br /><Link href="/recherche">Rechercher un lieu</Link></div>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 20, marginBottom: 8 }}>Vous êtes responsable d’un lieu ?</h2>
        <p className="discret" style={{ marginTop: 0 }}>
          Proposez votre lieu : après vérification, un administrateur vous donnera accès à son espace de gestion.
        </p>
        <Link className="bouton secondaire petit" href="/proposer">Proposer mon lieu</Link>
      </section>
    </div>
  );
}
