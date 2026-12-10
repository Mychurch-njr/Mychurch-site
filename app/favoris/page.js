'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { ElementLieu, LigneEvenement, NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';

function Favoris() {
  const { t } = useLangue();
  const router = useRouter();
  const [onglet, setOnglet] = useState(useSearchParams().get('onglet') === 'evenements' ? 'evenements' : 'lieux');
  const { utilisateur, charge } = useUtilisateur();
  const [lieux, setLieux] = useState(null);
  const [evts, setEvts] = useState([]);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/favoris'); }, [charge, utilisateur, router]);

  async function charger() {
    const { data: abo } = await supabase.from('abonnements').select('lieu_id').eq('utilisateur', utilisateur.id);
    const ids = (abo || []).map((a) => a.lieu_id);
    if (!ids.length) { setLieux([]); setEvts([]); return; }
    const [l, e] = await Promise.all([
      supabase.from('lieux_publics').select('*').in('id', ids),
      supabase.from('evenements').select('id, titre, type, debut, lieu_id, lieux(nom, commune)').in('lieu_id', ids).gte('debut', new Date().toISOString()).order('debut'),
    ]);
    setLieux(l.data || []); setEvts(e.data || []);
  }
  useEffect(() => { if (supabase && utilisateur) charger(); }, [utilisateur]); // eslint-disable-line react-hooks/exhaustive-deps

  async function retirer(id) {
    await supabase.from('abonnements').delete().eq('utilisateur', utilisateur.id).eq('lieu_id', id);
    charger();
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || lieux === null) return <div className="conteneur section discret">{t('Chargement…')}</div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t('Mes favoris')}</h1>
      <div className="puces" role="group" aria-label="Type">
        <button type="button" className="puce" aria-pressed={onglet === 'lieux'} onClick={() => setOnglet('lieux')}>{t('Lieux de culte')}</button>
        <button type="button" className="puce" aria-pressed={onglet === 'evenements'} onClick={() => setOnglet('evenements')}>{t('Événements')}</button>
      </div>
      {onglet === 'lieux' ? (
        lieux.length ? (
          <div className="liste">
            {lieux.map((l) => (
              <ElementLieu key={l.id} lieu={l} action={<button type="button" className="rond" style={{ background: 'transparent', color: 'var(--danger)', boxShadow: 'none' }} aria-label={`${t('Ne plus suivre')} ${l.nom}`} onClick={() => retirer(l.id)}><Icone nom="poubelle" /></button>} />
            ))}
          </div>
        ) : <div className="vide">{t('Vous ne suivez aucun lieu. Ouvrez une fiche et touchez « S’abonner ».')}<br /><br /><Link className="bouton petit" href="/recherche">{t('Rechercher un lieu')}</Link></div>
      ) : evts.length ? (
        <div className="liste">{evts.map((e) => <LigneEvenement key={e.id} evenement={e} />)}</div>
      ) : <div className="vide">{t('Aucun événement à venir dans les lieux que vous suivez.')}</div>}
    </div>
  );
}

export default function PageFavoris() {
  return <Suspense fallback={<div className="conteneur section discret">Chargement…</div>}><Favoris /></Suspense>;
}
