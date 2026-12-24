'use client';

import { useEffect, useState } from 'react';
import ReglesPublication from '@/components/ReglesPublication';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { payer, fmtPrix } from '@/lib/paiement';

const OBJECTIFS = [['vues', 'Plus de vues'], ['clics', 'Plus de clics'], ['abonnes', 'Plus d’abonnés']];

// Fenêtre « Promouvoir cette publication » : durée au choix (forfaits) ou budget libre de 1 à 25 USD par jour, ville ciblée, objectif.
export default function SponsoriserPublication({ publicationId, utilisateur, onFerme }) {
  const { t } = useLangue();
  const [forfaits, setForfaits] = useState([]);
  const [mode, setMode] = useState('forfait');
  const [jours, setJours] = useState(7);
  const [budget, setBudget] = useState(2);
  const [joursLibre, setJoursLibre] = useState(7);
  const [ville, setVille] = useState('');
  const [objectif, setObjectif] = useState('vues');
  const [code, setCode] = useState('');
  const [prix, setPrix] = useState(null);
  const [erreurPrix, setErreurPrix] = useState('');
  const [etat, setEtat] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [fait, setFait] = useState(false);
  const [regles, setRegles] = useState(false);

  useEffect(() => {
    supabase.from('forfaits_sponsor').select('jours, montant').order('jours').then(({ data }) => { if (data && data.length) setForfaits(data); }, () => {});
  }, []);

  const donnees = () => ({
    publication: publicationId, mode, jours: mode === 'libre' ? Number(joursLibre) : Number(jours),
    ...(mode === 'libre' ? { budget_jour: Number(budget) } : {}),
    ville: ville.trim() || undefined, objectif, code: code.trim() || undefined,
  });

  // Aperçu du prix calculé par le serveur (mêmes règles que le paiement)
  useEffect(() => {
    if (!supabase || !utilisateur) return undefined;
    let actif = true;
    const id = setTimeout(() => {
      supabase.rpc('apercu_prix', { p_type: 'sponsor', p_donnees: donnees() }).then((r) => {
        if (!actif) return;
        if (r.error) { setPrix(null); setErreurPrix(r.error.message); } else { setPrix(r.data && r.data[0]); setErreurPrix(''); }
      }, () => {});
    }, 300);
    return () => { actif = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, jours, budget, joursLibre, code, utilisateur]);

  async function lancer() {
    setOccupe(true); setEtat('');
    try { const r = await payer('sponsor', donnees(), setEtat); setFait(true); setEtat(r.gratuit ? t('Publication sponsorisée.') : t('Paiement confirmé : votre publication est sponsorisée.')); }
    catch (e) { setEtat(e.message); }
    setOccupe(false);
  }
  const gratuit = prix && Number(prix.montant) === 0;
  const total = prix ? fmtPrix(Number(prix.montant), prix.devise) : '…';
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Promouvoir')} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,.55)', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto' }} onClick={() => { if (!occupe) onFerme(); }}>
      <div className="panneau" style={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
        <h2>{t('Promouvoir cette publication')}</h2>
        {fait ? <p role="status" style={{ margin: 0 }}>{etat}</p> : (<>
          <p className="discret" style={{ margin: 0 }}>{t('Elle sera affichée en tête de Communauté et dans À la une avec la mention « Sponsorisé ».')}</p>
          <div className="ligne" role="tablist">
            <button type="button" className={mode === 'forfait' ? 'bouton petit' : 'bouton secondaire petit'} onClick={() => setMode('forfait')}>{t('Forfaits')}</button>
            <button type="button" className={mode === 'libre' ? 'bouton petit' : 'bouton secondaire petit'} onClick={() => setMode('libre')}>{t('Budget libre')}</button>
          </div>
          {mode === 'forfait' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {(forfaits.length ? forfaits : [{ jours: 7, montant: 1.5 }]).map((f) => (
                <button key={f.jours} type="button" className={jours === f.jours ? 'bouton' : 'bouton secondaire'} onClick={() => setJours(f.jours)}>{f.jours} {t('jours')} · {fmtPrix(Number(f.montant), 'USD')}</button>
              ))}
            </div>
          ) : (
            <div className="grille-form">
              <label>{t('Budget par jour (1 à 25 USD)')}
                <input className="champ" type="number" min="1" max="25" step="0.5" value={budget} onChange={(e) => setBudget(e.target.value)} />
              </label>
              <label>{t('Durée (1 à 30 jours)')}
                <input className="champ" type="number" min="1" max="30" step="1" value={joursLibre} onChange={(e) => setJoursLibre(e.target.value)} />
              </label>
              <p className="discret" style={{ margin: 0, fontSize: 12.5 }}>{t('Plus le budget par jour est élevé, plus la publication est affichée souvent.')}</p>
            </div>
          )}
          <label>{t('Objectif')}
            <select className="champ" value={objectif} onChange={(e) => setObjectif(e.target.value)}>{OBJECTIFS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select>
          </label>
          <label>{t('Ville ciblée (facultatif)')}
            <input className="champ" value={ville} maxLength={60} placeholder={t('Toutes les villes')} onChange={(e) => setVille(e.target.value)} />
          </label>
          <label>{t('Code promo (facultatif)')}
            <input className="champ" value={code} maxLength={30} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </label>
          {erreurPrix ? <p role="alert" style={{ margin: 0, color: '#B42318' }}>{erreurPrix}</p> : <p style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{total}{prix && prix.remise > 0 ? <span className="discret" style={{ fontSize: 13, fontWeight: 400 }}> (−{prix.remise} %)</span> : null}</p>}
          <p className="discret" style={{ margin: 0, fontSize: 13 }}>{t('Paiement par Mobile Money (Orange Money, M-Pesa, Airtel Money). Les contenus qui enfreignent les règles de MYCHURCH Kongo peuvent être retirés par la modération, sans remboursement automatique.')} <a href="/conditions#remboursement">{t('Règle de remboursement')}</a></p>
          <ReglesPublication accepte={regles} onChange={setRegles} />
          {etat ? <p role="status" style={{ margin: 0 }}>{etat}</p> : null}
        </>)}
        <div className="ligne">
          {!fait ? <button type="button" className="bouton" disabled={occupe || !prix || !regles || !!erreurPrix} onClick={lancer}>{occupe ? t('Veuillez patienter…') : gratuit ? t('Promouvoir gratuitement') : `${t('Payer')} ${total}`}</button> : null}
          <button type="button" className="bouton secondaire" disabled={occupe} onClick={onFerme}>{fait ? t('Fermer') : t('Annuler')}</button>
        </div>
      </div>
    </div>
  );
}
