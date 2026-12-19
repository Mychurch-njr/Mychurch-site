'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import Publication from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { useUtilisateur } from '@/lib/auth';
import { chargerFil } from '@/lib/social';
import { lienSur } from '@/lib/securite';

function Site() {
  const slug = useSearchParams().get('e');
  const { t, locale } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [m, setM] = useState(undefined);
  const [d, setD] = useState({ lieu: null, photos: [], equipe: [], evts: [], preds: [], pubs: [], docs: [] });

  useEffect(() => {
    if (!supabase || !slug) return;
    (async () => {
      const { data: ms } = await supabase.from('minisites').select('*').eq('slug', slug).maybeSingle();
      if (!ms) { setM(null); return; }
      setM(ms);
      const id = ms.lieu_id;
      const [l, ph, eq, ev, pr, dc, pb] = await Promise.all([
        supabase.from('lieux').select('id, nom, confession, denomination, ville, commune, quartier, avenue, horaires, presentation, statut, telephone').eq('id', id).maybeSingle(),
        supabase.from('photos_lieux').select('id, url').eq('lieu_id', id).order('cree_le').limit(12),
        supabase.from('responsables_eglise').select('*').eq('lieu_id', id).order('ordre'),
        supabase.from('evenements').select('id, titre, type, debut').eq('lieu_id', id).gte('debut', new Date().toISOString()).order('debut').limit(8),
        supabase.from('predications').select('*').eq('lieu_id', id).order('jour', { ascending: false }).limit(10),
        supabase.from('documents_lieux').select('id, titre, url').eq('lieu_id', id).order('cree_le', { ascending: false }).limit(10),
        chargerFil({ lieu: id, limite: 5 }).catch(() => []),
      ]);
      setD({ lieu: l.data, photos: ph.data || [], equipe: eq.data || [], evts: ev.data || [], preds: pr.data || [], docs: dc.data || [], pubs: pb || [] });
    })();
  }, [slug]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (m === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!m || !d.lieu) return <div className="conteneur section"><div className="vide">{t('Mini-site introuvable.')} <Link href="/">{t('Accueil')}</Link></div></div>;
  const { lieu } = d;
  const adresse = [lieu.avenue, lieu.quartier, lieu.commune, lieu.ville].filter(Boolean).join(', ');
  const bloc = { border: '1px solid var(--trait)', borderRadius: 18, padding: 14, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 8 };
  const titre = { fontSize: 20, color: m.couleur };
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: m.couleur, color: '#fff', padding: '32px 16px' }}>
        <div className="conteneur" style={{ maxWidth: 760 }}>
          <h1 style={{ fontSize: 30, color: '#fff' }}>{lieu.nom}</h1>
          <p style={{ margin: '6px 0 0', opacity: 0.9 }}>{[lieu.confession, lieu.denomination].filter(Boolean).join(' · ')}{adresse ? ` — ${adresse}` : ''}</p>
        </div>
      </header>
      <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {lieu.presentation ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{lieu.presentation}</p> : null}
        {lieu.horaires ? <div style={bloc}><h2 style={titre}>{t('Horaires des cultes')}</h2><span style={{ whiteSpace: 'pre-wrap' }}>{typeof lieu.horaires === 'string' ? lieu.horaires : JSON.stringify(lieu.horaires)}</span></div> : null}
        {m.histoire ? <div style={bloc}><h2 style={titre}>{t('Notre histoire')}</h2><span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.histoire}</span></div> : null}
        {m.vision || m.mission ? (
          <div style={bloc}>
            {m.vision ? <><h2 style={titre}>{t('Vision')}</h2><span style={{ whiteSpace: 'pre-wrap' }}>{m.vision}</span></> : null}
            {m.mission ? <><h2 style={titre}>{t('Mission')}</h2><span style={{ whiteSpace: 'pre-wrap' }}>{m.mission}</span></> : null}
          </div>
        ) : null}
        {d.equipe.length ? <div style={bloc}><h2 style={titre}>{t('Responsables')}</h2>{d.equipe.map((r) => <div key={r.id}><strong>{r.nom}</strong>{r.titre ? <span className="discret"> · {r.titre}</span> : null}{r.bio ? <div className="discret">{r.bio}</div> : null}</div>)}</div> : null}
        {d.photos.length ? (
          <div style={bloc}><h2 style={titre}>{t('Galerie')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>{d.photos.map((p) => <img key={p.id} src={p.url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 10 }} />)}</div>
          </div>
        ) : null}
        {d.evts.length ? <div style={bloc}><h2 style={titre}>{t('Cultes et événements à venir')}</h2>{d.evts.map((e) => <Link key={e.id} href={`/evenement?id=${e.id}`}><strong>{e.titre}</strong> <span className="discret">· {new Date(e.debut).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span></Link>)}</div> : null}
        {d.preds.length ? <div style={bloc}><h2 style={titre}>{t('Prédications et enseignements')}</h2>{d.preds.map((p) => <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><strong>{p.titre}</strong><span className="discret">{p.predicateur || ''} · {p.jour}</span><LecteurMedia url={p.url} titre={p.titre} /></div>)}</div> : null}
        {d.pubs.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><h2 style={titre}>{t('Actualités')}</h2>{d.pubs.map((p) => <Publication key={p.id} pub={p} utilisateur={utilisateur} onChange={() => {}} onRetire={() => {}} />)}</div> : null}
        {d.docs.length ? <div style={bloc}><h2 style={titre}>{t('Documents')}</h2>{d.docs.map((x) => <a key={x.id} href={lienSur(x.url)} target="_blank" rel="noopener noreferrer">{x.titre}</a>)}</div> : null}
        <div style={bloc}>
          <h2 style={titre}>{t('Contact')}</h2>
          {adresse ? <span>{adresse}</span> : null}
          <div className="ligne"><Link className="bouton" href={`/lieu?id=${lieu.id}`}>{t('Fiche sur MYCHURCH Kongo')}</Link></div>
        </div>
        <p className="discret" style={{ margin: 0, fontSize: 13 }}>{t('Mini-site hébergé gratuitement par MYCHURCH Kongo. Le contenu est publié sous la responsabilité de l’église.')}</p>
      </div>
    </div>
  );
}
export default function PageMiniSite() { return <Suspense fallback={null}><Site /></Suspense>; }
