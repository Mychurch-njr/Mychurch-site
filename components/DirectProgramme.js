'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { lienValide, typeLien, lienIntegre } from '@/lib/media';
import LecteurMedia from '@/components/LecteurMedia';

function quand(d, locale) {
  return new Date(d).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}
function Lecteur({ d, t }) {
  const type = typeLien(d.url);
  if (type === 'lien' && !lienIntegre(d.url)) return <a className="bouton" style={{ textAlign: 'center' }} href={d.url} target="_blank" rel="noopener noreferrer">▶ {t('Regarder le direct')}</a>;
  return <LecteurMedia url={d.url} titre={d.titre} audioSeul={type === 'audio'} />;
}

// Onglet « Direct et programme » d'une page média
export default function DirectProgramme({ mediaId, proprio, onChange }) {
  const { t, locale } = useLangue();
  const [liste, setListe] = useState(null);
  const [f, setF] = useState({ titre: '', url: '', debut: '', description: '' });
  const [ouvert, setOuvert] = useState(false);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  const surChangement = useRef(onChange);
  surChangement.current = onChange;

  const charger = useCallback(async () => {
    const { data } = await supabase.from('media_directs').select('id, titre, description, url, debut, statut').eq('media_id', mediaId).order('debut', { ascending: false }).limit(100);
    setListe(data || []);
    if (surChangement.current) surChangement.current(data || []);
  }, [mediaId]);
  useEffect(() => { if (supabase) charger().catch(() => setListe([])); }, [charger]);

  async function ajouter(e, demarrer) {
    e.preventDefault(); setMsg('');
    if (f.titre.trim().length < 2) return setMsg(t('Donnez un titre.'));
    if (!lienValide(f.url) || !/^https:/i.test(f.url)) return setMsg(t('Collez un lien https valide (YouTube, Facebook…).'));
    if (!demarrer && !f.debut) return setMsg(t('Choisissez la date et l’heure.'));
    setOccupe(true);
    const r = await supabase.from('media_directs').insert({
      media_id: mediaId, titre: f.titre.trim(), url: f.url.trim(), description: f.description.trim() || null,
      debut: demarrer ? new Date().toISOString() : new Date(f.debut).toISOString(), statut: demarrer ? 'en_cours' : 'programme',
    });
    setOccupe(false);
    if (r.error) return setMsg(/duplicate|un_seul/.test(r.error.message) ? t('Un direct est déjà en cours : terminez-le d’abord.') : t('Enregistrement impossible. Le SQL 086 est-il lancé ?'));
    setF({ titre: '', url: '', debut: '', description: '' }); setOuvert(false);
    setMsg(demarrer ? t('Direct lancé : vos abonnés sont avertis.') : t('Direct programmé.'));
    charger();
  }
  async function changer(d, statut) {
    setMsg('');
    const r = await supabase.from('media_directs').update({ statut }).eq('id', d.id);
    if (r.error) return setMsg(/duplicate|un_seul/.test(r.error.message) ? t('Un direct est déjà en cours : terminez-le d’abord.') : t('Action impossible.'));
    if (statut === 'en_cours') setMsg(t('Direct lancé : vos abonnés sont avertis.'));
    charger();
  }
  async function supprimer(d) {
    if (!window.confirm(t('Supprimer ce direct ?'))) return;
    await supabase.from('media_directs').delete().eq('id', d.id);
    charger();
  }

  if (liste === null) return <div className="discret">{t('Chargement…')}</div>;
  const enCours = liste.filter((d) => d.statut === 'en_cours');
  const aVenir = liste.filter((d) => d.statut === 'programme').sort((a, b) => new Date(a.debut) - new Date(b.debut));
  const passes = liste.filter((d) => d.statut === 'termine');

  const ctrl = (d) => proprio ? (
    <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
      {d.statut === 'programme' ? <button type="button" className="bouton petit" onClick={() => changer(d, 'en_cours')}>{t('Démarrer maintenant')}</button> : null}
      {d.statut === 'en_cours' ? <button type="button" className="bouton petit" onClick={() => changer(d, 'termine')}>{t('Terminer le direct')}</button> : null}
      <button type="button" className="bouton secondaire petit" onClick={() => supprimer(d)}>{t('Supprimer')}</button>
    </div>
  ) : null;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {proprio ? (
        <div className="panneau" style={{ display: 'grid', gap: 8 }}>
          <button type="button" className="bouton" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>🔴 {t('Lancer ou programmer un direct')}</button>
          {ouvert ? (
            <form style={{ display: 'grid', gap: 8 }} onSubmit={(e) => ajouter(e, false)}>
              <div className="champ"><label htmlFor="dr-t">{t('Titre')}</label><input id="dr-t" value={f.titre} maxLength={120} onChange={(e) => setF({ ...f, titre: e.target.value })} /></div>
              <div className="champ"><label htmlFor="dr-u">{t('Lien du direct (YouTube, Facebook…)')}</label><input id="dr-u" inputMode="url" placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
              <div className="champ"><label htmlFor="dr-d">{t('Description (facultatif)')}</label><textarea id="dr-d" rows={2} maxLength={500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
              <div className="champ"><label htmlFor="dr-q">{t('Date et heure (pour programmer)')}</label><input id="dr-q" type="datetime-local" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} style={{ minHeight: 42 }} /></div>
              <div className="ligne" style={{ gap: 8 }}>
                <button type="submit" className="bouton secondaire" style={{ flex: 1 }} disabled={occupe}>{t('Programmer')}</button>
                <button type="button" className="bouton" style={{ flex: 1 }} disabled={occupe} onClick={(e) => ajouter(e, true)}>{t('Démarrer maintenant')}</button>
              </div>
              <span className="discret" style={{ fontSize: 13 }}>{t('Lancez le direct sur YouTube ou Facebook, puis collez son lien ici : vos abonnés sont avertis au démarrage.')}</span>
            </form>
          ) : null}
        </div>
      ) : null}
      {msg ? <span role="status" className="discret">{msg}</span> : null}

      {enCours.map((d) => (
        <div key={d.id} className="panneau" style={{ display: 'grid', gap: 8, border: '2px solid #DC2626' }}>
          <strong style={{ color: '#DC2626' }}>🔴 {t('EN DIRECT')}</strong>
          <strong>{d.titre}</strong>
          {d.description ? <span className="discret">{d.description}</span> : null}
          <Lecteur d={d} t={t} />
          {ctrl(d)}
        </div>
      ))}

      <strong>{t('Programme à venir')}</strong>
      {aVenir.length ? aVenir.map((d) => (
        <div key={d.id} className="panneau" style={{ display: 'grid', gap: 6 }}>
          <span className="discret">📅 {quand(d.debut, locale)}</span>
          <strong>{d.titre}</strong>
          {d.description ? <span className="discret">{d.description}</span> : null}
          {ctrl(d)}
        </div>
      )) : <div className="vide">{t('Aucun direct programmé.')}</div>}

      {passes.length ? <strong>{t('Directs précédents')}</strong> : null}
      {passes.map((d) => (
        <div key={d.id} className="panneau" style={{ display: 'grid', gap: 6 }}>
          <span className="discret">{quand(d.debut, locale)}</span>
          <strong>{d.titre}</strong>
          <a href={d.url} target="_blank" rel="noopener noreferrer">{t('Revoir')}</a>
          {ctrl(d)}
        </div>
      ))}
    </div>
  );
}
