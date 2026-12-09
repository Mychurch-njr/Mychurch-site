'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure, Statut } from '@/components/Elements';

const TYPES = ['Culte', 'Prière', 'Conférence', 'Étude', 'Direct', 'Autre'];

function Lieu({ lieu }) {
  const [f, setF] = useState({ horaires: lieu.horaires || '', telephone: lieu.telephone || '', email: lieu.email || '', langues: lieu.langues || '', presentation: lieu.presentation || '' });
  const [etat, setEtat] = useState('');
  const [evts, setEvts] = useState([]);
  const [ev, setEv] = useState({ titre: '', type: 'Culte', debut: '' });
  const [erreurEv, setErreurEv] = useState('');
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const charger = () =>
    supabase.from('evenements').select('id, titre, type, debut').eq('lieu_id', lieu.id).gte('debut', new Date().toISOString()).order('debut')
      .then(({ data }) => setEvts(data || []));
  useEffect(() => { charger(); }, [lieu.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function enregistrer(e) {
    e.preventDefault();
    setEtat('envoi');
    const propre = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
    const { error } = await supabase.from('lieux').update({ ...propre, modifie_le: new Date().toISOString() }).eq('id', lieu.id);
    setEtat(error ? `Échec : ${error.message}` : 'ok');
  }

  async function ajouter(e) {
    e.preventDefault();
    setErreurEv('');
    if (!ev.titre.trim() || !ev.debut) { setErreurEv('Indiquez un titre et une date.'); return; }
    const { error } = await supabase.from('evenements').insert({ lieu_id: lieu.id, titre: ev.titre.trim(), type: ev.type, debut: new Date(ev.debut).toISOString() });
    if (error) { setErreurEv(error.message); return; }
    setEv({ titre: '', type: 'Culte', debut: '' });
    charger();
  }

  async function supprimer(id) {
    await supabase.from('evenements').delete().eq('id', id);
    charger();
  }

  return (
    <div className="panneau">
      <div className="ligne" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 22 }}>{lieu.nom}</h2>
        <span className="ligne"><Statut statut={lieu.statut} /><Link className="bouton secondaire petit" href={`/lieu/${lieu.id}`}>Voir la fiche</Link></span>
      </div>

      <form onSubmit={enregistrer} className="grille-form">
        <div className="champ"><label htmlFor={`h-${lieu.id}`}>Horaires</label><input id={`h-${lieu.id}`} value={f.horaires} onChange={maj('horaires')} placeholder="Ex. dim. 8 h et 10 h" /></div>
        <div className="champ"><label htmlFor={`t-${lieu.id}`}>Téléphone</label><input id={`t-${lieu.id}`} type="tel" value={f.telephone} onChange={maj('telephone')} /></div>
        <div className="champ"><label htmlFor={`e-${lieu.id}`}>E-mail</label><input id={`e-${lieu.id}`} type="email" value={f.email} onChange={maj('email')} /></div>
        <div className="champ"><label htmlFor={`l-${lieu.id}`}>Langues</label><input id={`l-${lieu.id}`} value={f.langues} onChange={maj('langues')} placeholder="Français, lingala" /></div>
        <div className="champ plein"><label htmlFor={`p-${lieu.id}`}>Présentation</label><textarea id={`p-${lieu.id}`} value={f.presentation} onChange={maj('presentation')} /></div>
        <div className="ligne plein">
          <button className="bouton petit" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Enregistrement…' : 'Enregistrer'}</button>
          {etat === 'ok' ? <span className="tag tag-ok">Enregistré</span> : etat && etat !== 'envoi' ? <span className="erreur">{etat}</span> : null}
        </div>
      </form>

      <div>
        <h3 style={{ fontSize: 18, marginBottom: 10 }}>Événements à venir</h3>
        {evts.length ? (
          <div className="liste" style={{ marginBottom: 12 }}>
            {evts.map((x) => (
              <div key={x.id} className="element">
                <span className="element-info">
                  <strong>{x.titre}</strong>
                  <span className="discret">{new Date(x.debut).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} · {x.type}</span>
                </span>
                <button type="button" className="bouton secondaire petit" onClick={() => supprimer(x.id)} aria-label={`Supprimer ${x.titre}`}>Supprimer</button>
              </div>
            ))}
          </div>
        ) : <p className="discret">Aucun événement.</p>}
        <form onSubmit={ajouter} className="grille-form">
          <div className="champ plein"><label htmlFor={`et-${lieu.id}`}>Titre</label><input id={`et-${lieu.id}`} value={ev.titre} onChange={(e) => setEv({ ...ev, titre: e.target.value })} /></div>
          <div className="champ"><label htmlFor={`ty-${lieu.id}`}>Type</label>
            <select id={`ty-${lieu.id}`} value={ev.type} onChange={(e) => setEv({ ...ev, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div className="champ"><label htmlFor={`d-${lieu.id}`}>Date et heure</label><input id={`d-${lieu.id}`} type="datetime-local" value={ev.debut} onChange={(e) => setEv({ ...ev, debut: e.target.value })} /></div>
          <div className="ligne plein">
            <button className="bouton secondaire petit" type="submit">Ajouter l’événement</button>
            {erreurEv ? <span className="erreur">{erreurEv}</span> : null}
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EspaceResponsable() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [lieux, setLieux] = useState(null);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/espace-responsable'); }, [charge, utilisateur, router]);

  useEffect(() => {
    if (!supabase || !utilisateur) return;
    (async () => {
      const { data: r } = await supabase.from('roles').select('lieu_id').eq('utilisateur', utilisateur.id).eq('niveau', 'responsable');
      const ids = (r || []).map((x) => x.lieu_id).filter(Boolean);
      if (!ids.length) { setLieux([]); return; }
      const { data } = await supabase.from('lieux_publics').select('*').in('id', ids);
      setLieux(data || []);
    })();
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || lieux === null) return <div className="conteneur section discret">Chargement…</div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <h1 style={{ fontSize: 30 }}>Espace responsable</h1>
      {lieux.length ? lieux.map((l) => <Lieu key={l.id} lieu={l} />) : (
        <div className="vide">
          Aucun lieu ne vous est encore attribué.<br />
          <Link href="/proposer">Proposez votre lieu</Link> : après vérification, un administrateur vous en donnera la gestion.
        </div>
      )}
    </div>
  );
}
