'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ouvrirConversation } from '@/lib/messagerie';
import { prixTexte } from '@/lib/marche';

function Vitrine() {
  const id = useSearchParams().get('id');
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [b, setB] = useState(undefined);
  const [produits, setProduits] = useState([]);
  const [avis, setAvis] = useState([]);
  const [stat, setStat] = useState({ note: null, nb: 0 });
  const [note, setNote] = useState(5);
  const [commentaire, setCommentaire] = useState('');
  const [info, setInfo] = useState('');

  const charger = useCallback(async () => {
    const [a, p, v, s] = await Promise.all([
      supabase.from('boutiques').select('*').eq('id', id).maybeSingle(),
      supabase.from('produits').select('*').eq('boutique', id).eq('statut', 'publie').order('cree_le', { ascending: false }),
      supabase.from('avis_boutiques').select('*').eq('boutique', id).order('cree_le', { ascending: false }).limit(30),
      supabase.rpc('note_boutique', { p_id: id }),
    ]);
    setB(a.data || null); setProduits(p.data || []); setAvis(v.data || []); setStat(s.data && s.data[0] ? s.data[0] : { note: null, nb: 0 });
  }, [id]);
  useEffect(() => { if (supabase && id) charger(); }, [id, charger]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (b === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!b) return <div className="conteneur section"><div className="vide">{t('Boutique introuvable.')} <Link href="/marche">{t('Retour au marché')}</Link></div></div>;
  const proprio = utilisateur && b.proprietaire === utilisateur.id;

  async function donnerAvis(e) {
    e.preventDefault(); setInfo('');
    const { error } = await supabase.from('avis_boutiques').upsert({ boutique: b.id, utilisateur: utilisateur.id, note: parseInt(note, 10), commentaire: commentaire.trim() || null }, { onConflict: 'boutique,utilisateur' });
    if (error) setInfo(error.message); else { setCommentaire(''); charger(); }
  }
  async function contacter() {
    try { window.location.href = `/conversation?id=${await ouvrirConversation(b.proprietaire)}`; } catch (e) { setInfo(e.message); }
  }
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/marche" className="discret">← {t('Marché chrétien')}</Link>
      <div className="ligne">
        {b.logo_url ? <img loading="lazy" decoding="async" src={b.logo_url} alt="" style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover' }} /> : null}
        <div><h1 style={{ fontSize: 24 }}>{b.nom}</h1>{b.ville ? <span className="discret">{b.ville}</span> : null}</div>
      </div>
      {b.statut !== 'active' ? <div className="encadre">{t('Boutique en attente de validation.')}</div> : null}
      {b.description ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{b.description}</p> : null}
      <span>{stat.nb > 0 ? `★ ${stat.note} (${stat.nb} ${t('avis')})` : t('Pas encore d’avis')}</span>
      {utilisateur && !proprio ? <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={contacter}>{t('Écrire au vendeur')}</button> : null}
      {info ? <p role="status" className="discret" style={{ margin: 0 }}>{info}</p> : null}
      <h2 style={{ fontSize: 18 }}>{t('Produits')}</h2>
      {produits.length === 0 ? <div className="vide">{t('Aucun produit pour le moment.')}</div> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          {produits.map((p) => (
            <Link key={p.id} href={`/produit?id=${p.id}`} style={{ border: '1px solid var(--trait)', borderRadius: 16, overflow: 'hidden', background: 'var(--surface)', textDecoration: 'none', color: 'inherit' }}>
              {p.photo_url ? <img src={p.photo_url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }} /> : null}
              <div style={{ padding: 10 }}><strong>{p.titre}</strong><div>{prixTexte(p)}</div></div>
            </Link>
          ))}
        </div>
      )}
      <h2 style={{ fontSize: 18 }}>{t('Avis')}</h2>
      {utilisateur && !proprio ? (
        <form onSubmit={donnerAvis} className="grille-form">
          <div className="champ"><label htmlFor="an">{t('Note')}</label><select id="an" value={note} onChange={(e) => setNote(e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select></div>
          <div className="champ plein"><label htmlFor="ac">{t('Commentaire (facultatif)')}</label><textarea id="ac" maxLength={500} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} /></div>
          <div className="ligne plein"><button className="bouton petit" type="submit">{t('Publier mon avis')}</button></div>
        </form>
      ) : null}
      {avis.map((a) => <div key={a.utilisateur} className="panneau"><strong>{'★'.repeat(a.note)}</strong>{a.commentaire ? <p style={{ margin: '4px 0 0' }}>{a.commentaire}</p> : null}</div>)}
    </div>
  );
}
export default function PageBoutique() { return <Suspense fallback={null}><Vitrine /></Suspense>; }
