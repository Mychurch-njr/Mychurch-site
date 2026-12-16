'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import AudiencePlateforme from '@/components/AudiencePlateforme';

const STATUT = { verifie: 'Vérifié', en_attente: 'En attente', suspendu: 'Suspendu', refuse: 'Refusé' };

export default function Regional() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [peri, setPeri] = useState(null);
  const [stats, setStats] = useState(null);
  const [lieux, setLieux] = useState([]);
  const [demandes, setDemandes] = useState([]);
  const [filtre, setFiltre] = useState('');
  const [texte, setTexte] = useState('');
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');
  const [erreurPeri, setErreurPeri] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/regional'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('perimetre_admin').then(({ data, error }) => { if (error) setErreurPeri(error.message); setPeri(error ? [] : (data || [])); });
  }, [utilisateur]);

  const charger = useCallback(async () => {
    const [s, l, d] = await Promise.all([
      supabase.rpc('regional_stats'),
      supabase.rpc('regional_lieux', { p_statut: filtre || null, p_texte: texte.trim() || null, p_limite: 100 }),
      supabase.rpc('regional_demandes_responsable'),
    ]);
    if (s.error) { setMsg('Exécutez d’abord le fichier SQL 041 dans Supabase.'); return; }
    setStats((s.data || [])[0] || null); setLieux(l.data || []); setDemandes(d.data || []);
  }, [filtre, texte]);
  useEffect(() => { if (peri && peri.length) { const t = setTimeout(charger, 250); return () => clearTimeout(t); } return undefined; }, [peri, charger]);

  async function statut(l, s) {
    const { error } = await supabase.rpc('regional_changer_statut', { p_lieu: l.id, p_statut: s });
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }
  async function decider(d, ok) {
    const { error } = await supabase.rpc('regional_decider_responsable', { p_id: d.id, p_ok: ok, p_note: notes[d.id] || null });
    if (error) setMsg(error.message); else { setMsg(''); charger(); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || peri === null) return <div className="conteneur section discret">Chargement…</div>;
  if (!peri.length && erreurPeri) return <div className="conteneur section"><div className="vide">Le tableau de bord n’est pas encore activé : exécutez le fichier SQL 041 (groupe 037 à 041) dans Supabase. <br /><span className="discret">{erreurPeri}</span></div></div>;
  if (!peri.length) return <div className="conteneur section"><div className="vide">Cet espace est réservé aux administrateurs locaux et nationaux. <Link href="/compte">Retour</Link></div></div>;

  const libelle = peri.map((p) => (p.niveau === 'central' ? 'Administration centrale' : p.niveau === 'national' ? `National · ${p.pays || 'tous pays'}` : `Local · ${p.zone || '?'}`)).join(' / ');
  const tuile = (n, nom) => <div className="stat s1" key={nom}><b>{n ?? '…'}</b><span>{nom}</span></div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div><h1 style={{ fontSize: 26 }}>Tableau de bord régional</h1><span className="discret">{libelle}</span></div>
      {msg ? <div className="encadre" role="alert">{msg}</div> : null}

      {peri.some((p) => p.niveau === 'central') ? <AudiencePlateforme /> : null}

      <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {tuile(stats && stats.lieux_total, 'Lieux')}
        {tuile(stats && stats.verifies, 'Vérifiés')}
        {tuile(stats && stats.en_attente, 'En attente')}
        {tuile(stats && stats.evenements_a_venir, 'Événements à venir')}
        {tuile(stats && stats.abonnes, 'Abonnés')}
        {tuile(stats && stats.responsables, 'Responsables')}
      </div>
      {stats && (stats.sans_position > 0 || stats.suspendus > 0 || stats.demandes_verification > 0) ? (
        <div className="encadre">
          {stats.sans_position > 0 ? <div>{stats.sans_position} lieu(x) sans position sur la carte.</div> : null}
          {stats.suspendus > 0 ? <div>{stats.suspendus} lieu(x) suspendu(s) ou refusé(s).</div> : null}
          {stats.demandes_verification > 0 ? <div>{stats.demandes_verification} demande(s) de vérification en cours (traitées par l’administration centrale).</div> : null}
        </div>
      ) : null}

      <section className="panneau" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>Demandes d’accès responsable ({demandes.length})</h2>
        {demandes.map((d) => (
          <div key={d.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong>{d.nom} → {d.lieu_nom}{d.ville ? ` (${d.ville})` : ''}</strong>
            <span className="discret">{d.fonction} · {d.email}{d.telephone ? ` · ${d.telephone}` : ''}</span>
            {d.justification ? <span>{d.justification}</span> : null}
            <input aria-label="Raison" placeholder="Raison (obligatoire pour refuser)" value={notes[d.id] || ''} onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })} />
            <div className="ligne"><button type="button" className="bouton petit" onClick={() => decider(d, true)}>Approuver</button><button type="button" className="bouton secondaire petit" onClick={() => decider(d, false)}>Refuser</button></div>
          </div>
        ))}
        {!demandes.length ? <p className="discret" style={{ margin: 0 }}>Aucune demande en attente dans votre périmètre. Vérifiez l’identité (appel, contact avec l’église) avant d’approuver.</p> : null}
      </section>

      <section className="panneau" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>Lieux de culte de votre périmètre</h2>
        <div className="ligne">
          <input type="search" aria-label="Rechercher" placeholder="Rechercher un lieu, une commune…" value={texte} onChange={(e) => setTexte(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
          <select aria-label="Statut" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
            <option value="">Tous les statuts</option>
            {Object.entries(STATUT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {lieux.map((l) => (
          <div key={l.id} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong>{l.nom}</strong>
            <span className="discret">{[l.commune, l.ville].filter(Boolean).join(', ')} · {STATUT[l.statut] || l.statut} · {l.nb_responsables} responsable(s) · {l.nb_abonnes} abonné(s){l.a_position ? '' : ' · sans position'}</span>
            <div className="ligne">
              <Link className="bouton secondaire petit" href={`/lieu?id=${l.id}`}>Voir la fiche</Link>
              {l.statut === 'suspendu' ? <button type="button" className="bouton petit" onClick={() => statut(l, 'en_attente')}>Réactiver</button>
                : l.statut !== 'refuse' ? <button type="button" className="bouton secondaire petit" onClick={() => { if (window.confirm('Suspendre ce lieu ? Il disparaîtra de la carte.')) statut(l, 'suspendu'); }}>Suspendre</button> : null}
            </div>
          </div>
        ))}
        {!lieux.length ? <p className="discret" style={{ margin: 0 }}>Aucun lieu trouvé.</p> : null}
      </section>
    </div>
  );
}
