'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { quand } from '@/lib/outils';
import { NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { rafraichirCompteurs } from '@/lib/compteurs';
import { ilYa } from '@/lib/social';

const FILTRES = [['tout', 'Toutes'], ['perso', 'Pour moi'], ['evenements', 'Événements'], ['annonces', 'Annonces'], ['inscriptions', 'Mes inscriptions']];

export default function Notifications() {
  const { t: tr, locale, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [filtre, setFiltre] = useState('tout');
  const [items, setItems] = useState(null);
  const [perso, setPerso] = useState([]);

  function texteNotif(n) {
    const nom = n.acteur_nom === 'Un fidèle' ? tr('Un fidèle') : n.acteur_nom;
    switch (n.type) {
      case 'ami_demande': return `${nom} ${tr('vous a envoyé une demande d’ami')}`;
      case 'ami_accepte': return `${nom} ${tr('a accepté votre demande d’ami')}`;
      case 'commentaire': return `${nom} ${tr('a commenté votre publication')}`;
      case 'jaime': return n.nb > 1 ? `${n.nb} ${tr('personnes ont aimé votre publication')}` : `${nom} ${tr('a aimé votre publication')}`;
      case 'responsable_ok': return `${tr('Votre accès responsable est approuvé')} · ${n.detail || ''}`;
      case 'responsable_refuse': return `${tr('Votre demande d’accès responsable a été refusée')} · ${n.detail || ''}`;
      case 'verification_approuvee': return `${tr('Votre église est vérifiée')} · ${n.detail || ''}`;
      case 'verification_refusee': return `${tr('Votre demande de vérification a été refusée')} · ${n.detail || ''}`;
      case 'verification_a_completer': return `${tr('Votre dossier de vérification est à compléter')} · ${n.detail || ''}`;
      default: return tr('Nouvelle notification');
    }
  }

  useEffect(() => {
    if (!supabase || !utilisateur) { setPerso([]); return; }
    supabase.rpc('mes_notifications', { p_limite: 40 }).then(({ data }) => {
      setPerso(data || []);
      if ((data || []).some((n) => !n.lue)) {
        // on laisse un instant pour voir ce qui est nouveau, puis on marque comme lu
        setTimeout(() => supabase.rpc('marquer_notifications_lues').then(() => rafraichirCompteurs(), () => {}), 2500);
      }
    }, () => {});
  }, [utilisateur]);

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
  const visibles = filtre === 'perso' ? [] : (items || []).filter((i) => filtre === 'tout' || i.genre === filtre);

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{tr('Notifications')}</h1>
      <div className="puces" role="group" aria-label="Filtrer">
        {FILTRES.map(([k, nom]) => <button key={k} type="button" className="puce" aria-pressed={filtre === k} onClick={() => setFiltre(k)}>{tr(nom)}</button>)}
      </div>
      {charge && !utilisateur ? (
        <div className="encadre ligne entre"><span>{tr('Connectez-vous et suivez des lieux pour recevoir leurs nouveautés. Voici les dernières actualités publiques.')}</span><Link className="bouton petit" href="/connexion?retour=/notifications">{tr('Se connecter')}</Link></div>
      ) : null}
      {utilisateur && perso.length > 0 && (filtre === 'tout' || filtre === 'perso') ? (
        <div className="liste">
          {perso.map((n) => (
            <Link key={n.id} href={n.lien || '/notifications'} className="element" style={{ textDecoration: 'none', background: n.lue ? undefined : 'rgba(47,91,214,.10)' }}>
              <span className="date-bloc" style={{ display: 'grid', placeItems: 'center', height: 48, width: 48 }}><Icone nom={n.type.startsWith('ami') ? 'groupe' : n.type === 'jaime' ? 'coeur' : n.type === 'commentaire' ? 'message' : 'verifie'} /></span>
              <span className="element-info"><strong style={{ fontWeight: n.lue ? 600 : 800 }}>{texteNotif(n)}</strong><span className="discret">{ilYa(n.cree_le, langue)}</span></span>
            </Link>
          ))}
        </div>
      ) : null}
      {filtre === 'perso' && utilisateur && !perso.length ? <div className="vide">{tr('Rien de nouveau pour le moment.')}</div> : null}
      {filtre === 'perso' && !utilisateur ? <div className="vide">{tr('Connectez-vous pour voir vos notifications personnelles.')}</div> : null}
      {filtre === 'perso' ? null : items === null ? <p className="discret">{tr('Chargement…')}</p> : visibles.length ? (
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
