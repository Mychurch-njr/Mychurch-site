'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';

const PAR_PAGE = 15;
const CATEGORIES = [['demande', 'Demande de prière'], ['intercession', 'Intercession'], ['action_de_grace', 'Action de grâce']];

function CartePriere({ p, utilisateur, onChange, onRetire }) {
  const { t, langue } = useLangue();
  const [temoigner, setTemoigner] = useState(false);
  const [texteT, setTexteT] = useState('');
  const [msg, setMsg] = useState('');

  async function soutenir() {
    if (!utilisateur) { window.location.href = '/connexion?retour=/priere'; return; }
    if (p.soutenu) await supabase.from('prieres_soutiens').delete().eq('priere_id', p.id).eq('utilisateur', utilisateur.id);
    else await supabase.from('prieres_soutiens').insert({ priere_id: p.id, utilisateur: utilisateur.id });
    onChange({ ...p, soutenu: !p.soutenu, nb_soutiens: p.nb_soutiens + (p.soutenu ? -1 : 1) });
  }
  async function exaucer(e) {
    e.preventDefault();
    const { error } = await supabase.from('prieres').update({ exaucee: true, temoignage: texteT.trim() || null }).eq('id', p.id);
    if (error) { setMsg(error.message); return; }
    onChange({ ...p, exaucee: true, temoignage: texteT.trim() || null }); setTemoigner(false);
  }
  async function supprimer() {
    if (!window.confirm(t('Supprimer ce sujet de prière ?'))) return;
    await supabase.from('prieres').delete().eq('id', p.id);
    onRetire(p.id);
  }
  async function signaler() {
    if (!utilisateur) { window.location.href = '/connexion?retour=/priere'; return; }
    await supabase.from('prieres_signalements').insert({ priere_id: p.id, utilisateur: utilisateur.id });
    setMsg(t('Merci, le signalement a été enregistré.'));
  }

  return (
    <article className="publication">
      <div className="ligne entre">
        <strong>{p.anonyme && !p.a_moi ? t('Anonyme') : p.auteur_nom}{p.anonyme && p.a_moi ? ` (${t('Anonyme')})` : ''}</strong>
        <span className="discret">{ilYa(p.cree_le, langue)}</span>
      </div>
      <span className="discret">{t(CATEGORIES.find((c) => c[0] === p.categorie)?.[1] || 'Demande de prière')}{p.lieu_nom ? ` · ${p.lieu_nom}` : ''}{p.exaucee ? ` · ✅ ${t('Prière exaucée')}` : ''}</span>
      <p className="publication-texte">{p.texte}</p>
      {p.exaucee && p.temoignage ? <div className="encadre"><strong>{t('Témoignage')}</strong><p className="publication-texte" style={{ marginTop: 6 }}>{p.temoignage}</p></div> : null}
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={`bouton petit ${p.soutenu ? '' : 'secondaire'}`} aria-pressed={p.soutenu} onClick={soutenir}>🙏 {p.soutenu ? t('J’ai prié') : t('Je prie pour cela')} · {p.nb_soutiens}</button>
        {p.a_moi && !p.exaucee ? <button type="button" className="bouton secondaire petit" onClick={() => setTemoigner(!temoigner)}>{t('Marquer comme exaucée')}</button> : null}
        {p.a_moi ? <button type="button" className="bouton secondaire petit" onClick={supprimer}>{t('Supprimer')}</button>
          : <button type="button" className="bouton secondaire petit" onClick={signaler}>{t('Signaler')}</button>}
      </div>
      {temoigner ? (
        <form onSubmit={exaucer} className="ligne" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <textarea value={texteT} onChange={(e) => setTexteT(e.target.value)} maxLength={1000} placeholder={t('Votre témoignage (facultatif)')} style={{ minHeight: 70, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 15, background: 'var(--fond)', color: 'var(--texte)' }} />
          <button className="bouton petit" type="submit">{t('Enregistrer')}</button>
        </form>
      ) : null}
      {msg ? <span role="status" className="discret">{msg}</span> : null}
    </article>
  );
}

export default function Priere() {
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [onglet, setOnglet] = useState('tous');
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [erreur, setErreur] = useState('');
  const [texte, setTexte] = useState('');
  const [categorie, setCategorie] = useState('demande');
  const [anonyme, setAnonyme] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState('');

  const parametres = useCallback((avant) => ({
    p_limite: PAR_PAGE, p_avant: avant || null, p_lieu: null,
    p_mes: onglet === 'mes', p_exaucees: onglet === 'exaucees',
  }), [onglet]);

  const recharger = useCallback(async () => {
    if (!supabase) return;
    setErreur('');
    const { data, error } = await supabase.rpc('fil_prieres', parametres(null));
    if (error) { setErreur(error.message); setListe([]); return; }
    setListe(data || []); setEncore((data || []).length === PAR_PAGE);
  }, [parametres]);
  useEffect(() => { if (charge) { setListe(null); recharger(); } }, [charge, recharger, utilisateur]);

  async function plus() {
    const { data } = await supabase.rpc('fil_prieres', parametres(liste[liste.length - 1].cree_le));
    setListe([...liste, ...(data || [])]); setEncore((data || []).length === PAR_PAGE);
  }

  async function envoyer(e) {
    e.preventDefault();
    if (!texte.trim()) return;
    setEnvoi(true); setMsg('');
    const { error } = await supabase.from('prieres').insert({ auteur: utilisateur.id, texte: texte.trim(), categorie, anonyme });
    if (error) setMsg(error.message);
    else { setTexte(''); setAnonyme(false); setCategorie('demande'); await recharger(); }
    setEnvoi(false);
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  const ONGLETS = [['tous', 'Sujets de prière'], ['exaucees', 'Exaucées'], ...(utilisateur ? [['mes', 'Mon historique']] : [])];

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Espace de prière')}</h1>
      <p className="discret" style={{ margin: 0 }}>{t('Partagez un sujet de prière et priez pour les autres. Vous pouvez rester anonyme.')}</p>

      {utilisateur ? (
        <form onSubmit={envoyer} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label htmlFor="sujet" style={{ position: 'absolute', left: -9999 }}>{t('Votre sujet de prière')}</label>
          <textarea id="sujet" value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={1000} placeholder={t('Pour quoi souhaitez-vous qu’on prie ?')} style={{ minHeight: 90, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 15, background: 'var(--fond)', color: 'var(--texte)' }} />
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            <select aria-label={t('Catégorie')} value={categorie} onChange={(e) => setCategorie(e.target.value)} style={{ minHeight: 38 }}>
              {CATEGORIES.map(([k, nom]) => <option key={k} value={k}>{t(nom)}</option>)}
            </select>
            <label className="ligne" style={{ gap: 6 }}><input type="checkbox" checked={anonyme} onChange={(e) => setAnonyme(e.target.checked)} /> {t('Rester anonyme')}</label>
            <button className="bouton petit" type="submit" disabled={envoi || !texte.trim()} style={{ marginLeft: 'auto' }}>{envoi ? '…' : t('Partager')}</button>
          </div>
          {msg ? <span role="alert" className="discret">{msg}</span> : null}
        </form>
      ) : charge ? (
        <div className="encadre ligne entre"><span>{t('Connectez-vous pour partager un sujet et prier pour les autres.')}</span><Link className="bouton petit" href="/connexion?retour=/priere">{t('Se connecter')}</Link></div>
      ) : null}

      <div className="ligne" role="tablist" style={{ flexWrap: 'wrap' }}>
        {ONGLETS.map(([k, nom]) => <button key={k} type="button" role="tab" aria-selected={onglet === k} className={`bouton petit ${onglet === k ? '' : 'secondaire'}`} onClick={() => setOnglet(k)}>{t(nom)}</button>)}
      </div>

      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">
          {liste.map((p) => (
            <CartePriere key={p.id} p={p} utilisateur={utilisateur}
              onChange={(n) => setListe(liste.map((x) => (x.id === n.id ? n : x)))}
              onRetire={(id) => setListe(liste.filter((x) => x.id !== id))} />
          ))}
          {encore ? <button type="button" className="bouton secondaire" onClick={plus}>{t('Voir plus')}</button> : null}
        </div>
      ) : <div className="vide">{t('Aucun sujet de prière pour le moment.')}</div>}
    </div>
  );
}
