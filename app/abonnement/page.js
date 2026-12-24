'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { payer, usePrix, libellePrix, fmtDate } from '@/lib/paiement';

export default function Abonnement() {
  const { utilisateur } = useUtilisateur();
  const { prix, recharger } = usePrix(utilisateur);
  const [occupe, setOccupe] = useState('');
  const [msg, setMsg] = useState('');

  async function souscrire(type) {
    setOccupe(type); setMsg('');
    try { await payer(type, {}, setMsg); setMsg('Abonnement activé. Merci !'); recharger(); }
    catch (e) { setMsg(e.message); }
    setOccupe('');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section" style={{ maxWidth: 620 }}><div className="encadre"><Link href="/connexion?retour=/abonnement">Connectez-vous</Link> pour vous abonner.</div></div>;
  const reserve = prix && !prix.responsable;
  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Abonnement responsable</h1>
      <p className="discret" style={{ margin: 0 }}>Pour les comptes responsables d’église.</p>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <li><strong>Annonces d’église gratuites</strong> (au lieu de 3 000 FC chacune)</li>
        <li><strong>Publicités gratuites</strong> (au lieu de 1,5 USD chacune)</li>
        <li><strong>40 % de réduction</strong> sur la promotion de vos publications</li>
        <li>Votre église est présentée dans « Églises à la une » sur l’accueil pendant l’abonnement</li>
      </ul>

      {prix && prix.abonne ? <div className="encadre" role="status"><strong>Abonnement actif</strong> jusqu’au {fmtDate(prix.abonne_jusqu)}. Un nouveau paiement prolonge cette date.</div> : null}
      {reserve ? <div className="encadre">L’abonnement est réservé aux comptes responsables d’église. <Link href="/compte">Retour au profil</Link></div> : null}

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" className="bouton" disabled={!!occupe || !prix || reserve} onClick={() => souscrire('abo_mensuel')}>
          {occupe === 'abo_mensuel' ? 'Veuillez patienter…' : `Mensuel — ${libellePrix(prix, 'abo_mensuel') || '…'} pour 30 jours`}
        </button>
        <button type="button" className="bouton secondaire" disabled={!!occupe || !prix || reserve} onClick={() => souscrire('abo_annuel')}>
          {occupe === 'abo_annuel' ? 'Veuillez patienter…' : `Annuel — ${libellePrix(prix, 'abo_annuel') || '…'} pour 365 jours`}
        </button>
        {msg ? <p role="status" style={{ margin: 0 }}>{msg}</p> : null}
        <p className="discret" style={{ margin: 0, fontSize: 12.5 }}>Paiement par Mobile Money (Orange Money, M-Pesa, Airtel Money) via WezaPay. L’abonnement ne se renouvelle pas tout seul : il faut payer à nouveau à l’échéance. <Link href="/conditions#remboursement">Règle de remboursement</Link>.</p>
      </section>
    </div>
  );
}
