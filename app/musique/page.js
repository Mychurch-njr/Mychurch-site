'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { useUtilisateur } from '@/lib/auth';

const cadre = { border: '1px solid var(--trait)', borderRadius: 18, padding: 12, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 10 };

export default function Musique() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [onglet, setOnglet] = useState('musique');
  const [items, setItems] = useState(null);
  const [erreur, setErreur] = useState('');
  const [texte, setTexte] = useState('');
  const [artiste, setArtiste] = useState('');
  const [playlists, setPlaylists] = useState([]);
  const [ouverte, setOuverte] = useState(null);
  const [titresPl, setTitresPl] = useState([]);
  const [nomPl, setNomPl] = useState('');
  const [info, setInfo] = useState('');
  const [chorales, setChorales] = useState([]);
  const [choraleOuverte, setChoraleOuverte] = useState(null);
  const [morceaux, setMorceaux] = useState([]);

  useEffect(() => {
    if (!supabase) return;
    supabase.from('medias').select('id, type, titre, artiste, url, pochette, cree_le').order('cree_le', { ascending: false }).limit(300)
      .then(({ data, error }) => { if (error) setErreur(error.message); setItems(data || []); });
  }, []);

  const chargerPlaylists = useCallback(async () => {
    if (!supabase || !utilisateur) { setPlaylists([]); return; }
    const { data } = await supabase.from('playlists').select('id, nom, publique, utilisateur').eq('utilisateur', utilisateur.id).order('cree_le', { ascending: false });
    setPlaylists(data || []);
  }, [utilisateur]);
  useEffect(() => { chargerPlaylists(); }, [chargerPlaylists]);

  useEffect(() => {
    if (!supabase || onglet !== 'chorales') return;
    supabase.from('chorales').select('id, nom, description, lieu_id, lieux(nom)').order('cree_le', { ascending: false }).limit(100)
      .then(({ data }) => setChorales(data || []));
  }, [onglet]);

  const liste = useMemo(() => {
    const q = texte.trim().toLowerCase();
    return (items || []).filter((m) => m.type === onglet && (!artiste || m.artiste === artiste) && (!q || `${m.titre} ${m.artiste || ''}`.toLowerCase().includes(q)));
  }, [items, onglet, texte, artiste]);

  const artistes = useMemo(() => {
    const c = {};
    (items || []).forEach((m) => { if (m.artiste) c[m.artiste] = (c[m.artiste] || 0) + 1; });
    const q = texte.trim().toLowerCase();
    return Object.entries(c).filter(([n]) => !q || n.toLowerCase().includes(q)).sort((a, b) => a[0].localeCompare(b[0]));
  }, [items, texte]);

  async function creerPlaylist(e) {
    e.preventDefault(); setInfo('');
    if (!nomPl.trim()) return;
    const { error } = await supabase.from('playlists').insert({ utilisateur: utilisateur.id, nom: nomPl.trim() });
    if (error) { setInfo(error.message); return; }
    setNomPl(''); chargerPlaylists();
  }
  async function ouvrirPlaylist(p) {
    if (ouverte === p.id) { setOuverte(null); return; }
    const { data } = await supabase.from('playlist_titres').select('media').eq('playlist', p.id).order('ajoute_le');
    const ids = (data || []).map((x) => x.media);
    setTitresPl(ids.map((id) => (items || []).find((m) => m.id === id)).filter(Boolean));
    setOuverte(p.id);
  }
  async function ajouterA(playlistId, media) {
    if (!playlistId) return; setInfo('');
    const { error } = await supabase.from('playlist_titres').insert({ playlist: playlistId, media: media.id });
    setInfo(error ? (error.code === '23505' ? t('Déjà dans cette playlist.') : error.message) : t('Ajouté à la playlist ✓'));
  }
  async function retirerDe(p, m) {
    await supabase.from('playlist_titres').delete().eq('playlist', p.id).eq('media', m.id);
    setTitresPl(titresPl.filter((x) => x.id !== m.id));
  }
  async function basculerPublique(p) {
    await supabase.from('playlists').update({ publique: !p.publique }).eq('id', p.id); chargerPlaylists();
  }
  async function supprimerPlaylist(p) {
    if (!window.confirm(t('Supprimer cette playlist ?'))) return;
    await supabase.from('playlists').delete().eq('id', p.id); if (ouverte === p.id) setOuverte(null); chargerPlaylists();
  }
  async function ouvrirChorale(c) {
    if (choraleOuverte === c.id) { setChoraleOuverte(null); return; }
    const { data } = await supabase.from('chorale_morceaux').select('id, titre, url').eq('chorale', c.id).order('cree_le');
    setMorceaux(data || []); setChoraleOuverte(c.id);
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  const choixPlaylist = (m) => utilisateur && playlists.length > 0 ? (
    <label className="discret" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <span>{t('Ajouter à une playlist')}</span>
      <select defaultValue="" onChange={(e) => { ajouterA(e.target.value, m); e.target.value = ''; }}>
        <option value="">—</option>
        {playlists.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
      </select>
    </label>
  ) : null;

  const carte = (m) => (
    <article key={m.id} style={cadre}>
      <div>
        <strong>{m.titre}</strong>
        {m.artiste ? <div><button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, textDecoration: 'underline', cursor: 'pointer' }} onClick={() => { setArtiste(m.artiste); setOnglet(m.type); }}>{m.artiste}</button></div> : null}
      </div>
      <LecteurMedia url={m.url} titre={m.titre} pochette={m.pochette} audioSeul={m.type === 'musique'} />
      {choixPlaylist(m)}
    </article>
  );

  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t('Musique gospel')}</h1>
      <div className="puces" role="group" aria-label="Type">
        {[['musique', 'Musiques'], ['clip', 'Clips vidéo'], ['artistes', 'Artistes'], ['chorales', 'Chorales'], ['playlists', 'Mes playlists']].map(([k, l]) => (
          <button key={k} type="button" className="puce" aria-pressed={onglet === k} onClick={() => { setOnglet(k); setArtiste(''); setInfo(''); }}>{t(l)}</button>
        ))}
      </div>
      {onglet === 'musique' || onglet === 'clip' || onglet === 'artistes' ? (
        <form className="barre-recherche" style={{ border: '1px solid var(--trait)' }} role="search" onSubmit={(e) => e.preventDefault()}>
          <Icone nom="recherche" />
          <label htmlFor="mq" style={{ position: 'absolute', left: -9999 }}>{t('Titre ou artiste')}</label>
          <input id="mq" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t('Titre ou artiste')} />
        </form>
      ) : null}
      {erreur ? <div className="encadre">Erreur : {erreur}</div> : null}
      {info ? <p className="discret" role="status" style={{ margin: 0 }}>{info}</p> : null}

      {artiste && (onglet === 'musique' || onglet === 'clip') ? (
        <div className="ligne"><strong>{artiste}</strong><button type="button" className="bouton secondaire petit" onClick={() => setArtiste('')}>{t('Tous les artistes')}</button></div>
      ) : null}

      {onglet === 'artistes' ? (
        items === null ? <p className="discret">{t('Chargement…')}</p> : artistes.length === 0 ? <div className="vide">{t('Aucun artiste pour le moment.')}</div> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {artistes.map(([n, c]) => (
              <button key={n} type="button" style={{ ...cadre, flexDirection: 'row', justifyContent: 'space-between', textAlign: 'left', cursor: 'pointer' }} onClick={() => { setArtiste(n); setOnglet('musique'); }}>
                <strong>{n}</strong><span className="discret">{c} {t('titres')}</span>
              </button>
            ))}
          </div>
        )
      ) : onglet === 'chorales' ? (
        chorales.length === 0 ? <div className="vide">{t('Aucune chorale pour le moment.')}</div> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {chorales.map((c) => (
              <div key={c.id} style={cadre}>
                <button type="button" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => ouvrirChorale(c)}>
                  <strong>{c.nom}</strong>
                  <div className="discret">{c.lieux?.nom || ''}</div>
                </button>
                {choraleOuverte === c.id ? (
                  <>
                    {c.description ? <p style={{ margin: 0 }}>{c.description}</p> : null}
                    <Link className="discret" href={`/lieu?id=${c.lieu_id}`}>{t('Voir l’église')}</Link>
                    {morceaux.length === 0 ? <p className="discret" style={{ margin: 0 }}>{t('Rien à écouter pour le moment.')}</p> : morceaux.map((m) => (
                      <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <strong>{m.titre}</strong>
                        <LecteurMedia url={m.url} titre={m.titre} audioSeul={false} />
                      </div>
                    ))}
                  </>
                ) : null}
              </div>
            ))}
          </div>
        )
      ) : onglet === 'playlists' ? (
        !utilisateur ? (
          <div className="encadre">{t('Connectez-vous pour créer vos playlists.')} <Link href="/connexion">{t('Se connecter')}</Link></div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <form onSubmit={creerPlaylist} className="ligne">
              <label htmlFor="npl" style={{ position: 'absolute', left: -9999 }}>{t('Nom de la playlist')}</label>
              <input id="npl" value={nomPl} maxLength={80} placeholder={t('Nom de la playlist')} onChange={(e) => setNomPl(e.target.value)} style={{ flex: 1 }} />
              <button className="bouton petit" type="submit">{t('Créer')}</button>
            </form>
            {playlists.length === 0 ? <div className="vide">{t('Aucune playlist.')}</div> : playlists.map((p) => (
              <div key={p.id} style={cadre}>
                <div className="ligne" style={{ justifyContent: 'space-between' }}>
                  <button type="button" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => ouvrirPlaylist(p)}>
                    <strong>{p.nom}</strong> <span className="discret">{p.publique ? t('Publique') : t('Privée')}</span>
                  </button>
                </div>
                {ouverte === p.id ? (
                  <>
                    <div className="ligne">
                      <button type="button" className="bouton secondaire petit" onClick={() => basculerPublique(p)}>{p.publique ? t('Rendre privée') : t('Rendre publique')}</button>
                      <button type="button" className="bouton secondaire petit" onClick={() => supprimerPlaylist(p)}>{t('Supprimer')}</button>
                    </div>
                    {titresPl.length === 0 ? <p className="discret" style={{ margin: 0 }}>{t('Playlist vide : ajoutez des titres depuis l’onglet Musiques.')}</p> : titresPl.map((m) => (
                      <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div className="ligne" style={{ justifyContent: 'space-between' }}>
                          <strong>{m.titre}</strong>
                          <button type="button" className="bouton secondaire petit" onClick={() => retirerDe(p, m)}>{t('Retirer')}</button>
                        </div>
                        <LecteurMedia url={m.url} titre={m.titre} pochette={m.pochette} audioSeul={m.type === 'musique'} />
                      </div>
                    ))}
                  </>
                ) : null}
              </div>
            ))}
          </div>
        )
      ) : items === null ? <p className="discret">{t('Chargement…')}</p> : liste.length === 0 ? (
        <div className="vide">{t('Rien à écouter pour le moment.')}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{liste.map(carte)}</div>
      )}
    </div>
  );
}
