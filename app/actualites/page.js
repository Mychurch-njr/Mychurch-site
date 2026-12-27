'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import MediasEnAvant from '@/components/MediasEnAvant';
import EncartPub from '@/components/EncartPub';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { CATEGORIES_ARTICLE } from '@/lib/actualites';

const PAR_PAGE = 15;

export default function Actualites() {
  const { t, langue } = useLangue();
  const [cat, setCat] = useState('');
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [erreur, setErreur] = useState('');
  const [pages, setPages] = useState([]);
  useEffect(() => { if (supabase) supabase.rpc('activer_articles_programmes').then(() => {}, () => {}); }, []);
  useEffect(() => { if (supabase) supabase.rpc('medias_a_decouvrir', { p_limite: 12 }).then(({ data }) => setPages(data || []), () => {}); }, []);

  const charger = useCallback(async (avant) => {
    const { data, error } = await supabase.rpc('fil_actualites', { p_categorie: cat || null, p_limite: PAR_PAGE, p_avant: avant || null });
    if (error) { setErreur(error.message); return []; }
    setErreur(''); return data || [];
  }, [cat]);
  useEffect(() => { if (!supabase) return; setListe(null); charger(null).then((d) => { setListe(d); setEncore(d.length === PAR_PAGE); }); }, [charger]);
  async function plus() { const d = await charger(liste[liste.length - 1].publie_le); setListe([...liste, ...d]); setEncore(d.length === PAR_PAGE); }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ligne entre"><h1 style={{ fontSize: 26 }}>{t('Actualités et médias')}</h1><Link className="bouton secondaire petit" href="/espace-media">{t('Espace média')}</Link></div>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={`bouton petit ${cat === '' ? '' : 'secondaire'}`} onClick={() => setCat('')}>{t('Tout')}</button>
        {Object.entries(CATEGORIES_ARTICLE).map(([k, nom]) => <button key={k} type="button" className={`bouton petit ${cat === k ? '' : 'secondaire'}`} onClick={() => setCat(k)}>{t(nom)}</button>)}
      </div>
      <MediasEnAvant emplacement="actualites" />
      {pages.length ? (
        <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
          {pages.map((p) => (
            <Link key={p.id} href={`/media?id=${p.id}`} style={{ textDecoration: 'none', color: 'inherit', textAlign: 'center', width: 76, flex: 'none', fontSize: 12 }}>
              {p.logo_url ? <img src={p.logo_url} alt="" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover' }} /> : <span style={{ width: 56, height: 56, borderRadius: '50%', display: 'grid', placeItems: 'center', margin: '0 auto', background: '#16348C', color: '#fff', fontWeight: 800 }}>{p.nom.slice(0, 2).toUpperCase()}</span>}
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nom}</div>
            </Link>
          ))}
        </div>
      ) : null}
      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      <EncartPub />
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">
          {liste.map((a) => (
            <Link key={a.id} href={`/article?id=${a.id}`} className="element" style={{ textDecoration: 'none', flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
              {a.photo_url ? <img src={a.photo_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 12 }} /> : null}
              <span className="discret">{t(CATEGORIES_ARTICLE[a.categorie])} · {a.media_nom}{a.de_confiance ? ' ✓' : ''} · {ilYa(a.publie_le, langue)}{a.a_media ? ' · ▶' : ''}</span>
              <strong>{a.titre}</strong>
              {a.resume ? <span>{a.resume}</span> : null}
            </Link>
          ))}
          {encore ? <button type="button" className="bouton secondaire" onClick={plus}>{t('Voir plus')}</button> : null}
        </div>
      ) : <div className="vide">{t('Aucun article pour le moment.')}</div>}
      <p className="discret" style={{ margin: 0 }}>{t('Les articles sont publiés par des médias approuvés et modérés. Signalez tout contenu douteux.')}</p>
    </div>
  );
}
