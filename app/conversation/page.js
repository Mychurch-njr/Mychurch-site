'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ilYa, bloquer } from '@/lib/social';
import { mesConversationsV2, messagesConversation, membresConversation, marquerLu, envoyerMessage, signalerMessage, supprimerMessage, quitterConversation, retirerMembre, luParAutres, photosDe, envoyerAudio, purgerAudios } from '@/lib/messagerie';
import { Avatar } from '@/components/Publication';
import { usePresences, libelleVu } from '@/lib/presence';
import { IcWA } from '@/components/Icones';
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
  const [menuTete, setMenuTete] = useState(false);
  const [enBas, setEnBas] = useState(true);
  const toucher = useRef(null);
  const bas = useRef(null);
  const dernier = useRef(0);

  useEffect(() => {
    const h = () => setEnBas(window.innerHeight + window.scrollY >= document.body.scrollHeight - 220);
    h(); window.addEventListener('scroll', h, { passive: true });
    return () => window.removeEventListener('scroll', h);
  }, []);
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
    setReponse({ id: m.id, nom: m.a_moi ? t('Vous') : m.auteur_nom, extrait: m.texte ? m.texte.slice(0, 100) : m.photo_url ? t('Photo') : t('Message vocal') });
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
  function appeler(video = false) {
    window.dispatchEvent(new CustomEvent('mc-appeler', { detail: { video, conv: id, autreId: conv.autre, nom: conv.titre, photo: photos[conv.autre] || null } }));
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
  const present = conv && conv.type === 'prive' ? presences[conv.autre] : null;
  const aTexte = !!(texte.trim() || photo);
  const jour = (d) => new Date(d).toDateString();
  const heure = (d) => new Date(d).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  // Glisser vers la droite sur un message pour y répondre (comme WhatsApp)
  const debutToucher = (e) => { const p = e.touches[0]; toucher.current = { x: p.clientX, y: p.clientY }; };
  const finToucher = (m) => (e) => {
    const d = toucher.current; toucher.current = null;
    if (!d) return;
    const p = e.changedTouches[0];
    if (p.clientX - d.x > 60 && Math.abs(p.clientY - d.y) < 35) citer(m);
  };

  return (
    <div className="conteneur section wa" style={{ maxWidth: 680, paddingBlock: 0 }}>
      <div className="wa-ecran">
        <div className="wa-tete">
          <Link className="wa-icone" href="/messages" aria-label={t('Retour aux messages')}><IcWA n="retour" t={24} /></Link>
          {conv ? <Avatar nom={conv.titre} photo={conv.type === 'prive' ? photos[conv.autre] : null} taille={40} enLigne={!!(present && present.en_ligne)} /> : null}
          <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
            <h1 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{conv ? conv.titre : '…'}</h1>
            {present ? <span style={{ fontSize: 12.5, color: present.en_ligne ? '#25D366' : 'var(--wa-meta)' }}>{libelleVu(present, t, ilYa, langue)}</span> : null}
          </span>
          {conv && conv.type === 'prive' && conv.autre ? <button type="button" className="wa-icone" onClick={() => appeler(true)} aria-label={t('Appel vidéo')}><IcWA n="video" t={26} /></button> : null}
          {conv && conv.type === 'prive' && conv.autre ? <button type="button" className="wa-icone" onClick={() => appeler(false)} aria-label={t('Appel vocal')}><IcWA n="telephone" t={22} /></button> : null}
          {conv && conv.type !== 'prive' ? <button type="button" className="bouton secondaire petit" onClick={ouvrirMembres}>{t('Membres')}</button> : null}
          <span style={{ position: 'relative' }}>
            <button type="button" className="wa-icone" onClick={() => setMenuTete(!menuTete)} aria-label={t('Options')}><IcWA n="plusVertical" t={24} /></button>
            {menuTete ? (
              <span style={{ position: 'absolute', right: 0, top: 44, zIndex: 30, background: 'var(--surface)', border: '1px solid var(--trait)', borderRadius: 12, boxShadow: '0 6px 20px rgba(0,0,0,.3)', padding: 6, minWidth: 170 }}>
                <button type="button" onClick={() => { setMenuTete(false); quitter(); }} style={{ ...LIEN, textDecoration: 'none', padding: '10px 12px', display: 'block', width: '100%', textAlign: 'left' }}>{t('Quitter')}</button>
              </span>
            ) : null}
          </span>
        </div>
        {conv && conv.type === 'groupe' && conv.code ? <div className="encadre" style={{ margin: 8 }}>{t('Code d’invitation')} : <strong style={{ letterSpacing: 2 }}>{conv.code}</strong> — {t('partagez-le pour inviter quelqu’un.')}</div> : null}
        {voirMembres ? (
          <div className="liste" style={{ padding: 8 }}>
            {membres.map((x) => (
              <div key={x.utilisateur} className="element">
                <span className="element-info"><strong>{x.nom}</strong><span className="discret">{x.role === 'admin' ? t('Administrateur') : t('Membre')}</span></span>
                {conv.type === 'groupe' && x.utilisateur !== utilisateur.id && moiAdmin ? <button type="button" className="bouton secondaire petit" onClick={() => retirer(x.utilisateur)}>{t('Retirer')}</button> : null}
              </div>
            ))}
          </div>
        ) : null}

        <div className="wa-fond" aria-live="polite">
          {messages === null ? <p className="discret">{t('Chargement…')}</p> : messages.length ? messages.map((m, k) => {
            const avant = messages[k - 1]; const apres = messages[k + 1];
            const memeAvant = avant && avant.auteur === m.auteur && jour(avant.cree_le) === jour(m.cree_le);
            const memeApres = apres && apres.auteur === m.auteur && jour(apres.cree_le) === jour(m.cree_le);
            const nouveauJour = !avant || jour(avant.cree_le) !== jour(m.cree_le);
            const groupe = conv && conv.type !== 'prive';
            const luParAutre = m.a_moi && lu && new Date(lu) >= new Date(m.cree_le);
            const Enveloppe = m.audio_etat ? 'div' : 'button';
            const photoSeule = m.photo_url && !m.texte && !m.repond_a;
            return (
              <div key={m.id} id={`msg-${m.id}`} style={{ display: 'flex', flexDirection: 'column', marginTop: memeAvant ? 0 : 6, borderRadius: 12 }}>
                {nouveauJour ? <span className="wa-date">{new Date(m.cree_le).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span> : null}
                {!m.a_moi && groupe && !memeAvant ? <span style={{ fontSize: 12.5, fontWeight: 700, color: '#06CF9C', marginLeft: 6, marginBottom: 1 }}>{m.auteur_nom}</span> : null}
                <div className={`wa-ligne ${m.a_moi ? 'moi' : ''}`} onTouchStart={debutToucher} onTouchEnd={finToucher(m)}>
                  <Enveloppe {...(m.audio_etat ? {} : { type: 'button', onClick: () => setActif(actif === m.id ? null : m.id), 'aria-label': t('Options du message') })}
                    className={`wa-bulle ${m.a_moi ? 'moi' : ''} ${!memeAvant ? 'queue' : ''} ${photoSeule ? 'photo' : ''}`}>
                    {m.repond_a ? (
                      <span role="button" tabIndex={0} className="wa-citation" onClick={(e) => { e.stopPropagation(); allerAuMessage(m.repond_a); }}>
                        <strong>{m.rep_texte ? (m.rep_a_moi ? t('Vous') : m.rep_nom) : t('Message')}</strong>
                        <span style={{ opacity: 0.85, overflowWrap: 'anywhere' }}>{m.rep_texte || t('Message supprimé')}</span>
                      </span>
                    ) : null}
                    {m.photo_url ? <img src={m.photo_url} alt="" loading="lazy" decoding="async" style={{ maxWidth: '100%', borderRadius: 7 }} /> : null}
                    {m.texte ? <span className="wa-texte"><TexteMsg texte={m.texte} /></span> : null}
                    {m.audio_etat ? <MessageVocal message={m} moi={m.a_moi} onChange={charger} /> : null}
                    <span className="wa-meta">{heure(m.cree_le)}{m.a_moi ? <span className={`wa-coches ${luParAutre ? 'lu' : ''}`} aria-label={luParAutre ? t('Vu') : t('Envoyé')}>{luParAutre ? '✓✓' : '✓'}</span> : null}</span>
                  </Enveloppe>
                </div>
                {actif === m.id ? (
                  <span className={`wa-options ${m.a_moi ? 'moi' : ''}`}>
                    {ilYa(m.cree_le, langue)} · <button type="button" onClick={() => citer(m)} style={LIEN}>{t('Répondre')}</button>
                    {m.a_moi ? <> · <button type="button" onClick={() => supprimer(m)} style={LIEN}>{t('Supprimer')}</button></>
                      : <> · <button type="button" onClick={() => signaler(m)} style={LIEN}>{t('Signaler')}</button>
                        {conv && conv.type === 'prive' ? <> · <button type="button" onClick={() => bloquerAutre(m)} style={LIEN}>{t('Bloquer')}</button></> : null}</>}
                  </span>
                ) : null}
              </div>
            );
          }) : <div className="vide" style={{ margin: 'auto' }}>{t('Aucun message. Écrivez le premier.')}</div>}
          <div ref={bas} />
        </div>
        {info ? <span role="status" className="discret" style={{ padding: '4px 12px' }}>{info}</span> : null}

        {reponse ? (
          <div className="wa-citation-barre">
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <strong style={{ color: '#06CF9C' }}>{reponse.nom}</strong>
              <span className="discret" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{reponse.extrait}</span>
            </span>
            <button type="button" onClick={() => setReponse(null)} aria-label={t('Annuler')} style={{ background: 'none', border: 0, fontSize: 22, cursor: 'pointer', color: 'inherit' }}>×</button>
          </div>
        ) : null}
        <form onSubmit={envoyer} className="wa-saisie" style={{ background: 'var(--wa-fond)' }}>
          <label className="wa-icone" style={{ cursor: 'pointer', alignSelf: 'center' }} aria-label={t('Photo')}><IcWA n="plus" t={26} />
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} />
          </label>
          <div className="wa-champ">
            <textarea id="champ-message" aria-label={t('Votre message')} value={texte} maxLength={2000} rows={1} placeholder={photo ? `📷 ${t('Photo')} ✓` : t('Votre message')} onChange={(e) => setTexte(e.target.value)} />
            <label className="wa-icone" style={{ cursor: 'pointer', width: 40, height: 40 }} aria-label={t('Photo')}><IcWA n="camera" t={22} />
              <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} />
            </label>
          </div>
          {aTexte ? <button className="wa-rond" type="submit" disabled={envoi} aria-label={t('Envoyer')}>{envoi ? '…' : <IcWA n="envoyer" t={22} />}</button>
            : <span className="wa-mic"><EnregistreurVocal onEnvoyer={envoyerVocal} desactive={envoi} /></span>}
        </form>
      </div>
      {!enBas ? <button type="button" className="wa-descendre" onClick={() => bas.current && bas.current.scrollIntoView({ behavior: 'smooth', block: 'end' })} aria-label={t('Descendre')}><IcWA n="bas" t={26} /></button> : null}
    </div>
  );
}

export default function Conversation() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Fil /></Suspense>;
}

// Les traces d'appel sont enregistrées avec un émoji : on les affiche avec une vraie icône
function TexteMsg({ texte }) {
  const m = /^(📞|📹) (.*)$/s.exec(texte);
  if (!m) return texte;
  const manque = /manqué|refusé/i.test(m[2]);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', background: manque ? '#DC2626' : 'rgba(255,255,255,.2)', color: '#fff' }}><IcWA n={m[1] === '📹' ? 'video' : 'telephone'} t={16} /></span>
      <span>{m[2]}</span>
    </span>
  );
}
