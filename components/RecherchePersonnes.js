'use client';

import { IcWA } from '@/components/Icones';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLangue } from '@/lib/i18n';
import { Avatar } from '@/components/Publication';
import { rechercherPersonnes, demanderAmi } from '@/lib/amis';
import { ouvrirConversation } from '@/lib/messagerie';

// Recherche de profils dans la Communauté (profils publics, adultes)
export default function RecherchePersonnes() {
  const { t } = useLangue();
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [info, setInfo] = useState('');

  useEffect(() => {
    const texte = q.trim();
    if (texte.length < 2) { setRes(null); setInfo(''); return undefined; }
    let vivant = true;
    setOccupe(true);
    const id = setTimeout(() => {
      rechercherPersonnes(texte).then((d) => { if (vivant) { setRes(d); setInfo(''); } }).catch((e) => { if (vivant) { setRes([]); setInfo(e.message); } }).finally(() => { if (vivant) setOccupe(false); });
    }, 350);
    return () => { vivant = false; clearTimeout(id); };
  }, [q]);

  const majRelation = (id, relation) => setRes((l) => l.map((p) => (p.id === id ? { ...p, relation } : p)));
  async function ajouter(p) {
    setInfo('');
    try { const r = await demanderAmi(p.id); majRelation(p.id, r === 'acceptee' || r === 'amis' ? 'amis' : 'envoyee'); } catch (e) { setInfo(e.message); }
  }
  async function ecrire(p) {
    setInfo('');
    try { window.location.href = `/conversation?id=${await ouvrirConversation(p.id)}`; } catch (e) { setInfo(e.message); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ position: 'relative' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', opacity: 0.6, display: 'flex' }}><IcWA n="loupe" t={20} /></span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Rechercher une personne')} aria-label={t('Rechercher une personne')}
          style={{ width: '100%', border: '1px solid var(--trait)', borderRadius: 999, padding: '11px 16px 11px 40px', fontSize: 16, background: 'var(--surface)', color: 'var(--texte)' }} />
      </div>
      {res !== null ? (
        <div className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 10 }}>
          {occupe && !res.length ? <span className="discret">{t('Recherche…')}</span> : null}
          {!occupe && !res.length ? <span className="discret">{t('Aucun profil trouvé. Seuls les profils publics apparaissent.')}</span> : null}
          {res.map((p) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 2px' }}>
              <Link href={`/personne?id=${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, textDecoration: 'none', color: 'inherit' }}>
                <Avatar nom={p.nom} photo={p.photo_url} taille={48} />
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nom}</strong>
                  <span className="discret" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[p.eglise, p.ville, p.fonction].filter(Boolean).join(' · ')}</span>
                </span>
              </Link>
              {p.relation === 'aucune' ? <button type="button" className="bouton petit" onClick={() => ajouter(p)}>{t('Ajouter')}</button> : null}
              {p.relation === 'envoyee' ? <span className="discret" style={{ fontSize: 13 }}>{t('Demande envoyée')}</span> : null}
              {p.relation === 'recue' ? <Link className="bouton petit" href={`/personne?id=${p.id}`}>{t('Répondre')}</Link> : null}
              {p.relation === 'amis' ? <button type="button" className="bouton secondaire petit" onClick={() => ecrire(p)}>{t('Écrire')}</button> : null}
            </div>
          ))}
          {info ? <span role="alert" className="discret" style={{ fontSize: 12 }}>{info}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
