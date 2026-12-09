'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINSHASA, RELIGIONS, adresse, distanceKm, formatKm, initiales } from '@/lib/outils';
import { NonConfigure, PointReligion, Statut } from '@/components/Elements';
import { useUtilisateur } from '@/lib/auth';

const Carte = dynamic(() => import('@/components/Carte'), {
  ssr: false,
  loading: () => <div className="carte" style={{ height: 300 }} />,
});

export default function FicheLieu() {
  const { id } = useParams();
  const [lieu, setLieu] = useState(undefined);
  const [branches, setBranches] = useState([]);
  const [evenements, setEvenements] = useState([]);
  const [avis, setAvis] = useState([]);
  const [erreur, setErreur] = useState('');
  const { utilisateur } = useUtilisateur();
  const [suivi, setSuivi] = useState(false);
  const [note, setNote] = useState(0);
  const [texteAvis, setTexteAvis] = useState('');
  const [etatAvis, setEtatAvis] = useState('');
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    if (!supabase || !id) return;
    (async () => {
      const { data, error } = await supabase.from('lieux_publics').select('*').eq('id', id).maybeSingle();
      if (error) { setErreur(error.message); setLieu(null); return; }
      setLieu(data);
      if (!data) return;

      const [b, e, a] = await Promise.all([
        data.organisation_id
          ? supabase.from('lieux_publics').select('id, nom, commune, religion_id, statut, lat, lng').eq('organisation_id', data.organisation_id)
          : Promise.resolve({ data: [] }),
        supabase.from('evenements').select('id, titre, type, debut').eq('lieu_id', id).gte('debut', new Date().toISOString()).order('debut').limit(10),
        supabase.from('avis').select('id, note, texte, cree_le').eq('lieu_id', id).order('cree_le', { ascending: false }).limit(20),
      ]);
      setBranches(b.data || []);
      setEvenements(e.data || []);
      setAvis(a.data || []);
    })();
  }, [id]);

  useEffect(() => {
    if (!supabase || !utilisateur || !id) { setSuivi(false); return; }
    supabase.from('abonnements').select('lieu_id').eq('utilisateur', utilisateur.id).eq('lieu_id', id).maybeSingle()
      .then(({ data }) => setSuivi(!!data));
  }, [utilisateur, id]);

  async function basculerSuivi() {
    if (!utilisateur) { window.location.href = `/connexion?retour=/lieu/${id}`; return; }
    if (suivi) await supabase.from('abonnements').delete().eq('utilisateur', utilisateur.id).eq('lieu_id', id);
    else await supabase.from('abonnements').insert({ utilisateur: utilisateur.id, lieu_id: id });
    setSuivi(!suivi);
  }

  async function partager() {
    const adresseFiche = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: lieu.nom, url: adresseFiche }); } catch {} return; }
    try { await navigator.clipboard.writeText(adresseFiche); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch {}
  }

  async function envoyerAvis(e) {
    e.preventDefault();
    if (!note) { setEtatAvis('Choisissez une note de 1 à 5.'); return; }
    setEtatAvis('envoi');
    const { error } = await supabase.from('avis').insert({ lieu_id: id, auteur: utilisateur.id, note, texte: texteAvis.trim() || null });
    if (error) { setEtatAvis(error.code === '23505' ? 'Vous avez déjà donné votre avis sur ce lieu.' : `Échec : ${error.message}`); return; }
    setEtatAvis('ok');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (lieu === undefined) return <div className="conteneur section discret">Chargement…</div>;
  if (!lieu) {
    return (
      <div className="conteneur section">
        <h1>Lieu introuvable</h1>
        {erreur ? <p className="discret">{erreur}</p> : null}
        <p><Link href="/recherche">Retour à la recherche</Link></p>
      </div>
    );
  }

  const r = RELIGIONS[lieu.religion_id] || RELIGIONS.aut;
  const branchesTriees = branches
    .map((x) => ({ ...x, distance_km: x.lat != null ? distanceKm(KINSHASA, x) : null }))
    .sort((x, y) => (x.distance_km ?? 1e9) - (y.distance_km ?? 1e9));
  const moyenne = avis.length ? avis.reduce((s, x) => s + x.note, 0) / avis.length : null;
  const coords = lieu.lat != null ? `${lieu.lat},${lieu.lng}` : null;

  return (
    <>
      <div className="fiche-bandeau" style={{ background: r.couleur }}>{initiales(lieu.nom)}</div>
      <div className="conteneur fiche">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
          <Link href="/recherche" className="discret">← Retour à la recherche</Link>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="ligne"><Statut statut={lieu.statut} /><span className="tag"><PointReligion religion={lieu.religion_id} />&nbsp;{r.nom}</span></div>
            <h1>{lieu.nom}</h1>
            <span className="discret">{[lieu.confession, lieu.denomination, lieu.organisation].filter(Boolean).join(' · ')}</span>
            {moyenne != null ? <span><strong>★ {moyenne.toFixed(1).replace('.', ',')}</strong> <span className="discret">({avis.length} avis)</span></span> : null}
          </div>

          {coords ? (
            <div className="ligne">
              <a className="bouton" href={`https://www.google.com/maps/dir/?api=1&destination=${coords}`} target="_blank" rel="noopener noreferrer">Itinéraire Google Maps</a>
              <a className="bouton secondaire" href={`https://maps.apple.com/?daddr=${coords}`} target="_blank" rel="noopener noreferrer">Apple Plans</a>
            </div>
          ) : null}
          <div className="ligne">
            <button type="button" className="bouton jaune" aria-pressed={suivi} onClick={basculerSuivi}>{suivi ? '✓ Lieu suivi' : '+ Suivre ce lieu'}</button>
            <button type="button" className="bouton secondaire" onClick={partager}>{copie ? 'Lien copié' : 'Partager'}</button>
          </div>

          {lieu.statut === 'verifie' ? (
            <div className="verif ok"><strong>Profil vérifié par MYCHURCH.</strong> Le badge confirme l’exactitude des informations ; il ne constitue pas une reconnaissance religieuse.</div>
          ) : (
            <div className="verif attente"><strong>Vérification en cours.</strong> Ces informations n’ont pas encore été confirmées par un modérateur.</div>
          )}

          <dl className="faits">
            <dt>Adresse</dt><dd>{adresse(lieu) || '—'}</dd>
            {lieu.horaires ? (<><dt>Horaires</dt><dd>{lieu.horaires}</dd></>) : null}
            {lieu.langues ? (<><dt>Langues</dt><dd>{lieu.langues}</dd></>) : null}
            {lieu.telephone ? (<><dt>Téléphone</dt><dd><a href={`tel:${lieu.telephone.replace(/\s/g, '')}`}>{lieu.telephone}</a></dd></>) : null}
            {lieu.email ? (<><dt>E-mail</dt><dd>{lieu.email}</dd></>) : null}
          </dl>
          {lieu.presentation ? <p style={{ margin: 0 }}>{lieu.presentation}</p> : null}

          <section>
            <h2 style={{ fontSize: 20, marginBottom: 10 }}>Événements à venir</h2>
            {evenements.length ? (
              <div className="liste">
                {evenements.map((ev) => (
                  <div key={ev.id} className="element">
                    <span className="element-info">
                      <strong>{ev.titre}</strong>
                      <span className="discret">
                        {new Date(ev.debut).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                        {ev.type ? ` · ${ev.type}` : ''}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : <p className="discret">Aucun événement publié.</p>}
          </section>

          <section>
            <h2 style={{ fontSize: 20, marginBottom: 10 }}>Avis</h2>
            {avis.length ? (
              <div className="liste">
                {avis.map((x) => (
                  <div key={x.id} style={{ borderTop: '1px solid var(--trait)', paddingTop: 10 }}>
                    <strong style={{ color: '#C99A1E' }}>{'★'.repeat(x.note)}</strong>{' '}
                    <span className="discret">{new Date(x.cree_le).toLocaleDateString('fr-FR')}</span>
                    {x.texte ? <p style={{ margin: '4px 0 0' }}>{x.texte}</p> : null}
                  </div>
                ))}
              </div>
            ) : <p className="discret">Pas encore d’avis.</p>}
            {!utilisateur ? (
              <p className="discret"><Link href={`/connexion?retour=/lieu/${id}`}>Connectez-vous</Link> pour donner votre avis.</p>
            ) : etatAvis === 'ok' ? (
              <p className="encadre" role="status">Merci ! Votre avis sera publié après modération.</p>
            ) : (
              <form className="panneau" onSubmit={envoyerAvis} style={{ marginTop: 12 }}>
                <strong>Donner votre avis</strong>
                <div className="puces" role="group" aria-label="Note">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" className="puce" aria-pressed={note === n} aria-label={`${n} sur 5`} onClick={() => setNote(n)}>{'★'.repeat(n)}</button>
                  ))}
                </div>
                <div className="champ"><label htmlFor="avis-texte">Commentaire (facultatif, respectueux)</label>
                  <textarea id="avis-texte" value={texteAvis} onChange={(e) => setTexteAvis(e.target.value)} maxLength={600} />
                </div>
                <div className="ligne">
                  <button className="bouton petit" type="submit" disabled={etatAvis === 'envoi'}>Publier mon avis</button>
                  {etatAvis && etatAvis !== 'envoi' ? <span className="erreur">{etatAvis}</span> : null}
                </div>
              </form>
            )}
          </section>
        </div>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {lieu.lat != null ? (
            <Carte lieux={branchesTriees.length ? branchesTriees : [lieu]} centre={{ lat: lieu.lat, lng: lieu.lng }} focusId={lieu.id} hauteur={300} afficherCentre={false} />
          ) : null}
          {branchesTriees.length > 1 ? (
            <div className="panneau" style={{ gap: 0 }}>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>{branchesTriees.length} branches {lieu.organisation}</h2>
              {branchesTriees.map((b) => (
                <Link key={b.id} href={`/lieu/${b.id}`} className="branche">
                  <span><strong>{b.nom}</strong><br /><span className="discret">{b.commune}{b.id === lieu.id ? ' · cette fiche' : ''}</span></span>
                  <span className="distance">{formatKm(b.distance_km)}</span>
                </Link>
              ))}
              <p className="discret" style={{ margin: '10px 0 0' }}>Distances depuis le centre de Kinshasa.</p>
            </div>
          ) : null}
        </aside>
      </div>
    </>
  );
}
