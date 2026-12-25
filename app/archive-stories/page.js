'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import PhotoAgrandie from '@/components/PhotoAgrandie';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';

// Archive privée de mes stories (visible par moi seul)
export default function ArchiveStories() {
  const { t, langue } = useLangue();
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [actif, setActif] = useState(true);
  const [msg, setMsg] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace(`/connexion?retour=${encodeURIComponent('/archive-stories')}`); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('mes_stories_toutes').then((r) => setListe(r.error ? [] : (r.data || []).filter((x) => x.expiree)), () => setListe([]));
    supabase.rpc('archive_stories_active').then((r) => { if (!r.error) setActif(r.data !== false); }, () => {});
  }, [utilisateur]);

  async function basculer(v) {
    setActif(v); setMsg('');
    const r = await supabase.rpc('definir_archive_stories', { p_actif: v });
    if (r.error) { setMsg(r.error.message); setActif(!v); }
  }
  async function supprimer(s) {
    if (!window.confirm(s.a_la_une ? t('Cette story est « à la une » : elle en sera aussi retirée. Supprimer ?') : t('Supprimer cette story de l’archive ?'))) return;
    const r = await supabase.rpc('supprimer_story', { p_id: s.id });
    if (r.error) { setMsg(r.error.message); return; }
    setListe((l) => (l || []).filter((x) => x.id !== s.id));
  }
  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  const urls = (liste || []).map((x) => x.url);
  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t('Archive des stories')}</h1>
      <p className="discret" style={{ margin: 0 }}>{t('Vos stories expirées sont gardées ici, en privé. Vous seul les voyez. Les 200 plus récentes sont conservées.')}</p>
      <label className="panneau" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <input type="checkbox" checked={actif} onChange={(e) => basculer(e.target.checked)} />
        <span><strong>{t('Archivage automatique')}</strong><br /><span className="discret" style={{ fontSize: 13 }}>{t('Si vous le désactivez, les prochaines stories seront supprimées après 24 h (sauf celles « à la une »).')}</span></span>
      </label>
      {msg ? <p role="alert" style={{ margin: 0 }}>{msg}</p> : null}
      {liste === null ? <div className="discret">{t('Chargement…')}</div>
        : liste.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {liste.map((s, k) => (
              <div key={s.id} style={{ position: 'relative' }}>
                <PhotoAgrandie src={s.url} groupe={urls} index={k} style={{ display: 'block' }}>
                  <img src={s.url} alt="" loading="lazy" decoding="async" style={{ width: '100%', aspectRatio: '9 / 16', objectFit: 'cover', borderRadius: 10, display: 'block' }} />
                </PhotoAgrandie>
                <span style={{ position: 'absolute', left: 4, bottom: 4, background: 'rgba(0,0,0,.6)', color: '#fff', borderRadius: 6, padding: '1px 6px', fontSize: 11 }}>{ilYa(s.cree_le, langue)}{s.a_la_une ? ' ⭐' : ''}</span>
                <button type="button" aria-label={t('Supprimer')} onClick={() => supprimer(s)} style={{ position: 'absolute', top: 4, right: 4, border: 0, borderRadius: '50%', width: 26, height: 26, background: 'rgba(0,0,0,.65)', color: '#fff', cursor: 'pointer' }}>×</button>
              </div>
            ))}
          </div>
        ) : <div className="vide">{t('Aucune story archivée pour le moment.')}</div>}
    </div>
  );
}
