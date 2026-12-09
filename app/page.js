'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINSHASA } from '@/lib/outils';
import { ElementLieu, NonConfigure } from '@/components/Elements';

export default function Accueil() {
  const router = useRouter();
  const [texte, setTexte] = useState('');
  const [proches, setProches] = useState(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase
      .rpc('rechercher_lieux', { p_lat: KINSHASA.lat, p_lng: KINSHASA.lng, p_rayon_km: 15, p_limite: 6 })
      .then(({ data, error }) => {
        if (error) setErreur(error.message);
        setProches(data || []);
      });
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
          <h1>Votre lieu de culte, où que vous soyez.</h1>
          <p>
            Retrouvez votre communauté après un déménagement ou un voyage, et découvrez les églises, mosquées,
            synagogues et temples près de chez vous.
          </p>
          <form className="barre-recherche" role="search" onSubmit={chercher}>
            <label htmlFor="q" style={{ position: 'absolute', left: -9999 }}>Nom, communauté, quartier</label>
            <input id="q" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Nom, communauté, quartier, avenue…" />
            <button className="bouton jaune" type="submit">Rechercher</button>
          </form>
          <div className="raccourcis">
            <Link href="/recherche?religion=chr">Églises</Link>
            <Link href="/recherche?religion=isl">Mosquées</Link>
            <Link href="/recherche?religion=jud">Synagogues</Link>
            <Link href="/recherche?religion=hin">Temples</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="conteneur">
          <div className="ligne" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
            <h2 style={{ margin: 0 }}>Lieux de culte à Kinshasa</h2>
            <Link className="bouton secondaire petit" href="/recherche">Rechercher autour de moi</Link>
          </div>
          {!supabase ? (
            <NonConfigure />
          ) : erreur ? (
            <div className="encadre">Impossible de charger les lieux : {erreur}</div>
          ) : proches === null ? (
            <p className="discret">Chargement…</p>
          ) : proches.length === 0 ? (
            <div className="vide">
              Aucun lieu publié pour le moment. <Link href="/proposer">Proposez le premier</Link>.
            </div>
          ) : (
            <div className="liste">{proches.map((l) => <ElementLieu key={l.id} lieu={l} />)}</div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="conteneur">
          <h2>Comment ça marche</h2>
          <div className="etapes">
            <div className="etape"><span className="etape-num">1</span><strong>Cherchez</strong><span className="discret">Par nom, quartier, religion ou autour de vous, sur la carte.</span></div>
            <div className="etape"><span className="etape-num">2</span><strong>Vérifiez</strong><span className="discret">Le badge « Vérifié » confirme que les informations ont été contrôlées.</span></div>
            <div className="etape"><span className="etape-num">3</span><strong>Rejoignez</strong><span className="discret">Horaires, itinéraire, événements : retrouvez votre communauté.</span></div>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="conteneur">
          <div className="encadre" style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <span><strong>Un lieu manque ?</strong> Proposez-le : il sera vérifié par téléphone, documents puis visite avant publication.</span>
            <Link className="bouton petit" href="/proposer">Proposer un lieu</Link>
          </div>
        </div>
      </section>
    </>
  );
}
