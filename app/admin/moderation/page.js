'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { quand } from '@/lib/outils';

const TYPES = { publication: 'Publication', commentaire: 'Commentaire', story: 'Story', profil: 'Profil', message: 'Message privé' };
const SANCTIONS = [
  ['', 'Aucune sanction'],
  ['avertissement', 'Avertissement'],
  ['suspension-1', 'Suspension 1 jour'],
  ['suspension-7', 'Suspension 7 jours'],
  ['suspension-30', 'Suspension 30 jours'],
  ['bannissement', 'Bannissement'],
];

export default function CentreModeration() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [admin, setAdmin] = useState(null);
  const [onglet, setOnglet] = useState('traiter');
  const [file, setFile] = useState([]);
  const [sanctions, setSanctions] = useState([]);
  const [histo, setHisto] = useState([]);
  const [choix, setChoix] = useState({});
  const [motifs, setMotifs] = useState({});
  const [msg, setMsg] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/admin/moderation'); }, [charge, utilisateur, router]);
  useEffect(() => { if (supabase && utilisateur) supabase.rpc('est_admin').then(({ data, error }) => setAdmin(error ? false : !!data)); }, [utilisateur]);

  const recharger = useCallback(() => {
    supabase.rpc('moderation_a_traiter').then(({ data, error }) => { if (error) setMsg(error.message); else setFile(data || []); });
    supabase.rpc('sanctions_en_cours').then(({ data }) => setSanctions(data || []));
    supabase.rpc('moderation_historique', { p_limite: 60 }).then(({ data }) => setHisto(data || []));
  }, []);
  useEffect(() => { if (admin) recharger(); }, [admin, recharger]);

  const cle = (x) => `${x.cible_type}:${x.cible_id}`;
  async function decider(x, decision) {
    const sel = choix[cle(x)] || '';
    const [type, jours] = sel.split('-');
    const motif = (motifs[cle(x)] || '').trim();
    if (decision === 'retirer' && type && !motif && !window.confirm('Aucun motif saisi : l’utilisateur verra « non-respect des règles ». Continuer ?')) return;
    if (type === 'bannissement' && !window.confirm('Bannir définitivement ce compte ?')) return;
    setMsg('');
    const { error } = await supabase.rpc('moderer', { p_type: x.cible_type, p_cible: x.cible_id, p_decision: decision, p_sanction: type || null, p_jours: jours ? parseInt(jours, 10) : null, p_motif: motif || null });
    if (error) { setMsg(error.message); return; }
    recharger();
  }
  async function lever(s) {
    if (!window.confirm(`Lever la sanction de ${s.nom} ?`)) return;
    const { error } = await supabase.rpc('lever_sanction', { p_id: s.id });
    if (error) setMsg(error.message); else recharger();
  }

  if (!supabase) return <NonConfigure />;
  if (!charge || !utilisateur || admin === null) return <div className="page"><p className="discret">Chargement…</p></div>;
  if (!admin) return <div className="page"><h1>Centre de modération</h1><p>Accès réservé aux administrateurs.</p><Link className="bouton secondaire" href="/">Retour à l’accueil</Link></div>;

  const onglets = [['traiter', `À traiter (${file.length})`], ['sanctions', `Sanctions (${sanctions.length})`], ['journal', 'Journal']];
  return (
    <div className="page" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ligne" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 26 }}>Centre de modération</h1>
        <Link className="bouton secondaire petit" href="/admin">← Administration</Link>
      </div>
      <p className="discret" style={{ margin: 0 }}>Publications, commentaires, stories, profils et messages signalés. Un contenu signalé par 3 personnes est masqué automatiquement en attendant votre décision.</p>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        {onglets.map(([id, nom]) => <button key={id} type="button" className="puce" aria-pressed={onglet === id} onClick={() => setOnglet(id)}>{nom}</button>)}
      </div>
      {msg ? <span role="alert" style={{ color: '#B91C1C' }}>{msg}</span> : null}

      {onglet === 'traiter' ? (
        <div className="liste">
          {file.map((x) => (
            <div key={cle(x)} className="panneau" style={{ gap: 10 }}>
              <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <strong>{TYPES[x.cible_type] || x.cible_type} · signalé {x.nb} fois</strong>
                <span className="discret" style={{ fontSize: 13 }}>{quand(x.dernier)}{x.deja_masque ? ' · masqué en attendant' : ''}</span>
              </div>
              <span style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{x.extrait || '(contenu supprimé)'}</span>
              {x.media ? <img src={x.media} alt="" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 12, objectFit: 'contain' }} /> : null}
              {x.motifs ? <span className="discret">Motifs : {x.motifs}</span> : null}
              <span className="discret" style={{ fontSize: 13 }}>
                Auteur : <Link href={`/personne?id=${x.auteur}`} target="_blank">{x.auteur_nom}</Link>{x.nb_sanctions ? ` · ${x.nb_sanctions} sanction(s) déjà reçue(s)` : ' · aucune sanction précédente'}
              </span>
              <select aria-label="Sanction" value={choix[cle(x)] || ''} onChange={(e) => setChoix({ ...choix, [cle(x)]: e.target.value })}>
                {SANCTIONS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
              <input value={motifs[cle(x)] || ''} onChange={(e) => setMotifs({ ...motifs, [cle(x)]: e.target.value })} maxLength={200} placeholder="Motif (visible par l’utilisateur)" aria-label="Motif" />
              <div className="ligne" style={{ flexWrap: 'wrap' }}>
                {x.cible_type !== 'profil' ? <button type="button" className="bouton petit" onClick={() => decider(x, 'retirer')}>Retirer le contenu</button> : null}
                {x.cible_type === 'profil' ? <button type="button" className="bouton petit" disabled={!choix[cle(x)]} onClick={() => decider(x, 'retirer')}>Appliquer la sanction</button> : null}
                <button type="button" className="bouton secondaire petit" onClick={() => decider(x, 'garder')}>Garder (ignorer)</button>
                {x.cible_type === 'publication' ? <a className="bouton secondaire petit" href={`/publication?id=${x.cible_id}`} target="_blank" rel="noopener noreferrer">Voir</a> : null}
              </div>
            </div>
          ))}
          {file.length === 0 ? <p className="discret">Rien à traiter. 🎉</p> : null}
        </div>
      ) : null}

      {onglet === 'sanctions' ? (
        <div className="liste">
          {sanctions.map((s) => (
            <div key={s.id} className="panneau" style={{ gap: 6 }}>
              <strong>{s.nom}</strong>
              <span>{s.type === 'bannissement' ? 'Banni définitivement' : `Suspendu jusqu’au ${new Date(s.jusqu_a).toLocaleString('fr-FR')}`}</span>
              {s.motif ? <span className="discret">Motif : {s.motif}</span> : null}
              <div className="ligne"><button type="button" className="bouton secondaire petit" onClick={() => lever(s)}>Lever la sanction</button></div>
            </div>
          ))}
          {sanctions.length === 0 ? <p className="discret">Aucune sanction en cours.</p> : null}
        </div>
      ) : null}

      {onglet === 'journal' ? (
        <div className="liste">
          {histo.map((h, i) => (
            <div key={i} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
              <strong>{h.action} · {TYPES[h.cible_type] || h.cible_type}</strong>
              <span className="discret" style={{ fontSize: 13 }}>Auteur : {h.auteur_nom} · par {h.admin_nom} · {quand(h.cree_le)}{h.motif ? ` · ${h.motif}` : ''}</span>
            </div>
          ))}
          {histo.length === 0 ? <p className="discret">Aucune action pour l’instant.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
