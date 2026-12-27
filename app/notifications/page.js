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
import { Avatar } from '@/components/Publication';
import ActiverNotifications from '@/components/ActiverNotifications';

const FILTRES = [['tout', 'Toutes'], ['nonlues', 'Non lues'], ['perso', 'Pour moi'], ['evenements', 'Événements'], ['annonces', 'Annonces'], ['inscriptions', 'Mes inscriptions']];

const ROLES_EQ = { redacteur: 'Rédacteur', moderateur: 'Modérateur', analyste: 'Analyste' };

export default function Notifications() {
  const { t: tr, locale, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [filtre, setFiltre] = useState('tout');
  const [items, setItems] = useState(null);
  const [perso, setPerso] = useState([]);

  function texteNotif(n) {
    const nom = <strong>{n.acteur_nom === 'Un fidèle' ? tr('Un fidèle') : n.acteur_nom}</strong>;
    const det = <strong>{n.detail || ''}</strong>;
    const autres = n.nb - 1;
    switch (n.type) {
      case 'ami_demande': return <>{nom} {tr('vous a envoyé une demande d’ami')}</>;
      case 'ami_accepte': return <>{nom} {tr('a accepté votre demande d’ami')}</>;
      case 'commentaire': return autres > 0 ? <>{nom} {tr('et')} {autres} {autres > 1 ? tr('autres personnes ont commenté votre publication') : tr('autre personne a commenté votre publication')}</> : <>{nom} {tr('a commenté votre publication')}</>;
      case 'commentaire_aussi': return <>{nom} {tr('a aussi commenté une publication que vous avez commentée')}</>;
      case 'jaime': return n.nb > 1 ? <><strong>{n.nb}</strong> {tr('personnes ont aimé votre publication')}</> : <>{nom} {tr('a aimé votre publication')}</>;
      case 'abonne_eglise': return n.nb > 1 ? <><strong>{n.nb}</strong> {tr('personnes suivent maintenant')} {det}</> : <>{nom} {tr('suit maintenant')} {det}</>;
      case 'partage': return <>{nom} {tr('a partagé votre publication')} : « {n.detail} »</>;
      case 'invitation_eglise': return <>{nom} {tr('vous invite à découvrir son église')} : {n.detail}</>;
      case 'identifie': return <>{nom} {tr('vous a identifié(e) dans une publication')} : « {n.detail} »</>;
      case 'abo_rappel': return <>{tr('Votre abonnement responsable arrive à échéance')} : {det}. <a href="/abonnement">{tr('Renouveler')}</a></>;
      case 'eglise_direct': return <>{det} {tr('est en direct maintenant')}</>;
      case 'media_direct': return <>{det} {tr('est en direct maintenant')}</>;
      case 'media_avis': return <>{nom} {tr('a laissé un avis sur votre page')} : {det}</>;
      case 'media_avis_reponse': return <>{det} {tr('a répondu à votre avis')}</>;
      case 'media_message': return <>{nom} {tr('a écrit à votre page')} : {det}</>;
      case 'media_reponse': return <>{det} {tr('a répondu à votre message')}</>;
      case 'media_equipe': return <>{nom} {tr('vous a ajouté(e) à l’équipe de')} {String(n.detail || '').split('|')[0]} ({tr(ROLES_EQ[String(n.detail || '').split('|')[1]] || '')})</>;
      case 'media_article_valide': return <>{tr('Votre article a été validé')} : {det}</>;
      case 'media_article_refuse': return <>{tr('Votre article a été refusé')} : {det}</>;
      case 'media_badge': return <>{String(n.detail || '').split('|')[1] === 'ok' ? tr('Votre page a obtenu le badge « Média de confiance »') : tr('Votre demande de badge « Média de confiance » n’a pas été acceptée')} : {String(n.detail || '').split('|')[0]}</>;
      case 'media_en_avant': return <>{tr('Votre page est mise en avant')} : {det}</>;
      case 'media_don': return <>{n.acteur_nom ? nom : tr('Un donateur')} {tr('a fait un don à votre page')} : {det}</>;
      case 'media_vedette': return <>{det} {tr('met un contenu en vedette')}</>;
      case 'media_article': return <>{det} {tr('a publié un nouvel article')}</>;
      case 'eglise_publie': return <>{det} {tr('a publié une nouvelle publication')}</>;
      case 'eglise_evenement': return <>{tr('Nouvel événement')} : {det}</>;
      case 'priere_soutien': return n.nb > 1 ? <><strong>{n.nb}</strong> {tr('personnes prient pour votre sujet de prière')}</> : <>{nom} {tr('prie pour votre sujet de prière')}</>;
      case 'candidature': return n.nb > 1 ? <><strong>{n.nb}</strong> {tr('candidatures reçues pour')} {det}</> : <>{nom} {tr('a postulé à votre annonce')} : {det}</>;
      case 'annonce_publiee': return <>{tr('Votre annonce est publiée')} : {det}</>;
      case 'annonce_refusee': return <>{tr('Votre annonce a été refusée')} : {det}</>;
      case 'contenu_retire': return <>{tr('Un de vos contenus a été retiré par la modération')} : « {n.detail} »</>;
      case 'sanction_avertissement': return <>{tr('Avertissement de la modération')} : {n.detail}</>;
      case 'sanction_suspension': return <>{tr('Votre compte est suspendu')} : {n.detail}</>;
      case 'sanction_bannissement': return <>{tr('Votre compte a été banni')} : {n.detail}</>;
      case 'publication_retiree': return <>{tr('Votre publication a été retirée par la modération')} : « {n.detail} »</>;
      case 'responsable_ok': return <>{tr('Votre accès responsable est approuvé')} · {det}</>;
      case 'responsable_refuse': return <>{tr('Votre demande d’accès responsable a été refusée')} · {det}</>;
      case 'verification_approuvee': return <>{tr('Votre église est vérifiée')} · {det}</>;
      case 'verification_refusee': return <>{tr('Votre demande de vérification a été refusée')} · {det}</>;
      case 'verification_a_completer': return <>{tr('Votre dossier de vérification est à compléter')} · {det}</>;
      default: return tr('Nouvelle notification');
    }
  }
  const BADGE = (type) => {
    if (type === 'jaime' || type === 'priere_soutien') return { i: 'coeur', c: '#E0245E' };
    if (type.startsWith('commentaire')) return { i: 'message', c: '#2F5BD6' };
    if (type.startsWith('ami') || type === 'abonne_eglise') return { i: 'groupe', c: '#2F5BD6' };
    if (type === 'eglise_evenement') return { i: 'calendrier', c: '#F2A93B' };
    if (type === 'eglise_publie' || type === 'candidature' || type.startsWith('annonce')) return { i: 'annonce', c: '#0E7C66' };
    if (type === 'publication_retiree' || type === 'contenu_retire' || type.startsWith('sanction') || type.endsWith('refuse') || type.endsWith('refusee')) return { i: 'poubelle', c: '#DC2626' };
    return { i: 'verifie', c: '#0E7C66' };
  };

  const [nouvelles, setNouvelles] = useState([]);
  useEffect(() => {
    if (!supabase || !utilisateur) { setPerso([]); return; }
    supabase.rpc('mes_notifications_v2', { p_limite: 60 }).then(({ data, error }) => {
      let liste = data;
      if (error) { supabase.rpc('mes_notifications', { p_limite: 60 }).then((r) => setPerso((r.data || []).map((x) => ({ ...x, acteur_photo: null })))); return; }
      liste = liste || [];
      setPerso(liste);
      setNouvelles(liste.filter((n) => !n.lue).map((n) => n.id));
      if (liste.some((n) => !n.lue)) {
        // on laisse le temps de voir ce qui est nouveau, puis le compteur repart à zéro
        setTimeout(() => supabase.rpc('marquer_notifications_lues').then(() => rafraichirCompteurs(), () => {}), 6000);
      }
    }, () => {});
  }, [utilisateur]);
  async function supprimerNotif(e, n) {
    e.preventDefault(); e.stopPropagation();
    setPerso((l) => l.filter((x) => x.id !== n.id));
    await supabase.rpc('supprimer_notification', { p_id: n.id }).then(() => rafraichirCompteurs(), () => {});
  }
  async function toutLu() {
    setNouvelles([]); setPerso((l) => l.map((n) => ({ ...n, lue: true })));
    await supabase.rpc('marquer_notifications_lues').then(() => rafraichirCompteurs(), () => {});
  }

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
  const persoSeul = filtre === 'perso' || filtre === 'nonlues';
  const nonlue = (n) => nouvelles.includes(n.id) || !n.lue;
  const source = filtre === 'nonlues' ? perso.filter(nonlue) : perso;
  const debutJour = new Date(); debutJour.setHours(0, 0, 0, 0);
  const debutSemaine = new Date(debutJour.getTime() - 6 * 86400000);
  const groupes = [[tr('Aujourd’hui'), source.filter((n) => new Date(n.cree_le) >= debutJour)], [tr('Cette semaine'), source.filter((n) => new Date(n.cree_le) < debutJour && new Date(n.cree_le) >= debutSemaine)], [tr('Avant'), source.filter((n) => new Date(n.cree_le) < debutSemaine)]];
  const premier = groupes.findIndex(([, l]) => l.length);
  const visibles = persoSeul ? [] : (items || []).filter((i) => filtre === 'tout' || i.genre === filtre);

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{tr('Notifications')}</h1>
      {utilisateur ? <ActiverNotifications /> : null}
      <div className="puces" role="group" aria-label="Filtrer">
        {FILTRES.map(([k, nom]) => <button key={k} type="button" className="puce" aria-pressed={filtre === k} onClick={() => setFiltre(k)}>{tr(nom)}</button>)}
      </div>
      {charge && !utilisateur ? (
        <div className="encadre ligne entre"><span>{tr('Connectez-vous et suivez des lieux pour recevoir leurs nouveautés. Voici les dernières actualités publiques.')}</span><Link className="bouton petit" href="/connexion?retour=/notifications">{tr('Se connecter')}</Link></div>
      ) : null}
      {utilisateur && perso.length > 0 && (filtre === 'tout' || persoSeul) ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {groupes.map(([titre, liste], g) => (liste.length ? (
            <section key={g} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="ligne entre" style={{ padding: '6px 2px' }}>
                <strong style={{ fontSize: 17 }}>{titre}</strong>
                {g === premier && nouvelles.length > 0 ? <button type="button" onClick={toutLu} style={{ background: 'none', border: 0, color: 'var(--marque-2)', fontWeight: 600, cursor: 'pointer', font: 'inherit' }}>{tr('Tout marquer comme lu')}</button> : null}
              </div>
              {liste.map((n) => {
                const nouv = nouvelles.includes(n.id) || !n.lue; const bd = BADGE(n.type);
                return (
                  <Link key={n.id} href={n.lien || '/notifications'} onClick={() => { if (!n.lue) supabase.rpc('marquer_notification_lue', { p_id: n.id }).then(() => rafraichirCompteurs(), () => {}); }}
                    style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 10px', borderRadius: 14, textDecoration: 'none', color: 'inherit', background: nouv ? 'rgba(47,91,214,.10)' : 'transparent' }}>
                    <span style={{ position: 'relative', flex: 'none' }}>
                      <Avatar nom={n.acteur_nom || n.detail || '?'} photo={n.acteur_photo} taille={56} />
                      <span aria-hidden="true" style={{ position: 'absolute', right: -4, bottom: -2, width: 26, height: 26, borderRadius: '50%', background: bd.c, color: '#fff', display: 'grid', placeItems: 'center', border: '2px solid var(--fond)' }}><Icone nom={bd.i} taille={14} /></span>
                    </span>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 15, lineHeight: 1.35, fontWeight: nouv ? 500 : 400, overflowWrap: 'anywhere' }}>{texteNotif(n)}</span>
                      <span style={{ fontSize: 13, color: nouv ? 'var(--marque-2)' : undefined, fontWeight: nouv ? 700 : 400 }} className={nouv ? undefined : 'discret'}>{ilYa(n.cree_le, langue)}</span>
                    </span>
                    {nouv ? <span aria-label={tr('Non lue')} style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--marque-2)', flex: 'none' }} /> : null}
                    <button type="button" onClick={(e) => supprimerNotif(e, n)} aria-label={tr('Supprimer')} style={{ background: 'none', border: 0, color: 'inherit', opacity: 0.5, fontSize: 20, cursor: 'pointer', padding: '0 4px', flex: 'none' }}>×</button>
                  </Link>
                );
              })}
            </section>
          ) : null))}
        </div>
      ) : null}
      {persoSeul && utilisateur && !source.length ? <div className="vide">{tr('Rien de nouveau pour le moment.')}</div> : null}
      {persoSeul && !utilisateur ? <div className="vide">{tr('Connectez-vous pour voir vos notifications personnelles.')}</div> : null}
      {persoSeul ? null : items === null ? <p className="discret">{tr('Chargement…')}</p> : visibles.length ? (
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
