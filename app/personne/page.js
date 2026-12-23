'use client';

import EnteteProfil from '@/components/EnteteProfil';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { usePresences, libelleVu } from '@/lib/presence';
import { ilYa } from '@/lib/social';
import { bloquer, chargerFil, signaler } from '@/lib/social';
import { ouvrirConversation } from '@/lib/messagerie';
import { demanderAmi, repondreAmi, retirerAmi, profilVu } from '@/lib/amis';

function Fiche() {
  const params = useSearchParams();
  const id = params.get('id');
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [p, setP] = useState(null); // null = chargement, false = introuvable
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [posts, setPosts] = useState(null);
  const presences = usePresences(p && p.relation === 'amis' ? [id] : []);

  useEffect(() => { if (charge && !utilisateur) router.replace(`/connexion?retour=${encodeURIComponent(`/personne?id=${id}`)}`); }, [charge, utilisateur, router, id]);

  async function charger() {
    try { setP((await profilVu(id)) || false); } catch (e) { setInfo(e.message); setP(false); }
  }
  useEffect(() => { if (supabase && utilisateur && id) charger(); }, [utilisateur, id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Publications : seulement si le nom de la personne est visible (sinon ses publications anonymes seraient reliées à elle)
  useEffect(() => {
    if (!p || p.nom === 'Un fidèle') { setPosts([]); return; }
    chargerFil({ auteur: id, limite: 20 }).then((d) => setPosts(d.filter((x) => !x.lieu_id))).catch(() => setPosts([]));
  }, [p, id]);

  async function agir(fn) {
    setOccupe(true); setInfo('');
    try { await fn(); await charger(); } catch (e) { setInfo(e.message); }
    setOccupe(false);
  }
  async function ecrire() {
    try { window.location.href = `/conversation?id=${await ouvrirConversation(id)}`; } catch (e) { setInfo(e.message); }
  }
  async function signalerProfil() {
    const motif = window.prompt(t('Pourquoi signalez-vous ce profil ?'));
    if (motif === null) return;
    try { await signaler('profil', id, utilisateur.id, motif.trim()); window.alert(t('Merci, signalement envoyé.')); } catch (e) { window.alert(e.message); }
  }
  async function bloquerPersonne() {
    if (!window.confirm(t('Bloquer cette personne ? Vous ne verrez plus ses publications ni ses commentaires.'))) return;
    await bloquer(id, utilisateur.id);
    router.replace('/amis');
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || p === null) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (p === false) return <div className="conteneur section"><div className="vide">{t('Profil introuvable ou non disponible.')} <Link href="/communaute">{t('Retour à la Communauté')}</Link></div></div>;

  const soi = p.relation === 'soi';
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', paddingBottom: 40, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <EnteteProfil couverture={p.couverture_url} photo={p.photo_url} nom={p.nom === 'Un fidèle' ? t('Un fidèle') : p.nom} enLigne={!!(presences[id] && presences[id].en_ligne)}>
        <div style={{ display: 'grid', gap: 3, marginTop: 10 }}>
          <span><strong>{p.nb_amis}</strong> {p.nb_amis > 1 ? t('amis') : t('ami')}</span>
          {presences[id] && !presences[id].en_ligne ? <span className="discret" style={{ fontSize: 14 }}>{libelleVu(presences[id], t, ilYa, langue)}</span> : null}
        </div>
        {(p.fonction || p.eglise || p.ville) ? (
          <div className="panneau" style={{ display: 'grid', gap: 6, marginTop: 12 }}>
            <strong style={{ fontSize: 18 }}>{t('En un coup d’œil')}</strong>
            {p.fonction ? <span>💼 {p.fonction}</span> : null}
            {p.eglise ? <span>⛪ {p.lieu_id ? <Link href={`/lieu?id=${p.lieu_id}`}>{p.eglise}</Link> : p.eglise}</span> : null}
            {p.ville ? <span>📍 {p.ville}</span> : null}
          </div>
        ) : null}
      </EnteteProfil>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

      {soi ? (
        <div className="ligne"><Link className="bouton" href="/compte/profil">{t('Modifier mon profil')}</Link><Link className="bouton secondaire" href="/amis">{t('Mes amis')}</Link></div>
      ) : (
        <div className="ligne">
          {p.relation === 'aucune' ? <button type="button" className="bouton" disabled={occupe} onClick={() => agir(() => demanderAmi(id))}>{t('Ajouter')}</button> : null}
          {p.relation === 'envoyee' ? <button type="button" className="bouton secondaire" disabled={occupe} onClick={() => agir(() => retirerAmi(id))}>{t('Demande envoyée · Annuler')}</button> : null}
          {p.relation === 'recue' ? (
            <>
              <button type="button" className="bouton" disabled={occupe} onClick={() => agir(() => repondreAmi(id, true))}>{t('Accepter')}</button>
              <button type="button" className="bouton secondaire" disabled={occupe} onClick={() => agir(() => repondreAmi(id, false))}>{t('Refuser')}</button>
            </>
          ) : null}
          {p.relation === 'amis' ? <button type="button" className="bouton secondaire" disabled={occupe} onClick={() => { if (window.confirm(t('Retirer cet ami ?'))) agir(() => retirerAmi(id)); }}>{t('Amis ✓ · Retirer')}</button> : null}
          <button type="button" className="bouton secondaire" onClick={ecrire}>{t('Écrire')}</button>
          <button type="button" className="bouton secondaire" onClick={bloquerPersonne}>{t('Bloquer')}</button>
          <button type="button" className="bouton secondaire" onClick={signalerProfil}>{t('Signaler')}</button>
        </div>
      )}
      {info ? <span role="alert" className="discret">{info}</span> : null}

      {posts && posts.length ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>{t('Publications')}</h2>
          {posts.map((x) => (
            <Publication key={x.id} pub={x} utilisateur={utilisateur}
              onChange={(n) => setPosts((l) => l.map((y) => (y.id === n.id ? n : y)))}
              onRetire={(pid) => setPosts((l) => l.filter((y) => y.id !== pid))} />
          ))}
        </section>
      ) : null}
      </div>
    </div>
  );
}

export default function Personne() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Fiche /></Suspense>;
}
