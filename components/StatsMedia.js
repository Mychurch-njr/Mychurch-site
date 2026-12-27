'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

function Carte({ valeur, nom }) {
  return <div className="panneau" style={{ textAlign: 'center', padding: 12 }}><div style={{ fontSize: 26, fontWeight: 800 }}>{valeur}</div><div className="discret" style={{ fontSize: 13 }}>{nom}</div></div>;
}

// Statistiques d'une page média (propriétaire et analyste)
export default function StatsMedia({ mediaId }) {
  const { t } = useLangue();
  const [jours, setJours] = useState(28);
  const [s, setS] = useState(undefined);

  useEffect(() => {
    if (!supabase) return;
    setS(undefined);
    supabase.rpc('stats_media', { p_media: mediaId, p_jours: jours }).then(({ data, error }) => setS(error ? null : data), () => setS(null));
  }, [mediaId, jours]);

  if (s === undefined) return <div className="discret">{t('Chargement…')}</div>;
  if (s === null) return <div className="vide">{t('Statistiques indisponibles. Le SQL 089 est-il lancé ?')}</div>;
  const heures = s.heures || [];
  const maxH = Math.max(1, ...heures);
  const semaines = s.abonnes_par_semaine || [];
  const maxS = Math.max(1, ...semaines);
  const meilleureHeure = heures.length && Math.max(...heures) > 0 ? heures.indexOf(Math.max(...heures)) : null;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="ligne" style={{ gap: 6 }}>
        {[7, 28, 90].map((j) => <button key={j} type="button" className={`bouton petit ${jours === j ? '' : 'secondaire'}`} onClick={() => setJours(j)}>{j} {t('jours')}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
        <Carte valeur={s.vues} nom={t('Vues des contenus')} />
        <Carte valeur={s.portee} nom={t('Personnes touchées')} />
        <Carte valeur={s.abonnes} nom={t('Abonnés')} />
        <Carte valeur={`+${s.abonnes_semaine}`} nom={t('Abonnés gagnés (7 jours)')} />
      </div>

      <div className="panneau" style={{ display: 'grid', gap: 6 }}>
        <strong>{t('Abonnés gagnés par semaine')}</strong>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 90 }}>
          {semaines.map((n, i) => (
            <div key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
              <div style={{ height: Math.max(3, (n / maxS) * 60), background: '#1877F2', borderRadius: 4, marginBottom: 2 }} />
              {n}<div className="discret" style={{ fontSize: 11 }}>{i === semaines.length - 1 ? t('Cette semaine') : `−${semaines.length - 1 - i} ${t('sem.')}`}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="panneau" style={{ display: 'grid', gap: 6 }}>
        <strong>{t('Meilleurs contenus')}</strong>
        {(s.meilleurs || []).length ? s.meilleurs.map((x) => (
          <div key={x.id} style={{ display: 'grid', gap: 2 }}>
            <Link href={`/article?id=${x.id}`} style={{ fontWeight: 600 }}>{x.titre}</Link>
            <span className="discret" style={{ fontSize: 13 }}>👁 {x.vues} · 👥 {x.portee} · 👍 {x.reactions} · 💬 {x.commentaires}</span>
          </div>
        )) : <span className="discret">{t('Pas encore de contenu publié.')}</span>}
      </div>

      <div className="panneau" style={{ display: 'grid', gap: 6 }}>
        <strong>{t('Villes des lecteurs')}</strong>
        {(s.villes || []).length ? s.villes.map((v) => <div key={v.ville} className="ligne entre"><span>{v.ville}</span><strong>{v.n}</strong></div>) : <span className="discret">{t('Pas encore de données.')}</span>}
      </div>

      <div className="panneau" style={{ display: 'grid', gap: 6 }}>
        <strong>{t('Heures de lecture')}{meilleureHeure !== null ? ` · ${t('pic à')} ${meilleureHeure} h` : ''}</strong>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 70 }}>
          {heures.map((n, h) => <div key={h} title={`${h} h : ${n}`} style={{ flex: 1, height: Math.max(2, (n / maxH) * 64), background: h === meilleureHeure ? '#F59E0B' : '#1877F2', borderRadius: 2 }} />)}
        </div>
        <div className="ligne entre discret" style={{ fontSize: 11 }}><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>
        <span className="discret" style={{ fontSize: 12 }}>{t('Heure de Kinshasa. Une vue = une personne connectée qui ouvre un article, une fois par jour ; l’équipe n’est pas comptée.')}</span>
      </div>
    </div>
  );
}
