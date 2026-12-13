'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ouvrirConversation } from '@/lib/messagerie';
import { CATEGORIES_MARCHE, ETATS, AVERT_MARCHE, prixTexte } from '@/lib/marche';

function Detail() {
  const id = useSearchParams().get('id');
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [p, setP] = useState(undefined);
  const [info, setInfo] = useState('');
  const [message, setMessage] = useState('');
  const [quantite, setQuantite] = useState(1);
  const [ouvert, setOuvert] = useState(false);

  const charger = useCallback(async () => {
    const { data } = await supabase.from('produits').select('*, boutiques(id, nom, ville, proprietaire, statut)').eq('id', id).maybeSingle();
    setP(data || null);
  }, [id]);
  useEffect(() => { if (supabase && id) charger(); }, [id, charger]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (p === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!p) return <div className="conteneur section"><div className="vide">{t('Produit introuvable.')} <Link href="/marche">{t('Retour au marché')}</Link></div></div>;
  const b = p.boutiques;
  const proprio = utilisateur && b && b.proprietaire === utilisateur.id;
  const retour = encodeURIComponent(`/produit?id=${p.id}`);

  async function demander(e) {
    e.preventDefault(); setInfo('');
    const { error } = await supabase.from('demandes_achat').insert({ produit: p.id, acheteur: utilisateur.id, quantite: parseInt(quantite, 10) || 1, message: message.trim() || null });
    setInfo(error ? error.message : t('Demande envoyée. Le vendeur vous répondra par message.')); if (!error) { setOuvert(false); setMessage(''); }
  }
  async function contacter() {
    try { window.location.href = `/conversation?id=${await ouvrirConversation(b.proprietaire)}`; } catch (e) { setInfo(e.message); }
  }
  async function signaler() {
    const { error } = await supabase.from('produits_signalements').insert({ produit: p.id, utilisateur: utilisateur.id });
    setInfo(error && !/duplicate/i.test(error.message) ? error.message : t('Merci, l’annonce sera revue.'));
  }
  return (
    <div className="conteneur section" style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/marche" className="discret">← {t('Marché chrétien')}</Link>
      {p.photo_url ? <img src={p.photo_url} alt={p.titre} style={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 16 }} /> : null}
      <h1 style={{ fontSize: 24 }}>{p.titre}</h1>
      <strong style={{ fontSize: 20 }}>{prixTexte(p)}</strong>
      <span className="discret">{t(CATEGORIES_MARCHE[p.categorie])} · {t(ETATS[p.etat])}{!p.disponible ? ` · ${t('Indisponible')}` : ''}{p.statut === 'masque' ? ` · ${t('Masqué')}` : ''}</span>
      {p.description ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.description}</p> : null}
      <Link href={`/boutique?id=${b.id}`} className="panneau" style={{ textDecoration: 'none', color: 'inherit' }}><strong>{b.nom}</strong>{b.ville ? <span className="discret"> · {b.ville}</span> : null}</Link>
      <div className="encadre" style={{ fontSize: 13 }}>{t(AVERT_MARCHE)}</div>
      {info ? <p role="status" className="discret" style={{ margin: 0 }}>{info}</p> : null}
      {proprio ? <span className="discret">{t('C’est votre produit.')} <Link href="/ma-boutique">{t('Gérer ma boutique')}</Link></span> : !utilisateur ? (
        <Link className="bouton" href={`/connexion?retour=${retour}`}>{t('Se connecter pour contacter le vendeur')}</Link>
      ) : (
        <>
          <div className="ligne">
            <button type="button" className="bouton" onClick={contacter}>{t('Écrire au vendeur')}</button>
            {p.disponible ? <button type="button" className="bouton secondaire" onClick={() => setOuvert(!ouvert)}>{t('Demande d’achat')}</button> : null}
          </div>
          {ouvert ? (
            <form onSubmit={demander} className="grille-form">
              <div className="champ"><label htmlFor="dq">{t('Quantité')}</label><input id="dq" type="number" min="1" max="1000" value={quantite} onChange={(e) => setQuantite(e.target.value)} /></div>
              <div className="champ plein"><label htmlFor="dm">{t('Message (facultatif)')}</label><textarea id="dm" maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
              <div className="ligne plein"><button className="bouton petit" type="submit">{t('Envoyer')}</button></div>
            </form>
          ) : null}
          <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' }} onClick={signaler}>{t('Signaler cette annonce')}</button>
        </>
      )}
    </div>
  );
}
export default function PageProduit() { return <Suspense fallback={null}><Detail /></Suspense>; }
