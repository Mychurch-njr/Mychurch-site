'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { lireCache, ecrireCache } from '@/lib/cache';
import { ilYa } from '@/lib/social';
import EncartPub from '@/components/EncartPub';

const ETIQ = { sponsorise: 'Sponsorisé', annonce: 'Annonce', publication: 'Église', musique: 'Musique', clip: 'Clip', opportunite: 'Opportunité' };
const COULEUR = { sponsorise: '#C2410C', annonce: '#F2A93B', publication: '#2F5BD6', musique: '#16348C', clip: '#C2410C', opportunite: '#0E7C66' };

async function recuperer() {
  const [spo, fil, ann, med, opp] = await Promise.all([
    supabase.rpc('publications_sponsorisees', { p_limite: 3 }).then((r) => (r.error ? [] : r.data || []), () => []),
    supabase.rpc('fil_publications', { p_limite: 15 }).then((r) => r.data || [], () => []),
    supabase.from('annonces').select('id, titre, texte, cree_le, lieu_id, lieux(nom)').order('cree_le', { ascending: false }).limit(6).then((r) => r.data || [], () => []),
    supabase.from('medias').select('id, type, titre, artiste, pochette, cree_le').order('cree_le', { ascending: false }).limit(4).then((r) => r.data || [], () => []),
    supabase.rpc('fil_opportunites', { p_type: null, p_pour_moi: false, p_limite: 4, p_avant: null }).then((r) => r.data || [], () => []),
  ]);
  spo.forEach((p) => supabase.rpc('compter_sponsor', { p_publication: p.id, p_evenement: 'vue' }).then(() => {}, () => {}));
  const el = [];
  const sponsorises = spo.map((p) => ({
    k: `s${p.id}`, genre: 'sponsorise', date: p.cree_le, href: `/publication?id=${p.id}`, titre: p.lieu_nom || p.auteur_nom || 'MYCHURCH Kongo',
    texte: p.texte, image: p.photo_url, pid: p.id,
  }));
  fil.filter((p) => p.lieu_id && !spo.some((s) => s.id === p.id)).slice(0, 6).forEach((p) => el.push({
    k: `p${p.id}`, genre: 'publication', date: p.cree_le, href: `/publication?id=${p.id}`, titre: p.lieu_nom || 'Église',
    texte: p.texte, image: p.photo_url,
  }));
  ann.forEach((a) => el.push({
    k: `a${a.id}`, genre: 'annonce', date: a.cree_le, href: `/lieu?id=${a.lieu_id}`, titre: a.titre,
    texte: a.texte, sous: a.lieux && a.lieux.nom,
  }));
  med.forEach((m) => el.push({
    k: `m${m.id}`, genre: m.type === 'clip' ? 'clip' : 'musique', date: m.cree_le, href: '/musique', titre: m.titre,
    texte: m.artiste, image: m.pochette,
  }));
  opp.forEach((o) => el.push({
    k: `o${o.id}`, genre: 'opportunite', date: o.publie_le, href: `/opportunite?id=${o.id}`, titre: o.titre,
    texte: [o.organisation, o.endroit].filter(Boolean).join(' · '),
  }));
  // Les sponsorisées passent toujours en premier, pour tous les comptes
  return [...sponsorises, ...el.filter((e) => e.date).sort((x, y) => new Date(y.date) - new Date(x.date)).slice(0, 10 - sponsorises.length)];
}

export default function ALaUne() {
  const { t, langue } = useLangue();
  const [liste, setListe] = useState(() => lireCache('accueil:une'));

  const charger = useCallback(() => {
    if (!supabase) return;
    recuperer().then((l) => { setListe(l); ecrireCache('accueil:une', l); }).catch(() => {});
  }, []);

  useEffect(() => {
    charger();
    const quandVisible = () => { if (document.visibilityState === 'visible') charger(); };
    document.addEventListener('visibilitychange', quandVisible);
    const minuteur = setInterval(quandVisible, 60000);
    return () => { document.removeEventListener('visibilitychange', quandVisible); clearInterval(minuteur); };
  }, [charger]);

  if (!supabase) return null;
  const items = liste || [];

  return (
    <section className="section" style={{ paddingTop: 0 }}>
      <div className="conteneur">
        <div className="tete-section"><h2>{t('À la une')}</h2><Link className="voir-tout" href="/communaute">{t('Voir tout ›')}</Link></div>
        {liste === null ? <p className="discret">{t('Chargement…')}</p> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {items.length === 0 ? <div className="vide">{t('Rien de nouveau pour le moment.')}</div> : null}
            {items.map((e, i) => (
              <div key={e.k} style={{ display: 'contents' }}>
                <Link href={e.href} className="element" onClick={() => { if (e.pid) supabase.rpc('compter_sponsor', { p_publication: e.pid, p_evenement: 'clic' }).then(() => {}, () => {}); }} style={{ textDecoration: 'none', color: 'inherit', display: 'flex', gap: 12, alignItems: 'stretch' }}>
                  {e.image ? <img src={e.image} alt="" loading="lazy" decoding="async" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 12, flex: '0 0 auto' }} /> : null}
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 }}>
                    <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
                      <span style={{ background: COULEUR[e.genre], color: '#fff', borderRadius: 999, padding: '2px 8px', fontWeight: 700 }}>{t(ETIQ[e.genre])}</span>
                      <span className="discret">{ilYa(e.date, langue)}</span>
                    </span>
                    <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.titre}{e.sous ? ` · ${e.sous}` : ''}</strong>
                    {e.texte ? <span className="discret" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{e.texte}</span> : null}
                  </span>
                </Link>
                {i === 2 ? <EncartPub /> : null}
              </div>
            ))}
            {items.length > 0 && items.length <= 2 ? <EncartPub /> : null}
            {items.length === 0 ? <EncartPub /> : null}
          </div>
        )}
      </div>
    </section>
  );
}
