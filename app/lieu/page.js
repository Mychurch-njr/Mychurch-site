'use client';

import PhotoAgrandie from '@/components/PhotoAgrandie';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { KINSHASA, RELIGIONS, adresse, distanceKm, formatKm, initiales, note1 } from '@/lib/outils';
import { LigneEvenement, NonConfigure, PointReligion, Statut } from '@/components/Elements';
import FeuilleItineraire from '@/components/FeuilleItineraire';
import Icone from '@/components/Icones';
import ProfilEglise from '@/components/ProfilEglise';
import Publication from '@/components/Publication';
import { chargerFil } from '@/lib/social';
import { contacterEglise } from '@/lib/messagerie';
import ReseauBadge from '@/components/ReseauBadge';
import LienMiniSite from '@/components/LienMiniSite';
import { useLangue } from '@/lib/i18n';
import { lireCache, ecrireCache } from '@/lib/cache';

const Carte = dynamic(() => import('@/components/Carte'), {
  ssr: false,
  loading: () => <div className="carte" style={{ height: 260 }} />,
});

const ONGLETS = [['infos', 'Infos'], ['publications', 'Publications'], ['avis', 'Avis'], ['evenements', 'Événements'], ['medias', 'Médias']];

function FicheLieu() {
  const [regles, setRegles] = useState(false);
  const id = useSearchParams().get('id');
  const { t, langue } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [lieu, setLieu] = useState(undefined);
  const [branches, setBranches] = useState([]);
  const [evenements, setEvenements] = useState([]);
  const [avis, setAvis] = useState([]);
  const [erreur, setErreur] = useState('');
  const [onglet, setOnglet] = useState('infos');
  const [suivi, setSuivi] = useState(false);
  const [note, setNote] = useState(0);
  const [texteAvis, setTexteAvis] = useState('');
  const [etatAvis, setEtatAvis] = useState('');
  const [copie, setCopie] = useState(false);
  const [feuille, setFeuille] = useState(false);
  const [enAvant, setEnAvant] = useState(null);
  useEffect(() => { if (supabase && id) supabase.rpc('lieu_en_avant', { p_lieu: id }).then((r) => setEnAvant(r.data || null), () => {}); }, [id]);
  const [photos, setPhotos] = useState([]);
  const [pubs, setPubs] = useState(null);

  useEffect(() => {
    if (!supabase || !id) return;
    (async () => {
      const vu = lireCache(`lieu:${id}`);
      if (vu) setLieu(vu);
      // tout part en même temps : plus d'attente en cascade
      const pEv = supabase.from('evenements').select('id, titre, type, debut, lieu_id').eq('lieu_id', id).gte('debut', new Date().toISOString()).order('debut').limit(20);
      const pAvis = supabase.from('avis').select('id, note, texte, cree_le').eq('lieu_id', id).eq('modere', true).order('cree_le', { ascending: false }).limit(100);
      const pPhotos = supabase.from('photos_lieux').select('id, url').eq('lieu_id', id).order('cree_le');
      const { data, error } = await supabase.from('lieux_publics').select('*').eq('id', id).maybeSingle();
      if (error) { setErreur(error.message); setLieu(null); return; }
      setLieu(data);
      if (!data) return;
      ecrireCache(`lieu:${id}`, data);
      supabase.rpc('compter_vue', { p_lieu: id }).then(() => {}, () => {});
      pPhotos.then(({ data: ph }) => setPhotos(ph || []), () => {});
      pEv.then((e) => setEvenements(e.data || []), () => {});
      pAvis.then((a) => setAvis(a.data || []), () => {});
      if (data.organisation_id) {
        supabase.from('lieux_publics').select('id, nom, commune, religion_id, statut, lat, lng').eq('organisation_id', data.organisation_id)
          .then((b) => setBranches(b.data || []), () => {});
      } else setBranches([]);
    })();
  }, [id]);

  useEffect(() => {
    if (onglet !== 'publications' || !supabase || !id) return;
    chargerFil({ lieu: id, limite: 30 }).then(setPubs).catch(() => setPubs([]));
  }, [onglet, id, utilisateur]);

  useEffect(() => {
    if (!supabase || !utilisateur || !id) { setSuivi(false); return; }
    supabase.from('abonnements').select('lieu_id').eq('utilisateur', utilisateur.id).eq('lieu_id', id).maybeSingle()
      .then(({ data }) => setSuivi(!!data));
  }, [utilisateur, id]);

  async function basculerSuivi() {
    if (!utilisateur) { window.location.href = `/connexion?retour=${encodeURIComponent(`/lieu?id=${id}`)}`; return; }
    if (suivi) await supabase.from('abonnements').delete().eq('utilisateur', utilisateur.id).eq('lieu_id', id);
    else await supabase.from('abonnements').insert({ utilisateur: utilisateur.id, lieu_id: id });
    setSuivi(!suivi);
  }

  async function ecrireEglise() {
    if (!utilisateur) { window.location.href = `/connexion?retour=${encodeURIComponent(`/lieu?id=${id}`)}`; return; }
    try { window.location.href = `/conversation?id=${await contacterEglise(id)}`; } catch (e) { window.alert(e.message); }
  }

  async function partager() {
    const adresseFiche = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: lieu.nom, url: adresseFiche }); } catch {} return; }
    try { await navigator.clipboard.writeText(adresseFiche); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch {}
  }

  async function envoyerAvis(e) {
    e.preventDefault();
    if (!regles) { setEtatAvis('Cochez d’abord l’acceptation des règles de publication.'); return; }
    if (!note) { setEtatAvis(t('Choisissez une note de 1 à 5.')); return; }
    setEtatAvis('envoi');
    const { error } = await supabase.from('avis').insert({ lieu_id: id, auteur: utilisateur.id, note, texte: texteAvis.trim() || null });
    if (error) { setEtatAvis(error.code === '23505' ? t('Vous avez déjà donné votre avis sur ce lieu.') : `Échec : ${error.message}`); return; }
    setEtatAvis('ok');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (lieu === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!lieu) {
    return (
      <div className="conteneur section">
        <h1>{t('Lieu introuvable')}</h1>
        {erreur ? <p className="discret">{erreur}</p> : null}
        <p><Link href="/recherche">{t('Retour à la recherche')}</Link></p>
      </div>
    );
  }

  const r = RELIGIONS[lieu.religion_id] || RELIGIONS.chr;
  const branchesTriees = branches
    .map((x) => ({ ...x, distance_km: x.lat != null ? distanceKm(KINSHASA, x) : null }))
    .sort((x, y) => (x.distance_km ?? 1e9) - (y.distance_km ?? 1e9));
  const moyenne = avis.length ? avis.reduce((s, x) => s + x.note, 0) / avis.length : null;
  const repartition = [5, 4, 3, 2, 1].map((n) => ({ n, nb: avis.filter((x) => x.note === n).length }));

  return (
    <>
      <div className="fiche-bandeau" style={{ background: lieu.photo_url ? `linear-gradient(180deg, rgba(0,0,0,.25), rgba(0,0,0,0) 40%), center / cover no-repeat url("${lieu.photo_url}"), ${r.couleur}` : `linear-gradient(135deg, ${r.couleur}, ${r.couleur}99)` }}>
        {lieu.photo_url ? <PhotoAgrandie src={lieu.photo_url} style={{ position: 'absolute', inset: 0 }}><span style={{ display: 'block', width: '100%', height: 210 }} /></PhotoAgrandie> : initiales(lieu.nom)}
        <div className="fiche-actions-haut">
          <Link href="/recherche" className="rond" aria-label={t('Retour')}><Icone nom="retour" /></Link>
          <span className="ligne" style={{ flexWrap: 'nowrap' }}>
            <button type="button" className="rond" aria-pressed={suivi} aria-label={suivi ? t('Ne plus suivre') : t('Suivre ce lieu')} onClick={basculerSuivi}><Icone nom="coeur" rempli={suivi} /></button>
            <button type="button" className="rond" aria-label={t('Partager')} onClick={partager}><Icone nom="partage" /></button>
          </span>
        </div>
      </div>

      <div className="conteneur">
        <div className="fiche-tete">
          <h1>{lieu.nom}{lieu.statut === 'verifie' ? <span className="verifie-icone" title={t('Profil vérifié')}><Icone nom="verifie" taille={26} /></span> : null}</h1>
          {enAvant ? <span className="tag" style={{ alignSelf: 'flex-start', background: '#F2A93B', color: '#1B1000' }}>{t('En avant')}</span> : null}
          <span className="discret"><PointReligion religion={lieu.religion_id} /> {[lieu.confession || r.nom, lieu.denomination, lieu.organisation].filter(Boolean).join(' · ')}</span>
          <span className="ligne">
            {moyenne != null ? <span><span className="etoile">★ {note1(moyenne)}</span> <span className="discret">({avis.length} {t('avis')})</span></span> : <span className="discret">{t('Pas encore d’avis')}</span>}
            {lieu.statut !== 'verifie' ? <Statut statut={lieu.statut} /> : null}
            {copie ? <span className="tag tag-ok">{t('Lien copié')}</span> : null}
          </span>
        </div>

        <div role="tablist" className="onglets-fiche" aria-label={t('Sections de la fiche')}>
          {ONGLETS.map(([k, nom]) => (
            <button key={k} role="tab" aria-selected={onglet === k} onClick={() => setOnglet(k)}>{t(nom)}{k === 'avis' && avis.length ? ` (${avis.length})` : ''}</button>
          ))}
        </div>

        <div className="actions-fiche">
          {lieu.telephone ? (
            <a className="action" href={`tel:${lieu.telephone.replace(/\s/g, '')}`}><Icone nom="tel" />{t('Appeler')}</a>
          ) : <span className="action" style={{ opacity: .5 }}><Icone nom="tel" />{t('Appeler')}</span>}
          <button type="button" className="action" onClick={() => setFeuille(true)} disabled={lieu.lat == null}><Icone nom="itineraire" />{t('Itinéraire')}</button>
          <button type="button" className="action" onClick={ecrireEglise}><Icone nom="message" />{t('Écrire')}</button>
          <button type="button" className="action" aria-pressed={suivi} onClick={basculerSuivi}><Icone nom="coeur" rempli={suivi} />{suivi ? t('Abonné') : t('S’abonner')}</button>
        </div>

        <div className="fiche-corps">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
            {onglet === 'infos' ? (
              <>
                <ReseauBadge lieuId={lieu.id} />
                <LienMiniSite lieuId={lieu.id} />
                {lieu.statut === 'verifie' ? (
                  <div className="verif ok"><strong>{t('Église vérifiée')}</strong> {t('Ce badge atteste uniquement que MYCHURCH Kongo a effectué ses contrôles. Il ne représente pas une reconnaissance de l’État ni une certification théologique.')}</div>
                ) : (
                  <div className="verif attente"><strong>{t('Vérification en cours.')}</strong> {t('Ces informations n’ont pas encore été confirmées par un modérateur.')}</div>
                )}
                {lieu.presentation ? (<section><h2 style={{ fontSize: 18, marginBottom: 6 }}>{t('Présentation')}</h2><p style={{ margin: 0 }}>{lieu.presentation}</p></section>) : null}
                <dl className="faits">
                  <dt>{t('Adresse')}</dt><dd>{adresse(lieu) || '—'}</dd>
                  {lieu.horaires ? (<><dt>{t('Horaires')}</dt><dd>{lieu.horaires}</dd></>) : null}
                  {lieu.langues ? (<><dt>{t('Langues')}</dt><dd>{lieu.langues}</dd></>) : null}
                  {lieu.telephone ? (<><dt>{t('Téléphone')}</dt><dd><a href={`tel:${lieu.telephone.replace(/\s/g, '')}`}>{lieu.telephone}</a></dd></>) : null}
                  {lieu.email ? (<><dt>{t('E-mail')}</dt><dd>{lieu.email}</dd></>) : null}
                </dl>
                <ProfilEglise lieuId={lieu.id} />
              </>
            ) : null}

            {onglet === 'publications' ? (
              pubs === null ? <p className="discret">{t('Chargement…')}</p> : pubs.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {pubs.map((p) => (
                    <Publication key={p.id} pub={p} utilisateur={utilisateur}
                      onChange={(n) => setPubs((l) => l.map((x) => (x.id === n.id ? n : x)))}
                      onRetire={(pid) => setPubs((l) => l.filter((x) => x.id !== pid))} />
                  ))}
                </div>
              ) : <div className="vide">{t('Cette église n’a pas encore publié.')}</div>
            ) : null}

            {onglet === 'avis' ? (
              <>
                {avis.length ? (
                  <div className="note-grande">
                    <div><b>{note1(moyenne)}</b><div className="etoile">{'★'.repeat(Math.round(moyenne))}</div><span className="discret">({avis.length} {t('avis')})</span></div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {repartition.map(({ n, nb }) => (
                        <div key={n} className="barre-note"><span>{n} ★</span><i><span style={{ width: `${Math.round((nb / avis.length) * 100)}%`, display: 'block' }} /></i><span>{Math.round((nb / avis.length) * 100)}%</span></div>
                      ))}
                    </div>
                  </div>
                ) : <p className="discret" style={{ margin: 0 }}>{t('Pas encore d’avis.')}</p>}

                {!utilisateur ? (
                  <Link className="bouton secondaire" href={`/connexion?retour=${encodeURIComponent(`/lieu?id=${id}`)}`}>{t('Connectez-vous pour ajouter un avis')}</Link>
                ) : etatAvis === 'ok' ? (
                  <p className="encadre" role="status" style={{ margin: 0 }}>{t('Merci ! Votre avis sera publié après modération.')}</p>
                ) : (
                  <form className="panneau" onSubmit={envoyerAvis}>
                    <strong>{t('Ajouter un avis')}</strong>
                    <div className="puces" role="group" aria-label="Note">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" className="puce" aria-pressed={note === n} aria-label={`${n} sur 5`} onClick={() => setNote(n)}>{'★'.repeat(n)}</button>
                      ))}
                    </div>
                    <div className="champ"><label htmlFor="avis-texte">{t('Commentaire (facultatif, respectueux)')}</label>
                      <textarea id="avis-texte" value={texteAvis} onChange={(e) => setTexteAvis(e.target.value)} maxLength={600} />
                    </div>
                    <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne">
                      <button className="bouton petit" type="submit" disabled={etatAvis === 'envoi'}>{t('Publier mon avis')}</button>
                      {etatAvis && etatAvis !== 'envoi' ? <span className="erreur">{etatAvis}</span> : null}
                    </div>
                  </form>
                )}

                <div className="liste">
                  {avis.map((x) => (
                    <div key={x.id} style={{ borderTop: '1px solid var(--trait)', paddingTop: 10 }}>
                      <span className="etoile">{'★'.repeat(x.note)}</span>{' '}
                      <span className="discret">{new Date(x.cree_le).toLocaleDateString(langue === 'en' ? 'en-GB' : 'fr-FR')}</span>
                      {x.texte ? <p style={{ margin: '4px 0 0' }}>{x.texte}</p> : null}
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            {onglet === 'evenements' ? (
              evenements.length ? <div className="liste">{evenements.map((ev) => <LigneEvenement key={ev.id} evenement={ev} />)}</div>
                : <div className="vide">{t('Aucun événement publié.')}</div>
            ) : null}

            {onglet === 'medias' ? (
              photos.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                  {photos.map((p) => (
                    <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" aria-label={t('Agrandir la photo')}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 12, display: 'block' }} />
                    </a>
                  ))}
                </div>
              ) : <div className="vide"><Icone nom="media" taille={36} /><br />{t('Ce lieu n’a pas encore publié de photos.')}</div>
            ) : null}
          </div>

          <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {lieu.lat != null ? (
              <Carte lieux={branchesTriees.length ? branchesTriees : [lieu]} centre={{ lat: lieu.lat, lng: lieu.lng }} focusId={lieu.id} hauteur={260} afficherCentre={false} />
            ) : null}
            {branchesTriees.length > 1 ? (
              <div className="panneau" style={{ gap: 0 }}>
                <h2 style={{ fontSize: 18, marginBottom: 8 }}>{branchesTriees.length} {t('branches')} {lieu.organisation}</h2>
                {branchesTriees.map((b) => (
                  <Link key={b.id} href={`/lieu?id=${b.id}`} className="branche">
                    <span><strong>{b.nom}</strong><br /><span className="discret">{b.commune}{b.id === lieu.id ? ` · ${t('cette fiche')}` : ''}</span></span>
                    <span className="distance">{formatKm(b.distance_km)}</span>
                  </Link>
                ))}
                <p className="discret" style={{ margin: '10px 0 0' }}>{t('Distances depuis le centre de Kinshasa.')}</p>
              </div>
            ) : null}
          </aside>
        </div>
      </div>
      {feuille ? <FeuilleItineraire lieu={lieu} fermer={() => setFeuille(false)} /> : null}
    </>
  );
}

export default function PageLieu() {
  return (
    <Suspense fallback={<div className="conteneur section discret">…</div>}>
      <FicheLieu />
    </Suspense>
  );
}
