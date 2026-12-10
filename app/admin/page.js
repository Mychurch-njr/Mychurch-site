'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { lienValide } from '@/lib/media';
import { quand } from '@/lib/outils';

const VIDE = { type: 'musique', titre: '', artiste: '', url: '', pochette: '' };

export default function Admin() {
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [admin, setAdmin] = useState(null);
  const [f, setF] = useState(VIDE);
  const [message, setMessage] = useState('');
  const [medias, setMedias] = useState([]);
  const [videos, setVideos] = useState([]);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/admin'); }, [charge, utilisateur, router]);

  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('est_admin').then(({ data, error }) => setAdmin(error ? false : !!data));
  }, [utilisateur]);

  const recharger = useCallback(() => {
    supabase.from('medias').select('id, type, titre, artiste, url, cree_le').order('cree_le', { ascending: false }).limit(100).then(({ data }) => setMedias(data || []));
    supabase.from('evenements').select('id, titre, video_url, debut, lieux(nom)').not('video_url', 'is', null).order('debut', { ascending: false }).limit(50).then(({ data }) => setVideos(data || []));
  }, []);
  useEffect(() => { if (admin) recharger(); }, [admin, recharger]);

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

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Ajouter de la musique ou un clip</h2>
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

      <section>
        <h2 style={{ marginBottom: 8 }}>Contenus publiés ({medias.length})</h2>
        <div className="liste">
          {medias.map((m) => (
            <div key={m.id} className="element">
              <span className="element-info"><strong>{m.titre}</strong><span className="discret">{m.type === 'clip' ? 'Clip' : 'Musique'}{m.artiste ? ` · ${m.artiste}` : ''}</span></span>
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
              <span className="element-info"><strong>{v.titre}</strong><span className="discret">{v.lieux ? v.lieux.nom : ''} · {quand(v.debut)}</span><a className="discret" href={v.video_url} target="_blank" rel="noopener noreferrer">Voir la vidéo</a></span>
              <button type="button" className="bouton secondaire petit" onClick={() => retirerVideo(v.id)}>Retirer</button>
            </div>
          ))}
          {videos.length === 0 ? <p className="discret">Aucune vidéo d’église pour le moment.</p> : null}
        </div>
      </section>
    </div>
  );
}
