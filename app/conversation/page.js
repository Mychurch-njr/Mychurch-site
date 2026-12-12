'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { ilYa, bloquer } from '@/lib/social';
import { mesConversations, messagesConversation, membresConversation, marquerLu, envoyerMessage, signalerMessage, supprimerMessage, quitterConversation, retirerMembre } from '@/lib/messagerie';

const LIEN = { background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', padding: 0, font: 'inherit' };

function Fil() {
  const params = useSearchParams();
  const id = params.get('id');
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [conv, setConv] = useState(null);
  const [messages, setMessages] = useState(null);
  const [membres, setMembres] = useState([]);
  const [voirMembres, setVoirMembres] = useState(false);
  const [texte, setTexte] = useState('');
  const [photo, setPhoto] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [info, setInfo] = useState('');
  const bas = useRef(null);
  const dernier = useRef(0);

  useEffect(() => { if (charge && !utilisateur) router.replace(`/connexion?retour=${encodeURIComponent(`/conversation?id=${id}`)}`); }, [charge, utilisateur, router, id]);

  const charger = useCallback(async () => {
    if (!id) return;
    try {
      const [m, cs] = await Promise.all([messagesConversation(id), mesConversations()]);
      setMessages(m);
      setConv(cs.find((c) => c.id === id) || false);
      if (m.length !== dernier.current) {
        dernier.current = m.length; marquerLu(id).catch(() => {});
        setTimeout(() => bas.current && bas.current.scrollIntoView({ block: 'end' }), 50);
      }
    } catch (e) { setInfo(e.message); setMessages((x) => x || []); }
  }, [id]);
  useEffect(() => {
    if (!supabase || !utilisateur || !id) return undefined;
    charger();
    const tm = setInterval(charger, 5000);
    return () => clearInterval(tm);
  }, [utilisateur, id, charger]);

  async function envoyer(e) {
    e.preventDefault();
    if (!texte.trim() && !photo) return;
    setEnvoi(true); setInfo('');
    try { await envoyerMessage({ conv: id, utilisateurId: utilisateur.id, texte: texte.trim(), photo }); setTexte(''); setPhoto(null); dernier.current = -1; await charger(); }
    catch (err) { setInfo(err.message); }
    setEnvoi(false);
  }
  async function signaler(m) {
    try { await signalerMessage(m.id, utilisateur.id); setInfo(t('Merci, le signalement a été enregistré.')); } catch (e) { setInfo(e.message); }
  }
  async function supprimer(m) { await supprimerMessage(m.id); charger(); }
  async function bloquerAutre(m) {
    if (!window.confirm(t('Bloquer cette personne ? Vous ne verrez plus ses publications ni ses commentaires.'))) return;
    await bloquer(m.auteur, utilisateur.id); setInfo(t('Personne bloquée.')); charger();
  }
  async function ouvrirMembres() {
    const ouvrir = !voirMembres;
    setVoirMembres(ouvrir);
    if (ouvrir) setMembres(await membresConversation(id));
  }
  async function quitter() {
    if (!window.confirm(t('Quitter cette conversation ?'))) return;
    await quitterConversation(id); router.replace('/messages');
  }
  async function retirer(u) {
    if (!window.confirm(t('Retirer ce membre ?'))) return;
    try { await retirerMembre(id, u); setMembres(await membresConversation(id)); } catch (e) { setInfo(e.message); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || !id) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (conv === false) return <div className="conteneur section"><div className="vide">{t('Conversation introuvable.')} <Link href="/messages">{t('Retour aux messages')}</Link></div></div>;
  const moiAdmin = membres.some((x) => x.utilisateur === utilisateur.id && x.role === 'admin');

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="ligne entre">
        <span className="ligne" style={{ gap: 8 }}>
          <Link className="rond" href="/messages" aria-label={t('Retour aux messages')}><Icone nom="retour" /></Link>
          <h1 style={{ fontSize: 20 }}>{conv ? conv.titre : '…'}</h1>
        </span>
        <span className="ligne">
          {conv && conv.type !== 'prive' ? <button type="button" className="bouton secondaire petit" onClick={ouvrirMembres}>{t('Membres')}</button> : null}
          <button type="button" className="bouton secondaire petit" onClick={quitter}>{t('Quitter')}</button>
        </span>
      </div>
      {conv && conv.type === 'groupe' && conv.code ? <div className="encadre">{t('Code d’invitation')} : <strong style={{ letterSpacing: 2 }}>{conv.code}</strong> — {t('partagez-le pour inviter quelqu’un.')}</div> : null}
      {voirMembres ? (
        <div className="liste">
          {membres.map((x) => (
            <div key={x.utilisateur} className="element">
              <span className="element-info"><strong>{x.nom}</strong><span className="discret">{x.role === 'admin' ? t('Administrateur') : t('Membre')}</span></span>
              {conv.type === 'groupe' && x.utilisateur !== utilisateur.id && moiAdmin ? <button type="button" className="bouton secondaire petit" onClick={() => retirer(x.utilisateur)}>{t('Retirer')}</button> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="liste" style={{ gap: 8 }} aria-live="polite">
        {messages === null ? <p className="discret">{t('Chargement…')}</p> : messages.length ? messages.map((m) => (
          <div key={m.id} style={{ alignSelf: m.a_moi ? 'flex-end' : 'flex-start', maxWidth: '85%', background: m.a_moi ? '#16348C' : 'var(--surface)', color: m.a_moi ? '#fff' : 'inherit', border: '1px solid var(--trait)', borderRadius: 16, padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {!m.a_moi && conv && conv.type !== 'prive' ? <strong style={{ fontSize: 13 }}>{m.auteur_nom}</strong> : null}
            {m.photo_url ? <img src={m.photo_url} alt="" loading="lazy" style={{ maxWidth: '100%', borderRadius: 10 }} /> : null}
            {m.texte ? <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.texte}</span> : null}
            <span style={{ fontSize: 11, opacity: 0.8 }}>
              {ilYa(m.cree_le, langue)}
              {m.a_moi ? <> · <button type="button" onClick={() => supprimer(m)} style={LIEN}>{t('Supprimer')}</button></>
                : <> · <button type="button" onClick={() => signaler(m)} style={LIEN}>{t('Signaler')}</button>
                  {conv && conv.type === 'prive' ? <> · <button type="button" onClick={() => bloquerAutre(m)} style={LIEN}>{t('Bloquer')}</button></> : null}</>}
            </span>
          </div>
        )) : <div className="vide">{t('Aucun message. Écrivez le premier.')}</div>}
        <div ref={bas} />
      </div>
      {info ? <span role="status" className="discret">{info}</span> : null}

      <form onSubmit={envoyer} className="ligne" style={{ position: 'sticky', bottom: 70, background: 'var(--fond)', padding: '8px 0', alignItems: 'flex-end' }}>
        <label className="bouton secondaire petit" style={{ cursor: 'pointer' }} aria-label={t('Photo')}>
          <Icone nom="media" taille={18} />{photo ? ' ✓' : ''}
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} />
        </label>
        <textarea aria-label={t('Votre message')} value={texte} maxLength={2000} rows={1} placeholder={t('Votre message')} onChange={(e) => setTexte(e.target.value)} style={{ flex: 1, minWidth: 0, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 16, background: 'var(--fond)', color: 'var(--texte)' }} />
        <button className="bouton petit" type="submit" disabled={envoi || (!texte.trim() && !photo)}>{envoi ? '…' : t('Envoyer')}</button>
      </form>
    </div>
  );
}

export default function Conversation() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Fil /></Suspense>;
}
