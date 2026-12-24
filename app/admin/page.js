'use client';

import CodesPromo from '@/components/CodesPromo';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { lienValide } from '@/lib/media';
import { quand } from '@/lib/outils';
import FormationsEglise from '@/components/FormationsEglise';
import AjoutMusique from '@/components/AjoutMusique';
import ModerationMedias from '@/components/ModerationMedias';
import ModerationOpportunites from '@/components/ModerationOpportunites';
import ModerationPubs from '@/components/ModerationPubs';
import ModerationJeunesse from '@/components/ModerationJeunesse';
import ModerationBoutiques from '@/components/ModerationBoutiques';
import ModerationResponsables from '@/components/ModerationResponsables';
import { lienSur } from '@/lib/securite';

const VIDE = { type: 'musique', titre: '', artiste: '', url: '', pochette: '' };

export default function Admin() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [admin, setAdmin] = useState(null);
  const [f, setF] = useState(VIDE);
  const [message, setMessage] = useState('');
  const [medias, setMedias] = useState([]);
  const [videos, setVideos] = useState([]);
  const [lieux, setLieux] = useState([]);
  const [signalements, setSignalements] = useState([]);
  const [demandes, setDemandes] = useState([]);
  const [notes, setNotes] = useState({});
  const [saisies, setSaisies] = useState({});
  const [msgGps, setMsgGps] = useState({});

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/admin'); }, [charge, utilisateur, router]);

  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('est_admin').then(({ data, error }) => setAdmin(error ? false : !!data));
  }, [utilisateur]);

  const recharger = useCallback(() => {
    supabase.from('medias').select('id, type, titre, artiste, url, cree_le, taille, duree').order('cree_le', { ascending: false }).limit(100).then(({ data }) => setMedias(data || []));
    supabase.from('evenements').select('id, titre, video_url, debut, lieux(nom)').not('video_url', 'is', null).order('debut', { ascending: false }).limit(50).then(({ data }) => setVideos(data || []));
    supabase.from('demandes_verification').select('*, lieux(nom, commune, ville, statut)').in('statut', ['en_attente', 'a_completer']).order('cree_le').then(({ data }) => setDemandes(data || []), () => {});
    supabase.rpc('signalements_ouverts').then(({ data }) => setSignalements(data || []));
    supabase.rpc('lieux_a_localiser').then(({ data }) => setLieux(data || []));
  }, []);
  useEffect(() => { if (admin) recharger(); }, [admin, recharger]);

  function lireCoordonnees(texte) {
    const nombres = (texte || '').replace(/,(?=\d)(?!.*[,;]\s*-?\d+[.,]\d)/g, '.').match(/-?\d+(?:[.,]\d+)?/g);
    if (!nombres || nombres.length < 2) return null;
    const lat = parseFloat(nombres[0].replace(',', '.'));
    const lng = parseFloat(nombres[1].replace(',', '.'));
    if (Number.isNaN(lat) || Number.isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }
  async function traiter(sg, retirer) {
    const { error } = await supabase.rpc('traiter_signalements', { p_type: sg.cible_type, p_cible: sg.cible_id, p_retirer: retirer });
    if (error) { window.alert(error.message); return; }
    recharger();
  }
  async function voirDoc(d) {
    const { data, error } = await supabase.storage.from('verification-eglises').createSignedUrl(d.chemin, 600);
    if (error) { window.alert(error.message); return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  }
  async function decider(dm, decision) {
    if (decision === 'refuser' && !(notes[dm.id] || '').trim()) { window.alert('Indiquez la raison dans le message.'); return; }
    const { error } = await supabase.rpc('decider_verification', { p_id: dm.id, p_decision: decision, p_note: (notes[dm.id] || '').trim() || null });
    if (error) { window.alert(error.message); return; }
    recharger();
  }
  const noterGps = (id, m) => setMsgGps((o) => ({ ...o, [id]: m }));

  async function enregistrerPosition(l) {
    const c = lireCoordonnees(saisies[l.id]);
    if (!c) { noterGps(l.id, 'Collez deux nombres, par exemple : -4.3238, 15.2944'); return; }
    const horsRdc = c.lat < -14 || c.lat > 6 || c.lng < 11 || c.lng > 32;
    if (horsRdc && !window.confirm('Cette position est hors de la RDC. L’enregistrer quand même ?')) return;
    const { error } = await supabase.rpc('definir_position', { p_lieu: l.id, p_lat: c.lat, p_lng: c.lng });
    if (error) { noterGps(l.id, `Échec : ${error.message}`); return; }
    noterGps(l.id, 'Position enregistrée ✔');
    setLieux((a) => a.map((x) => (x.id === l.id ? { ...x, lat: c.lat, lng: c.lng } : x)));
  }
  function maPosition(l) {
    if (!navigator.geolocation) { noterGps(l.id, 'La localisation n’est pas disponible sur cet appareil.'); return; }
    noterGps(l.id, 'Localisation en cours…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setSaisies((o) => ({ ...o, [l.id]: `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}` })); noterGps(l.id, 'Position lue. Touchez « Enregistrer ».'); },
      () => noterGps(l.id, 'Localisation refusée. Autorisez-la dans les réglages de Safari.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  const lienCarte = (l) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.nom, l.avenue, l.commune, l.ville, 'RDC'].filter(Boolean).join(', '))}`;

  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function ajouter(e) {
    e.preventDefault();
    setMessage('');
    if (!f.titre.trim() || !lienValide(f.url.trim())) { setMessage('Indiquez un titre et un lien valide (https://…).'); return; }
    const { error } = await supabase.from('medias').insert({
      type: f.type, titre: f.titre.trim(), artiste: f.artiste.trim() || null, url: f.url.trim(),
      pochette: lienValide(f.pochette.trim()) ? f.pochette.trim() : null, cree_par: utilisateur.id,
    });
    if (error) { setMessage(`Échec : ${error.message}`); return; }
    setMessage('Ajouté ✔');
    setF({ ...VIDE, type: f.type });
    recharger();
  }

  async function supprimer(id) {
    if (!window.confirm('Supprimer ce contenu ?')) return;
    await supabase.from('medias').delete().eq('id', id);
    recharger();
  }
  async function retirerVideo(id) {
    if (!window.confirm('Retirer cette vidéo de l’événement ?')) return;
    await supabase.from('evenements').update({ video_url: null }).eq('id', id);
    recharger();
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || admin === null) return <div className="conteneur section discret">Chargement…</div>;
  if (!admin) {
    return (
      <div className="conteneur section" style={{ maxWidth: 620 }}>
        <div className="encadre"><strong>Accès réservé.</strong> Ce compte n’est pas administrateur. <Link href="/compte">Retour au profil</Link></div>
      </div>
    );
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <h1 style={{ fontSize: 26 }}>Administration</h1>
      <Link className="bouton" style={{ alignSelf: 'flex-start' }} href="/ajouter-lieu">+ Ajouter un lieu de culte sur la carte</Link>

      <AjoutMusique utilisateurId={utilisateur.id} onAjoute={recharger} />

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Ajouter un lien (musique ou clip)</h2>
        <p className="discret" style={{ margin: 0 }}>
          Collez un lien YouTube ou un lien direct vers un fichier (.mp3, .mp4). N’ajoutez que des contenus dont vous avez les droits
          ou des liens officiels des artistes.
        </p>
        <form onSubmit={ajouter} className="grille-form">
          <div className="champ"><label htmlFor="type">Type</label>
            <select id="type" value={f.type} onChange={maj('type')}><option value="musique">Musique</option><option value="clip">Clip vidéo</option></select></div>
          <div className="champ"><label htmlFor="titre">Titre *</label><input id="titre" value={f.titre} onChange={maj('titre')} required /></div>
          <div className="champ"><label htmlFor="artiste">Artiste</label><input id="artiste" value={f.artiste} onChange={maj('artiste')} /></div>
          <div className="champ plein"><label htmlFor="url">Lien (YouTube ou fichier) *</label><input id="url" type="url" inputMode="url" value={f.url} onChange={maj('url')} placeholder="https://youtu.be/…" required /></div>
          <div className="champ plein"><label htmlFor="pochette">Image de couverture (lien, facultatif)</label><input id="pochette" type="url" inputMode="url" value={f.pochette} onChange={maj('pochette')} /></div>
          <div className="ligne plein"><button className="bouton" type="submit">Publier</button>{message ? <span role="status">{message}</span> : null}</div>
        </form>
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Centre de modération</h2>
        <p className="discret" style={{ margin: 0 }}>Publications, commentaires, stories, profils et messages signalés, avec sanctions (avertissement, suspension, bannissement) et journal.</p>
        <div className="ligne"><Link className="bouton" href="/admin/moderation">Ouvrir le centre de modération</Link></div>
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Signalements de la communauté ({signalements.length})</h2>
        <p className="discret" style={{ margin: 0 }}>Un contenu signalé par 3 personnes est masqué automatiquement en attendant votre décision.</p>
        <div className="liste">
          {signalements.map((sg) => (
            <div key={sg.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <span className="element-info"><strong>{sg.cible_type === 'commentaire' ? 'Commentaire' : 'Publication'} signalé {sg.nb} fois</strong>
                <span style={{ overflowWrap: 'anywhere' }}>{sg.extrait || '(contenu supprimé)'}</span>
                {sg.motif ? <span className="discret">Motif : {sg.motif}</span> : null}</span>
              <div className="ligne">
                <button type="button" className="bouton petit" onClick={() => traiter(sg, true)}>Retirer le contenu</button>
                <button type="button" className="bouton secondaire petit" onClick={() => traiter(sg, false)}>Garder (ignorer)</button>
                {sg.cible_type === 'publication' ? <a className="bouton secondaire petit" href={`/publication?id=${sg.cible_id}`} target="_blank" rel="noopener noreferrer">Voir</a> : null}
              </div>
            </div>
          ))}
          {signalements.length === 0 ? <p className="discret">Aucun signalement en attente.</p> : null}
        </div>
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Demandes de vérification d’églises ({demandes.length})</h2>
        <p className="discret" style={{ margin: 0 }}>Vérifiez les documents (ils s’ouvrent 10 minutes), puis approuvez, demandez un complément ou refusez. Le badge atteste seulement que MYCHURCH Kongo a effectué ses contrôles.</p>
        <div className="liste">
          {demandes.map((dm) => (
            <div key={dm.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <span className="element-info"><strong>{dm.lieux ? dm.lieux.nom : 'Église'}</strong>
                <span className="discret">{dm.lieux ? [dm.lieux.commune, dm.lieux.ville].filter(Boolean).join(', ') : ''} · {dm.statut === 'a_completer' ? 'en attente du complément' : 'à examiner'} · {quand(dm.cree_le)}</span>
                <span>Représentant : {dm.representant} ({dm.fonction}) · <a href={`tel:${dm.telephone.replace(/\s/g, '')}`}>{dm.telephone}</a>{dm.email ? ` · ${dm.email}` : ''}</span>
                {dm.autorite ? <span>Autorité religieuse : {dm.autorite}</span> : null}
                {dm.details ? <span>{dm.details}</span> : null}
              </span>
              <div className="ligne" style={{ flexWrap: 'wrap' }}>
                {(dm.documents || []).map((d) => <button key={d.chemin} type="button" className="bouton secondaire petit" onClick={() => voirDoc(d)}>📎 {d.nom}</button>)}
              </div>
              <input aria-label="Message au responsable" placeholder="Message au responsable (obligatoire pour refuser)" value={notes[dm.id] || ''} onChange={(e) => setNotes((o) => ({ ...o, [dm.id]: e.target.value }))} />
              <div className="ligne" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="bouton petit" onClick={() => decider(dm, 'approuver')}>Approuver</button>
                <button type="button" className="bouton secondaire petit" onClick={() => decider(dm, 'completer')}>Demander un complément</button>
                <button type="button" className="bouton secondaire petit" onClick={() => decider(dm, 'refuser')}>Refuser</button>
              </div>
            </div>
          ))}
          {demandes.length === 0 ? <p className="discret">Aucune demande en attente.</p> : null}
        </div>
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Annonces d’emploi et opportunités</h2>
        <ModerationOpportunites />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Codes promo</h2>
        <CodesPromo />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Publicités</h2>
        <ModerationPubs />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Espace jeunesse et enfants</h2>
        <ModerationJeunesse />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Boutiques du marché</h2>
        <ModerationBoutiques />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Demandes d’accès responsable d’église</h2>
        <ModerationResponsables />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Actualités et médias</h2>
        <ModerationMedias />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Académie MYCHURCH Kongo</h2>
        <FormationsEglise lieu={null} />
      </section>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Positions GPS des églises ({lieux.filter((l) => l.lat == null).length} sans position)</h2>
        <p className="discret" style={{ margin: 0 }}>
          Une église n’apparaît sur la carte qu’avec une position. Touchez « Chercher sur la carte », appuyez longuement sur l’emplacement exact,
          copiez les coordonnées affichées (ex. -4.3238, 15.2944) et collez-les ici. Sur place, « Ma position » les remplit pour vous.
        </p>
        <div className="liste">
          {lieux.map((l) => (
            <div key={l.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <span className="element-info"><strong>{l.nom}</strong><span className="discret">{[l.avenue, l.commune, l.ville].filter(Boolean).join(', ')}</span>
                <span className="discret">{l.lat != null ? `Position : ${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}` : 'Pas encore sur la carte'}</span></span>
              <input aria-label={`Coordonnées de ${l.nom}`} inputMode="text" placeholder="-4.3238, 15.2944" value={saisies[l.id] || ''} onChange={(e) => setSaisies((o) => ({ ...o, [l.id]: e.target.value }))} />
              <div className="ligne">
                <a className="bouton secondaire petit" href={lienCarte(l)} target="_blank" rel="noopener noreferrer">Chercher sur la carte</a>
                <button type="button" className="bouton secondaire petit" onClick={() => maPosition(l)}>Ma position</button>
                <button type="button" className="bouton petit" onClick={() => enregistrerPosition(l)}>Enregistrer</button>
              </div>
              {msgGps[l.id] ? <span role="status" className="discret">{msgGps[l.id]}</span> : null}
            </div>
          ))}
          {lieux.length === 0 ? <p className="discret">Aucun lieu à afficher (ou la fonction SQL 010 n’est pas encore exécutée).</p> : null}
        </div>
      </section>

      <section>
        <h2 style={{ marginBottom: 8 }}>Contenus publiés ({medias.length})</h2>
        <div className="liste">
          {medias.map((m) => (
            <div key={m.id} className="element">
              <span className="element-info"><strong>{m.titre}</strong><span className="discret">{m.type === 'clip' ? 'Clip' : 'Musique'}{m.artiste ? ` · ${m.artiste}` : ''}{m.taille ? ` · ${(m.taille / 1048576).toFixed(1)} Mo` : ''}</span></span>
              <button type="button" className="bouton secondaire petit" onClick={() => supprimer(m.id)}>Supprimer</button>
            </div>
          ))}
          {medias.length === 0 ? <p className="discret">Rien de publié pour le moment.</p> : null}
        </div>
      </section>

      <section>
        <h2 style={{ marginBottom: 8 }}>Vidéos publiées par les églises ({videos.length})</h2>
        <div className="liste">
          {videos.map((v) => (
            <div key={v.id} className="element">
              <span className="element-info"><strong>{v.titre}</strong><span className="discret">{v.lieux ? v.lieux.nom : ''} · {quand(v.debut)}</span><a className="discret" href={lienSur(v.video_url)} target="_blank" rel="noopener noreferrer">Voir la vidéo</a></span>
              <button type="button" className="bouton secondaire petit" onClick={() => retirerVideo(v.id)}>Retirer</button>
            </div>
          ))}
          {videos.length === 0 ? <p className="discret">Aucune vidéo d’église pour le moment.</p> : null}
        </div>
      </section>
    </div>
  );
}
