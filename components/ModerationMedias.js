'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import AdminMediaConfiance from '@/components/AdminMediaConfiance';
import { TYPES_MEDIA, CATEGORIES_ARTICLE } from '@/lib/actualites';

// Administration : validation des espaces médias et modération des articles
export default function ModerationMedias() {
  const [medias, setMedias] = useState([]);
  const [articles, setArticles] = useState([]);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const [m, a] = await Promise.all([
      supabase.from('organes_media').select('*').order('cree_le', { ascending: false }).limit(50),
      supabase.from('articles').select('id, titre, resume, categorie, statut, note_admin, organes_media(nom)').eq('statut', 'en_attente').order('cree_le').limit(50),
    ]);
    if (m.error) { setMsg('Exécutez d’abord le fichier SQL 023 dans Supabase.'); return; }
    setMedias(m.data || []); setArticles(a.data || []);
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function media(x, maj) {
    const { error } = await supabase.from('organes_media').update({ ...maj, note_admin: (notes[x.id] || '').trim() || x.note_admin }).eq('id', x.id);
    if (error) setMsg(error.message); else charger();
  }
  async function article(x, statut) {
    if (statut === 'refuse' && !(notes[x.id] || '').trim()) { setMsg('Indiquez la raison du refus.'); return; }
    const maj = { statut, note_admin: (notes[x.id] || '').trim() || null };
    if (statut === 'publie') maj.publie_le = new Date().toISOString();
    const { error } = await supabase.from('articles').update(maj).eq('id', x.id);
    if (error) setMsg(error.message); else charger();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg ? <span role="alert" className="discret">{msg}</span> : null}
      <h3 style={{ fontSize: 16 }}>Espaces médias ({medias.filter((x) => x.statut === 'en_attente').length} à valider)</h3>
      <div className="liste">
        {medias.map((x) => (
          <div key={x.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <span className="element-info"><strong>{x.nom}</strong><span className="discret">{TYPES_MEDIA[x.type]} · {x.statut}{x.de_confiance ? ' · de confiance' : ''}</span>
              {x.description ? <span>{x.description}</span> : null}{x.site_url ? <a href={x.site_url} target="_blank" rel="noopener noreferrer">{x.site_url}</a> : null}</span>
            <input aria-label="Message" placeholder="Message au média (facultatif)" value={notes[x.id] || ''} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} />
            <div className="ligne" style={{ flexWrap: 'wrap' }}>
              {x.statut !== 'approuve' ? <button type="button" className="bouton petit" onClick={() => media(x, { statut: 'approuve' })}>Approuver</button> : null}
              {x.statut !== 'suspendu' ? <button type="button" className="bouton secondaire petit" onClick={() => media(x, { statut: 'suspendu' })}>Suspendre</button> : null}
              <button type="button" className="bouton secondaire petit" onClick={() => media(x, { de_confiance: !x.de_confiance })}>{x.de_confiance ? 'Retirer « de confiance »' : 'Marquer de confiance'}</button>
            </div>
          </div>
        ))}
        {medias.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun espace média.</p> : null}
      </div>
      <h3 style={{ fontSize: 16 }}>Articles à modérer ({articles.length})</h3>
      <div className="liste">
        {articles.map((x) => (
          <div key={x.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <span className="element-info"><strong>{x.titre}</strong><span className="discret">{x.organes_media ? x.organes_media.nom : ''} · {CATEGORIES_ARTICLE[x.categorie]}</span>{x.resume ? <span>{x.resume}</span> : null}{x.note_admin ? <span className="discret">{x.note_admin}</span> : null}</span>
            <input aria-label="Raison" placeholder="Raison (obligatoire pour refuser)" value={notes[x.id] || ''} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} />
            <div className="ligne" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="bouton petit" onClick={() => article(x, 'publie')}>Publier</button>
              <button type="button" className="bouton secondaire petit" onClick={() => article(x, 'refuse')}>Refuser</button>
            </div>
          </div>
        ))}
        {articles.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucun article en attente.</p> : null}
      </div>
      <AdminMediaConfiance medias={medias} />
    </div>
  );
}
