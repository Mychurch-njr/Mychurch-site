'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { fmtPrix, fmtDate } from '@/lib/paiement';

const TYPES = { annonce: 'Annonce d’église', pub: 'Publicité', abo_mensuel: 'Abonnement (1 mois)', abo_annuel: 'Abonnement (1 an)', sponsor: 'Promotion de publication' };
const STATUTS = { en_attente: 'En attente', payee: 'Payé', a_traiter: 'À traiter (contactez-nous)' };
const OBJ = { vues: 'vues', clics: 'clics', abonnes: 'abonnés' };

function Resultats({ id }) {
  const [r, setR] = useState(undefined);
  useEffect(() => { supabase.rpc('resultats_sponsor', { p_publication: id }).then((x) => setR(x.error ? null : x.data), () => setR(null)); }, [id]);
  if (r === undefined) return <p className="discret">Chargement…</p>;
  if (!r) return <p className="discret">Résultats indisponibles.</p>;
  const Ligne = ({ a, b }) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span className="discret">{a}</span><strong>{b}</strong></div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 8 }}>
      <Ligne a="Personnes touchées (connectées)" b={r.touchees} />
      <Ligne a="Vues" b={r.vues} />
      <Ligne a="Clics" b={r.clics} />
      <Ligne a="Réactions" b={r.reactions} />
      <Ligne a="Commentaires" b={r.commentaires} />
      <Ligne a="Nouveaux abonnés" b={r.nouveaux_abonnes} />
      <Ligne a="Dépensé" b={fmtPrix(Number(r.depense_usd), 'USD')} />
      <Ligne a={`Coût par résultat (${OBJ[r.objectif] || 'vues'})`} b={r.cout_par_resultat != null ? fmtPrix(Number(r.cout_par_resultat), 'USD') : '—'} />
      {(r.promotions || []).map((p, i) => (
        <p key={i} className="discret" style={{ margin: 0, fontSize: 12.5 }}>Du {fmtDate(p.debut)} au {fmtDate(p.fin)} · {p.jours} j · {fmtPrix(Number(p.montant_usd), 'USD')}{p.ville ? ` · ${p.ville}` : ''}</p>
      ))}
      <p className="discret" style={{ margin: 0, fontSize: 12 }}>Les personnes non connectées sont comptées dans les vues mais pas dans « personnes touchées ».</p>
    </div>
  );
}

export default function MesPaiements() {
  const { utilisateur, charge } = useUtilisateur();
  const router = useRouter();
  const [paiements, setPaiements] = useState(null);
  const [promos, setPromos] = useState([]);
  const [ouvert, setOuvert] = useState('');
  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/mes-paiements'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('paiements').select('reference, type, montant, devise, statut, cree_le, payee_le, donnees').eq('utilisateur', utilisateur.id).order('cree_le', { ascending: false }).limit(100)
      .then(({ data }) => setPaiements(data || []), () => setPaiements([]));
    supabase.rpc('mes_promotions').then((r) => setPromos(r.error ? [] : r.data || []), () => {});
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Mes paiements et promotions</h1>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Mes promotions</h2>
        {promos.map((p) => (
          <div key={p.publication} className="element" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <button type="button" className="element-info" style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit' }} onClick={() => setOuvert(ouvert === p.publication ? '' : p.publication)}>
              <strong>{p.extrait || 'Publication'}</strong>
              <span className="discret">{p.actif ? 'En cours' : 'Terminée'} · {p.nb} promotion(s) · {fmtPrix(Number(p.total_usd), 'USD')} · jusqu’au {fmtDate(p.derniere_fin)}</span>
            </button>
            {ouvert === p.publication ? <><Resultats id={p.publication} /><Link href={`/publication?id=${p.publication}`}>Voir la publication</Link></> : null}
          </div>
        ))}
        {promos.length === 0 ? <p className="discret">Aucune promotion pour le moment. Ouvrez le menu « … » d’une de vos publications, puis « Sponsoriser ».</p> : null}
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Mes paiements</h2>
        {paiements === null ? <p className="discret">Chargement…</p> : null}
        {(paiements || []).map((p) => (
          <div key={p.reference} className="element">
            <span className="element-info"><strong>{TYPES[p.type] || p.type}</strong><span className="discret">{fmtDate(p.cree_le)} · {STATUTS[p.statut] || p.statut} · réf. {p.reference}</span></span>
            <strong>{Number(p.montant) === 0 ? 'gratuit' : fmtPrix(Number(p.montant), p.devise)}</strong>
          </div>
        ))}
        {paiements && paiements.length === 0 ? <p className="discret">Aucun paiement.</p> : null}
        <p className="discret" style={{ margin: 0, fontSize: 12.5 }}><Link href="/conditions#remboursement">Règle de remboursement</Link></p>
      </section>
    </div>
  );
}
