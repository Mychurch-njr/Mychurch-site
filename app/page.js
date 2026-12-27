'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINSHASA } from '@/lib/outils';
import { CarteLieu, LigneEvenement, NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { VERSIONS, chargerChapitre, lirePref, nomLivre, versetDuJour } from '@/lib/bible';
import { lireCache, ecrireCache } from '@/lib/cache';
import ALaUne from '@/components/ALaUne';
import MediasEnAvant from '@/components/MediasEnAvant';
import PubsDefilantes from '@/components/PubsDefilantes';
import EglisesEnAvant from '@/components/EglisesEnAvant';
import StoriesBarre from '@/components/StoriesBarre';
import BandeauDirect from '@/components/BandeauDirect';

const TUILES = [
  { href: '/carte', texte: 'Carte', icone: 'pin', fond: '#16348C' },
  { href: '/communaute', texte: 'Communauté', icone: 'groupe', fond: '#F2A93B' },
  { href: '/evenements', texte: 'Événements', icone: 'calendrier', fond: '#2F5BD6' },
  { href: '/priere', texte: 'Prière', icone: 'priere', fond: '#C2410C' },
  { href: '/bible', texte: 'Bible', icone: 'livre', fond: '#F2A93B' },
  { href: '/musique', texte: 'Musique', icone: 'musique', fond: '#16348C' },
];

export default function Accueil() {
  const router = useRouter();
  const { t, langue } = useLangue();
  const [texte, setTexte] = useState('');
  const [proches, setProches] = useState(null);
  const [evts, setEvts] = useState(null);
  const [erreur, setErreur] = useState('');
  const [vdj, setVdj] = useState(null);

  // Première visite sur téléphone : écran de bienvenue
  useEffect(() => {
    try {
      if (window.innerWidth < 760 && !sessionStorage.getItem('mc_accueil')) router.replace('/bienvenue');
    } catch {}
  }, [router]);

  useEffect(() => {
    const version = lirePref('mc_bible_version', langue === 'en' ? 'web' : 'ls1910') === 'web' ? 'web' : 'ls1910';
    const r = versetDuJour();
    chargerChapitre(version, r.livre.nr, r.chapitre)
      .then((vs) => {
        const v = vs.find((x) => x.verset === r.verset);
        if (v) setVdj({ texte: v.texte, ref: `${nomLivre(r.livre, VERSIONS[version].langue)} ${r.chapitre}:${r.verset}`, court: VERSIONS[version].court, lien: `${r.livre.fr} ${r.chapitre}:${r.verset}` });
      })
      .catch(() => {});
  }, [langue]);

  useEffect(() => {
    if (!supabase) return;
    const c1 = lireCache('accueil:proches'); if (c1) setProches(c1);
    const c2 = lireCache('accueil:evts'); if (c2) setEvts(c2);
    supabase
      .rpc('rechercher_lieux', { p_lat: KINSHASA.lat, p_lng: KINSHASA.lng, p_rayon_km: 15, p_limite: 6 })
      .then(({ data, error }) => { if (error) setErreur(error.message); setProches(data || []); if (!error) ecrireCache('accueil:proches', data || []); });
    supabase
      .from('evenements')
      .select('id, titre, type, debut, lieu_id, lieux(nom, commune)')
      .gte('debut', new Date().toISOString())
      .order('debut')
      .limit(4)
      .then(({ data }) => { setEvts(data || []); if (data) ecrireCache('accueil:evts', data); });
  }, []);

  function chercher(e) {
    e.preventDefault();
    const q = texte.trim();
    router.push(q ? `/recherche?q=${encodeURIComponent(q)}` : '/recherche');
  }

  return (
    <>
      <section className="bandeau">
        <div className="conteneur">
          <h1>{t('Votre église, où que vous soyez.')}</h1>
          <form className="barre-recherche" role="search" onSubmit={chercher}>
            <Icone nom="recherche" />
            <label htmlFor="q" style={{ position: 'absolute', left: -9999 }}>Nom, communauté, quartier</label>
            <input id="q" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t('Rechercher une église…')} />
            <button className="bouton jaune petit" type="submit">{t('Rechercher')}</button>
          </form>
          <div className="proximite">
            <span className="ligne" style={{ gap: 6 }}><Icone nom="pin" taille={16} /> {t('À proximité de Kinshasa')}</span>
            <button type="button" onClick={() => router.push('/recherche?moi=1')}>{t('Autour de moi')}</button>
          </div>
          <div className="tuiles">
            {TUILES.map((tu) => (
              <Link key={tu.href} href={tu.href} className="tuile">
                <span className="tuile-icone" style={{ background: tu.fond }}><Icone nom={tu.icone} taille={26} /></span>
                {t(tu.texte)}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingBottom: 0 }}><div className="conteneur" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}><BandeauDirect /><StoriesBarre /></div></section>

      <PubsDefilantes />
      <EglisesEnAvant />
      <MediasEnAvant emplacement="accueil" />
      <ALaUne />

      <section className="section">
        <div className="conteneur">
          <div className="tete-section"><h2>{t('Lieux à proximité')}</h2><Link className="voir-tout" href="/recherche">{t('Voir tout ›')}</Link></div>
          {!supabase ? <NonConfigure /> : erreur ? (
            <div className="encadre">Impossible de charger les lieux : {erreur}</div>
          ) : proches === null ? <p className="discret">{t('Chargement…')}</p> : proches.length === 0 ? (
            <div className="vide">{t('Aucun lieu publié pour le moment.')} <Link href="/proposer">{t('Proposez le premier')}</Link>.</div>
          ) : <div className="grille-cartes">{proches.map((l) => <CarteLieu key={l.id} lieu={l} />)}</div>}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="conteneur">
          <div className="tete-section"><h2>{t('Événements à venir')}</h2><Link className="voir-tout" href="/evenements">{t('Voir tout ›')}</Link></div>
          {evts === null ? <p className="discret">{t('Chargement…')}</p> : evts.length === 0 ? (
            <div className="vide">{t('Aucun événement publié pour le moment.')}</div>
          ) : <div className="liste">{evts.map((e) => <LigneEvenement key={e.id} evenement={e} />)}</div>}
        </div>
      </section>

      {vdj ? (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="conteneur">
            <div className="encadre">
              <strong>{t('Verset du jour')}</strong>
              <p style={{ margin: '6px 0', fontSize: 16, lineHeight: 1.6 }}>« {vdj.texte} »</p>
              <Link href={`/bible?ref=${encodeURIComponent(vdj.lien)}`} className="voir-tout">{vdj.ref} ({vdj.court}) · {t('Lire le chapitre')}</Link>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="conteneur">
          <h2 style={{ marginBottom: 12 }}>{t('Comment ça marche')}</h2>
          <div className="etapes">
            <div className="etape"><span className="etape-num">1</span><strong>{t('Cherchez')}</strong><span className="discret">{t('Par nom, quartier, dénomination ou autour de vous, sur la carte.')}</span></div>
            <div className="etape"><span className="etape-num">2</span><strong>{t('Vérifiez')}</strong><span className="discret">{t('Le badge « Vérifié » confirme que les informations ont été contrôlées.')}</span></div>
            <div className="etape"><span className="etape-num">3</span><strong>{t('Rejoignez')}</strong><span className="discret">{t('Horaires, itinéraire, événements : retrouvez votre communauté.')}</span></div>
          </div>
          <div className="encadre ligne entre" style={{ marginTop: 16 }}>
            <span><strong>{t('Un lieu manque ?')}</strong> {t('Proposez-le : il sera vérifié avant publication.')}</span>
            <Link className="bouton petit" href="/proposer">{t('Proposer un lieu')}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
