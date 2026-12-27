'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { compresser } from '@/lib/photos';
import { useLangue } from '@/lib/i18n';
import PhotoAgrandie from '@/components/PhotoAgrandie';

const MAX_PAR_ENVOI = 20;

// Onglet « Photos et albums » d'une page média
export default function AlbumsMedia({ mediaId, proprio, utilisateurId, photosArticles = [] }) {
  const { t } = useLangue();
  const [albums, setAlbums] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [ouvert, setOuvert] = useState(null);
  const [nouveau, setNouveau] = useState(false);
  const [titre, setTitre] = useState('');
  const [fichiers, setFichiers] = useState([]);
  const [etat, setEtat] = useState('');
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const [a, p] = await Promise.all([
      supabase.from('media_albums').select('id, titre, cree_le').eq('media_id', mediaId).order('cree_le', { ascending: false }).limit(100),
      supabase.from('media_photos').select('id, album_id, url, chemin, legende, cree_le').eq('media_id', mediaId).order('cree_le').limit(1000),
    ]);
    setAlbums(a.error ? [] : a.data || []);
    setPhotos(p.error ? [] : p.data || []);
  }, [mediaId]);
  useEffect(() => { if (supabase && mediaId) charger(); }, [mediaId, charger]);

  async function envoyerPhotos(albumId, liste) {
    const ids = [];
    for (let i = 0; i < liste.length; i += 1) {
      setEtat(`${t('Envoi')} ${i + 1}/${liste.length}…`);
      const blob = await compresser(liste[i], 1280, 0.78);
      const chemin = `${utilisateurId}/media-album-${Date.now()}-${i}.jpg`;
      const up = await supabase.storage.from('photos-publications').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw new Error(up.error.message);
      const url = supabase.storage.from('photos-publications').getPublicUrl(chemin).data.publicUrl;
      const ins = await supabase.from('media_photos').insert({ album_id: albumId, media_id: mediaId, url, chemin });
      if (ins.error) { await supabase.storage.from('photos-publications').remove([chemin]); throw new Error(ins.error.message); }
      ids.push(chemin);
    }
  }
  async function creerAlbum(e) {
    e.preventDefault(); setMsg('');
    if (titre.trim().length < 2) { setMsg(t('Donnez un titre à l’album.')); return; }
    if (!fichiers.length) { setMsg(t('Choisissez au moins une photo.')); return; }
    try {
      const r = await supabase.from('media_albums').insert({ media_id: mediaId, titre: titre.trim() }).select('id').single();
      if (r.error) throw new Error(r.error.message);
      await envoyerPhotos(r.data.id, fichiers);
      setNouveau(false); setTitre(''); setFichiers([]); setEtat(''); await charger();
    } catch (err) { setMsg(err.message); setEtat(''); await charger(); }
  }
  async function ajouter(albumId, liste) {
    setMsg('');
    try { await envoyerPhotos(albumId, liste.slice(0, MAX_PAR_ENVOI)); setEtat(''); await charger(); } catch (err) { setMsg(err.message); setEtat(''); await charger(); }
  }
  async function retirerPhoto(p) {
    if (!window.confirm(t('Supprimer cette photo ?'))) return;
    const r = await supabase.from('media_photos').delete().eq('id', p.id);
    if (r.error) { setMsg(r.error.message); return; }
    if (p.chemin) await supabase.storage.from('photos-publications').remove([p.chemin]);
    setPhotos((l) => l.filter((x) => x.id !== p.id));
  }
  async function retirerAlbum(a) {
    if (!window.confirm(t('Supprimer cet album et toutes ses photos ?'))) return;
    const chemins = photos.filter((p) => p.album_id === a.id && p.chemin).map((p) => p.chemin);
    const r = await supabase.from('media_albums').delete().eq('id', a.id);
    if (r.error) { setMsg(r.error.message); return; }
    if (chemins.length) await supabase.storage.from('photos-publications').remove(chemins);
    setOuvert(null); await charger();
  }

  if (albums === null) return <div className="discret">{t('Chargement…')}</div>;
  const album = ouvert ? albums.find((a) => a.id === ouvert) : null;

  if (album) {
    const liste = photos.filter((p) => p.album_id === album.id);
    return (
      <div style={{ display: 'grid', gap: 10 }}>
        <div className="ligne entre" style={{ gap: 8 }}>
          <button type="button" className="bouton secondaire petit" onClick={() => setOuvert(null)}>← {t('Albums')}</button>
          <strong style={{ fontSize: 18, flex: 1, minWidth: 0 }}>{album.titre}</strong>
          <span className="discret">{liste.length} {t('photos')}</span>
        </div>
        {proprio ? (
          <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
            <label className="bouton secondaire petit" style={{ cursor: 'pointer' }}>
              {t('Ajouter des photos')}
              <input type="file" accept="image/*" multiple style={{ display: 'none' }} disabled={!!etat} onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) ajouter(album.id, f); }} />
            </label>
            <button type="button" className="bouton secondaire petit" onClick={() => retirerAlbum(album)}>{t('Supprimer l’album')}</button>
          </div>
        ) : null}
        {etat ? <span role="status" className="discret">{etat}</span> : null}
        {msg ? <span role="alert" className="erreur">{msg}</span> : null}
        {liste.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
            {liste.map((p, k) => (
              <span key={p.id} style={{ position: 'relative' }}>
                <PhotoAgrandie src={p.url} groupe={liste.map((x) => x.url)} index={k} style={{ display: 'block' }}>
                  <img src={p.url} alt={p.legende || ''} loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
                </PhotoAgrandie>
                {proprio ? <button type="button" aria-label={t('Supprimer cette photo')} onClick={() => retirerPhoto(p)} style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: '50%', border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', cursor: 'pointer' }}>×</button> : null}
              </span>
            ))}
          </div>
        ) : <div className="vide">{t('Cet album est vide.')}</div>}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {proprio ? (
        nouveau ? (
          <form onSubmit={creerAlbum} className="panneau" style={{ display: 'grid', gap: 8 }}>
            <strong>{t('Nouvel album')}</strong>
            <input value={titre} maxLength={80} onChange={(e) => setTitre(e.target.value)} placeholder={t('Titre de l’album')} aria-label={t('Titre de l’album')} />
            <label className="bouton secondaire petit" style={{ cursor: 'pointer', justifySelf: 'start' }}>
              {fichiers.length ? `${fichiers.length} ${t('photos choisies')}` : t('Choisir des photos')}
              <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => { setFichiers(Array.from(e.target.files || []).slice(0, MAX_PAR_ENVOI)); e.target.value = ''; }} />
            </label>
            <span className="discret" style={{ fontSize: 13 }}>{t('20 photos au maximum à la fois ; vous pourrez en ajouter ensuite.')}</span>
            {etat ? <span role="status" className="discret">{etat}</span> : null}
            {msg ? <span role="alert" className="erreur">{msg}</span> : null}
            <div className="ligne" style={{ gap: 8 }}>
              <button type="submit" className="bouton petit" disabled={!!etat}>{t('Créer l’album')}</button>
              <button type="button" className="bouton secondaire petit" disabled={!!etat} onClick={() => { setNouveau(false); setMsg(''); }}>{t('Annuler')}</button>
            </div>
          </form>
        ) : <button type="button" className="bouton petit" style={{ justifySelf: 'start' }} onClick={() => setNouveau(true)}>+ {t('Nouvel album')}</button>
      ) : null}

      {albums.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {albums.map((a) => {
            const ph = photos.filter((p) => p.album_id === a.id);
            return (
              <button key={a.id} type="button" onClick={() => setOuvert(a.id)} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit', display: 'grid', gap: 4 }}>
                {ph[0] ? <img src={ph[0].url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 12, display: 'block' }} /> : <span style={{ aspectRatio: '1', borderRadius: 12, background: 'rgba(127,127,127,.2)', display: 'block' }} />}
                <strong style={{ fontSize: 14 }}>{a.titre}</strong>
                <span className="discret" style={{ fontSize: 12 }}>{ph.length} {t('photos')}</span>
              </button>
            );
          })}
        </div>
      ) : !proprio ? null : <div className="vide">{t('Aucun album pour le moment.')}</div>}

      {photosArticles.length ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <strong>{t('Photos des publications')}</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
            {photosArticles.map((a) => <Link key={a.id} href={`/article?id=${a.id}`}><img src={a.photo_url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} /></Link>)}
          </div>
        </div>
      ) : null}
      {!albums.length && !photosArticles.length && !proprio ? <div className="vide">{t('Aucune photo pour le moment.')}</div> : null}
    </div>
  );
}
