'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { Avatar } from '@/components/Publication';

export function Etoiles({ note, taille = 18 }) {
  return <span aria-label={`${note}/5`} style={{ color: '#F59E0B', fontSize: taille, letterSpacing: 1 }}>{[1, 2, 3, 4, 5].map((i) => (i <= Math.round(note) ? '★' : '☆')).join('')}</span>;
}

// Onglet « Avis » d'une page média : note moyenne, avis 1 à 5 étoiles, réponse du média
export default function AvisMedia({ mediaId, proprio, utilisateur, onResume }) {
  const { t, langue } = useLangue();
  const [liste, setListe] = useState(null);
  const [r, setR] = useState(null);
  const [note, setNote] = useState(0);
  const [texte, setTexte] = useState('');
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [rep, setRep] = useState({ id: null, texte: '' });

  const charger = useCallback(async () => {
    const [a, s] = await Promise.all([supabase.rpc('avis_media', { p_media: mediaId }), supabase.rpc('avis_resume', { p_media: mediaId })]);
    setListe(a.data || []);
    const res = (s.data && s.data[0]) || null;
    setR(res);
    if (onResume) onResume(res);
    const mien = (a.data || []).find((x) => utilisateur && x.auteur === utilisateur.id);
    if (mien) { setNote(mien.note); setTexte(mien.texte || ''); }
  }, [mediaId, utilisateur, onResume]);
  useEffect(() => { if (supabase) charger().catch(() => setListe([])); }, [charger]);

  const mien = liste && utilisateur ? liste.find((x) => x.auteur === utilisateur.id) : null;

  async function envoyer(e) {
    e.preventDefault(); setMsg('');
    if (!note) return setMsg(t('Choisissez une note de 1 à 5 étoiles.'));
    setOccupe(true);
    const x = await supabase.rpc('donner_avis', { p_media: mediaId, p_note: note, p_texte: texte });
    setOccupe(false);
    if (x.error) return setMsg(x.error.message.includes('propre page') ? t('Vous ne pouvez pas noter votre propre page.') : t('Envoi impossible. Le SQL 087 est-il lancé ?'));
    setMsg(t('Merci pour votre avis.'));
    charger();
  }
  async function retirer(a) {
    if (!window.confirm(t('Retirer cet avis ?'))) return;
    await supabase.rpc('retirer_avis', { p_avis: a.id });
    if (utilisateur && a.auteur === utilisateur.id) { setNote(0); setTexte(''); }
    charger();
  }
  async function repondre(e) {
    e.preventDefault();
    const x = await supabase.rpc('repondre_avis', { p_avis: rep.id, p_texte: rep.texte });
    if (x.error) return setMsg(t('Action impossible.'));
    setRep({ id: null, texte: '' });
    charger();
  }

  if (liste === null) return <div className="discret">{t('Chargement…')}</div>;
  const nb = r ? r.nb : 0;
  const barres = r ? [r.n5, r.n4, r.n3, r.n2, r.n1] : [0, 0, 0, 0, 0];

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="panneau" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{ textAlign: 'center', flex: 'none' }}>
          <div style={{ fontSize: 36, fontWeight: 800, lineHeight: 1 }}>{nb ? Number(r.moyenne).toLocaleString(langue === 'en' ? 'en' : 'fr', { minimumFractionDigits: 1 }) : '–'}</div>
          <Etoiles note={nb ? Number(r.moyenne) : 0} />
          <div className="discret" style={{ fontSize: 13 }}>{nb} {t(nb > 1 ? 'avis' : 'avis')}</div>
        </div>
        <div style={{ flex: 1, display: 'grid', gap: 3 }}>
          {barres.map((n, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span style={{ width: 10 }}>{5 - i}</span>
              <span style={{ flex: 1, height: 6, background: 'var(--trait, #e5e7eb)', borderRadius: 3, overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: nb ? `${(n / nb) * 100}%` : 0, background: '#F59E0B' }} /></span>
              <span style={{ width: 22, textAlign: 'right' }}>{n}</span>
            </div>
          ))}
        </div>
      </div>

      {!proprio ? (utilisateur ? (
        <form className="panneau" style={{ display: 'grid', gap: 8 }} onSubmit={envoyer}>
          <strong>{mien ? t('Modifier mon avis') : t('Donner mon avis')}</strong>
          <div role="radiogroup" aria-label={t('Note')} style={{ display: 'flex', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={note === i} aria-label={`${i}`} onClick={() => setNote(i)} style={{ background: 'none', border: 0, fontSize: 34, cursor: 'pointer', color: i <= note ? '#F59E0B' : '#9CA3AF', padding: 0 }}>{i <= note ? '★' : '☆'}</button>
            ))}
          </div>
          <textarea rows={3} maxLength={1000} placeholder={t('Votre avis (facultatif)')} value={texte} onChange={(e) => setTexte(e.target.value)} />
          <button type="submit" className="bouton" disabled={occupe}>{mien ? t('Mettre à jour') : t('Publier mon avis')}</button>
        </form>
      ) : <div className="vide"><Link href="/connexion">{t('Connectez-vous pour donner votre avis.')}</Link></div>) : null}
      {msg ? <span role="status" className="discret">{msg}</span> : null}

      {liste.length ? liste.map((a) => (
        <div key={a.id} className="panneau" style={{ display: 'grid', gap: 6 }}>
          <div className="ligne" style={{ gap: 10, alignItems: 'center' }}>
            <Avatar nom={a.nom} photo={a.photo_url} taille={40} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>{a.nom}</strong>
              <div><Etoiles note={a.note} taille={15} /> <span className="discret" style={{ fontSize: 12 }}>{ilYa(a.cree_le, langue)}</span></div>
            </div>
          </div>
          {a.texte ? <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{a.texte}</p> : null}
          {a.reponse ? (
            <div style={{ borderLeft: '3px solid #1877F2', paddingLeft: 10, display: 'grid', gap: 2 }}>
              <strong style={{ fontSize: 13 }}>{t('Réponse du média')}</strong>
              <span style={{ whiteSpace: 'pre-wrap' }}>{a.reponse}</span>
            </div>
          ) : null}
          <div className="ligne" style={{ gap: 12 }}>
            {proprio ? <button type="button" className="discret" style={{ background: 'none', border: 0, fontWeight: 700, cursor: 'pointer' }} onClick={() => setRep({ id: a.id, texte: a.reponse || '' })}>{a.reponse ? t('Modifier la réponse') : t('Répondre')}</button> : null}
            {a.peut_retirer ? <button type="button" className="discret" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => retirer(a)}>{t('Retirer')}</button> : null}
          </div>
          {rep.id === a.id ? (
            <form style={{ display: 'grid', gap: 6 }} onSubmit={repondre}>
              <textarea rows={2} maxLength={1000} placeholder={t('Répondre au nom du média…')} value={rep.texte} onChange={(e) => setRep({ ...rep, texte: e.target.value })} />
              <div className="ligne" style={{ gap: 8 }}>
                <button type="submit" className="bouton petit">{t('Envoyer')}</button>
                <button type="button" className="bouton secondaire petit" onClick={() => setRep({ id: null, texte: '' })}>{t('Annuler')}</button>
              </div>
            </form>
          ) : null}
        </div>
      )) : <div className="vide">{t('Aucun avis pour le moment.')}</div>}
    </div>
  );
}
