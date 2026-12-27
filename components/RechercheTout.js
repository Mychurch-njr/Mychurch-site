'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import MediasEnAvant from '@/components/MediasEnAvant';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { rechercherPersonnes } from '@/lib/amis';
import { Avatar } from '@/components/Publication';
import { ilYa } from '@/lib/social';

// Résultats de recherche hors églises : personnes, publications, photos, médias (pages média + musique/clips)
export default function RechercheTout({ texte, onglet, onVoirPlus }) {
  const { t, langue } = useLangue();
  const q = texte.trim();
  const [r, setR] = useState({ personnes: null, publications: null, photos: null, pages: null, medias: null });
  const tout = onglet === 'tout';
  const lim = tout ? 3 : 20;

  useEffect(() => {
    if (!supabase || q.length < 2) { setR({ personnes: null, publications: null, photos: null, pages: null, medias: null }); return undefined; }
    let vivant = true;
    const id = setTimeout(async () => {
      const veut = (k) => tout || onglet === k || (k === 'medias' && onglet === 'medias');
      const motif = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const [personnes, publications, photos, pages, medias] = await Promise.all([
        veut('personnes') ? rechercherPersonnes(q).catch(() => []) : null,
        veut('publications') ? supabase.rpc('rechercher_publications', { p_texte: q, p_photos: false, p_limite: lim }).then((x) => x.data || [], () => []) : null,
        onglet === 'photos' ? supabase.rpc('rechercher_publications', { p_texte: q, p_photos: true, p_limite: 40 }).then((x) => x.data || [], () => []) : null,
        veut('medias') ? supabase.rpc('rechercher_pages_media', { p_texte: q, p_limite: lim }).then((x) => x.data || [], () => []) : null,
        veut('medias') ? supabase.from('medias').select('id, type, titre, artiste, pochette').or(`titre.ilike.${motif},artiste.ilike.${motif}`).limit(lim).then((x) => x.data || [], () => []) : null,
      ]);
      if (vivant) setR({ personnes, publications, photos, pages, medias });
    }, 300);
    return () => { vivant = false; clearTimeout(id); };
  }, [q, onglet, tout, lim]);

  if (q.length < 2) return <p className="discret">{t('Tapez au moins 2 lettres pour chercher.')}</p>;
  const Titre = ({ nom, k, n }) => (
    <div className="ligne entre"><strong>{t(nom)}</strong>{tout && n >= 3 ? <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => onVoirPlus(k)}>{t('Voir tout ›')}</button> : null}</div>
  );
  const vide = <p className="discret">{t('Aucun résultat.')}</p>;
  const personnes = (r.personnes || []).slice(0, lim);
  const pubs = r.publications || [];
  const pages = r.pages || [];
  const medias = r.medias || [];
  const photos = (r.photos || []).flatMap((p) => ((p.photos && p.photos.length) ? p.photos : [p.photo_url]).filter(Boolean).slice(0, 4).map((u) => ({ id: p.id, url: u })));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <MediasEnAvant emplacement="recherche" limite={6} />
      {r.personnes !== null ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Titre nom="Personnes" k="personnes" n={personnes.length} />
          {personnes.map((p) => (
            <Link key={p.id} href={`/personne?id=${p.id}`} className="element" style={{ textDecoration: 'none' }}>
              <Avatar nom={p.nom} photo={p.photo_url} taille={44} />
              <span className="element-info"><strong>{p.nom}</strong><span className="discret">{[p.eglise, p.ville].filter(Boolean).join(' · ')}</span></span>
            </Link>
          ))}
          {!personnes.length ? vide : null}
        </section>
      ) : null}
      {r.publications !== null ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Titre nom="Publications" k="publications" n={pubs.length} />
          {pubs.map((p) => (
            <Link key={p.id} href={`/publication?id=${p.id}`} className="element" style={{ textDecoration: 'none', alignItems: 'flex-start' }}>
              <Avatar nom={p.lieu_nom || p.auteur_nom} photo={p.auteur_photo} taille={40} />
              <span className="element-info"><strong>{p.lieu_nom || p.auteur_nom}</strong><span style={{ overflowWrap: 'anywhere' }}>{(p.texte || '').slice(0, 160)}</span><span className="discret">{ilYa(p.cree_le, langue)} · {p.nb_jaimes} ♥ · {p.nb_commentaires} 💬</span></span>
            </Link>
          ))}
          {!pubs.length ? vide : null}
        </section>
      ) : null}
      {r.photos !== null ? (
        <section>
          {photos.length ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3 }}>
              {photos.map((p, i) => <Link key={`${p.id}${i}`} href={`/publication?id=${p.id}`}><img src={p.url} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} /></Link>)}
            </div>
          ) : vide}
        </section>
      ) : null}
      {r.pages !== null ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Titre nom="Médias" k="medias" n={pages.length + medias.length} />
          {pages.map((m) => (
            <Link key={m.id} href={`/media?id=${m.id}`} className="element" style={{ textDecoration: 'none' }}>
              <Avatar nom={m.nom} photo={m.logo_url} taille={44} />
              <span className="element-info"><strong>{m.nom}</strong><span className="discret">{m.description}</span></span>
            </Link>
          ))}
          {medias.map((m) => (
            <Link key={m.id} href="/musique" className="element" style={{ textDecoration: 'none' }}>
              <Avatar nom={m.titre} photo={m.pochette} taille={44} />
              <span className="element-info"><strong>{m.titre}</strong><span className="discret">{m.artiste} · {m.type === 'clip' ? t('Clip') : t('Musique')}</span></span>
            </Link>
          ))}
          {!pages.length && !medias.length ? vide : null}
        </section>
      ) : null}
    </div>
  );
}
