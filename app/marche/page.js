'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import EncartPub from '@/components/EncartPub';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { CATEGORIES_MARCHE, ETATS, AVERT_MARCHE, prixTexte } from '@/lib/marche';

export default function Marche() {
  const { t } = useLangue();
  const [cat, setCat] = useState('');
  const [texte, setTexte] = useState('');
  const [recherche, setRecherche] = useState('');
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [erreur, setErreur] = useState('');

  const charger = useCallback(async (avant) => {
    const { data, error } = await supabase.rpc('catalogue_marche', { p_texte: recherche || null, p_categorie: cat || null, p_ville: null, p_avant: avant });
    if (error) { setErreur(error.message); return []; }
    return data || [];
  }, [cat, recherche]);
  useEffect(() => { if (!supabase) return; setListe(null); charger(null).then((d) => { setListe(d); setEncore(d.length === 24); }); }, [charger]);
  async function plus() { const d = await charger(liste[liste.length - 1].cree_le); setListe([...liste, ...d]); setEncore(d.length === 24); }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ligne" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 26 }}>{t('Marché chrétien')}</h1>
        <Link className="bouton petit" href="/ma-boutique">{t('Ma boutique')}</Link>
      </div>
      <form className="barre-recherche" style={{ border: '1px solid var(--trait)' }} role="search" onSubmit={(e) => { e.preventDefault(); setRecherche(texte.trim()); }}>
        <Icone nom="recherche" />
        <label htmlFor="mrq" style={{ position: 'absolute', left: -9999 }}>{t('Produit ou boutique')}</label>
        <input id="mrq" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t('Produit ou boutique')} />
      </form>
      <div className="puces" role="group">
        <button type="button" className="puce" aria-pressed={cat === ''} onClick={() => setCat('')}>{t('Tout')}</button>
        {Object.entries(CATEGORIES_MARCHE).map(([k, v]) => <button key={k} type="button" className="puce" aria-pressed={cat === k} onClick={() => setCat(k)}>{t(v)}</button>)}
      </div>
      <div className="encadre" style={{ fontSize: 13 }}>{t(AVERT_MARCHE)}</div>
      <EncartPub />
      {erreur ? <div className="encadre">{erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length === 0 ? <div className="vide">{t('Aucun produit pour le moment.')}</div> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          {liste.map((p) => (
            <Link key={p.id} href={`/produit?id=${p.id}`} style={{ border: '1px solid var(--trait)', borderRadius: 16, overflow: 'hidden', background: 'var(--surface)', textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column' }}>
              {p.photo_url ? <img src={p.photo_url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }} /> : <div style={{ aspectRatio: '1 / 1', background: 'var(--fond-doux, #eee)' }} />}
              <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong style={{ overflowWrap: 'anywhere' }}>{p.titre}</strong>
                <span>{prixTexte(p)}</span>
                <span className="discret" style={{ fontSize: 13 }}>{p.boutique_nom}{p.ville ? ` · ${p.ville}` : ''}</span>
                <span className="discret" style={{ fontSize: 13 }}>{t(ETATS[p.etat])}{!p.disponible ? ` · ${t('Indisponible')}` : ''}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {encore ? <button type="button" className="bouton secondaire" onClick={plus}>{t('Voir plus')}</button> : null}
    </div>
  );
}
