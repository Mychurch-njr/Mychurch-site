'use client';

import Link from 'next/link';
import { RELIGIONS, formatKm, initiales, adresse, jourMois, quand, note1 } from '@/lib/outils';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';

export function Statut({ statut }) {
  const { t } = useLangue();
  if (statut === 'verifie') return <span className="tag tag-ok">{t('✓ Vérifié')}</span>;
  if (statut === 'en_attente') return <span className="tag tag-attente">{t('Vérification en cours')}</span>;
  return null;
}

export function PointReligion({ religion }) {
  const r = RELIGIONS[religion] || RELIGIONS.chr;
  return <span className="point" style={{ background: r.couleur }} aria-hidden="true" />;
}

export function Note({ note, nb }) {
  const { t } = useLangue();
  if (note == null) return null;
  return (
    <span>
      <span className="etoile">★ {note1(note)}</span>
      {nb != null ? <span className="discret"> ({nb} {t('avis')})</span> : null}
    </span>
  );
}

// Ligne de résultat (liste de recherche, favoris)
export function ElementLieu({ lieu, action }) {
  const { t } = useLangue();
  const r = RELIGIONS[lieu.religion_id] || RELIGIONS.chr;
  return (
    <div className="element">
      <Link href={`/lieu?id=${lieu.id}`} style={{ display: 'contents', color: 'inherit', textDecoration: 'none' }}>
        <span className="vignette" style={lieu.photo_url ? { background: `center / cover no-repeat url("${lieu.photo_url}"), ${r.couleur}` } : { background: r.couleur }}>{lieu.photo_url ? null : initiales(lieu.nom)}</span>
        <span className="element-info">
          <strong>{lieu.nom}</strong>
          <span className="discret"><PointReligion religion={lieu.religion_id} /> {[lieu.confession || r.nom, lieu.distance_km != null ? formatKm(lieu.distance_km) : null].filter(Boolean).join(' · ')}</span>
          <span className="discret">{lieu.quartier || lieu.commune || adresse(lieu)}</span>
          <span className="ligne"><Note note={lieu.note_moyenne} />{lieu.statut === 'verifie' ? <span className="tag tag-ok">{t('✓ Vérifié')}</span> : null}</span>
        </span>
      </Link>
      {action || <Icone nom="chevron" />}
    </div>
  );
}

// Grande carte (accueil)
export function CarteLieu({ lieu }) {
  const r = RELIGIONS[lieu.religion_id] || RELIGIONS.chr;
  return (
    <Link href={`/lieu?id=${lieu.id}`} className="carte-lieu">
      <div className="carte-lieu-image" style={{ background: lieu.photo_url ? `center / cover no-repeat url("${lieu.photo_url}"), ${r.couleur}` : `linear-gradient(135deg, ${r.couleur}, ${r.couleur}AA)` }}>{lieu.photo_url ? null : initiales(lieu.nom)}</div>
      <div className="carte-lieu-corps">
        <div className="carte-lieu-ligne"><strong>{lieu.nom}</strong>{lieu.statut === 'verifie' ? <span className="verifie-icone"><Icone nom="verifie" taille={18} /></span> : null}</div>
        <div className="carte-lieu-ligne discret">
          <span><PointReligion religion={lieu.religion_id} /> {lieu.confession || r.nom}{lieu.distance_km != null ? ` · ${formatKm(lieu.distance_km)}` : ''}</span>
          <Note note={lieu.note_moyenne} />
        </div>
      </div>
    </Link>
  );
}

export function LigneEvenement({ evenement, action }) {
  const { locale, t } = useLangue();
  const { jour, mois } = jourMois(evenement.debut, locale);
  const lieu = evenement.lieux;
  return (
    <div className="element">
      <Link href={`/evenement?id=${evenement.id}`} style={{ display: 'contents', color: 'inherit', textDecoration: 'none' }}>
        <span className="date-bloc"><b>{jour}</b><span>{mois}</span></span>
        <span className="element-info">
          <strong>{evenement.titre}</strong>
          <span className="discret">{quand(evenement.debut, locale)}{evenement.type ? ` · ${t(evenement.type)}` : ''}</span>
          {lieu ? <span className="discret">{lieu.nom}{lieu.commune ? ` · ${lieu.commune}` : ''}</span> : null}
        </span>
      </Link>
      {action || <Icone nom="chevron" />}
    </div>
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
