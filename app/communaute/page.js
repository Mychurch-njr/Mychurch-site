'use client';

import { IcWA } from '@/components/Icones';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import EncartPub from '@/components/EncartPub';
import SuggestionsPersonnes from '@/components/SuggestionsPersonnes';
import MediasEnAvant from '@/components/MediasEnAvant';
import StoriesBarre from '@/components/StoriesBarre';
import RecherchePersonnes from '@/components/RecherchePersonnes';
import { nbDemandesAmis } from '@/lib/amis';
import { chargerFil, PAR_PAGE } from '@/lib/social';
import EditeurPublication from '@/components/EditeurPublication';

export default function Communaute() {
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [onglet, setOnglet] = useState('vous');
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [erreur, setErreur] = useState('');
  const [eglises, setEglises] = useState([]);
  const [demandesAmis, setDemandesAmis] = useState(0);
  const [editeur, setEditeur] = useState(false);
  const [sponsorises, setSponsorises] = useState([]);
  useEffect(() => { if (utilisateur && new URLSearchParams(window.location.search).get('publier')) setEditeur(true); }, [utilisateur]);
  const compte = useRef({});
  const compterSponsor = (id, evt) => { const k = `${evt}${id}`; if (compte.current[k]) return; compte.current[k] = 1; supabase.rpc('compter_sponsor', { p_publication: id, p_evenement: evt }).then(() => {}, () => {}); };
  useEffect(() => { sponsorises.forEach((p) => compterSponsor(p.id, 'vue')); }, [sponsorises]);
  useEffect(() => { if (supabase && utilisateur) nbDemandesAmis().then(setDemandesAmis).catch(() => {}); }, [utilisateur]);


  const recharger = useCallback(async () => {
    if (!supabase) return;
    setErreur('');
    try {
      const d = await chargerFil({ suivis: onglet === 'suivis', tri: onglet === 'vous' ? 'pour_vous' : 'recent' });
      setListe(d); setEncore(d.length === PAR_PAGE);
    } catch (e) { setErreur(e.message); setListe([]); }
    // Publications sponsorisées : visibles par tous les comptes, en tête, quel que soit l'onglet
    supabase.rpc('publications_sponsorisees', { p_limite: 3 }).then((r) => setSponsorises(r.error ? [] : (r.data || [])), () => {});
  }, [onglet]);
  useEffect(() => { if (charge) { setListe(null); recharger(); } }, [charge, recharger, utilisateur]);

  useEffect(() => {
    if (!supabase || !utilisateur) { setEglises([]); return; }
    supabase.from('roles').select('lieu_id, lieux(nom)').eq('utilisateur', utilisateur.id).eq('niveau', 'responsable').not('lieu_id', 'is', null)
      .then(({ data }) => setEglises((data || []).filter((r) => r.lieux)));
  }, [utilisateur]);

  async function plus() {
    const dernier = liste[liste.length - 1];
    const d = onglet === 'vous'
      ? await chargerFil({ tri: 'pour_vous', decalage: liste.length })
      : await chargerFil({ avant: dernier.cree_le, suivis: onglet === 'suivis' });
    setListe([...liste, ...d]); setEncore(d.length === PAR_PAGE);
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ligne entre">
        <h1 style={{ fontSize: 26 }}>{t('Communauté')}</h1>
        {utilisateur ? <Link className="bouton secondaire petit" href="/amis">{t('Amis')}{demandesAmis > 0 ? ` (${demandesAmis})` : ''}</Link> : null}
      </div>

      {utilisateur ? <RecherchePersonnes /> : null}

      <StoriesBarre />

      {utilisateur ? (
        <>
        <div className="panneau" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <button type="button" onClick={() => setEditeur(true)} style={{ flex: 1, textAlign: 'left', border: '1px solid var(--trait)', borderRadius: 999, padding: '12px 16px', background: 'var(--fond)', color: 'var(--texte-doux, #6B7280)', fontSize: 16, cursor: 'pointer' }}>{t('Quoi de neuf ?')}</button>
          <button type="button" aria-label={t('Photo')} onClick={() => setEditeur(true)} style={{ border: 0, background: 'none', fontSize: 26, cursor: 'pointer', color: '#45BD62' }}><IcWA n="image" t={28} /></button>
        </div>
        {editeur ? <EditeurPublication utilisateurId={utilisateur.id} eglises={eglises} onAnnuler={() => setEditeur(false)} onFini={() => { setEditeur(false); recharger(); }} /> : null}
        </>
      ) : charge ? (
        <div className="encadre ligne entre"><span>{t('Connectez-vous pour publier, commenter et aimer.')}</span><Link className="bouton petit" href="/connexion?retour=/communaute">{t('Se connecter')}</Link></div>
      ) : null}

      <div className="ligne" role="tablist">
        <button type="button" role="tab" aria-selected={onglet === 'vous'} className={`bouton petit ${onglet === 'vous' ? '' : 'secondaire'}`} onClick={() => setOnglet('vous')}>{t('Pour vous')}</button>
        <button type="button" role="tab" aria-selected={onglet === 'tous'} className={`bouton petit ${onglet === 'tous' ? '' : 'secondaire'}`} onClick={() => setOnglet('tous')}>{t('Récentes')}</button>
        <button type="button" role="tab" aria-selected={onglet === 'suivis'} className={`bouton petit ${onglet === 'suivis' ? '' : 'secondaire'}`} onClick={() => setOnglet('suivis')}>{t('Mes églises')}</button>
      </div>

      {erreur ? <div className="encadre">{t('Impossible de charger le fil')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sponsorises.map((p) => (
            <div key={`sp${p.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }} onClickCapture={(e) => { if (e.target.closest && e.target.closest('a, button')) compterSponsor(p.id, 'clic'); }}>
              <span style={{ alignSelf: 'flex-start', background: '#F2A93B', color: '#1B1000', borderRadius: 999, padding: '2px 10px', fontSize: 12, fontWeight: 800 }}>{t('Sponsorisé')}</span>
              <Publication pub={p} utilisateur={utilisateur}
                onChange={(n) => setSponsorises((l) => l.map((x) => (x.id === n.id ? n : x)))}
                onRetire={(id) => setSponsorises((l) => l.filter((x) => x.id !== id))} />
            </div>
          ))}
          {liste.filter((p) => !sponsorises.some((s) => s.id === p.id)).map((p, i) => (
            <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Publication pub={p} utilisateur={utilisateur}
                onChange={(n) => setListe((l) => l.map((x) => (x.id === n.id ? n : x)))}
                onRetire={(id) => setListe((l) => l.filter((x) => x.id !== id))} />
              {i === 1 && utilisateur ? <SuggestionsPersonnes /> : null}
              {i === 3 ? <MediasEnAvant emplacement="fil" limite={6} /> : null}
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
