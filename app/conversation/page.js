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
import { mesConversationsV2, messagesConversation, membresConversation, marquerLu, envoyerMessage, signalerMessage, supprimerMessage, quitterConversation, retirerMembre, luParAutres, photosDe, envoyerAudio, purgerAudios } from '@/lib/messagerie';
import { Avatar } from '@/components/Publication';
import { usePresences, libelleVu } from '@/lib/presence';
import MessageVocal from '@/components/MessageVocal';
import EnregistreurVocal from '@/components/EnregistreurVocal';

const LIEN = { background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', padding: 0, font: 'inherit' };

function Fil() {
  const params = useSearchParams();
  const id = params.get('id');
  const router = useRouter();
  const { t, langue, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [conv, setConv] = useState(null);
  const [messages, setMessages] = useState(null);
  const [membres, setMembres] = useState([]);
  const [voirMembres, setVoirMembres] = useState(false);
  const [texte, setTexte] = useState('');
  const [photo, setPhoto] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [info, setInfo] = useState('');
  const [photos, setPhotos] = useState({});
  const presences = usePresences(conv && conv.type === 'prive' ? [conv.autre] : []);
  const [lu, setLu] = useState(null);
  const [actif, setActif] = useState(null);
  const [reponse, setReponse] = useState(null);
  const bas = useRef(null);
  const dernier = useRef(0);

  useEffect(() => { if (charge && !utilisateur) router.replace(`/connexion?retour=${encodeURIComponent(`/conversation?id=${id}`)}`); }, [charge, utilisateur, router, id]);

  const charger = useCallback(async () => {
    if (!id) return;
    try {
      const [m, cs, vu] = await Promise.all([messagesConversation(id), mesConversationsV2(), luParAutres(id).catch(() => null)]);
      setMessages(m);
      setLu(vu);
      setConv(cs.find((c) => c.id === id) || false);
      if (m.length !== dernier.current) {
        dernier.current = m.length; marquerLu(id).catch(() => {});
        setTimeout(() => bas.current && bas.current.scrollIntoView({ block: 'end' }), 50);
      }
    } catch (e) { setInfo(e.message); setMessages((x) => x || []); }
  }, [id]);
  useEffect(() => {
    if (!supabase || !utilisateur || !id) return;
    membresConversation(id).then(async (ms) => { setMembres(ms); setPhotos(await photosDe(ms.map((x) => x.utilisateur))); }).catch(() => {});
  }, [utilisateur, id]);
  useEffect(() => {
    if (!supabase || !utilisateur || !id) return undefined;
    purgerAudios().catch(() => {});
    charger();
    const tm = setInterval(charger, 5000);
    return () => clearInterval(tm);
  }, [utilisateur, id, charger]);

  async function envoyer(e) {
    e.preventDefault();
    if (!texte.trim() && !photo) return;
    setEnvoi(true); setInfo('');
    try { await envoyerMessage({ conv: id, utilisateurId: utilisateur.id, texte: texte.trim(), photo, repondA: reponse ? reponse.id : null }); setTexte(''); setPhoto(null); setReponse(null); dernier.current = -1; await charger(); }
    catch (err) { setInfo(err.message); }
    setEnvoi(false);
  }
  async function envoyerVocal(blob, duree) {
    await envoyerAudio({ conv: id, utilisateurId: utilisateur.id, blob, duree });
    dernier.current = -1; await charger();
  }
  function citer(m) {
    setReponse({ id: m.id, nom: m.a_moi ? t('Vous') : m.auteur_nom, extrait: m.texte ? m.texte.slice(0, 100) : m.photo_url ? `📷 ${t('Photo')}` : `🎤 ${t('Message vocal')}` });
    setActif(null);
    setTimeout(() => { const el = document.getElementById('champ-message'); if (el) el.focus(); }, 50);
  }
  function allerAuMessage(mid) {
    const el = document.getElementById(`msg-${mid}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.style.transition = 'background .3s'; el.style.background = 'rgba(242,169,59,.25)';
    setTimeout(() => { el.style.background = ''; }, 1400);
  }
  function appeler() {
    window.dispatchEvent(new CustomEvent('mc-appeler', { detail: { conv: id, autreId: conv.autre, nom: conv.titre, photo: photos[conv.autre] || null } }));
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
          {conv ? <Avatar nom={conv.titre} photo={conv.type === 'prive' ? photos[conv.autre] : null} taille={40} enLigne={!!(conv.type === 'prive' && presences[conv.autre] && presences[conv.autre].en_ligne)} /> : null}
          <span style={{ display: 'flex', flexDirection: 'column' }}><h1 style={{ fontSize: 19 }}>{conv ? conv.titre : '…'}</h1>{conv && conv.type === 'prive' && presences[conv.autre] ? <span className="discret" style={{ fontSize: 12, color: presences[conv.autre].en_ligne ? '#16A34A' : undefined }}>{libelleVu(presences[conv.autre], t, ilYa, langue)}</span> : null}</span>
        </span>
        <span className="ligne">
          {conv && conv.type === 'prive' && conv.autre ? <button type="button" className="bouton secondaire petit" onClick={appeler} aria-label={t('Appel vocal')}>📞</button> : null}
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} aria-live="polite">
        {messages === null ? <p className="discret">{t('Chargement…')}</p> : messages.length ? (() => {
          const dernierMien = [...messages].reverse().find((x) => x.a_moi);
          return messages.map((m, k) => {
            const avant = messages[k - 1]; const apres = messages[k + 1];
            const memeAvant = avant && avant.auteur === m.auteur && new Date(m.cree_le) - new Date(avant.cree_le) < 5 * 60000;
            const memeApres = apres && apres.auteur === m.auteur && new Date(apres.cree_le) - new Date(m.cree_le) < 5 * 60000;
            const separe = !avant || new Date(m.cree_le) - new Date(avant.cree_le) > 30 * 60000;
            const groupe = conv && conv.type !== 'prive';
            const rond = 18; const coin = 5;
            const rayon = m.a_moi
              ? `${rond}px ${memeAvant ? coin : rond}px ${memeApres ? coin : rond}px ${rond}px`
              : `${memeAvant ? coin : rond}px ${rond}px ${rond}px ${memeApres ? coin : rond}px`;
            const vu = m.a_moi && dernierMien && dernierMien.id === m.id && lu && new Date(lu) >= new Date(m.cree_le);
            const Enveloppe = m.audio_etat ? 'div' : 'button';
            return (
              <div key={m.id} id={`msg-${m.id}`} style={{ display: 'flex', flexDirection: 'column', marginTop: memeAvant ? 0 : 8, borderRadius: 12 }}>
                {separe ? <span className="discret" style={{ alignSelf: 'center', fontSize: 12, margin: '8px 0' }}>{new Date(m.cree_le).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span> : null}
                {!m.a_moi && groupe && !memeAvant ? <span className="discret" style={{ fontSize: 12, marginLeft: 44, marginBottom: 2 }}>{m.auteur_nom}</span> : null}
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, justifyContent: m.a_moi ? 'flex-end' : 'flex-start' }}>
                  {!m.a_moi ? (memeApres ? <span style={{ width: 32, flex: 'none' }} /> : <Avatar nom={m.auteur_nom} photo={photos[m.auteur]} taille={32} />) : null}
                  {m.a_moi ? <button type="button" onClick={() => citer(m)} aria-label={t('Répondre')} style={{ background: 'none', border: 0, cursor: 'pointer', opacity: 0.45, fontSize: 16, padding: 4, alignSelf: 'center' }}>↩</button> : null}
                  <Enveloppe {...(m.audio_etat ? {} : { type: 'button', onClick: () => setActif(actif === m.id ? null : m.id), 'aria-label': t('Options du message') })}
                    style={{ maxWidth: '78%', textAlign: 'left', font: 'inherit', cursor: 'pointer', background: m.a_moi ? '#16348C' : 'var(--surface)', color: m.a_moi ? '#fff' : 'inherit', border: m.a_moi ? 0 : '1px solid var(--trait)', borderRadius: rayon, padding: m.photo_url && !m.texte ? 4 : '9px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {m.repond_a ? (
                      <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); allerAuMessage(m.repond_a); }} style={{ borderLeft: `3px solid ${m.a_moi ? '#F2A93B' : '#16348C'}`, background: m.a_moi ? 'rgba(255,255,255,.14)' : 'rgba(22,52,140,.08)', borderRadius: 8, padding: '4px 8px', fontSize: 13, display: 'flex', flexDirection: 'column', cursor: 'pointer' }}>
                        <strong style={{ fontSize: 12 }}>{m.rep_texte ? (m.rep_a_moi ? t('Vous') : m.rep_nom) : t('Message')}</strong>
                        <span style={{ opacity: 0.9, overflowWrap: 'anywhere' }}>{m.rep_texte || t('Message supprimé')}</span>
                      </span>
                    ) : null}
                    {m.photo_url ? <img src={m.photo_url} alt="" loading="lazy" decoding="async" style={{ maxWidth: '100%', borderRadius: 14 }} /> : null}
                    {m.texte ? <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.texte}</span> : null}
                    {m.audio_etat ? <MessageVocal message={m} moi={m.a_moi} onChange={charger} /> : null}
                  </Enveloppe>
                  {!m.a_moi ? <button type="button" onClick={() => citer(m)} aria-label={t('Répondre')} style={{ background: 'none', border: 0, cursor: 'pointer', opacity: 0.45, fontSize: 16, padding: 4, alignSelf: 'center' }}>↩</button> : null}
                </div>
                {actif === m.id ? (
                  <span className="discret" style={{ fontSize: 12, alignSelf: m.a_moi ? 'flex-end' : 'flex-start', marginLeft: m.a_moi ? 0 : 44, marginTop: 3 }}>
                    {new Date(m.cree_le).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} · {ilYa(m.cree_le, langue)} · <button type="button" onClick={() => citer(m)} style={LIEN}>{t('Répondre')}</button>
                    {m.a_moi ? <> · <button type="button" onClick={() => supprimer(m)} style={LIEN}>{t('Supprimer')}</button></>
                      : <> · <button type="button" onClick={() => signaler(m)} style={LIEN}>{t('Signaler')}</button>
                        {conv && conv.type === 'prive' ? <> · <button type="button" onClick={() => bloquerAutre(m)} style={LIEN}>{t('Bloquer')}</button></> : null}</>}
                  </span>
                ) : null}
                {vu ? <span className="discret" style={{ fontSize: 11, alignSelf: 'flex-end', marginTop: 2 }}>{t('Vu')}</span> : null}
              </div>
            );
          });
        })() : <div className="vide">{t('Aucun message. Écrivez le premier.')}</div>}
        <div ref={bas} />
      </div>
      {info ? <span role="status" className="discret">{info}</span> : null}

      {reponse ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderLeft: '3px solid #16348C', background: 'var(--surface)', borderRadius: 10, padding: '6px 10px', position: 'sticky', bottom: 126 }}>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', fontSize: 13 }}>
            <strong>{t('Réponse à')} {reponse.nom}</strong>
            <span className="discret" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{reponse.extrait}</span>
          </span>
          <button type="button" onClick={() => setReponse(null)} aria-label={t('Annuler')} style={{ background: 'none', border: 0, fontSize: 22, cursor: 'pointer', color: 'inherit' }}>×</button>
        </div>
      ) : null}
      <form onSubmit={envoyer} className="ligne" style={{ position: 'sticky', bottom: 70, background: 'var(--fond)', padding: '8px 0', alignItems: 'flex-end' }}>
        <label className="bouton secondaire petit" style={{ cursor: 'pointer' }} aria-label={t('Photo')}>
          <Icone nom="media" taille={18} />{photo ? ' ✓' : ''}
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} />
        </label>
        <EnregistreurVocal onEnvoyer={envoyerVocal} desactive={envoi} />
        <textarea id="champ-message" aria-label={t('Votre message')} value={texte} maxLength={2000} rows={1} placeholder={t('Votre message')} onChange={(e) => setTexte(e.target.value)} style={{ flex: 1, minWidth: 0, border: '1px solid var(--trait)', borderRadius: 22, padding: '10px 16px', fontSize: 16, background: 'var(--surface)', color: 'var(--texte)', resize: 'none' }} />
        <button className="bouton petit" type="submit" disabled={envoi || (!texte.trim() && !photo)}>{envoi ? '…' : t('Envoyer')}</button>
      </form>
    </div>
  );
}

export default function Conversation() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Fil /></Suspense>;
}
