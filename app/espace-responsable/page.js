'use client';

import DirectEglise from '@/components/DirectEglise';
import { payer, usePrix, libellePrix } from '@/lib/paiement';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { lienValide } from '@/lib/media';
import { ajouterPhoto, definirCouverture, retirerPhoto } from '@/lib/photos';
import { useUtilisateur } from '@/lib/auth';
import { quand } from '@/lib/outils';
import { NonConfigure, Statut } from '@/components/Elements';
import Icone from '@/components/Icones';
import GestionEglise from '@/components/GestionEglise';
import VerificationEglise from '@/components/VerificationEglise';
import RegistreEglise from '@/components/RegistreEglise';
import CartesEglise from '@/components/CartesEglise';
import MissionsEglise from '@/components/MissionsEglise';
import ChoralesEglise from '@/components/ChoralesEglise';
import FinancesEglise from '@/components/FinancesEglise';
import ReseauEglise from '@/components/ReseauEglise';
import MiniSiteEglise from '@/components/MiniSiteEglise';
import FormationsEglise from '@/components/FormationsEglise';
import { TYPES_EVENEMENT } from '@/lib/evenements';

const CHAMPS = ['horaires', 'telephone', 'email', 'langues', 'presentation'];
const CHAMPS_ADRESSE = ['denomination', 'commune', 'quartier', 'avenue'];

function Lieu({ lieu }) {
  const [regles, setRegles] = useState(false);
  const [f, setF] = useState(Object.fromEntries([...CHAMPS, ...CHAMPS_ADRESSE].map((c) => [c, lieu[c] || ''])));
  const [etat, setEtat] = useState('');
  const [stats, setStats] = useState(null);
  const [evts, setEvts] = useState([]);
  const [ev, setEv] = useState({ titre: '', type: 'Culte', debut: '', fin: '', description: '', adresse: '', capacite: '', inscription_ouverte: false, repetition: 'aucune', semaines: 8, video_url: '' });
  const [erreurEv, setErreurEv] = useState('');
  const [photos, setPhotos] = useState([]);
  const [couverture, setCouverture] = useState(lieu.photo_url || null);
  const [etatPhoto, setEtatPhoto] = useState('');
  const [an, setAn] = useState({ titre: '', texte: '' });
  const [etatAn, setEtatAn] = useState('');
  const [occupeAn, setOccupeAn] = useState(false);
  const [, setGratuitAn] = useState(false);
  const { utilisateur: moi } = useUtilisateur();
  const { prix, recharger } = usePrix(moi);
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const completude = Math.round((CHAMPS.filter((c) => f[c].trim()).length / CHAMPS.length) * 100);

  const chargerEvts = () =>
    supabase.from('evenements').select('id, titre, type, debut, video_url, serie_id, inscription_ouverte, capacite').eq('lieu_id', lieu.id).order('debut', { ascending: false }).limit(30)
      .then(({ data }) => setEvts(data || []));

  const chargerPhotos = () =>
    supabase.from('photos_lieux').select('id, url, chemin').eq('lieu_id', lieu.id).order('cree_le').then(({ data }) => setPhotos(data || []));

  async function televerser(e) {
    const fichiers = Array.from(e.target.files || []);
    e.target.value = '';
    if (!fichiers.length) return;
    setEtatPhoto('Envoi en cours…');
    try {
      let premiere = photos.length === 0 && !couverture;
      for (const f of fichiers) {
        const { url } = await ajouterPhoto(lieu.id, f, premiere);
        if (premiere) { setCouverture(url); premiere = false; }
      }
      setEtatPhoto('Photo ajoutée ✔');
      chargerPhotos();
    } catch (err) {
      setEtatPhoto(`Échec : ${err.message}`);
    }
  }
  async function choisirCouverture(url) { await definirCouverture(lieu.id, url); setCouverture(url); }
  async function effacerPhoto(p) {
    if (!window.confirm('Supprimer cette photo ?')) return;
    const reste = photos.filter((x) => x.id !== p.id);
    const nouvelle = couverture === p.url ? (reste[0] ? reste[0].url : null) : couverture;
    await retirerPhoto(lieu.id, p, nouvelle);
    setCouverture(nouvelle);
    chargerPhotos();
  }

  useEffect(() => {
    chargerEvts();
    chargerPhotos();
    supabase.rpc('stats_lieu', { p_lieu: lieu.id }).then(({ data }) => setStats(data && data[0] ? data[0] : null), () => {});
  }, [lieu.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const video = ev.video_url.trim();
    if (video && !lienValide(video)) { setErreurEv('Le lien de la vidéo doit commencer par https://'); return; }
    if (ev.fin && new Date(ev.fin) <= new Date(ev.debut)) { setErreurEv('L’heure de fin doit être après le début.'); return; }
    const cap = ev.capacite ? parseInt(ev.capacite, 10) : null;
    if (ev.capacite && (!cap || cap < 1)) { setErreurEv('Le nombre de places doit être un nombre positif.'); return; }
    const nb = ev.repetition === 'hebdo' ? Math.min(26, Math.max(2, parseInt(ev.semaines, 10) || 2)) : 1;
    const serie = nb > 1 ? crypto.randomUUID() : null;
    const base = new Date(ev.debut);
    const duree = ev.fin ? new Date(ev.fin) - base : null;
    const lignes = Array.from({ length: nb }, (_, i) => {
      const d = new Date(base); d.setDate(d.getDate() + 7 * i);
      return {
        lieu_id: lieu.id, titre: ev.titre.trim(), type: ev.type, debut: d.toISOString(),
        fin: duree ? new Date(d.getTime() + duree).toISOString() : null,
        description: ev.description.trim() || null, adresse: ev.adresse.trim() || null,
        capacite: cap, inscription_ouverte: ev.inscription_ouverte, serie_id: serie, video_url: video || null,
      };
    });
    const { error } = await supabase.from('evenements').insert(lignes);
    if (error) { setErreurEv(error.message); return; }
    setEv({ titre: '', type: 'Culte', debut: '', fin: '', description: '', adresse: '', capacite: '', inscription_ouverte: false, repetition: 'aucune', semaines: 8, video_url: '' });
    chargerEvts();
  }

  async function supprimer(id) { await supabase.from('evenements').delete().eq('id', id); chargerEvts(); }
  async function supprimerSerie(serie) {
    if (!window.confirm('Supprimer tous les événements à venir de cette série ?')) return;
    await supabase.from('evenements').delete().eq('serie_id', serie).gte('debut', new Date().toISOString());
    chargerEvts();
  }

  async function publierAnnonce(e) {
    e.preventDefault();
    if (!regles) { setEtatAn('Cochez d’abord l’acceptation des règles de publication.'); return; }
    if (!an.titre.trim()) { setEtatAn('Indiquez un titre.'); return; }
    setEtatAn('Veuillez patienter…'); setOccupeAn(true);
    try {
      const r = await payer('annonce', { lieu: lieu.id, titre: an.titre.trim(), texte: an.texte.trim() }, setEtatAn);
      setAn({ titre: '', texte: '' }); setEtatAn('ok'); setGratuitAn(!!r.gratuit); recharger();
    } catch (err) { setEtatAn(err.message); }
    setOccupeAn(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ligne entre">
        <h2 style={{ fontSize: 22 }}>{lieu.nom}</h2>
        <span className="ligne"><Statut statut={lieu.statut} /><Link className="bouton secondaire petit" href={`/lieu?id=${lieu.id}`}>Voir la fiche</Link></span>
      </div>
      <DirectEglise lieu={lieu} />

      <div className="stat-completude discret">Profil complété à {completude} %</div>
      <GestionEglise lieu={lieu} />
      <RegistreEglise lieu={lieu} />
      <FinancesEglise lieu={lieu} />
      <ReseauEglise lieu={lieu} />
      <MiniSiteEglise lieu={lieu} />
      <CartesEglise lieu={lieu} />
      <MissionsEglise lieu={lieu} />
      <ChoralesEglise lieu={lieu} />
      <FormationsEglise lieu={lieu} />
      <VerificationEglise lieu={lieu} />

      <details className="pliant">
        <summary>Photos de l’église</summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="discret" style={{ margin: 0 }}>Ajoutez des photos de votre église. La première devient la photo de couverture ; vous pouvez en choisir une autre.</p>
          <label className="bouton secondaire petit" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
            Ajouter des photos
            <input type="file" accept="image/*" multiple onChange={televerser} style={{ display: 'none' }} />
          </label>
          {etatPhoto ? <span role="status" className="discret">{etatPhoto}</span> : null}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
            {photos.map((p) => (
              <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src={p.url} alt="" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 12, outline: couverture === p.url ? '3px solid var(--jaune)' : 'none' }} />
                <div className="ligne" style={{ gap: 6 }}>
                  {couverture === p.url ? <span className="tag">Couverture</span> : <button type="button" className="bouton secondaire petit" onClick={() => choisirCouverture(p.url)}>Couverture</button>}
                  <button type="button" className="bouton secondaire petit" onClick={() => effacerPhoto(p)}>Supprimer</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="pin" /> Gérer mon établissement</summary>
        <form onSubmit={enregistrer} className="grille-form">
          <div className="champ"><label htmlFor={`h-${lieu.id}`}>Horaires</label><input id={`h-${lieu.id}`} value={f.horaires} onChange={maj('horaires')} placeholder="Ex. dim. 8 h et 10 h" /></div>
          <div className="champ"><label htmlFor={`t-${lieu.id}`}>Téléphone</label><input id={`t-${lieu.id}`} type="tel" value={f.telephone} onChange={maj('telephone')} /></div>
          <div className="champ"><label htmlFor={`e-${lieu.id}`}>E-mail</label><input id={`e-${lieu.id}`} type="email" value={f.email} onChange={maj('email')} /></div>
          <div className="champ"><label htmlFor={`l-${lieu.id}`}>Langues</label><input id={`l-${lieu.id}`} value={f.langues} onChange={maj('langues')} placeholder="Français, lingala" /></div>
          <div className="champ"><label htmlFor={`dn-${lieu.id}`}>Dénomination</label><input id={`dn-${lieu.id}`} value={f.denomination} onChange={maj('denomination')} placeholder="Ex. Église catholique, CEPAC…" /></div>
          <div className="champ"><label htmlFor={`cm-${lieu.id}`}>Commune</label><input id={`cm-${lieu.id}`} value={f.commune} onChange={maj('commune')} /></div>
          <div className="champ"><label htmlFor={`qt-${lieu.id}`}>Quartier</label><input id={`qt-${lieu.id}`} value={f.quartier} onChange={maj('quartier')} /></div>
          <div className="champ"><label htmlFor={`av-${lieu.id}`}>Avenue et numéro</label><input id={`av-${lieu.id}`} value={f.avenue} onChange={maj('avenue')} /></div>
          <div className="champ plein"><label htmlFor={`p-${lieu.id}`}>Présentation</label><textarea id={`p-${lieu.id}`} value={f.presentation} onChange={maj('presentation')} /></div>
          <div className="ligne plein">
            <button className="bouton petit" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Enregistrement…' : 'Enregistrer'}</button>
            {etat === 'ok' ? <span className="tag tag-ok">Enregistré</span> : etat && etat !== 'envoi' ? <span className="erreur">{etat}</span> : null}
          </div>
        </form>
      </details>

      <details className="pliant">
        <summary><Icone nom="calendrier" /> Publier un événement</summary>
        <div>
          {evts.length ? (
            <div className="liste" style={{ marginBottom: 14 }}>
              {evts.map((x) => (
                <div key={x.id} className="element">
                  <span className="element-info"><strong>{x.titre}</strong><span className="discret">{quand(x.debut)} · {x.type}{x.video_url ? ' · 🎥 vidéo' : ''}{x.inscription_ouverte ? ' · inscriptions' : ''}{x.serie_id ? ' · série' : ''}</span></span>
                  <span className="ligne" style={{ gap: 6 }}>
                    <Link className="bouton secondaire petit" href={`/evenement?id=${x.id}`}>Ouvrir</Link>
                    <button type="button" className="bouton secondaire petit" onClick={() => supprimer(x.id)} aria-label={`Supprimer ${x.titre}`}>Supprimer</button>
                    {x.serie_id ? <button type="button" className="bouton secondaire petit" onClick={() => supprimerSerie(x.serie_id)}>Toute la série</button> : null}
                  </span>
                </div>
              ))}
            </div>
          ) : <p className="discret" style={{ marginTop: 0 }}>Aucun événement publié.</p>}
          <form onSubmit={ajouter} className="grille-form">
            <div className="champ plein"><label htmlFor={`et-${lieu.id}`}>Titre</label><input id={`et-${lieu.id}`} value={ev.titre} onChange={(e) => setEv({ ...ev, titre: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`ty-${lieu.id}`}>Type</label><select id={`ty-${lieu.id}`} value={ev.type} onChange={(e) => setEv({ ...ev, type: e.target.value })}>{TYPES_EVENEMENT.map((t) => <option key={t}>{t}</option>)}</select></div>
            <div className="champ"><label htmlFor={`d-${lieu.id}`}>Date et heure</label><input id={`d-${lieu.id}`} type="datetime-local" value={ev.debut} onChange={(e) => setEv({ ...ev, debut: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`f-${lieu.id}`}>Fin (facultatif)</label><input id={`f-${lieu.id}`} type="datetime-local" value={ev.fin} onChange={(e) => setEv({ ...ev, fin: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`rp-${lieu.id}`}>Répétition</label><select id={`rp-${lieu.id}`} value={ev.repetition} onChange={(e) => setEv({ ...ev, repetition: e.target.value })}><option value="aucune">Une seule fois</option><option value="hebdo">Chaque semaine</option></select></div>
            {ev.repetition === 'hebdo' ? <div className="champ"><label htmlFor={`sm-${lieu.id}`}>Nombre de semaines (2 à 26)</label><input id={`sm-${lieu.id}`} type="number" inputMode="numeric" min="2" max="26" value={ev.semaines} onChange={(e) => setEv({ ...ev, semaines: e.target.value })} /></div> : null}
            <div className="champ plein"><label htmlFor={`ds-${lieu.id}`}>Description (facultatif)</label><textarea id={`ds-${lieu.id}`} value={ev.description} onChange={(e) => setEv({ ...ev, description: e.target.value })} /></div>
            <div className="champ plein"><label htmlFor={`ad-${lieu.id}`}>Adresse précise si différente de l’église (facultatif)</label><input id={`ad-${lieu.id}`} value={ev.adresse} onChange={(e) => setEv({ ...ev, adresse: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`cp-${lieu.id}`}>Nombre de places (vide = illimité)</label><input id={`cp-${lieu.id}`} type="number" inputMode="numeric" min="1" value={ev.capacite} onChange={(e) => setEv({ ...ev, capacite: e.target.value })} /></div>
            <div className="champ"><label htmlFor={`io-${lieu.id}`}>Inscriptions</label><select id={`io-${lieu.id}`} value={ev.inscription_ouverte ? 'oui' : 'non'} onChange={(e) => setEv({ ...ev, inscription_ouverte: e.target.value === 'oui' })}><option value="non">Fermées</option><option value="oui">Ouvertes</option></select></div>
            <div className="champ plein"><label htmlFor={`v-${lieu.id}`}>Lien d’une vidéo (YouTube, facultatif)</label><input id={`v-${lieu.id}`} type="url" inputMode="url" value={ev.video_url} onChange={(e) => setEv({ ...ev, video_url: e.target.value })} placeholder="https://youtu.be/…" /></div>
            <div className="ligne plein"><button className="bouton petit" type="submit">Publier l’événement</button>{erreurEv ? <span className="erreur">{erreurEv}</span> : null}</div>
          </form>
        </div>
      </details>

      <details className="pliant">
        <summary><Icone nom="annonce" /> Ajouter une annonce</summary>
        <form onSubmit={publierAnnonce} className="grille-form">
          <div className="champ plein"><label htmlFor={`at-${lieu.id}`}>Titre</label><input id={`at-${lieu.id}`} value={an.titre} onChange={(e) => setAn({ ...an, titre: e.target.value })} placeholder="Ex. Changement d’horaire dimanche" /></div>
          <div className="champ plein"><label htmlFor={`ax-${lieu.id}`}>Message (facultatif)</label><textarea id={`ax-${lieu.id}`} value={an.texte} onChange={(e) => setAn({ ...an, texte: e.target.value })} /></div>
          <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne plein"><button className="bouton petit" type="submit" disabled={occupeAn}>{`Publier l’annonce${libellePrix(prix, 'annonce') ? ` — ${libellePrix(prix, 'annonce')}` : ''}`}</button>{prix && prix.annonce && prix.annonce.montant > 0 ? <Link className="discret" style={{ fontSize: 13 }} href="/abonnement">Gratuit avec l’abonnement</Link> : null}{etatAn === 'ok' ? <span className="tag tag-ok">Publiée</span> : etatAn ? <span className="erreur">{etatAn}</span> : null}</div>
        </form>
      </details>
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
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div><h1 style={{ fontSize: 26 }}>Espace professionnel</h1><span className="discret">Votre tableau de bord</span></div>
      <Link className="bouton secondaire" style={{ alignSelf: 'flex-start' }} href="/ajouter-lieu">+ Ajouter un lieu sur la carte</Link>
      {lieux.length ? lieux.map((l) => <div key={l.id} className="panneau"><Lieu lieu={l} /></div>) : (
        <div className="vide">
          Aucun lieu ne vous est encore attribué.<br />
          <Link href="/proposer">Proposez votre lieu</Link> : après vérification, un administrateur vous en donnera la gestion.
        </div>
      )}
    </div>
  );
}
