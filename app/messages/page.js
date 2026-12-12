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
import { mesConversations, creerGroupe, rejoindreGroupe } from '@/lib/messagerie';

export default function Messages() {
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState('');
  const [nomGroupe, setNomGroupe] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/messages'); }, [charge, utilisateur, router]);

  const recharger = useCallback(async () => {
    try { setListe(await mesConversations()); setErreur(''); } catch (e) { setErreur(e.message); setListe((l) => l || []); }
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
      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">
          {liste.map((c) => (
            <Link key={c.id} href={`/conversation?id=${c.id}`} className="element" style={{ textDecoration: 'none' }}>
              <span className="date-bloc" style={{ display: 'grid', placeItems: 'center', height: 48, width: 48 }}><Icone nom={ICONE[c.type] || 'message'} /></span>
              <span className="element-info">
                <strong>{c.titre}</strong>
                <span className="discret" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 240 }}>{c.dernier_texte || t('Aucun message')} · {ilYa(c.dernier_le, langue)}</span>
              </span>
              {c.non_lus > 0 ? <span className="tag tag-ok" aria-label={`${c.non_lus} ${t('non lus')}`}>{c.non_lus}</span> : null}
            </Link>
          ))}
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
