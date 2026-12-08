import Link from 'next/link';
import { RELIGIONS, formatKm, initiales, adresse } from '@/lib/outils';

export function Statut({ statut }) {
  if (statut === 'verifie') return <span className="tag tag-ok">✓ Vérifié</span>;
  if (statut === 'en_attente') return <span className="tag tag-attente">Vérification en cours</span>;
  return null;
}

export function PointReligion({ religion }) {
  const r = RELIGIONS[religion] || RELIGIONS.aut;
  return <span className="point" style={{ background: r.couleur }} aria-hidden="true" />;
}

export function ElementLieu({ lieu }) {
  const r = RELIGIONS[lieu.religion_id] || RELIGIONS.aut;
  return (
    <Link href={`/lieu/${lieu.id}`} className="element">
      <span className="vignette" style={{ background: r.couleur }}>{initiales(lieu.nom)}</span>
      <span className="element-info">
        <strong>{lieu.nom}</strong>
        <span className="discret">
          <PointReligion religion={lieu.religion_id} /> {[lieu.confession, lieu.denomination].filter(Boolean).join(' · ') || r.nom}
        </span>
        <span className="discret">{adresse(lieu)}</span>
        <span className="ligne"><Statut statut={lieu.statut} />{lieu.organisation ? <span className="tag">{lieu.organisation}</span> : null}</span>
      </span>
      {lieu.distance_km != null ? <span className="distance">{formatKm(lieu.distance_km)}</span> : null}
    </Link>
  );
}

export function NonConfigure() {
  return (
    <div className="encadre">
      <strong>Base de données non reliée.</strong> Renseignez <code>NEXT_PUBLIC_SUPABASE_URL</code> et{' '}
      <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (voir le fichier LISEZMOI.md).
    </div>
  );
}
