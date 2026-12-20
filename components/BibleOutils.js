'use client';

import { IcWA } from '@/components/Icones';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { LIVRES, nomLivre } from '@/lib/bible';
import { PLANS, chapitresDuJour } from '@/lib/plans';

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const jourDuPlan = (debut) => Math.floor((new Date(aujourdhui()) - new Date(debut)) / 86400000) + 1;

// Notes personnelles, plans de lecture et historique (nécessite un compte)
export default function BibleOutils({ utilisateur, livreNr, chapitre, langue, versets, notes, rechargerNotes, allerA }) {
  const { t } = useLangue();
  const [onglet, setOnglet] = useState('notes');
  const [verset, setVerset] = useState('');
  const [texte, setTexte] = useState('');
  const [msg, setMsg] = useState('');
  const [plans, setPlans] = useState([]);
  const [histo, setHisto] = useState([]);
  const [serie, setSerie] = useState(0);

  const chargerPlans = useCallback(async () => {
    const { data } = await supabase.from('plans_suivis').select('*');
    setPlans(data || []);
  }, []);
  const chargerHisto = useCallback(async () => {
    const { data } = await supabase.from('lecture_bible').select('livre, chapitre, jour, lu_le').order('lu_le', { ascending: false }).limit(60);
    const liste = data || [];
    const vus = new Set(); const recents = [];
    liste.forEach((x) => { const k = `${x.livre}/${x.chapitre}`; if (!vus.has(k) && recents.length < 12) { vus.add(k); recents.push(x); } });
    setHisto(recents);
    const jours = new Set(liste.map((x) => x.jour));
    let n = 0; const d = new Date(aujourdhui());
    if (!jours.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
    while (jours.has(d.toISOString().slice(0, 10))) { n += 1; d.setDate(d.getDate() - 1); }
    setSerie(n);
  }, []);
  useEffect(() => { if (utilisateur) { chargerPlans(); chargerHisto(); } }, [utilisateur, chargerPlans, chargerHisto, chapitre, livreNr]);

  async function ajouterNote(e) {
    e.preventDefault(); setMsg('');
    if (!texte.trim()) return;
    const { error } = await supabase.from('notes_bible').insert({ utilisateur: utilisateur.id, livre: livreNr, chapitre, verset: verset ? Number(verset) : null, texte: texte.trim() });
    if (error) { setMsg(error.message); return; }
    setTexte(''); setVerset(''); rechargerNotes();
  }
  async function supprimerNote(n) { await supabase.from('notes_bible').delete().eq('id', n.id); rechargerNotes(); }
  async function commencer(code) { await supabase.from('plans_suivis').upsert({ utilisateur: utilisateur.id, plan: code, debut: aujourdhui(), faits: [] }); chargerPlans(); }
  async function arreter(code) { if (window.confirm(t('Arrêter ce plan ?'))) { await supabase.from('plans_suivis').delete().eq('plan', code); chargerPlans(); } }
  async function lu(p, jour) {
    const faits = p.faits.includes(jour) ? p.faits.filter((x) => x !== jour) : [...p.faits, jour].sort((a, b) => a - b);
    await supabase.from('plans_suivis').update({ faits }).eq('plan', p.plan); chargerPlans();
  }

  if (!utilisateur) {
    return <div className="encadre ligne entre"><span>{t('Connectez-vous pour tenir des notes, suivre un plan de lecture et garder votre historique.')}</span><Link className="bouton petit" href="/connexion?retour=/bible">{t('Se connecter')}</Link></div>;
  }
  return (
    <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="ligne" role="tablist" style={{ flexWrap: 'wrap' }}>
        {[['notes', 'Mes notes'], ['plans', 'Plans de lecture'], ['histo', 'Historique']].map(([k, nom]) => <button key={k} type="button" role="tab" aria-selected={onglet === k} className={`bouton petit ${onglet === k ? '' : 'secondaire'}`} onClick={() => setOnglet(k)}>{t(nom)}</button>)}
      </div>

      {onglet === 'notes' ? (
        <>
          <form onSubmit={ajouterNote} className="ligne" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div className="ligne">
              <select aria-label={t('Verset')} value={verset} onChange={(e) => setVerset(e.target.value)} style={{ minHeight: 40 }}>
                <option value="">{t('Tout le chapitre')}</option>
                {(versets || []).map((v) => <option key={v.verset} value={v.verset}>{t('Verset')} {v.verset}</option>)}
              </select>
              <span className="discret">{nomLivre(LIVRES.find((l) => l.nr === livreNr), langue)} {chapitre}</span>
            </div>
            <textarea aria-label={t('Votre note')} maxLength={2000} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t('Votre note personnelle')} style={{ minHeight: 80, border: '1px solid var(--trait)', borderRadius: 12, padding: 10, fontSize: 15, background: 'var(--fond)', color: 'var(--texte)' }} />
            <button className="bouton petit" type="submit" style={{ alignSelf: 'flex-start' }}>{t('Ajouter la note')}</button>
          </form>
          {msg ? <span role="alert" className="discret">{msg}</span> : null}
          <div className="liste">
            {notes.map((n) => (
              <div key={n.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
                <span className="discret">{n.verset ? `${t('Verset')} ${n.verset}` : t('Chapitre')}</span>
                <span style={{ whiteSpace: 'pre-wrap' }}>{n.texte}</span>
                <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={() => supprimerNote(n)}>{t('Supprimer')}</button>
              </div>
            ))}
            {notes.length === 0 ? <p className="discret" style={{ margin: 0 }}>{t('Aucune note pour ce chapitre.')}</p> : null}
          </div>
          <p className="discret" style={{ margin: 0, fontSize: 13 }}>{t('Vos notes sont privées : vous seul(e) les voyez.')}</p>
        </>
      ) : null}

      {onglet === 'plans' ? (
        <div className="liste">
          {Object.entries(PLANS).map(([code, p]) => {
            const suivi = plans.find((x) => x.plan === code);
            if (!suivi) return <div key={code} className="element"><span className="element-info"><strong>{t(p.nom)}</strong><span className="discret">{p.jours} {t('jours')}</span></span><button type="button" className="bouton petit" onClick={() => commencer(code)}>{t('Commencer')}</button></div>;
            const jour = Math.min(p.jours, Math.max(1, jourDuPlan(suivi.debut)));
            const aLire = chapitresDuJour(code, jour);
            return (
              <div key={code} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <span className="element-info"><strong>{t(p.nom)}</strong><span className="discret">{t('Jour')} {jour}/{p.jours} · {suivi.faits.length}/{p.jours} {t('jours lus')}</span></span>
                <div className="ligne" style={{ flexWrap: 'wrap' }}>
                  {aLire.map((c) => <button key={`${c.livre}-${c.chapitre}`} type="button" className="puce" onClick={() => allerA(c.livre, c.chapitre)}>{nomLivre(LIVRES.find((l) => l.nr === c.livre), langue)} {c.chapitre}</button>)}
                </div>
                <div className="ligne" style={{ flexWrap: 'wrap' }}>
                  <button type="button" className={`bouton petit ${suivi.faits.includes(jour) ? 'secondaire' : ''}`} onClick={() => lu(suivi, jour)}>{suivi.faits.includes(jour) ? t('Jour lu ✓ (annuler)') : t('Marquer le jour comme lu')}</button>
                  <button type="button" className="bouton secondaire petit" onClick={() => arreter(code)}>{t('Arrêter')}</button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {onglet === 'histo' ? (
        <>
          <p style={{ margin: 0 }}><IcWA n="flamme" t={18} /> <strong>{serie}</strong> {serie > 1 ? t('jours de suite') : t('jour de suite')}</p>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            {histo.map((h) => <button key={`${h.livre}-${h.chapitre}`} type="button" className="puce" onClick={() => allerA(h.livre, h.chapitre)}>{nomLivre(LIVRES.find((l) => l.nr === h.livre), langue)} {h.chapitre}</button>)}
            {histo.length === 0 ? <p className="discret" style={{ margin: 0 }}>{t('Votre historique apparaîtra ici.')}</p> : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
