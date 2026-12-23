'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { compresser } from '@/lib/photos';
import { lienValide } from '@/lib/media';
import { CATEGORIES_ARTICLE, TYPES_MEDIA } from '@/lib/actualites';
import ReglesPublication from '@/components/ReglesPublication';

const ETAT = { en_attente: 'retiré, en vérification', approuve: 'approuvé', suspendu: 'suspendu', publie: 'publié', refuse: 'refusé', retire: 'retiré' };
const VIDE = { titre: '', resume: '', contenu: '', categorie: 'national', media_url: '', source_url: '' };

export default function EspaceMedia() {
  const [regles, setRegles] = useState(false);
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [medias, setMedias] = useState(null);
  const [articles, setArticles] = useState([]);
  const [m, setM] = useState({ nom: '', type: 'journal', description: '', site_url: '' });
  const [choisi, setChoisi] = useState(null);
  const [a, setA] = useState(VIDE);
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState(null);
  const [pf, setPf] = useState({});
  const [logoF, setLogoF] = useState(null);
  const [couvF, setCouvF] = useState(null);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/espace-media'); }, [charge, utilisateur, router]);

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('organes_media').select('*').eq('proprietaire', utilisateur.id).order('cree_le');
    if (error) { setMsg('Exécutez d’abord le fichier SQL 023 dans Supabase.'); setMedias([]); return; }
    setMedias(data || []);
    const arts = await supabase.from('articles').select('id, titre, statut, note_admin, categorie, media_id, cree_le').in('media_id', (data || []).map((x) => x.id)).order('cree_le', { ascending: false });
    setArticles(arts.data || []);
  }, [utilisateur]);
  useEffect(() => { if (supabase && utilisateur) charger(); }, [utilisateur, charger]);

  async function creerMedia(e) {
    e.preventDefault(); setMsg('');
    if (m.nom.trim().length < 2) { setMsg('Indiquez le nom du média.'); return; }
    if (!regles) { setMsg('Cochez d’abord l’acceptation des règles de publication.'); return; }
    const { error } = await supabase.from('organes_media').insert({ proprietaire: utilisateur.id, nom: m.nom.trim(), type: m.type, description: m.description.trim() || null, site_url: m.site_url.trim() || null });
    if (error) { setMsg(error.message); return; }
    setM({ nom: '', type: 'journal', description: '', site_url: '' }); setMsg('Page créée. Ajoutez maintenant votre logo et votre couverture avec « Modifier ma page ».'); charger();
  }
  async function publier(e) {
    e.preventDefault(); setMsg('');
    if (!regles) { setMsg('Cochez d’abord l’acceptation des règles de publication.'); return; }
    if (a.titre.trim().length < 5) { setMsg('Le titre doit faire au moins 5 caractères.'); return; }
    if (a.media_url && !lienValide(a.media_url)) { setMsg('Le lien vidéo ou audio n’est pas valide (http ou https).'); return; }
    if (a.source_url && !/^https?:\/\//i.test(a.source_url)) { setMsg('La source doit commencer par http ou https.'); return; }
    let photo_url = null; let chemin = null;
    if (photo) {
      const blob = await compresser(photo, 1280, 0.78);
      chemin = `${utilisateur.id}/article-${Date.now()}.jpg`;
      const up = await supabase.storage.from('photos-publications').upload(chemin, blob, { contentType: 'image/jpeg' });
      if (up.error) { setMsg(up.error.message); return; }
      photo_url = supabase.storage.from('photos-publications').getPublicUrl(chemin).data.publicUrl;
    }
    const { error } = await supabase.from('articles').insert({
      media_id: choisi, titre: a.titre.trim(), resume: a.resume.trim() || null, contenu: a.contenu.trim() || null, categorie: a.categorie,
      media_url: a.media_url.trim() || null, source_url: a.source_url.trim() || null, photo_url,
    });
    if (error) { if (chemin) await supabase.storage.from('photos-publications').remove([chemin]); setMsg(error.message); return; }
    setA(VIDE); setPhoto(null); setMsg('Article publié : vos abonnés sont prévenus.'); charger();
  }
  function ouvrirEdition(x) { setEdit(x.id); setPf({ description: x.description || '', site_url: x.site_url || '', ville: x.ville || '', langues: x.langues || '', telephone: x.telephone || '' }); setLogoF(null); setCouvF(null); }
  async function envoyerImage(fichier, nom, largeur) {
    const blob = await compresser(fichier, largeur, 0.8);
    const chemin = `${utilisateur.id}/media-${nom}-${Date.now()}.jpg`;
    const up = await supabase.storage.from('photos-publications').upload(chemin, blob, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    return supabase.storage.from('photos-publications').getPublicUrl(chemin).data.publicUrl;
  }
  async function enregistrerPage(e, x) {
    e.preventDefault(); setMsg('');
    if (pf.site_url && !/^https?:\/\//i.test(pf.site_url.trim())) { setMsg('Le site doit commencer par http ou https.'); return; }
    try {
      const champs = { description: pf.description.trim() || null, site_url: pf.site_url.trim() || null, ville: pf.ville.trim() || null, langues: pf.langues.trim() || null, telephone: pf.telephone.trim() || null };
      if (logoF) champs.logo_url = await envoyerImage(logoF, 'logo', 512);
      if (couvF) champs.couverture_url = await envoyerImage(couvF, 'couv', 1600);
      const { error } = await supabase.from('organes_media').update(champs).eq('id', x.id);
      if (error) throw error;
      setEdit(null); setMsg('Page enregistrée.'); charger();
    } catch (err) { setMsg(err.message); }
  }
  async function retirer(x) { if (window.confirm('Supprimer cet article ?')) { await supabase.from('articles').delete().eq('id', x.id); charger(); } }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Link href="/actualites" className="discret">← Actualités</Link>
      <h1 style={{ fontSize: 26 }}>Espace média</h1>
      <p className="discret" style={{ margin: 0 }}>Journaux, magazines, web TV, web radios et producteurs : créez votre page, comme sur Facebook (logo, couverture, abonnés). Elle est publiée tout de suite, vos abonnés sont prévenus à chaque article. Toute information doit être exacte et sourcée.</p>
      {msg ? <div className="encadre" role="status">{msg}</div> : null}
      {(medias || []).map((x) => (
        <section key={x.id} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>{x.nom} <span className="discret">· {TYPES_MEDIA[x.type]} · {ETAT[x.statut]}{x.de_confiance ? ' · de confiance ✓' : ''}</span></h2>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            <Link className="bouton secondaire petit" href={`/media?id=${x.id}`}>Voir ma page</Link>
            <button type="button" className="bouton secondaire petit" onClick={() => (edit === x.id ? setEdit(null) : ouvrirEdition(x))}>{edit === x.id ? 'Fermer' : 'Modifier ma page'}</button>
          </div>
          {edit === x.id ? (
            <form onSubmit={(e) => enregistrerPage(e, x)} className="grille-form">
              <div className="champ"><label htmlFor="pl">Logo (photo de profil)</label><input id="pl" type="file" accept="image/*" onChange={(e) => setLogoF((e.target.files && e.target.files[0]) || null)} /></div>
              <div className="champ"><label htmlFor="pc">Photo de couverture</label><input id="pc" type="file" accept="image/*" onChange={(e) => setCouvF((e.target.files && e.target.files[0]) || null)} /></div>
              <div className="champ plein"><label htmlFor="pd">Présentation</label><textarea id="pd" maxLength={800} value={pf.description} onChange={(e) => setPf({ ...pf, description: e.target.value })} /></div>
              <div className="champ"><label htmlFor="pv">Ville</label><input id="pv" maxLength={80} value={pf.ville} onChange={(e) => setPf({ ...pf, ville: e.target.value })} /></div>
              <div className="champ"><label htmlFor="pg">Langues parlées</label><input id="pg" maxLength={80} placeholder="Lingala, Français" value={pf.langues} onChange={(e) => setPf({ ...pf, langues: e.target.value })} /></div>
              <div className="champ"><label htmlFor="pt">Téléphone</label><input id="pt" maxLength={40} value={pf.telephone} onChange={(e) => setPf({ ...pf, telephone: e.target.value })} /></div>
              <div className="champ"><label htmlFor="pw">Site web</label><input id="pw" value={pf.site_url} onChange={(e) => setPf({ ...pf, site_url: e.target.value })} /></div>
              <div className="ligne plein"><button className="bouton petit" type="submit">Enregistrer la page</button></div>
            </form>
          ) : null}
          {x.note_admin ? <span className="discret">Message de l’administration : {x.note_admin}</span> : null}
          {articles.filter((y) => y.media_id === x.id).map((y) => (
            <div key={y.id} className="ligne entre"><span>{y.titre}<br /><span className="discret">{ETAT[y.statut]}{y.note_admin ? ` — ${y.note_admin}` : ''}</span></span><span className="ligne" style={{ gap: 6 }}>{y.statut === 'publie' ? <Link className="bouton secondaire petit" href={`/article?id=${y.id}`}>Voir</Link> : null}<button type="button" className="bouton secondaire petit" onClick={() => retirer(y)}>Supprimer</button></span></div>
          ))}
          {x.statut === 'approuve' ? (
            choisi === x.id ? (
              <form onSubmit={publier} className="grille-form">
                <div className="champ plein"><label htmlFor="at">Titre</label><input id="at" maxLength={160} value={a.titre} onChange={(e) => setA({ ...a, titre: e.target.value })} /></div>
                <div className="champ"><label htmlFor="ac">Catégorie</label><select id="ac" value={a.categorie} onChange={(e) => setA({ ...a, categorie: e.target.value })}>{Object.entries(CATEGORIES_ARTICLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="champ"><label htmlFor="ap">Photo (facultatif)</label><input id="ap" type="file" accept="image/*" onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} /></div>
                <div className="champ plein"><label htmlFor="ar">Résumé (400 caractères)</label><textarea id="ar" maxLength={400} value={a.resume} onChange={(e) => setA({ ...a, resume: e.target.value })} /></div>
                <div className="champ plein"><label htmlFor="ax">Texte de l’article</label><textarea id="ax" maxLength={20000} style={{ minHeight: 160 }} value={a.contenu} onChange={(e) => setA({ ...a, contenu: e.target.value })} /></div>
                <div className="champ plein"><label htmlFor="av">Lien vidéo ou audio (facultatif)</label><input id="av" value={a.media_url} onChange={(e) => setA({ ...a, media_url: e.target.value })} /></div>
                <div className="champ plein"><label htmlFor="as">Source de l’information (facultatif)</label><input id="as" value={a.source_url} onChange={(e) => setA({ ...a, source_url: e.target.value })} /></div>
                <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne plein"><button className="bouton petit" type="submit">Publier</button><button type="button" className="bouton secondaire petit" onClick={() => setChoisi(null)}>Annuler</button></div>
              </form>
            ) : <button type="button" className="bouton petit" style={{ alignSelf: 'flex-start' }} onClick={() => setChoisi(x.id)}>Nouvel article</button>
          ) : null}
        </section>
      ))}
      <form onSubmit={creerMedia} className="panneau grille-form">
        <h2 className="plein" style={{ fontSize: 18 }}>Créer un espace média</h2>
        <div className="champ"><label htmlFor="mn">Nom du média</label><input id="mn" maxLength={100} value={m.nom} onChange={(e) => setM({ ...m, nom: e.target.value })} /></div>
        <div className="champ"><label htmlFor="mt">Type</label><select id="mt" value={m.type} onChange={(e) => setM({ ...m, type: e.target.value })}>{Object.entries(TYPES_MEDIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="champ plein"><label htmlFor="md">Présentation</label><textarea id="md" maxLength={800} value={m.description} onChange={(e) => setM({ ...m, description: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="ms">Site ou page officielle (facultatif)</label><input id="ms" value={m.site_url} onChange={(e) => setM({ ...m, site_url: e.target.value })} /></div>
        <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne plein"><button className="bouton petit" type="submit">Créer mon espace média</button></div>
      </form>
    </div>
  );
}
