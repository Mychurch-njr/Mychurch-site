'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { TYPES_OPP, AVERTISSEMENT } from '@/lib/opportunites';

const PAR_PAGE = 15;

export default function Opportunites() {
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [type, setType] = useState('');
  const [pourMoi, setPourMoi] = useState(false);
  const [liste, setListe] = useState(null);
  const [encore, setEncore] = useState(false);
  const [erreur, setErreur] = useState('');
  const [alertes, setAlertes] = useState([]);
  const [al, setAl] = useState({ type: 'tous', mot: '' });

  const recup = useCallback(async (avant) => {
    const { data, error } = await supabase.rpc('fil_opportunites', { p_type: type || null, p_pour_moi: pourMoi, p_limite: PAR_PAGE, p_avant: avant || null });
    if (error) { setErreur(error.message); return []; }
    setErreur(''); return data || [];
  }, [type, pourMoi]);
  useEffect(() => { if (supabase && charge) { setListe(null); recup(null).then((d) => { setListe(d); setEncore(d.length === PAR_PAGE); }); } }, [charge, recup, utilisateur]);
  async function plus() { const d = await recup(liste[liste.length - 1].publie_le); setListe([...liste, ...d]); setEncore(d.length === PAR_PAGE); }

  const chargerAlertes = useCallback(async () => {
    const { data } = await supabase.from('alertes_opportunites').select('type, mot_cle');
    setAlertes(data || []);
  }, []);
  useEffect(() => { if (supabase && utilisateur) chargerAlertes(); }, [utilisateur, chargerAlertes]);
  async function ajouterAlerte(e) {
    e.preventDefault();
    await supabase.from('alertes_opportunites').upsert({ utilisateur: utilisateur.id, type: al.type, mot_cle: al.mot.trim() });
    setAl({ type: 'tous', mot: '' }); chargerAlertes();
  }
  async function retirerAlerte(a) { await supabase.from('alertes_opportunites').delete().eq('utilisateur', utilisateur.id).eq('type', a.type).eq('mot_cle', a.mot_cle); chargerAlertes(); }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Emploi et opportunités')}</h1>
      <div className="encadre">⚠️ {t(AVERTISSEMENT)}</div>
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <Link className="bouton petit" href="/mes-annonces">{t('Publier une annonce')}</Link>
        <Link className="bouton secondaire petit" href="/mon-cv">{t('Mon CV numérique')}</Link>
      </div>
      {utilisateur ? (
        <div className="ligne" role="tablist"><button type="button" className={`bouton petit ${!pourMoi ? '' : 'secondaire'}`} onClick={() => setPourMoi(false)}>{t('Toutes')}</button><button type="button" className={`bouton petit ${pourMoi ? '' : 'secondaire'}`} onClick={() => setPourMoi(true)}>{t('Pour moi')}</button></div>
      ) : null}
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={`bouton petit ${type === '' ? '' : 'secondaire'}`} onClick={() => setType('')}>{t('Tous types')}</button>
        {Object.entries(TYPES_OPP).map(([k, nom]) => <button key={k} type="button" className={`bouton petit ${type === k ? '' : 'secondaire'}`} onClick={() => setType(k)}>{t(nom)}</button>)}
      </div>
      {erreur ? <div className="encadre">{t('Impossible de charger')} : {erreur}</div> : null}
      {liste === null ? <p className="discret">{t('Chargement…')}</p> : liste.length ? (
        <div className="liste">
          {liste.map((o) => (
            <Link key={o.id} href={`/opportunite?id=${o.id}`} className="element" style={{ textDecoration: 'none', flexDirection: 'column', alignItems: 'stretch', gap: 4, opacity: o.fermee ? 0.6 : 1 }}>
              <span className="discret">{t(TYPES_OPP[o.type])} · {o.organisation}{o.verifiee ? ` · ✓ ${t('Annonce vérifiée')}` : ''}</span>
              <strong>{o.titre}</strong>
              <span className="discret">{[o.endroit, o.remuneration, o.date_limite ? `${t('Avant le')} ${new Date(`${o.date_limite}T12:00:00`).toLocaleDateString('fr-FR')}` : null, ilYa(o.publie_le, langue)].filter(Boolean).join(' · ')}</span>
              {o.fermee ? <span className="tag">{t('Clôturée')}</span> : o.deja_postule ? <span className="tag tag-ok">{t('Candidature envoyée')}</span> : null}
            </Link>
          ))}
          {encore ? <button type="button" className="bouton secondaire" onClick={plus}>{t('Voir plus')}</button> : null}
        </div>
      ) : <div className="vide">{pourMoi ? t('Aucune annonce ne correspond à vos alertes pour le moment.') : t('Aucune annonce pour le moment.')}</div>}

      {utilisateur ? (
        <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>{t('Mes alertes')}</h2>
          <p className="discret" style={{ margin: 0 }}>{t('Choisissez un type et/ou un mot-clé : l’onglet « Pour moi » ne montre que les annonces correspondantes.')}</p>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>{alertes.map((a) => <span key={`${a.type}-${a.mot_cle}`} className="tag">{a.type === 'tous' ? t('Tous types') : t(TYPES_OPP[a.type])}{a.mot_cle ? ` · ${a.mot_cle}` : ''} <button type="button" aria-label={t('Retirer')} onClick={() => retirerAlerte(a)} style={{ background: 'none', border: 0, cursor: 'pointer' }}>×</button></span>)}</div>
          <form onSubmit={ajouterAlerte} className="ligne" style={{ flexWrap: 'wrap' }}>
            <select aria-label={t('Type')} value={al.type} onChange={(e) => setAl({ ...al, type: e.target.value })} style={{ minHeight: 40 }}><option value="tous">{t('Tous types')}</option>{Object.entries(TYPES_OPP).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
            <input aria-label={t('Mot-clé')} placeholder={t('Mot-clé (facultatif)')} maxLength={60} value={al.mot} onChange={(e) => setAl({ ...al, mot: e.target.value })} style={{ flex: 1, minWidth: 120 }} />
            <button className="bouton petit" type="submit">{t('Ajouter')}</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
