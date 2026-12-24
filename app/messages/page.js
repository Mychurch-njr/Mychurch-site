'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { mesConversationsV2, creerGroupe, rejoindreGroupe, photosDe, ouvrirConversation } from '@/lib/messagerie';
import { mesAmis } from '@/lib/amis';
import { Avatar } from '@/components/Publication';
import { usePresences } from '@/lib/presence';

export default function Messages() {
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');
  const [nomGroupe, setNomGroupe] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [photos, setPhotos] = useState({});
  const [filtre, setFiltre] = useState('');
  const [amis, setAmis] = useState([]);
  const presAmis = usePresences(amis.map((a) => a.id));
  useEffect(() => { if (supabase && utilisateur) mesAmis().then(setAmis).catch(() => {}); }, [utilisateur]);
  const enLigne = amis.filter((a) => presAmis[a.id] && presAmis[a.id].en_ligne);
  async function ecrireA(id) { try { router.push(`/conversation?id=${await ouvrirConversation(id)}`); } catch (e) { setMsg(e.message); } }
  const presences = usePresences((liste || []).filter((c) => c.type === 'prive').map((c) => c.autre));

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/messages'); }, [charge, utilisateur, router]);

  const recharger = useCallback(async () => {
    try {
      const l = await mesConversationsV2();
      setListe(l); setErreur('');
      photosDe(l.map((c) => c.autre)).then(setPhotos).catch(() => {});
    } catch (e) { setErreur(e.message); setListe((l) => l || []); }
  }, []);
  useEffect(() => {
    if (!supabase || !utilisateur) return undefined;
    recharger();
    const id = setInterval(recharger, 10000);
    return () => clearInterval(id);
  }, [utilisateur, recharger]);

  async function nouveauGroupe(e) {
    e.preventDefault(); setMsg('');
    if (nomGroupe.trim().length < 2) { setMsg(t('Donnez un nom au groupe (2 caractères minimum).')); return; }
    try { const id = await creerGroupe(nomGroupe); router.push(`/conversation?id=${id}`); } catch (err) { setMsg(err.message); }
  }
  async function rejoindre(e) {
    e.preventDefault(); setMsg('');
    if (!code.trim()) return;
    try { const id = await rejoindreGroupe(code); router.push(`/conversation?id=${id}`); } catch (err) { setMsg(err.message); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  const ICONE = { prive: 'profil', groupe: 'groupe', eglise: 'pin' };

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Messages')}</h1>
      {enLigne.length ? (
        <div style={{ display: 'flex', gap: 14, overflowX: 'auto', padding: '2px 2px 6px', scrollbarWidth: 'none' }} aria-label={t('Amis en ligne')}>
          {enLigne.map((a) => (
            <button key={a.id} type="button" onClick={() => ecrireA(a.id)} style={{ flex: 'none', width: 64, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <Avatar nom={a.nom} photo={a.photo_url} taille={56} enLigne />
              <span style={{ fontSize: 12, maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{(a.nom || '').split(' ')[0]}</span>
            </button>
          ))}
        </div>
      ) : null}
      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      {liste && liste.length ? (
        <input type="search" aria-label={t('Rechercher une conversation')} placeholder={t('Rechercher une conversation')} value={filtre} onChange={(e) => setFiltre(e.target.value)}
          style={{ border: '1px solid var(--trait)', borderRadius: 22, padding: '10px 16px', fontSize: 16, background: 'var(--surface)', color: 'var(--texte)' }} />
      ) : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {liste.filter((c) => !filtre.trim() || (c.titre || '').toLowerCase().includes(filtre.trim().toLowerCase())).map((c) => {
            const nonLu = c.non_lus > 0;
            return (
              <Link key={c.id} href={`/conversation?id=${c.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 6px', textDecoration: 'none', color: 'inherit', borderRadius: 14 }}>
                {c.type === 'prive' ? <Avatar nom={c.titre} photo={photos[c.autre]} taille={56} enLigne={!!(presences[c.autre] && presences[c.autre].en_ligne)} /> : (
                  <span className="avatar" style={{ width: 56, height: 56, flex: 'none' }}><Icone nom={ICONE[c.type] || 'message'} taille={26} /></span>
                )}
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  <strong style={{ fontWeight: nonLu ? 800 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.titre}</strong>
                  <span className={nonLu ? '' : 'discret'} style={{ fontWeight: nonLu ? 700 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 14 }}>
                    {c.dernier_texte || t('Aucun message')} · {ilYa(c.dernier_le, langue)}
                  </span>
                </span>
                {nonLu ? <span aria-label={`${c.non_lus} ${t('non lus')}`} style={{ minWidth: 22, height: 22, borderRadius: 11, background: '#2F5BD6', color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', padding: '0 6px', flex: 'none' }}>{c.non_lus}</span> : null}
              </Link>
            );
          })}
        </div>
      ) : <div className="vide">{t('Aucune conversation. Écrivez à quelqu’un depuis la Communauté, à une église depuis sa fiche, ou créez un groupe.')}</div>}

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Groupes privés')}</h2>
        <form onSubmit={nouveauGroupe} className="ligne">
          <input aria-label={t('Nom du groupe')} placeholder={t('Nom du nouveau groupe')} value={nomGroupe} maxLength={80} onChange={(e) => setNomGroupe(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          <button className="bouton petit" type="submit">{t('Créer')}</button>
        </form>
        <form onSubmit={rejoindre} className="ligne">
          <input aria-label={t('Code d’invitation')} placeholder={t('Code d’invitation (6 caractères)')} value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ flex: 1, minWidth: 0 }} />
          <button className="bouton secondaire petit" type="submit">{t('Rejoindre')}</button>
        </form>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}
      </section>
    </div>
  );
}
