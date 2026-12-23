'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { ouvrirConversation } from '@/lib/messagerie';
import { CATEGORIES_MARCHE, ETATS, AVERT_MARCHE, prixTexte, envoyerPhotoMarche } from '@/lib/marche';
import ReglesPublication from '@/components/ReglesPublication';

const ETAT_BOUTIQUE = { en_attente: 'en vérification', active: 'active', suspendue: 'suspendue', refusee: 'refusée' };
const ETAT_DEMANDE = { envoyee: 'nouvelle', acceptee: 'acceptée', refusee: 'refusée', conclue: 'conclue', annulee: 'annulée par l’acheteur' };
const VIDE = { titre: '', description: '', categorie: 'livres', etat: 'neuf', prix: '', devise: 'USD' };

export default function MaBoutique() {
  const [regles, setRegles] = useState(false);
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [b, setB] = useState(undefined);
  const [produits, setProduits] = useState([]);
  const [demandes, setDemandes] = useState([]);
  const [fb, setFb] = useState({ nom: '', description: '', ville: '' });
  const [logo, setLogo] = useState(null);
  const [f, setF] = useState(VIDE);
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/ma-boutique'); }, [charge, utilisateur, router]);
  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('boutiques').select('*').eq('proprietaire', utilisateur.id).maybeSingle();
    if (error) { setMsg('Exécutez d’abord le fichier SQL 032 dans Supabase.'); setB(null); return; }
    setB(data || null);
    if (data) {
      setFb({ nom: data.nom, description: data.description || '', ville: data.ville || '' });
      const [p, d] = await Promise.all([
        supabase.from('produits').select('*').eq('boutique', data.id).order('cree_le', { ascending: false }),
        supabase.rpc('demandes_boutique'),
      ]);
      setProduits(p.data || []); setDemandes(d.data || []);
    }
  }, [utilisateur]);
  useEffect(() => { if (supabase && utilisateur) charger(); }, [utilisateur, charger]);

  async function enregistrerBoutique(e) {
    e.preventDefault(); setMsg(''); setOccupe(true);
    if (!b && !regles) { setMsg('Cochez d’abord l’acceptation des règles de publication.'); return; }
    try {
      const logo_url = logo ? await envoyerPhotoMarche(logo, utilisateur.id) : (b ? b.logo_url : null);
      const champs = { nom: fb.nom.trim(), description: fb.description.trim() || null, ville: fb.ville.trim() || null, logo_url };
      const { error } = b ? await supabase.from('boutiques').update(champs).eq('id', b.id) : await supabase.from('boutiques').insert({ ...champs, proprietaire: utilisateur.id });
      if (error) throw new Error(error.message);
      setLogo(null); setMsg(b ? 'Boutique enregistrée.' : 'Votre boutique est ouverte et visible immédiatement.'); charger();
    } catch (err) { setMsg(err.message); }
    setOccupe(false);
  }
  async function ajouterProduit(e) {
    e.preventDefault(); setMsg(''); setOccupe(true);
    try {
      const prix = f.prix === '' ? null : parseFloat(String(f.prix).replace(',', '.'));
      if (prix != null && !(prix >= 0)) throw new Error('Prix invalide.');
      const photo_url = photo ? await envoyerPhotoMarche(photo, utilisateur.id) : null;
      const { error } = await supabase.from('produits').insert({ boutique: b.id, titre: f.titre.trim(), description: f.description.trim() || null, categorie: f.categorie, etat: f.etat, prix, devise: f.devise, photo_url });
      if (error) throw new Error(error.message);
      setF(VIDE); setPhoto(null); charger();
    } catch (err) { setMsg(err.message); }
    setOccupe(false);
  }
  async function basculer(p) { await supabase.from('produits').update({ disponible: !p.disponible }).eq('id', p.id); charger(); }
  async function supprimerProduit(p) { if (!window.confirm(`Supprimer « ${p.titre} » ?`)) return; await supabase.from('produits').delete().eq('id', p.id); charger(); }
  async function repondre(d, statut) {
    const { error } = await supabase.rpc('repondre_demande', { p_id: d.id, p_statut: statut });
    if (error) setMsg(error.message); else charger();
  }
  async function ecrire(d) {
    try { window.location.href = `/conversation?id=${await ouvrirConversation(d.acheteur)}`; } catch (e) { setMsg(e.message); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || b === undefined) return <div className="conteneur section discret">Chargement…</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Ma boutique</h1>
      <div className="encadre">{AVERT_MARCHE} Vous fixez vos prix et réglez livraison et paiement directement avec l’acheteur.</div>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}

      <h2 style={{ fontSize: 18 }}>{b ? 'Ma vitrine' : 'Créer ma boutique'}</h2>
      {b ? <span><span className={`tag ${b.statut === 'active' ? 'tag-ok' : 'tag-attente'}`}>{ETAT_BOUTIQUE[b.statut]}</span>{b.note_admin ? ` · Note de MYCHURCH Kongo : ${b.note_admin}` : ''} {b.statut === 'active' ? <Link href={`/boutique?id=${b.id}`}>Voir ma vitrine</Link> : null}</span> : null}
      <form onSubmit={enregistrerBoutique} className="grille-form">
        <div className="champ plein"><label htmlFor="bn">Nom de la boutique</label><input id="bn" required minLength={2} maxLength={80} value={fb.nom} onChange={(e) => setFb({ ...fb, nom: e.target.value })} /></div>
        <div className="champ"><label htmlFor="bv">Ville</label><input id="bv" maxLength={80} value={fb.ville} onChange={(e) => setFb({ ...fb, ville: e.target.value })} /></div>
        <div className="champ"><label htmlFor="bl">Logo (facultatif)</label><input id="bl" type="file" accept="image/*" onChange={(e) => setLogo(e.target.files[0] || null)} /></div>
        <div className="champ plein"><label htmlFor="bd">Présentation</label><textarea id="bd" maxLength={600} value={fb.description} onChange={(e) => setFb({ ...fb, description: e.target.value })} /></div>
        {!b ? <ReglesPublication accepte={regles} onChange={setRegles} /> : null}
        <div className="ligne plein"><button className="bouton petit" type="submit" disabled={occupe}>{b ? 'Enregistrer' : 'Ouvrir ma boutique'}</button></div>
      </form>

      {b ? (
        <>
          <h2 style={{ fontSize: 18 }}>Demandes d’achat ({demandes.filter((d) => d.statut === 'envoyee').length} nouvelles)</h2>
          {demandes.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune demande.</p> : demandes.map((d) => (
            <div key={d.id} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong>{d.titre} × {d.quantite}</strong>
              <span className="discret">{d.acheteur_nom} · {ETAT_DEMANDE[d.statut]}</span>
              {d.message ? <span>{d.message}</span> : null}
              <div className="ligne">
                <button type="button" className="bouton secondaire petit" onClick={() => ecrire(d)}>Écrire à l’acheteur</button>
                {d.statut === 'envoyee' ? <><button type="button" className="bouton petit" onClick={() => repondre(d, 'acceptee')}>Accepter</button><button type="button" className="bouton secondaire petit" onClick={() => repondre(d, 'refusee')}>Refuser</button></> : null}
                {d.statut === 'acceptee' ? <button type="button" className="bouton petit" onClick={() => repondre(d, 'conclue')}>Marquer conclue</button> : null}
              </div>
            </div>
          ))}

          <h2 style={{ fontSize: 18 }}>Mes produits ({produits.length})</h2>
          {produits.map((p) => (
            <div key={p.id} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong>{p.titre}</strong>
              <span className="discret">{CATEGORIES_MARCHE[p.categorie]} · {ETATS[p.etat]} · {prixTexte(p)}{p.statut === 'masque' ? ' · masqué après signalements' : ''}</span>
              <div className="ligne">
                <button type="button" className="bouton secondaire petit" onClick={() => basculer(p)}>{p.disponible ? 'Marquer indisponible' : 'Remettre en vente'}</button>
                <button type="button" className="bouton secondaire petit" onClick={() => supprimerProduit(p)}>Supprimer</button>
              </div>
            </div>
          ))}
          <h3 style={{ fontSize: 16 }}>Ajouter un produit ou service</h3>
          <form onSubmit={ajouterProduit} className="grille-form">
            <div className="champ plein"><label htmlFor="pt">Titre</label><input id="pt" required minLength={3} maxLength={100} value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} /></div>
            <div className="champ"><label htmlFor="pc">Catégorie</label><select id="pc" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{Object.entries(CATEGORIES_MARCHE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="champ"><label htmlFor="pe">État</label><select id="pe" value={f.etat} onChange={(e) => setF({ ...f, etat: e.target.value })}>{Object.entries(ETATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="champ"><label htmlFor="pp">Prix (vide = à discuter)</label><input id="pp" inputMode="decimal" value={f.prix} onChange={(e) => setF({ ...f, prix: e.target.value })} /></div>
            <div className="champ"><label htmlFor="pd">Devise</label><select id="pd" value={f.devise} onChange={(e) => setF({ ...f, devise: e.target.value })}><option>USD</option><option>CDF</option><option>EUR</option></select></div>
            <div className="champ plein"><label htmlFor="px">Description</label><textarea id="px" maxLength={1500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
            <div className="champ plein"><label htmlFor="pi">Photo (facultatif)</label><input id="pi" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files[0] || null)} /></div>
            <div className="ligne plein"><button className="bouton petit" type="submit" disabled={occupe}>Publier</button></div>
          </form>
        </>
      ) : null}
    </div>
  );
}
