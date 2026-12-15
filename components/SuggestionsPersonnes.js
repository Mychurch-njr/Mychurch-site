'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { Avatar } from '@/components/Publication';
import Link from 'next/link';
import { suggestionsPersonnes, ouvrirConversation } from '@/lib/messagerie';
import { demanderAmi } from '@/lib/amis';

const CLE = 'mc-suggestions-masquees';
const lireMasquees = () => { try { return JSON.parse(localStorage.getItem(CLE) || '[]'); } catch (e) { return []; } };

// « Personnes que vous pouvez connaître » : bandeau défilant façon réseau social
export default function SuggestionsPersonnes() {
  const { t } = useLangue();
  const [liste, setListe] = useState(null);
  const [masquees, setMasquees] = useState([]);
  const [encore, setEncore] = useState(false);
  const [info, setInfo] = useState('');
  const [envoyees, setEnvoyees] = useState([]);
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
  async function ajouter(p) {
    setInfo('');
    try { await demanderAmi(p.id); setEnvoyees((l) => [...l, p.id]); } catch (e) { setInfo(e.message); }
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
            <Link href={`/personne?id=${p.id}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textDecoration: 'none', color: 'inherit' }}>
              <Avatar nom={p.nom} photo={p.photo_url} taille={76} />
              <strong style={{ textAlign: 'center', fontSize: 15, overflowWrap: 'anywhere' }}>{p.nom}</strong>
            </Link>
            <span className="discret" style={{ fontSize: 12, textAlign: 'center', minHeight: 32, overflowWrap: 'anywhere' }}>
              {p.meme_eglise ? t('Même église') : p.meme_ville ? t('Même ville') : p.eglise || p.ville || p.fonction || ''}
            </span>
            <button type="button" className="bouton petit" style={{ width: '100%' }} disabled={envoyees.includes(p.id)} onClick={() => ajouter(p)}>{envoyees.includes(p.id) ? t('Demande envoyée') : t('Ajouter')}</button>
            <button type="button" className="bouton secondaire petit" style={{ width: '100%' }} onClick={() => ecrire(p)}>{t('Écrire')}</button>
          </div>
        ))}
        {encore ? <button type="button" className="bouton secondaire petit" style={{ flex: 'none', alignSelf: 'center' }} onClick={plus}>{t('Voir plus')}</button> : null}
      </div>
      {info ? <span role="alert" className="discret">{info}</span> : null}
    </section>
  );
}
