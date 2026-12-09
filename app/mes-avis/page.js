'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';

export default function MesAvis() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [avis, setAvis] = useState(null);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/mes-avis'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('avis').select('id, note, texte, modere, cree_le, lieu_id, lieux(nom)').eq('auteur', utilisateur.id).order('cree_le', { ascending: false })
      .then(({ data }) => setAvis(data || []));
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || avis === null) return <div className="conteneur section discret">Chargement…</div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>Mes avis</h1>
      {avis.length ? (
        <div className="liste">
          {avis.map((a) => (
            <Link key={a.id} href={`/lieu/${a.lieu_id}`} className="element" style={{ textDecoration: 'none' }}>
              <span className="element-info">
                <strong>{a.lieux?.nom || 'Lieu'}</strong>
                <span><span className="etoile">{'★'.repeat(a.note)}</span> <span className="discret">{new Date(a.cree_le).toLocaleDateString('fr-FR')}</span></span>
                {a.texte ? <span>{a.texte}</span> : null}
                {a.modere ? <span className="tag tag-ok" style={{ alignSelf: 'flex-start' }}>Publié</span> : <span className="tag tag-attente" style={{ alignSelf: 'flex-start' }}>En attente de modération</span>}
              </span>
            </Link>
          ))}
        </div>
      ) : <div className="vide">Vous n’avez pas encore donné d’avis.</div>}
    </div>
  );
}
