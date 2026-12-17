'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { Avatar } from '@/components/Publication';
import SuggestionsPersonnes from '@/components/SuggestionsPersonnes';
import { useLangue } from '@/lib/i18n';
import { mesAmis, demandesRecues, repondreAmi } from '@/lib/amis';
import { usePresences, libelleVu } from '@/lib/presence';
import { ilYa } from '@/lib/social';

export default function Amis() {
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [amis, setAmis] = useState(null);
  const [demandes, setDemandes] = useState([]);
  const [filtre, setFiltre] = useState('');
  const presences = usePresences((amis || []).map((a) => a.id));
  const [info, setInfo] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/amis'); }, [charge, utilisateur, router]);

  const recharger = useCallback(async () => {
    try { const [a, d] = await Promise.all([mesAmis(), demandesRecues()]); setAmis(a); setDemandes(d); } catch (e) { setInfo(e.message); setAmis((x) => x || []); }
  }, []);
  useEffect(() => { if (supabase && utilisateur) recharger(); }, [utilisateur, recharger]);

  async function repondre(d, ok) {
    try { await repondreAmi(d.id, ok); await recharger(); } catch (e) { setInfo(e.message); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  const visibles = (amis || []).filter((a) => !filtre.trim() || a.nom.toLowerCase().includes(filtre.trim().toLowerCase()));

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Amis')}</h1>
      {info ? <span role="alert" className="discret">{info}</span> : null}

      {demandes.length ? (
        <section className="panneau" style={{ gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>{t('Demandes d’amis')} ({demandes.length})</h2>
          {demandes.map((d) => (
            <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Link href={`/personne?id=${d.id}`}><Avatar nom={d.nom} photo={d.photo_url} taille={56} /></Link>
              <span style={{ flex: 1, minWidth: 0 }}><Link href={`/personne?id=${d.id}`} style={{ textDecoration: 'none', color: 'inherit' }}><strong>{d.nom}</strong></Link></span>
              <button type="button" className="bouton petit" onClick={() => repondre(d, true)}>{t('Accepter')}</button>
              <button type="button" className="bouton secondaire petit" onClick={() => repondre(d, false)}>{t('Refuser')}</button>
            </div>
          ))}
        </section>
      ) : null}

      <SuggestionsPersonnes />

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Mes amis')}{amis ? ` (${amis.length})` : ''}</h2>
        {amis && amis.length ? <input type="search" aria-label={t('Rechercher un ami')} placeholder={t('Rechercher un ami')} value={filtre} onChange={(e) => setFiltre(e.target.value)} style={{ border: '1px solid var(--trait)', borderRadius: 22, padding: '10px 16px', fontSize: 16, background: 'var(--surface)', color: 'var(--texte)' }} /> : null}
        {amis === null ? <p className="discret">{t('Chargement…')}</p> : visibles.length ? visibles.map((a) => (
          <Link key={a.id} href={`/personne?id=${a.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit', padding: '6px 0' }}>
            <Avatar nom={a.nom} photo={a.photo_url} taille={52} enLigne={!!(presences[a.id] && presences[a.id].en_ligne)} />
            <span style={{ display: 'flex', flexDirection: 'column' }}><strong>{a.nom}</strong>{presences[a.id] ? <span style={{ fontSize: 13, color: presences[a.id].en_ligne ? '#16A34A' : undefined }} className={presences[a.id].en_ligne ? '' : 'discret'}>{libelleVu(presences[a.id], t, ilYa, langue)}</span> : a.ville ? <span className="discret" style={{ fontSize: 13 }}>{a.ville}</span> : null}</span>
          </Link>
        )) : <div className="vide">{amis && amis.length ? t('Aucun résultat.') : t('Pas encore d’amis. Ajoutez des personnes depuis les suggestions ou la Communauté.')}</div>}
      </section>
    </div>
  );
}
