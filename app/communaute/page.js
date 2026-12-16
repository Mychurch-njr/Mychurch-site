'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication from '@/components/Publication';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import EncartPub from '@/components/EncartPub';
import SuggestionsPersonnes from '@/components/SuggestionsPersonnes';
import StoriesBarre from '@/components/StoriesBarre';
import { nbDemandesAmis } from '@/lib/amis';
import { chargerFil, publier, PAR_PAGE } from '@/lib/social';
import { preparerVideo, compresserVideo, libererVideo } from '@/lib/video';

export default function Communaute() {
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [onglet, setOnglet] = useState('tous');
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [erreur, setErreur] = useState('');
  const [eglises, setEglises] = useState([]);
  const [demandesAmis, setDemandesAmis] = useState(0);
  useEffect(() => { if (supabase && utilisateur) nbDemandesAmis().then(setDemandesAmis).catch(() => {}); }, [utilisateur]);

  const [texte, setTexte] = useState('');
  const [type, setType] = useState('publication');
  const [auNomDe, setAuNomDe] = useState('');
  const [photo, setPhoto] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState('');
  const [video, setVideo] = useState(null);
  const [pct, setPct] = useState(null);

  const recharger = useCallback(async () => {
    if (!supabase) return;
    setErreur('');
    try {
      const d = await chargerFil({ suivis: onglet === 'suivis' });
      setListe(d); setEncore(d.length === PAR_PAGE);
    } catch (e) { setErreur(e.message); setListe([]); }
  }, [onglet]);
  useEffect(() => { if (charge) { setListe(null); recharger(); } }, [charge, recharger, utilisateur]);

  useEffect(() => {
    if (!supabase || !utilisateur) { setEglises([]); return; }
    supabase.from('roles').select('lieu_id, lieux(nom)').eq('utilisateur', utilisateur.id).eq('niveau', 'responsable').not('lieu_id', 'is', null)
      .then(({ data }) => setEglises((data || []).filter((r) => r.lieux)));
  }, [utilisateur]);

  async function plus() {
    const dernier = liste[liste.length - 1];
    const d = await chargerFil({ avant: dernier.cree_le, suivis: onglet === 'suivis' });
    setListe([...liste, ...d]); setEncore(d.length === PAR_PAGE);
  }

  async function envoyer(e) {
    e.preventDefault();
    setMsg('');
    if (!texte.trim()) return;
    setEnvoi(true);
    try {
      let vid = null;
      if (video) { setPct(0); vid = await compresserVideo(video, (x) => setPct(Math.round(x * 100))); setPct(100); }
      await publier({ utilisateurId: utilisateur.id, texte: texte.trim(), type, lieuId: auNomDe || null, photo, video: vid });
      libererVideo(video); setVideo(null); setPct(null);
      setTexte(''); setPhoto(null); setType('publication');
      await recharger();
    } catch (err) { setMsg(err.message); setPct(null); }
    setEnvoi(false);
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ligne entre">
        <h1 style={{ fontSize: 26 }}>{t('Communauté')}</h1>
        {utilisateur ? <Link className="bouton secondaire petit" href="/amis">{t('Amis')}{demandesAmis > 0 ? ` (${demandesAmis})` : ''}</Link> : null}
      </div>

      <StoriesBarre />

      {utilisateur ? (
        <form onSubmit={envoyer} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label htmlFor="texte" style={{ position: 'absolute', left: -9999 }}>{t('Votre publication')}</label>
          <textarea id="texte" value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={2000} placeholder={t('Partagez une pensée, un témoignage, une annonce…')} style={{ minHeight: 90, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 15, background: 'var(--fond)', color: 'var(--texte)' }} />
          <div className="ligne">
            <select aria-label={t('Type')} value={type} onChange={(e) => setType(e.target.value)} style={{ minHeight: 38 }}>
              <option value="publication">{t('Publication')}</option>
              <option value="temoignage">{t('Témoignage')}</option>
              <option value="annonce">{t('Annonce')}</option>
            </select>
            {eglises.length > 0 ? (
              <select aria-label={t('Publier au nom de')} value={auNomDe} onChange={(e) => setAuNomDe(e.target.value)} style={{ minHeight: 38, maxWidth: 220 }}>
                <option value="">{t('En mon nom')}</option>
                {eglises.map((r) => <option key={r.lieu_id} value={r.lieu_id}>{r.lieux.nom}</option>)}
              </select>
            ) : null}
            <label className="bouton secondaire petit" style={{ cursor: 'pointer' }}>
              <Icone nom="media" taille={18} /> {photo ? t('Photo ajoutée') : t('Photo')}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setPhoto((e.target.files && e.target.files[0]) || null)} />
            </label>
            {photo ? <button type="button" className="bouton secondaire petit" onClick={() => setPhoto(null)}>{t('Retirer')}</button> : null}
            <label className="bouton secondaire petit" style={{ cursor: 'pointer' }}>
              🎬 {video ? t('Vidéo ajoutée') : t('Vidéo')}
              <input type="file" accept="video/*" style={{ display: 'none' }} disabled={envoi} onChange={async (e) => {
                const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
                setMsg('');
                try { const p = await preparerVideo(f); libererVideo(video); setVideo(p); setPhoto(null); } catch (err) { setMsg(err.message); }
              }} />
            </label>
            {video ? <button type="button" className="bouton secondaire petit" disabled={envoi} onClick={() => { libererVideo(video); setVideo(null); }}>{t('Retirer')}</button> : null}
            <button className="bouton petit" type="submit" disabled={envoi || !texte.trim()} style={{ marginLeft: 'auto' }}>{envoi ? '…' : t('Publier')}</button>
          </div>
          {video ? <span className="discret" style={{ fontSize: 12 }}>{t('Vidéo')} · {Math.floor(video.duree / 60)}:{String(Math.round(video.duree % 60)).padStart(2, '0')} · {t('elle sera compressée avant l’envoi (gardez l’écran allumé).')}</span> : null}
          {pct !== null && envoi ? (
            <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="discret">{pct < 100 ? `${t('Compression de la vidéo…')} ${pct} %` : t('Envoi…')}</span>
              <span style={{ height: 6, borderRadius: 3, background: 'var(--trait)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'var(--marque-2)' }} /></span>
            </div>
          ) : null}
          {msg ? <span role="alert" className="discret">{msg}</span> : null}
        </form>
      ) : charge ? (
        <div className="encadre ligne entre"><span>{t('Connectez-vous pour publier, commenter et aimer.')}</span><Link className="bouton petit" href="/connexion?retour=/communaute">{t('Se connecter')}</Link></div>
      ) : null}

      <div className="ligne" role="tablist">
        <button type="button" role="tab" aria-selected={onglet === 'tous'} className={`bouton petit ${onglet === 'tous' ? '' : 'secondaire'}`} onClick={() => setOnglet('tous')}>{t('Pour vous')}</button>
        <button type="button" role="tab" aria-selected={onglet === 'suivis'} className={`bouton petit ${onglet === 'suivis' ? '' : 'secondaire'}`} onClick={() => setOnglet('suivis')}>{t('Mes églises')}</button>
      </div>

      {erreur ? <div className="encadre">{t('Impossible de charger le fil')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {liste.map((p, i) => (
            <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Publication pub={p} utilisateur={utilisateur}
                onChange={(n) => setListe((l) => l.map((x) => (x.id === n.id ? n : x)))}
                onRetire={(id) => setListe((l) => l.filter((x) => x.id !== id))} />
              {i === 1 && utilisateur ? <SuggestionsPersonnes /> : null}
              {i === 3 ? <EncartPub /> : null}
            </div>
          ))}
          {liste.length < 2 && utilisateur ? <SuggestionsPersonnes /> : null}
          {liste.length === 0 && !erreur ? (
            <div className="vide">{onglet === 'suivis' ? t('Suivez des églises (cœur sur leur fiche) pour voir leurs publications ici.') : t('Aucune publication pour le moment. Soyez le premier à partager !')}</div>
          ) : null}
          {encore ? <button type="button" className="bouton secondaire" onClick={plus}>{t('Voir plus')}</button> : null}
        </div>
      )}
    </div>
  );
}
