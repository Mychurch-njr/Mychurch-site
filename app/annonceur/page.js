'use client';

import Link from 'next/link';
import { payer, usePrix, libellePrix } from '@/lib/paiement';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { compresser } from '@/lib/photos';
import { CATEGORIES_PUB, REGLES_PUB } from '@/lib/pubs';
import ReglesPublication from '@/components/ReglesPublication';

const ETAT = { en_attente: 'en vérification', active: 'active', refusee: 'refusée', suspendue: 'suspendue', terminee: 'terminée' };
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const VIDE = () => ({ entreprise: '', titre: '', texte: '', lien: 'https://', categorie: 'produit', ville: '', debut: aujourdhui(), fin: '' });

export default function Annonceur() {
  const [regles, setRegles] = useState(false);
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [f, setF] = useState(VIDE());
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [jours, setJours] = useState({});
  const { prix, recharger } = usePrix(utilisateur);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/annonceur'); }, [charge, utilisateur, router]);
  const charger = useCallback(async () => {
    await supabase.rpc('cloturer_pubs_echues');
    const { data, error } = await supabase.from('pubs').select('*').eq('annonceur', utilisateur.id).order('cree_le', { ascending: false });
    if (error) { setMsg('Exécutez d’abord le fichier SQL 028 dans Supabase.'); setListe([]); return; }
    setListe(data || []);
  }, [utilisateur]);
  useEffect(() => { if (supabase && utilisateur) charger(); }, [utilisateur, charger]);

  async function creer(e) {
    e.preventDefault(); setMsg('');
    if (!regles) { setMsg('Cochez d’abord l’acceptation des règles de publication.'); return; }
    if (!/^https:\/\//i.test(f.lien.trim()) || f.lien.trim().length < 12) { setMsg('Le lien doit commencer par https://'); return; }
    if (!f.fin || f.fin < f.debut) { setMsg('La date de fin doit être après le début.'); return; }
    setOccupe(true);
    try {
      let image_url = null;
      if (photo) {
        const blob = await compresser(photo, 1280, 0.8);
        const chemin = `${utilisateur.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
        const { error: eu } = await supabase.storage.from('publicites').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (eu) throw new Error(eu.message);
        image_url = supabase.storage.from('publicites').getPublicUrl(chemin).data.publicUrl;
      }
      const r = await payer('pub', {
        entreprise: f.entreprise.trim(), titre: f.titre.trim(), texte: f.texte.trim(), image_url,
        lien: f.lien.trim(), categorie: f.categorie, ville: f.ville.trim(), debut: f.debut, fin: f.fin,
      }, setMsg);
      setF(VIDE()); setPhoto(null); charger(); recharger();
      setMsg(r.gratuit ? 'Campagne publiée (gratuite grâce à votre abonnement) : elle est diffusée dès sa date de début.' : 'Paiement confirmé. Campagne publiée : elle est diffusée dès sa date de début.');
    } catch (err) { setMsg(err.message); }
    setOccupe(false);
  }
  async function terminer(p) { await supabase.from('pubs').update({ statut: 'terminee' }).eq('id', p.id); charger(); }
  async function supprimer(p) {
    if (!window.confirm(`Supprimer la campagne « ${p.titre} » ?`)) return;
    await supabase.from('pubs').delete().eq('id', p.id); charger();
  }
  async function stats(p) {
    if (jours[p.id]) { setJours({ ...jours, [p.id]: null }); return; }
    const { data } = await supabase.from('pubs_jours').select('jour, vues, clics').eq('pub', p.id).order('jour', { ascending: false }).limit(14);
    setJours({ ...jours, [p.id]: data || [] });
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Espace annonceur</h1>
      <div className="encadre">{REGLES_PUB}</div>

      <h2 style={{ fontSize: 18 }}>Mes campagnes</h2>
      {liste === null ? <p className="discret">Chargement…</p> : liste.length === 0 ? <div className="vide">Aucune campagne.</div> : liste.map((p) => (
        <section key={p.id} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong>{p.titre}</strong>
          <span className="discret">{p.entreprise} · {CATEGORIES_PUB[p.categorie]} · {p.debut} → {p.fin}{p.ville ? ` · ${p.ville}` : ''}</span>
          <span><span className={`tag ${p.statut === 'active' ? 'tag-ok' : 'tag-attente'}`}>{ETAT[p.statut]}</span> · {p.vues} vues · {p.clics} clics{p.vues ? ` (${((p.clics / p.vues) * 100).toFixed(1)} %)` : ''}</span>
          {p.note_admin ? <span className="discret">Note de MYCHURCH Kongo : {p.note_admin}</span> : null}
          <div className="ligne">
            <button type="button" className="bouton secondaire petit" onClick={() => stats(p)}>Statistiques par jour</button>
            {p.statut === 'active' ? <button type="button" className="bouton secondaire petit" onClick={() => terminer(p)}>Arrêter</button> : null}
            <button type="button" className="bouton secondaire petit" onClick={() => supprimer(p)}>Supprimer</button>
          </div>
          {jours[p.id] ? (jours[p.id].length === 0 ? <span className="discret">Pas encore de données.</span> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>{jours[p.id].map((j) => <span key={j.jour} className="discret">{j.jour} : {j.vues} vues, {j.clics} clics</span>)}</div>
          )) : null}
        </section>
      ))}

      <h2 style={{ fontSize: 18 }}>Nouvelle campagne</h2>
      <form onSubmit={creer} className="grille-form">
        <div className="champ plein"><label htmlFor="pe">Entreprise ou organisation</label><input id="pe" required minLength={2} maxLength={100} value={f.entreprise} onChange={(e) => setF({ ...f, entreprise: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="pt">Titre de la publicité</label><input id="pt" required minLength={3} maxLength={80} value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="px">Texte (300 caractères)</label><textarea id="px" maxLength={300} value={f.texte} onChange={(e) => setF({ ...f, texte: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="pl">Lien de destination (https://)</label><input id="pl" required inputMode="url" value={f.lien} onChange={(e) => setF({ ...f, lien: e.target.value })} /></div>
        <div className="champ"><label htmlFor="pc">Catégorie</label><select id="pc" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{Object.entries(CATEGORIES_PUB).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="champ"><label htmlFor="pv">Ville visée (vide = toutes)</label><input id="pv" maxLength={80} value={f.ville} onChange={(e) => setF({ ...f, ville: e.target.value })} /></div>
        <div className="champ"><label htmlFor="pd">Début</label><input id="pd" type="date" required value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></div>
        <div className="champ"><label htmlFor="pf">Fin</label><input id="pf" type="date" required value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="pi">Image (facultatif)</label><input id="pi" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files[0] || null)} /></div>
        <p className="discret plein" style={{ margin: 0, fontSize: 13 }}>Le paiement se fait à l’envoi (Mobile Money). {prix && prix.pub && prix.pub.montant > 0 ? <Link href="/abonnement">Gratuit pour les responsables abonnés.</Link> : null} Remboursement si la campagne est refusée avant diffusion : <Link href="/conditions#remboursement">voir la règle</Link>.</p>
        <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne plein"><button className="bouton" type="submit" disabled={occupe}>{occupe ? 'Envoi…' : `Publier la campagne${libellePrix(prix, 'pub') ? ` — ${libellePrix(prix, 'pub')}` : ''}`}</button></div>
      </form>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
    </div>
  );
}
