'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { quand } from '@/lib/outils';
import { NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';

const FILTRES = [['tout', 'Toutes'], ['evenements', 'Événements'], ['annonces', 'Annonces'], ['inscriptions', 'Mes inscriptions']];

export default function Notifications() {
  const { t: tr, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [filtre, setFiltre] = useState('tout');
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!supabase || !charge) return;
    (async () => {
      let ids = null;
      if (utilisateur) {
        const { data: abo } = await supabase.from('abonnements').select('lieu_id').eq('utilisateur', utilisateur.id);
        ids = (abo || []).map((a) => a.lieu_id);
      }
      const evq = supabase.from('evenements').select('id, titre, type, debut, lieu_id, lieux(nom)').gte('debut', new Date().toISOString()).order('debut').limit(20);
      const anq = supabase.from('annonces').select('id, titre, texte, cree_le, lieu_id, lieux(nom)').order('cree_le', { ascending: false }).limit(20);
      const [ev, an] = await Promise.all([ids ? (ids.length ? evq.in('lieu_id', ids) : { data: [] }) : evq, ids ? (ids.length ? anq.in('lieu_id', ids) : { data: [] }) : anq]);
      let ins = [];
      if (utilisateur) {
        const { data: mes } = await supabase.from('inscriptions_evenements').select('evenements(id, titre, debut, lieu_id, lieux(nom))').eq('utilisateur', utilisateur.id);
        ins = (mes || []).map((m) => m.evenements).filter((e) => e && new Date(e.debut) >= new Date()).sort((a, b) => new Date(a.debut) - new Date(b.debut));
      }
      const liste = [
        ...ins.map((e) => {
          const h = (new Date(e.debut) - new Date()) / 3600000;
          return { cle: `i${e.id}`, genre: 'inscriptions', titre: `${h <= 48 ? '⏰ ' : ''}${e.titre}`, detail: `${h <= 48 ? `${tr('Rappel')} · ` : ''}${quand(e.debut, locale)} · ${e.lieux?.nom || ''}`, lien: `/evenement?id=${e.id}`, date: e.debut, icone: 'calendrier', haut: true };
        }),
        ...(ev.data || []).map((e) => ({ cle: `e${e.id}`, genre: 'evenements', titre: e.titre, detail: `${quand(e.debut, locale)} · ${e.lieux?.nom || ''}`, lieu: e.lieu_id, date: e.debut, icone: 'calendrier' })),
        ...(an.data || []).map((a) => ({ cle: `a${a.id}`, genre: 'annonces', titre: a.titre, detail: [a.texte, a.lieux?.nom].filter(Boolean).join(' · '), lieu: a.lieu_id, date: a.cree_le, icone: 'annonce' })),
      ].sort((x, y) => (y.haut ? 1 : 0) - (x.haut ? 1 : 0) || (x.haut ? new Date(x.date) - new Date(y.date) : new Date(y.date) - new Date(x.date)));
      setItems(liste);
    })();
  }, [utilisateur, charge, locale]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const visibles = (items || []).filter((i) => filtre === 'tout' || i.genre === filtre);

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{tr('Notifications')}</h1>
      <div className="puces" role="group" aria-label="Filtrer">
        {FILTRES.map(([k, nom]) => <button key={k} type="button" className="puce" aria-pressed={filtre === k} onClick={() => setFiltre(k)}>{tr(nom)}</button>)}
      </div>
      {charge && !utilisateur ? (
        <div className="encadre ligne entre"><span>{tr('Connectez-vous et suivez des lieux pour recevoir leurs nouveautés. Voici les dernières actualités publiques.')}</span><Link className="bouton petit" href="/connexion?retour=/notifications">{tr('Se connecter')}</Link></div>
      ) : null}
      {items === null ? <p className="discret">{tr('Chargement…')}</p> : visibles.length ? (
        <div className="liste">
          {visibles.map((i) => (
            <Link key={i.cle} href={i.lien || `/lieu?id=${i.lieu}`} className="element" style={{ textDecoration: 'none' }}>
              <span className="date-bloc" style={{ display: 'grid', placeItems: 'center', height: 48, width: 48 }}><Icone nom={i.icone} /></span>
              <span className="element-info"><strong>{i.titre}</strong><span className="discret">{i.detail}</span></span>
            </Link>
          ))}
        </div>
      ) : <div className="vide">{tr('Rien de nouveau pour le moment.')}</div>}
    </div>
  );
}
