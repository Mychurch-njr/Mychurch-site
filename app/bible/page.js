'use client';

import { IcWA } from '@/components/Icones';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Icone from '@/components/Icones';
import BibleOutils from '@/components/BibleOutils';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import {
  LIVRES, VERSIONS, chargerChapitre, telechargerLivre, ecrirePref, ecrireVersetsSauves, lirePref, lireReference, lireVersetsSauves, nomLivre,
} from '@/lib/bible';

export default function PageBible() {
  return (
    <Suspense fallback={<div className="conteneur section">Chargement…</div>}>
      <Bible />
    </Suspense>
  );
}

function Bible() {
  const params = useSearchParams();
  const { t, langue: langueSite } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [notes, setNotes] = useState([]);
  const [lecture, setLecture] = useState(false);
  const [telechargement, setTelechargement] = useState('');
  const [version, setVersion] = useState('ls1910');
  const [livreNr, setLivreNr] = useState(43);
  const [chapitre, setChapitre] = useState(1);
  const [surligne, setSurligne] = useState(null);
  const [versets, setVersets] = useState(null);
  const [erreur, setErreur] = useState('');
  const [recherche, setRecherche] = useState('');
  const [messageRecherche, setMessageRecherche] = useState('');
  const [sauves, setSauves] = useState([]);
  const [info, setInfo] = useState('');

  // Préférences et lien direct (?ref=Jean 3:16)
  useEffect(() => {
    setVersion(lirePref('mc_bible_version', langueSite === 'en' ? 'web' : 'ls1910') === 'web' ? 'web' : 'ls1910');
    setSauves(lireVersetsSauves());
    const ref = params.get('ref');
    const dernier = lirePref('mc_bible_position', '');
    if (ref) {
      const r = lireReference(ref);
      if (r) { setLivreNr(r.livre.nr); setChapitre(r.chapitre); setSurligne(r.verset); return; }
    }
    if (dernier) {
      const [l, c] = dernier.split('/').map(Number);
      if (l >= 1 && l <= 66 && c >= 1) { setLivreNr(l); setChapitre(c); }
    }
  }, [langueSite]); // eslint-disable-line react-hooks/exhaustive-deps

  const livre = LIVRES.find((l) => l.nr === livreNr);
  const langue = VERSIONS[version].langue;

  useEffect(() => {
    let annule = false;
    setVersets(null);
    setErreur('');
    chargerChapitre(version, livreNr, chapitre)
      .then((v) => { if (!annule) { setVersets(v); ecrirePref('mc_bible_position', `${livreNr}/${chapitre}`); } })
      .catch((e) => { if (!annule) setErreur(e.message || 'Impossible de charger le texte.'); });
    return () => { annule = true; };
  }, [version, livreNr, chapitre]);

  const rechargerNotes = useCallback(async () => {
    if (!supabase || !utilisateur) { setNotes([]); return; }
    const { data } = await supabase.from('notes_bible').select('id, verset, texte').eq('livre', livreNr).eq('chapitre', chapitre).order('verset', { nullsFirst: true }).order('cree_le');
    setNotes(data || []);
  }, [utilisateur, livreNr, chapitre]);
  useEffect(() => { rechargerNotes(); }, [rechargerNotes]);

  // Historique de lecture (compte connecté)
  useEffect(() => {
    if (!versets || !supabase || !utilisateur) return;
    supabase.from('lecture_bible').upsert({ utilisateur: utilisateur.id, livre: livreNr, chapitre, jour: new Date().toISOString().slice(0, 10), lu_le: new Date().toISOString() }).then(() => {}, () => {});
  }, [versets, utilisateur, livreNr, chapitre]);

  // Lecture à voix haute (synthèse vocale de l'appareil)
  useEffect(() => () => { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); }, [livreNr, chapitre, version]);
  function ecouter() {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth) { setInfo(t('La lecture audio n’est pas disponible sur cet appareil.')); return; }
    if (lecture) { synth.cancel(); setLecture(false); return; }
    synth.cancel();
    const lang = VERSIONS[version].langue === 'fr' ? 'fr-FR' : 'en-US';
    const fragments = versets.map((v) => v.texte);
    fragments.forEach((f, i) => {
      const u = new SpeechSynthesisUtterance(f); u.lang = lang; u.rate = 0.95;
      if (i === fragments.length - 1) u.onend = () => setLecture(false);
      u.onerror = () => setLecture(false);
      synth.speak(u);
    });
    setLecture(true);
  }

  async function hors() {
    setTelechargement('0 %');
    try { await telechargerLivre(version, livre, (c, n) => setTelechargement(`${Math.round((100 * c) / n)} %`)); setTelechargement(t('Disponible hors connexion ✓')); }
    catch (e) { setTelechargement(t('Échec du téléchargement. Réessayez avec une bonne connexion.')); }
  }

  useEffect(() => {
    if (!versets || !surligne) return;
    const el = document.getElementById(`v${surligne}`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [versets, surligne]);

  function changerVersion(v) { setVersion(v); ecrirePref('mc_bible_version', v); }
  function allerA(nr, ch, v = null) { setLivreNr(nr); setChapitre(ch); setSurligne(v); window.scrollTo({ top: 0 }); }

  function precedent() {
    if (chapitre > 1) allerA(livreNr, chapitre - 1);
    else if (livreNr > 1) { const p = LIVRES[livreNr - 2]; allerA(p.nr, p.chapitres); }
  }
  function suivant() {
    if (chapitre < livre.chapitres) allerA(livreNr, chapitre + 1);
    else if (livreNr < 66) allerA(livreNr + 1, 1);
  }

  function chercher(e) {
    e.preventDefault();
    const r = lireReference(recherche);
    if (!r) { setMessageRecherche(t('Référence non reconnue. Exemples : Jean 3:16, Psaumes 23, 1 Corinthiens 13.')); return; }
    setMessageRecherche('');
    allerA(r.livre.nr, r.chapitre, r.verset);
  }

  const estSauve = (v) => sauves.some((s) => s.livre === livreNr && s.chapitre === chapitre && s.verset === v);
  function basculer(v) {
    const liste = estSauve(v.verset)
      ? sauves.filter((s) => !(s.livre === livreNr && s.chapitre === chapitre && s.verset === v.verset))
      : [...sauves, { livre: livreNr, chapitre, verset: v.verset }];
    setSauves(liste);
    ecrireVersetsSauves(liste);
  }

  async function partager(v) {
    const texte = `« ${v.texte} » — ${nomLivre(livre, langue)} ${chapitre}:${v.verset} (${VERSIONS[version].court})\nMYCHURCH Kongo`;
    try {
      if (navigator.share) await navigator.share({ text: texte });
      else { await navigator.clipboard.writeText(texte); setInfo(t('Verset copié.')); setTimeout(() => setInfo(''), 2000); }
    } catch {}
  }

  const groupes = useMemo(() => [
    [t('Ancien Testament'), LIVRES.filter((l) => l.testament === 'AT')],
    [t('Nouveau Testament'), LIVRES.filter((l) => l.testament === 'NT')],
  ], [t]);

  return (
    <div className="conteneur section" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 760 }}>
      <h1 style={{ fontSize: 26 }}>Bible</h1>

      <div className="puces">
        {Object.values(VERSIONS).map((v) => (
          <button key={v.code} type="button" className="puce" aria-pressed={version === v.code} onClick={() => changerVersion(v.code)}>
            {v.nom} ({v.court})
          </button>
        ))}
      </div>

      <form className="barre-recherche" style={{ border: '1px solid var(--trait)' }} onSubmit={chercher} role="search">
        <Icone nom="recherche" />
        <label htmlFor="ref" style={{ position: 'absolute', left: -9999 }}>Référence biblique</label>
        <input id="ref" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={t('Aller à… ex. Jean 3:16')} />
      </form>
      {messageRecherche ? <p className="discret" style={{ margin: 0 }}>{messageRecherche}</p> : null}

      <div className="filtres">
        <select aria-label={t('Livre')} value={livreNr} onChange={(e) => allerA(Number(e.target.value), 1)}>
          {groupes.map(([titre, liste]) => (
            <optgroup key={titre} label={titre}>
              {liste.map((l) => <option key={l.nr} value={l.nr}>{nomLivre(l, langue)}</option>)}
            </optgroup>
          ))}
        </select>
        <select aria-label={t('Chapitre')} value={chapitre} onChange={(e) => allerA(livreNr, Number(e.target.value))}>
          {Array.from({ length: livre.chapitres }, (_, i) => <option key={i + 1} value={i + 1}>{t('Chapitre')} {i + 1}</option>)}
        </select>
      </div>

      <article style={{ padding: 18, border: '1px solid var(--trait)', borderRadius: 18 }}>
        <h2 style={{ marginBottom: 12 }}>{nomLivre(livre, langue)} {chapitre}</h2>
        {versets ? (
          <div className="ligne" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <button type="button" className="bouton secondaire petit" onClick={ecouter} aria-pressed={lecture}>{lecture ? <><IcWA n="arret" t={16} /> {t('Arrêter')}</> : <><IcWA n="volume" t={16} /> {t('Écouter')}</>}</button>
            <button type="button" className="bouton secondaire petit" onClick={hors}><IcWA n="telecharger" t={16} /> {t('Lire ce livre hors connexion')}</button>
            {telechargement ? <span role="status" className="discret">{telechargement}</span> : null}
          </div>
        ) : null}
        {erreur ? (
          <div className="encadre">
            <strong>{t('Le texte n’a pas pu être chargé.')}</strong> {erreur}. {t('Vérifiez votre connexion internet puis réessayez.')}
            <div style={{ marginTop: 8 }}><button type="button" className="bouton petit" onClick={() => allerA(livreNr, chapitre, surligne)}>{t('Réessayer')}</button></div>
          </div>
        ) : versets === null ? <p className="discret">{t('Chargement…')}</p> : (
          <div style={{ lineHeight: 1.75, fontSize: 17 }}>
            {versets.map((v) => (
              <p key={v.verset} id={`v${v.verset}`} style={{ margin: '0 0 8px', padding: '4px 6px', borderRadius: 8, background: surligne === v.verset ? 'rgba(232,137,43,.18)' : 'transparent' }}>
                <sup style={{ fontWeight: 700, color: 'var(--primaire, #2F5BD6)', marginRight: 6 }}>{v.verset}</sup>
                {v.texte}
                {notes.filter((n) => n.verset === v.verset).map((n) => <span key={n.id} className="discret" style={{ display: 'block', fontSize: 14, marginTop: 4 }}><IcWA n="crayon" t={14} /> {n.texte}</span>)}
                <span style={{ whiteSpace: 'nowrap', marginLeft: 8 }}>
                  <button type="button" aria-label={estSauve(v.verset) ? 'Retirer des versets enregistrés' : 'Enregistrer ce verset'} aria-pressed={estSauve(v.verset)}
                    onClick={() => basculer(v)} style={{ background: 'none', border: 0, cursor: 'pointer', color: estSauve(v.verset) ? '#D6336C' : 'var(--discret, #6B7488)', verticalAlign: 'middle' }}>
                    <Icone nom="coeur" taille={16} />
                  </button>
                  <button type="button" aria-label="Partager ce verset" onClick={() => partager(v)}
                    style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--discret, #6B7488)', verticalAlign: 'middle' }}>
                    <Icone nom="partage" taille={16} />
                  </button>
                </span>
              </p>
            ))}
          </div>
        )}
        {info ? <p className="discret" role="status">{info}</p> : null}
      </article>

      <div className="ligne entre">
        <button type="button" className="bouton petit" onClick={precedent} disabled={livreNr === 1 && chapitre === 1}>{t('← Précédent')}</button>
        <button type="button" className="bouton petit" onClick={suivant} disabled={livreNr === 66 && chapitre === livre.chapitres}>{t('Suivant →')}</button>
      </div>

      <BibleOutils utilisateur={utilisateur} livreNr={livreNr} chapitre={chapitre} langue={langue} versets={versets} notes={notes} rechargerNotes={rechargerNotes} allerA={allerA} />

      {sauves.length ? (
        <section>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t('Mes versets enregistrés')}</h2>
          <div className="puces">
            {sauves.map((s) => {
              const l = LIVRES.find((x) => x.nr === s.livre);
              return (
                <button key={`${s.livre}-${s.chapitre}-${s.verset}`} type="button" className="puce" onClick={() => allerA(s.livre, s.chapitre, s.verset)}>
                  {nomLivre(l, langue)} {s.chapitre}:{s.verset}
                </button>
              );
            })}
          </div>
          <p className="discret" style={{ fontSize: 13 }}>{t('Enregistrés sur cet appareil.')}</p>
        </section>
      ) : null}

      <p className="discret" style={{ fontSize: 13 }}>
        {t('Textes dans le domaine public : Louis Segond 1910 et World English Bible. Source technique : API ouverte getBible.')}
      </p>
    </div>
  );
}
