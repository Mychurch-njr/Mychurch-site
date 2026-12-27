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

const ETAT = { en_attente: 'en vérification par l’administration', approuve: 'approuvé', suspendu: 'suspendu', publie: 'publié', programme: 'programmé', refuse: 'refusé', retire: 'retiré' };
const VIDE = { titre: '', resume: '', contenu: '', categorie: 'national', media_url: '', source_url: '', serie_id: '' };
const MAX_FICHIER = 50 * 1024 * 1024;
const EXT_MIME = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/webm': 'weba', 'audio/wav': 'wav', 'audio/x-wav': 'wav' };
function extensionFichier(f) {
  const e = (f.name.split('.').pop() || '').toLowerCase();
  if (['mp4', 'webm', 'mov', 'mp3', 'm4a', 'aac', 'ogg', 'weba', 'wav'].includes(e)) return e;
  return EXT_MIME[f.type] || null;
}

export default function EspaceMedia() {
  const [regles, setRegles] = useState(false);
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [medias, setMedias] = useState(null);
  const [articles, setArticles] = useState([]);
  const [m, setM] = useState({ nom: '', type: 'journal', description: '', site_url: '' });
  const [choisi, setChoisi] = useState(null);
  const [a, setA] = useState(VIDE);
  const [quand, setQuand] = useState('');
  const [badges, setBadges] = useState({});
  const [motifBadge, setMotifBadge] = useState({});
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState(null);
  const [pf, setPf] = useState({});
  const [logoF, setLogoF] = useState(null);
  const [couvF, setCouvF] = useState(null);
  const [series, setSeries] = useState([]);
  const [serieTitre, setSerieTitre] = useState('');
  const [fichierMedia, setFichierMedia] = useState(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/espace-media'); }, [charge, utilisateur, router]);

  const charger = useCallback(async () => {
    const r1 = await supabase.from('organes_media').select('*').eq('proprietaire', utilisateur.id).order('cree_le');
    if (r1.error) { setMsg('Exécutez d’abord le fichier SQL 023 dans Supabase.'); setMedias([]); return; }
    // pages où je suis rédacteur (équipe) : avant le SQL 088, la fonction n'existe pas
    let autres = [];
    const eq = await supabase.rpc('mes_medias_equipe');
    const redac = (eq.data || []).filter((x) => x.role === 'redacteur').map((x) => x.media_id);
    if (redac.length) { const r2 = await supabase.from('organes_media').select('*').in('id', redac); autres = (r2.data || []).map((x) => ({ ...x, _equipe: true })); }
    const bd = await supabase.rpc('mes_demandes_badge');
    setBadges(Object.fromEntries((bd.data || []).map((d) => [d.media_id, d])));
    const data = [...(r1.data || []), ...autres];
    setMedias(data);
    const arts = await supabase.from('articles').select('id, titre, statut, note_admin, categorie, media_id, cree_le, publie_le').in('media_id', (data || []).map((x) => x.id)).order('cree_le', { ascending: false });
    setArticles(arts.data || []);
    const se = await supabase.from('media_series').select('id, titre, media_id').in('media_id', (data || []).map((x) => x.id)).order('cree_le');
    setSeries(se.error ? [] : se.data || []);
  }, [utilisateur]);
  useEffect(() => { if (supabase && utilisateur) { supabase.rpc('activer_articles_programmes').then(() => {}, () => {}).then(charger); } }, [utilisateur, charger]);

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
    let fichier_url = null; let fichier_chemin = null;
    if (fichierMedia) {
      if (fichierMedia.size > MAX_FICHIER) { setMsg(`Fichier trop lourd : 50 Mo maximum (${Math.round(fichierMedia.size / 1048576)} Mo).`); return; }
      const ext = extensionFichier(fichierMedia);
      if (!ext) { setMsg('Format non pris en charge (mp4, mov, webm, mp3, m4a, aac, ogg, wav).'); return; }
      setEnvoiEnCours(true); setMsg('Envoi du fichier…');
      fichier_chemin = `${utilisateur.id}/article-${Date.now()}.${ext}`;
      const upf = await supabase.storage.from('videos-publications').upload(fichier_chemin, fichierMedia, { contentType: fichierMedia.type || undefined, cacheControl: '31536000' });
      setEnvoiEnCours(false); setMsg('');
      if (upf.error) { setMsg(upf.error.message); return; }
      fichier_url = supabase.storage.from('videos-publications').getPublicUrl(fichier_chemin).data.publicUrl;
    }
    let photo_url = null; let chemin = null;
    if (photo) {
      const blob = await compresser(photo, 1280, 0.78);
      chemin = `${utilisateur.id}/article-${Date.now()}.jpg`;
      const up = await supabase.storage.from('photos-publications').upload(chemin, blob, { contentType: 'image/jpeg' });
      if (up.error) { if (fichier_chemin) await supabase.storage.from('videos-publications').remove([fichier_chemin]); setMsg(up.error.message); return; }
      photo_url = supabase.storage.from('photos-publications').getPublicUrl(chemin).data.publicUrl;
    }
    const { data: cree, error } = await supabase.from('articles').insert({
      media_id: choisi, titre: a.titre.trim(), resume: a.resume.trim() || null, contenu: a.contenu.trim() || null, categorie: a.categorie,
      media_url: fichier_url || a.media_url.trim() || null, source_url: a.source_url.trim() || null, photo_url,
      ...(a.serie_id ? { serie_id: a.serie_id } : {}),
      ...(quand ? { statut: 'programme', publie_le: new Date(quand).toISOString() } : {}),
    }).select('statut').maybeSingle();
    if (error) { if (chemin) await supabase.storage.from('photos-publications').remove([chemin]); if (fichier_chemin) await supabase.storage.from('videos-publications').remove([fichier_chemin]); setMsg(error.message); return; }
    setA(VIDE); setPhoto(null); setFichierMedia(null); setQuand(''); setMsg(cree && cree.statut === 'en_attente' ? 'Article envoyé : l’administration le vérifie (vos premiers articles sont validés avant publication, ensuite c’est libre).' : quand ? 'Article programmé : il sera publié à l’heure choisie.' : 'Article publié : vos abonnés sont prévenus.'); charger();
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
  async function ajouterSerie(mediaId) {
    setMsg('');
    if (serieTitre.trim().length < 2) { setMsg('Donnez un nom à l’émission (2 caractères minimum).'); return; }
    const { error } = await supabase.from('media_series').insert({ media_id: mediaId, titre: serieTitre.trim() });
    if (error) { setMsg(/media_series/.test(error.message) ? 'Exécutez d’abord le fichier SQL 085 dans Supabase.' : error.message); return; }
    setSerieTitre(''); charger();
  }
  async function retirerSerie(sr) {
    if (!window.confirm(`Supprimer l’émission « ${sr.titre} » ? Ses contenus restent publiés, sans émission.`)) return;
    const { error } = await supabase.from('media_series').delete().eq('id', sr.id);
    if (error) { setMsg(error.message); return; }
    charger();
  }
  async function publierMaintenant(y) {
    const { error } = await supabase.from('articles').update({ statut: 'publie', publie_le: new Date().toISOString() }).eq('id', y.id);
    setMsg(error ? error.message : 'Article publié : vos abonnés sont prévenus.'); charger();
  }
  async function demanderBadge(x) {
    setMsg('');
    const { error } = await supabase.rpc('demander_badge_media', { p_media: x.id, p_motif: motifBadge[x.id] || '' });
    if (error) { setMsg(error.message); return; }
    setMotifBadge({ ...motifBadge, [x.id]: '' }); setMsg('Demande envoyée : l’administration la vérifie.'); charger();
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
          <h2 style={{ fontSize: 18 }}>{x.nom} {x._equipe ? <span className="discret">(équipe · rédacteur) </span> : null}<span className="discret">· {TYPES_MEDIA[x.type]} · {ETAT[x.statut]}{x.de_confiance ? ' · de confiance ✓' : ''}</span></h2>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            <Link className="bouton secondaire petit" href={`/media?id=${x.id}`}>Voir ma page</Link>
            {x._equipe ? null : <button type="button" className="bouton secondaire petit" onClick={() => (edit === x.id ? setEdit(null) : ouvrirEdition(x))}>{edit === x.id ? 'Fermer' : 'Modifier ma page'}</button>}
            <Link className="bouton secondaire petit" href={`/equipe-media?id=${x.id}`}>Équipe et messages</Link>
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
          {!x._equipe && !x.de_confiance && x.statut === 'approuve' ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <strong style={{ fontSize: 15 }}>Badge « Média de confiance »</strong>
              {badges[x.id] && badges[x.id].statut === 'en_attente' ? <span className="discret">Demande en cours de vérification.</span> : (
                <>
                  {badges[x.id] && badges[x.id].statut === 'refuse' ? <span className="discret">Dernière demande refusée{badges[x.id].note_admin ? ` : ${badges[x.id].note_admin}` : ''}.</span> : null}
                  <textarea rows={2} maxLength={800} placeholder="Présentez votre média (équipe, sources, ancienneté)… 3 articles publiés minimum" value={motifBadge[x.id] || ''} onChange={(e) => setMotifBadge({ ...motifBadge, [x.id]: e.target.value })} />
                  <button type="button" className="bouton secondaire petit" style={{ justifySelf: 'start' }} onClick={() => demanderBadge(x)}>Demander le badge</button>
                </>
              )}
            </div>
          ) : null}
          <div style={{ display: 'grid', gap: 6 }}>
            <strong style={{ fontSize: 15 }}>Émissions (pour classer vos vidéos et audios)</strong>
            {series.filter((sr) => sr.media_id === x.id).map((sr) => (
              <div key={sr.id} className="ligne entre"><span>{sr.titre}</span><button type="button" className="bouton secondaire petit" onClick={() => retirerSerie(sr)}>Supprimer</button></div>
            ))}
            <div className="ligne" style={{ gap: 8 }}>
              <input value={serieTitre} maxLength={80} placeholder="Nom d’une nouvelle émission" aria-label="Nom de l’émission" onChange={(e) => setSerieTitre(e.target.value)} style={{ flex: 1 }} />
              <button type="button" className="bouton secondaire petit" onClick={() => ajouterSerie(x.id)}>Ajouter</button>
            </div>
          </div>
          {x.note_admin ? <span className="discret">Message de l’administration : {x.note_admin}</span> : null}
          {articles.filter((y) => y.media_id === x.id).map((y) => (
            <div key={y.id} className="ligne entre"><span>{y.titre}<br /><span className="discret">{ETAT[y.statut]}{y.statut === 'programme' && y.publie_le ? ` le ${new Date(y.publie_le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}{y.note_admin ? ` — ${y.note_admin}` : ''}</span></span><span className="ligne" style={{ gap: 6 }}>{y.statut === 'publie' ? <Link className="bouton secondaire petit" href={`/article?id=${y.id}`}>Voir</Link> : null}{y.statut === 'programme' ? <button type="button" className="bouton petit" onClick={() => publierMaintenant(y)}>Publier maintenant</button> : null}<button type="button" className="bouton secondaire petit" onClick={() => retirer(y)}>Supprimer</button></span></div>
          ))}
          {x.statut === 'approuve' ? (
            choisi === x.id ? (
              <form onSubmit={publier} className="grille-form">
                <div className="champ plein"><label htmlFor="at">Titre</label><input id="at" maxLength={160} value={a.titre} onChange={(e) => setA({ ...a, titre: e.target.value })} /></div>
                <div className="champ"><label htmlFor="ac">Catégorie</label><select id="ac" value={a.categorie} onChange={(e) => setA({ ...a, categorie: e.target.value })}>{Object.entries(CATEGORIES_ARTICLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="champ"><label htmlFor="ap">Photo (facultatif)</label><input id="ap" type="file" accept="image/*" onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} /></div>
                <div className="champ plein"><label htmlFor="ar">Résumé (400 caractères)</label><textarea id="ar" maxLength={400} value={a.resume} onChange={(e) => setA({ ...a, resume: e.target.value })} /></div>
                <div className="champ plein"><label htmlFor="ax">Texte de l’article</label><textarea id="ax" maxLength={20000} style={{ minHeight: 160 }} value={a.contenu} onChange={(e) => setA({ ...a, contenu: e.target.value })} /></div>
                {series.some((sr) => sr.media_id === x.id) ? (
                  <div className="champ"><label htmlFor="asr">Émission (facultatif)</label><select id="asr" value={a.serie_id} onChange={(e) => setA({ ...a, serie_id: e.target.value })}><option value="">Aucune</option>{series.filter((sr) => sr.media_id === x.id).map((sr) => <option key={sr.id} value={sr.id}>{sr.titre}</option>)}</select></div>
                ) : null}
                <div className="champ plein"><label htmlFor="af">Fichier vidéo ou audio (50 Mo maximum, sans compression)</label><input id="af" type="file" accept="video/*,audio/*" onChange={(e) => setFichierMedia((e.target.files && e.target.files[0]) || null)} /></div>
                <div className="champ plein"><label htmlFor="av">Ou lien vidéo / audio (YouTube, fichier direct…)</label><input id="av" value={a.media_url} onChange={(e) => setA({ ...a, media_url: e.target.value })} /></div>
                <div className="champ plein"><label htmlFor="as">Source de l’information (facultatif)</label><input id="as" value={a.source_url} onChange={(e) => setA({ ...a, source_url: e.target.value })} /></div>
                <div className="champ plein"><label htmlFor="aq">Programmer la publication (facultatif, 90 jours maximum)</label><input id="aq" type="datetime-local" value={quand} onChange={(e) => setQuand(e.target.value)} style={{ minHeight: 42 }} /></div>
                <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne plein"><button className="bouton petit" type="submit" disabled={envoiEnCours}>{quand ? 'Programmer' : 'Publier'}</button><button type="button" className="bouton secondaire petit" onClick={() => setChoisi(null)}>Annuler</button></div>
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
