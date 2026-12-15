'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { Avatar } from '@/components/Publication';
import { suggestionsPersonnes, ouvrirConversation } from '@/lib/messagerie';

const CLE = 'mc-suggestions-masquees';
const lireMasquees = () => { try { return JSON.parse(localStorage.getItem(CLE) || '[]'); } catch (e) { return []; } };

// « Personnes que vous pouvez connaître » : bandeau défilant façon réseau social
export default function SuggestionsPersonnes() {
  const { t } = useLangue();
  const [liste, setListe] = useState(null);
  const [masquees, setMasquees] = useState([]);
  const [encore, setEncore] = useState(false);
  const [info, setInfo] = useState('');
  const PAGE = 12;

  useEffect(() => { setMasquees(lireMasquees()); }, []);
  useEffect(() => {
    suggestionsPersonnes(PAGE, 0).then((d) => { setListe(d); setEncore(d.length === PAGE); }).catch(() => setListe([]));
  }, []);

  const plus = useCallback(async () => {
    try { const d = await suggestionsPersonnes(PAGE, liste.length); setListe((l) => [...l, ...d]); setEncore(d.length === PAGE); } catch (e) { setEncore(false); }
  }, [liste]);

  function masquer(id) {
    const n = [...masquees, id];
    setMasquees(n);
    try { localStorage.setItem(CLE, JSON.stringify(n.slice(-300))); } catch (e) { /* stockage indisponible */ }
  }
  async function ecrire(p) {
    setInfo('');
    try { window.location.href = `/conversation?id=${await ouvrirConversation(p.id)}`; } catch (e) { setInfo(e.message); }
  }

  const visibles = (liste || []).filter((p) => !masquees.includes(p.id));
  if (!liste || !visibles.length) return null;

  return (
    <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '14px 0 14px 14px' }} aria-label={t('Personnes que vous pouvez connaître')}>
      <h2 style={{ fontSize: 17, margin: 0 }}>{t('Personnes que vous pouvez connaître')}</h2>
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingRight: 14, scrollSnapType: 'x proximity', WebkitOverflowScrolling: 'touch' }}>
        {visibles.map((p) => (
          <div key={p.id} style={{ flex: 'none', width: 158, border: '1px solid var(--trait)', borderRadius: 14, padding: '14px 10px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, position: 'relative', scrollSnapAlign: 'start', background: 'var(--surface)' }}>
            <button type="button" onClick={() => masquer(p.id)} aria-label={t('Ne plus suggérer')} style={{ position: 'absolute', top: 4, right: 6, border: 0, background: 'none', color: 'var(--discret)', fontSize: 20, lineHeight: 1, cursor: 'pointer' }}>×</button>
            <Avatar nom={p.nom} photo={p.photo_url} taille={76} />
            <strong style={{ textAlign: 'center', fontSize: 15, overflowWrap: 'anywhere' }}>{p.nom}</strong>
            <span className="discret" style={{ fontSize: 12, textAlign: 'center', minHeight: 32, overflowWrap: 'anywhere' }}>
              {p.meme_eglise ? t('Même église') : p.meme_ville ? t('Même ville') : p.eglise || p.ville || p.fonction || ''}
            </span>
            <button type="button" className="bouton petit" style={{ width: '100%' }} onClick={() => ecrire(p)}>{t('Écrire')}</button>
          </div>
        ))}
        {encore ? <button type="button" className="bouton secondaire petit" style={{ flex: 'none', alignSelf: 'center' }} onClick={plus}>{t('Voir plus')}</button> : null}
      </div>
      {info ? <span role="alert" className="discret">{info}</span> : null}
    </section>
  );
}
