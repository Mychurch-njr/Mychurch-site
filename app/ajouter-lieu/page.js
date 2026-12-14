'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { KINSHASA } from '@/lib/outils';

const ChoixPosition = dynamic(() => import('@/components/ChoixPosition'), { ssr: false, loading: () => <div className="carte" style={{ height: 320 }} /> });

const VIDE = { nom: '', confession: '', ville: 'Kinshasa', commune: '', quartier: '', avenue: '', telephone: '', horaires: '', presentation: '' };

export default function AjouterLieu() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [autorise, setAutorise] = useState(null);
  const [admin, setAdmin] = useState(false);
  const [f, setF] = useState(VIDE);
  const [pos, setPos] = useState(null);
  const [etat, setEtat] = useState('saisie'); // saisie | envoi | fait
  const [erreur, setErreur] = useState('');
  const [infoGps, setInfoGps] = useState('');
  const [creeId, setCreeId] = useState(null);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/ajouter-lieu'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('peut_ajouter_lieu').then(({ data, error }) => setAutorise(error ? false : !!data));
    supabase.rpc('est_admin').then(({ data }) => setAdmin(!!data));
  }, [utilisateur]);

  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function maPosition() {
    if (!navigator.geolocation) { setInfoGps('La localisation n’est pas disponible sur cet appareil.'); return; }
    setInfoGps('Localisation en cours…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setInfoGps('Position lue. Ajustez le repère si besoin.'); },
      () => setInfoGps('Localisation refusée. Touchez la carte pour placer le lieu.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function envoyer(e) {
    e.preventDefault();
    setErreur('');
    if (!f.nom.trim() || !f.ville.trim() || !f.commune.trim()) { setErreur('Renseignez le nom, la ville et la commune.'); return; }
    if (!pos) { setErreur('Touchez la carte pour placer le lieu, ou utilisez « Ma position ».'); return; }
    const horsRdc = pos.lat < -14 || pos.lat > 6 || pos.lng < 11 || pos.lng > 32;
    if (horsRdc && !window.confirm('Cette position est hors de la RDC. L’enregistrer quand même ?')) return;
    setEtat('envoi');
    const { data, error } = await supabase.rpc('ajouter_lieu', {
      p_nom: f.nom, p_confession: f.confession, p_ville: f.ville, p_commune: f.commune, p_quartier: f.quartier, p_avenue: f.avenue,
      p_telephone: f.telephone, p_horaires: f.horaires, p_presentation: f.presentation, p_lat: pos.lat, p_lng: pos.lng,
    });
    if (error) { setErreur(error.message); setEtat('saisie'); return; }
    setCreeId(data);
    setEtat('fait');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || autorise === null) return <div className="conteneur section discret">Chargement…</div>;
  if (!autorise) {
    return (
      <div className="conteneur section" style={{ maxWidth: 760 }}>
        <div className="vide">
          Seuls les responsables d’église et les administrateurs peuvent ajouter un lieu directement.<br />
          <Link href="/proposer">Proposer un lieu</Link> · <Link href="/compte">Demander l’accès responsable</Link>
        </div>
      </div>
    );
  }

  if (etat === 'fait') {
    return (
      <div className="conteneur section" style={{ maxWidth: 760 }}>
        <div className="panneau">
          <span className={admin ? 'tag' : 'tag tag-attente'} style={{ alignSelf: 'flex-start' }}>{admin ? 'Lieu vérifié' : 'Visible, en attente de vérification'}</span>
          <h1 style={{ fontSize: 26 }}>« {f.nom} » est sur la carte</h1>
          <p className="discret" style={{ margin: 0 }}>
            {admin ? 'Le lieu est publié et marqué comme vérifié.' : 'Le lieu est visible tout de suite. Vous en avez la gestion : ajoutez photos, horaires et équipe, puis demandez la vérification pour obtenir le badge.'}
          </p>
          <div className="ligne">
            <Link className="bouton petit" href={`/lieu?id=${creeId}`}>Voir la fiche</Link>
            <Link className="bouton secondaire petit" href="/carte">Voir la carte</Link>
            {!admin ? <Link className="bouton secondaire petit" href="/espace-responsable">Gérer mon lieu</Link> : null}
            <button className="bouton secondaire petit" type="button" onClick={() => { setF(VIDE); setPos(null); setCreeId(null); setEtat('saisie'); }}>Ajouter un autre lieu</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 860 }}>
      <h1 style={{ fontSize: 30 }}>Ajouter un lieu de culte</h1>
      <p className="discret">Remplissez le formulaire et placez le lieu sur la carte : il apparaît tout de suite. {admin ? 'Comme administrateur, il est marqué vérifié.' : 'La vérification officielle (badge) se demande ensuite depuis votre espace.'}</p>
      <form className="panneau" onSubmit={envoyer} noValidate>
        <div className="grille-form">
          <div className="champ plein"><label htmlFor="nom">Nom du lieu de culte *</label><input id="nom" value={f.nom} onChange={maj('nom')} required /></div>
          <div className="champ"><label htmlFor="confession">Confession ou dénomination</label><input id="confession" value={f.confession} onChange={maj('confession')} placeholder="Ex. Catholique, Pentecôtiste…" /></div>
          <div className="champ"><label htmlFor="ville">Ville *</label><input id="ville" value={f.ville} onChange={maj('ville')} required /></div>
          <div className="champ"><label htmlFor="commune">Commune *</label><input id="commune" value={f.commune} onChange={maj('commune')} required /></div>
          <div className="champ"><label htmlFor="quartier">Quartier</label><input id="quartier" value={f.quartier} onChange={maj('quartier')} /></div>
          <div className="champ"><label htmlFor="avenue">Avenue ou rue, numéro</label><input id="avenue" value={f.avenue} onChange={maj('avenue')} /></div>
          <div className="champ"><label htmlFor="telephone">Téléphone du lieu</label><input id="telephone" type="tel" value={f.telephone} onChange={maj('telephone')} placeholder="+243…" /></div>
          <div className="champ"><label htmlFor="horaires">Horaires</label><input id="horaires" value={f.horaires} onChange={maj('horaires')} placeholder="Ex. dim. 9 h" /></div>
          <div className="champ plein"><label htmlFor="presentation">Présentation</label><textarea id="presentation" value={f.presentation} onChange={maj('presentation')} /></div>
        </div>

        <div className="champ plein">
          <label>Position sur la carte *</label>
          <div className="ligne" style={{ marginBottom: 8 }}>
            <button type="button" className="bouton secondaire petit" onClick={maPosition}>Ma position (si vous êtes sur place)</button>
            <span className="discret">{pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : 'Touchez la carte à l’emplacement du lieu'}</span>
          </div>
          <ChoixPosition position={pos} onChange={setPos} centre={KINSHASA} />
          {infoGps ? <p className="discret" style={{ margin: '6px 0 0' }}>{infoGps}</p> : null}
        </div>

        {erreur ? <p className="erreur" role="alert" style={{ margin: 0 }}>{erreur}</p> : null}
        <div className="ligne">
          <button className="bouton" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Envoi…' : 'Ajouter sur la carte'}</button>
          <span className="discret">* champs obligatoires</span>
        </div>
      </form>
    </div>
  );
}
