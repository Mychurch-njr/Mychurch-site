'use client';

import { IcWA } from '@/components/Icones';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { mesAmis } from '@/lib/amis';
import { useLangue } from '@/lib/i18n';
import { publier } from '@/lib/social';
import { preparerVideo, compresserVideo, libererVideo } from '@/lib/video';
import { FONDS_PUB, MAX_TEXTE_FOND, tailleTexteFond } from '@/lib/fondsPublication';

const HUMEURS = ['🙏 se sent béni(e)', '😊 est reconnaissant(e)', '😇 est plein(e) de joie', '🕊️ est en prière', '🙌 est en adoration', '🥹 est ému(e)', '💪 est encouragé(e)', '😔 est fatigué(e)', '🕯️ est en deuil', '✨ est inspiré(e)'];
const EMOJIS = ['🙏', '❤️', '🙌', '😊', '😇', '🕊️', '✝️', '🔥', '👏', '😍', '🥹', '✨'];

// Création d'une publication plein écran : texte sur fond coloré (façon Facebook), photo, vidéo, type, église
export default function EditeurPublication({ utilisateurId, eglises, onFini, onAnnuler, section0 = '' }) {
  const { t } = useLangue();
  const [texte, setTexte] = useState('');
  const [fond, setFond] = useState(1);
  const [tous, setTous] = useState(false);
  const [plus, setPlus] = useState(true);
  const [emojis, setEmojis] = useState(false);
  const [type, setType] = useState('publication');
  const [auNomDe, setAuNomDe] = useState('');
  const [audience, setAudience] = useState('public');
  const [coms, setComs] = useState('tous');
  const [photos, setPhotos] = useState([]);
  const photo = photos[0] || null;
  const [ajout, setAjout] = useState(false);
  const [section, setSection] = useState(section0);
  const [humeur, setHumeur] = useState('');
  const [amis, setAmis] = useState(null);
  const [identifies, setIdentifies] = useState([]);
  const [lieuNom, setLieuNom] = useState('');
  const [lieuTag, setLieuTag] = useState(null);
  const [rechLieu, setRechLieu] = useState('');
  const [resLieu, setResLieu] = useState([]);
  const [sondage, setSondage] = useState(null);
  const [quand, setQuand] = useState('');
  const [peutProgrammer, setPeutProgrammer] = useState(false);
  const [video, setVideo] = useState(null);
  const [pct, setPct] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState('');

  const apercus = useMemo(() => photos.map((x) => URL.createObjectURL(x)), [photos]);
  const media = !!(photos.length || video);
  const fondActif = !media && !sondage && !humeur && fond > 0;

  useEffect(() => {
    if (eglises.length > 0) { setPeutProgrammer(true); return; }
    if (!supabase) return;
    supabase.from('organes_media').select('id', { count: 'exact', head: true }).eq('proprietaire', utilisateurId).eq('statut', 'approuve').then(({ count }) => setPeutProgrammer((count || 0) > 0), () => {});
  }, [eglises.length, utilisateurId]);
  useEffect(() => { if (section === 'amis' && amis === null) mesAmis().then(setAmis, () => setAmis([])); }, [section, amis]);
  useEffect(() => {
    if (rechLieu.trim().length < 2 || !supabase) { setResLieu([]); return undefined; }
    const h = setTimeout(() => { supabase.from('lieux').select('id, nom, ville').ilike('nom', `%${rechLieu.trim().replace(/[%_]/g, '')}%`).limit(5).then(({ data }) => setResLieu(data || []), () => setResLieu([])); }, 300);
    return () => clearTimeout(h);
  }, [rechLieu]);
  const f = FONDS_PUB[fondActif ? fond : 0];
  const couleurTexte = fondActif ? '#FFFFFF' : '#111111';
  const max = fondActif ? MAX_TEXTE_FOND : 2000;

  async function publierMaintenant() {
    if (!texte.trim()) { setMsg(t('Écrivez quelque chose.')); return; }
    if (sondage && sondage.filter((x) => x.trim()).length < 2) { setMsg(t('Un sondage demande au moins 2 choix.')); return; }
    setEnvoi(true); setMsg('');
    try {
      let vid = null;
      if (video) { setPct(0); vid = await compresserVideo(video, (x) => setPct(Math.round(x * 100))); setPct(100); }
      await publier({ utilisateurId, texte: texte.trim(), type, lieuId: auNomDe || null, video: vid, photos, fond: fondActif ? fond : null, humeur: humeur || null, identifies: identifies.map((x) => x.id), lieuNom: lieuTag ? null : (lieuNom.trim() || null), lieuTag: lieuTag ? lieuTag.id : null, sondage: sondage ? sondage.filter((x) => x.trim()).map((x) => x.trim()) : null, programmeLe: quand ? new Date(quand).toISOString() : null, audience: auNomDe ? 'public' : audience, commentaires: auNomDe ? 'tous' : coms });
      libererVideo(video);
      onFini();
    } catch (e) { setMsg(e.message); setPct(null); setEnvoi(false); }
  }
  function quitter() {
    if (envoi) return;
    if (texte.trim() && !window.confirm(t('Abandonner cette publication ?'))) return;
    libererVideo(video); onAnnuler();
  }

  const icone = { background: 'none', border: 0, fontSize: 28, cursor: 'pointer', padding: 8, lineHeight: 1 };
  const visibles = tous ? FONDS_PUB.map((x, k) => k) : FONDS_PUB.map((x, k) => k).slice(0, 7);
  return (
    <div role="dialog" aria-modal="true" aria-label={t('Créer une publication')} style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'var(--surface, #fff)', color: 'var(--texte, #111)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(10px + env(safe-area-inset-top)) 14px 10px', borderBottom: '1px solid var(--trait, #e5e7eb)' }}>
        <button type="button" onClick={quitter} aria-label={t('Fermer')} style={{ ...icone, fontSize: 30 }}>×</button>
        <strong style={{ fontSize: 18 }}>{t('Créer une publication')}</strong>
        <button type="button" onClick={publierMaintenant} disabled={envoi || !texte.trim()} style={{ background: 'none', border: 0, fontWeight: 800, fontSize: 17, color: texte.trim() ? '#1C74E4' : '#9CA3AF', cursor: 'pointer' }}>{envoi ? '…' : t('Publier')}</button>
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: f.c, overflowY: 'auto' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: media ? 'flex-start' : 'center', justifyContent: 'center', padding: fondActif ? 24 : 14 }}>
          <textarea autoFocus value={texte} maxLength={max} onChange={(e) => setTexte(e.target.value)} aria-label={t('Votre publication')}
            placeholder={fondActif ? t('Quoi de neuf ?') : t('Partagez une pensée, un témoignage, une annonce…')}
            className={fondActif ? 'pub-fond-texte' : undefined}
            style={{ width: '100%', border: 0, outline: 'none', background: 'transparent', resize: 'none', color: couleurTexte, caretColor: couleurTexte,
              textAlign: fondActif ? 'center' : 'left', fontWeight: fondActif ? 800 : 400, fontSize: fondActif ? tailleTexteFond(texte.length) : 18, lineHeight: 1.3,
              textShadow: fondActif ? '0 2px 6px rgba(0,0,0,.25)' : 'none', minHeight: fondActif ? 220 : 120, fontFamily: 'inherit' }} />
        </div>
        {photos.length ? (
          <div style={{ padding: '0 14px 12px', display: 'grid', gridTemplateColumns: photos.length === 1 ? '1fr' : 'repeat(3, 1fr)', gap: 6 }}>
            {apercus.map((u, k) => (
              <span key={u} style={{ position: 'relative' }}>
                <img alt="" src={u} style={{ width: '100%', maxHeight: photos.length === 1 ? 240 : 110, aspectRatio: photos.length === 1 ? undefined : '1', objectFit: 'cover', borderRadius: 10 }} />
                <button type="button" aria-label={t('Retirer')} onClick={() => setPhotos((l) => l.filter((_, i) => i !== k))} style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: '50%', border: 0, background: 'rgba(0,0,0,.6)', color: '#fff', cursor: 'pointer' }}>×</button>
              </span>
            ))}
          </div>
        ) : null}
        {humeur || identifies.length || lieuNom || lieuTag || quand ? (
          <div className="discret" style={{ padding: '0 14px 10px', fontSize: 14 }}>
            {humeur ? <>{humeur} </> : null}{identifies.length ? <>· {t('avec')} {identifies.map((x) => x.nom).join(', ')} </> : null}{lieuTag || lieuNom ? <>· 📍 {lieuTag ? lieuTag.nom : lieuNom} </> : null}{quand ? <>· 🕒 {new Date(quand).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</> : null}
          </div>
        ) : null}
        {sondage ? (
          <div style={{ padding: '0 14px 12px', display: 'grid', gap: 6 }}>
            <strong>{t('Sondage')}</strong>
            {sondage.map((o, k) => (
              <input key={k} value={o} maxLength={80} placeholder={`${t('Choix')} ${k + 1}`} onChange={(e) => setSondage((l) => l.map((y, i) => (i === k ? e.target.value : y)))} style={{ minHeight: 40, borderRadius: 10, border: '1px solid var(--trait)', padding: '0 10px', background: 'var(--surface)', color: 'inherit' }} />
            ))}
            <div className="ligne">
              {sondage.length < 6 ? <button type="button" className="bouton secondaire petit" onClick={() => setSondage((l) => [...l, ''])}>+ {t('Ajouter un choix')}</button> : null}
              <button type="button" className="bouton secondaire petit" onClick={() => setSondage(null)}>{t('Retirer le sondage')}</button>
            </div>
          </div>
        ) : null}
        {video ? <div style={{ padding: '0 14px 12px', fontSize: 13 }} className="discret"><IcWA n="video" t={16} /> {t('Vidéo')} · {Math.floor(video.duree / 60)}:{String(Math.round(video.duree % 60)).padStart(2, '0')} · {t('elle sera compressée avant l’envoi (gardez l’écran allumé).')}</div> : null}
        {pct !== null && envoi ? (
          <div role="status" style={{ padding: '0 14px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="discret">{pct < 100 ? `${t('Compression de la vidéo…')} ${pct} %` : t('Envoi…')}</span>
            <span style={{ height: 6, borderRadius: 3, background: 'var(--trait)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'var(--marque-2)' }} /></span>
          </div>
        ) : null}
        {msg ? <span role="alert" style={{ margin: '0 14px 10px', background: '#7F1D1D', color: '#fff', borderRadius: 10, padding: '8px 12px', fontSize: 13 }}>{msg}</span> : null}
      </div>

      {!media ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', overflowX: 'auto', background: 'var(--surface, #fff)' }}>
          {tous ? <button type="button" aria-label={t('Retour')} onClick={() => setTous(false)} style={{ ...chip(), width: 40, height: 40 }}><IcWA n="retour" t={20} /></button> : null}
          {visibles.map((k) => (
            <button key={k} type="button" aria-label={`${t('Fond')} ${k}`} onClick={() => setFond(k)}
              style={{ flex: 'none', width: 40, height: 40, borderRadius: 9, background: FONDS_PUB[k].c, border: k === 0 ? '1px solid #D1D5DB' : '0', outline: fond === k ? '3px solid #1C74E4' : 'none', outlineOffset: 2, cursor: 'pointer' }} />
          ))}
          {!tous ? <button type="button" aria-label={t('Plus de fonds')} onClick={() => setTous(true)} style={{ ...chip(), width: 40, height: 40, fontSize: 18 }}>▦</button> : null}
        </div>
      ) : null}

      {emojis ? (
        <div style={{ display: 'flex', gap: 4, padding: '6px 12px', overflowX: 'auto', background: 'var(--surface, #fff)', borderTop: '1px solid var(--trait, #e5e7eb)' }}>
          {EMOJIS.map((e) => <button key={e} type="button" onClick={() => setTexte((x) => (x + e).slice(0, max))} style={{ background: 'none', border: 0, fontSize: 28, cursor: 'pointer' }}>{e}</button>)}
        </div>
      ) : null}

      {ajout ? (
        <div style={{ padding: '10px 14px', background: 'var(--surface, #fff)', borderTop: '1px solid var(--trait, #e5e7eb)', display: 'grid', gap: 10, maxHeight: '45vh', overflowY: 'auto' }}>
          <strong>{t('Ajouter à votre publication')}</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[['humeur', `😊 ${t('Humeur')}`], ['amis', `🏷️ ${t('Identifier')}`], ['lieu', `📍 ${t('Lieu')}`], ['sondage', `📊 ${t('Sondage')}`], ...(peutProgrammer ? [['quand', `🕒 ${t('Programmer')}`]] : [])].map(([k, nom]) => (
              <button key={k} type="button" onClick={() => { if (k === 'sondage') { setSondage((x) => x || ['', '']); setAjout(false); setSection(''); } else setSection(section === k ? '' : k); }}
                style={{ border: '1px solid var(--trait, #d1d5db)', background: section === k ? '#E7F0FF' : 'transparent', color: section === k ? '#1C4DB3' : 'inherit', borderRadius: 999, padding: '8px 14px', fontWeight: 600, cursor: 'pointer' }}>{nom}</button>
            ))}
          </div>
          {section === 'humeur' ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {HUMEURS.map((h) => <button key={h} type="button" onClick={() => { setHumeur(humeur === h ? '' : h); setSection(''); }} style={{ border: '1px solid var(--trait, #d1d5db)', background: humeur === h ? '#E7F0FF' : 'transparent', color: 'inherit', borderRadius: 12, padding: '8px 12px', cursor: 'pointer' }}>{h}</button>)}
              {humeur ? <button type="button" className="bouton secondaire petit" onClick={() => { setHumeur(''); setSection(''); }}>{t('Retirer')}</button> : null}
            </div>
          ) : null}
          {section === 'amis' ? (
            amis === null ? <span className="discret">{t('Chargement…')}</span> : amis.length === 0 ? <span className="discret">{t('Vous n’avez pas encore d’amis à identifier.')}</span> : (
              <div style={{ display: 'grid', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                {amis.map((a) => {
                  const on = identifies.some((x) => x.id === a.id);
                  return <label key={a.id} className="ligne" style={{ gap: 8 }}><input type="checkbox" checked={on} onChange={() => setIdentifies((l) => (on ? l.filter((x) => x.id !== a.id) : l.length >= 10 ? l : [...l, { id: a.id, nom: a.nom }]))} /><span>{a.nom}</span></label>;
                })}
              </div>
            )
          ) : null}
          {section === 'lieu' ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <input value={lieuTag ? lieuTag.nom : lieuNom} maxLength={100} placeholder={t('Où êtes-vous ? (ou cherchez une église)')} onChange={(e) => { setLieuTag(null); setLieuNom(e.target.value); setRechLieu(e.target.value); }} style={{ minHeight: 42, borderRadius: 10, border: '1px solid var(--trait)', padding: '0 10px', background: 'var(--surface)', color: 'inherit' }} />
              {resLieu.map((l) => <button key={l.id} type="button" className="element" style={{ textAlign: 'left' }} onClick={() => { setLieuTag(l); setLieuNom(l.nom); setResLieu([]); setRechLieu(''); setSection(''); }}>⛪ <strong>{l.nom}</strong> <span className="discret">{l.ville}</span></button>)}
              {lieuNom || lieuTag ? <button type="button" className="bouton secondaire petit" style={{ justifySelf: 'start' }} onClick={() => { setLieuNom(''); setLieuTag(null); setResLieu([]); }}>{t('Retirer le lieu')}</button> : null}
            </div>
          ) : null}
          {section === 'quand' ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <label htmlFor="quand" className="discret">{t('Publier le (maximum 60 jours)')}</label>
              <input id="quand" type="datetime-local" value={quand} onChange={(e) => setQuand(e.target.value)} style={{ minHeight: 42 }} />
              {quand ? <button type="button" className="bouton secondaire petit" style={{ justifySelf: 'start' }} onClick={() => setQuand('')}>{t('Publier tout de suite')}</button> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {plus ? (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', padding: '10px 14px', background: 'var(--surface, #fff)', borderTop: '1px solid var(--trait, #e5e7eb)' }}>
          <select aria-label={t('Type')} value={type} onChange={(e) => setType(e.target.value)} style={{ minHeight: 40 }}>
            <option value="publication">{t('Publication')}</option>
            <option value="temoignage">{t('Témoignage')}</option>
            <option value="annonce">{t('Annonce')}</option>
          </select>
          {!auNomDe ? (
            <>
              <select aria-label={t('Qui peut voir ?')} value={audience} onChange={(e) => setAudience(e.target.value)} style={{ minHeight: 40 }}>
                <option value="public">🌍 {t('Public')}</option>
                <option value="amis">👥 {t('Amis')}</option>
                <option value="moi">🔒 {t('Moi seul')}</option>
              </select>
              <select aria-label={t('Qui peut commenter ?')} value={coms} onChange={(e) => setComs(e.target.value)} style={{ minHeight: 40 }}>
                <option value="tous">💬 {t('Tous peuvent commenter')}</option>
                <option value="amis">💬 {t('Amis seulement')}</option>
                <option value="personne">🚫 {t('Commentaires désactivés')}</option>
              </select>
            </>
          ) : null}
          {eglises.length > 0 ? (
            <select aria-label={t('Publier au nom de')} value={auNomDe} onChange={(e) => setAuNomDe(e.target.value)} style={{ minHeight: 40, maxWidth: 240 }}>
              <option value="">{t('En mon nom')}</option>
              {eglises.map((r) => <option key={r.lieu_id} value={r.lieu_id}>{r.lieux.nom}</option>)}
            </select>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', padding: '6px 8px calc(8px + env(safe-area-inset-bottom))', background: 'var(--surface, #fff)', borderTop: '1px solid var(--trait, #e5e7eb)', borderRadius: '18px 18px 0 0' }}>
        <label style={{ ...icone, cursor: 'pointer' }} aria-label={t('Photo')}><IcWA n="image" t={28} />
          <input type="file" accept="image/*" multiple style={{ display: 'none' }} disabled={envoi} onChange={(e) => { const xs = Array.from(e.target.files || []); e.target.value = ''; if (xs.length) { setPhotos((l) => [...l, ...xs].slice(0, 10)); setVideo(null); } }} />
        </label>
        <label style={{ ...icone, cursor: 'pointer' }} aria-label={t('Vidéo')}><IcWA n="video" t={30} />
          <input type="file" accept="video/*" style={{ display: 'none' }} disabled={envoi} onChange={async (e) => {
            const x = e.target.files && e.target.files[0]; e.target.value = ''; if (!x) return;
            setMsg('');
            try { const p = await preparerVideo(x); libererVideo(video); setVideo(p); setPhotos([]); } catch (err) { setMsg(err.message); }
          }} />
        </label>
        <button type="button" style={icone} aria-label={t('Emoji')} onClick={() => setEmojis(!emojis)}><IcWA n="sourire" t={28} /></button>
        {media ? <button type="button" style={{ ...icone, fontSize: 16, fontWeight: 700 }} disabled={envoi} onClick={() => { setPhotos([]); libererVideo(video); setVideo(null); }}>{t('Retirer')}</button> : null}
        <button type="button" style={icone} aria-label={t('Ajouter à votre publication')} onClick={() => setAjout(!ajout)}><IcWA n="plus" t={28} /></button>
        <button type="button" style={{ ...icone, fontSize: 22 }} aria-label={t('Plus d’options')} onClick={() => setPlus(!plus)}><IcWA n={plus ? 'bas' : 'haut'} t={28} /></button>
      </div>
    </div>
  );
}

function chip() { return { flex: 'none', borderRadius: 9, border: '1px solid #D1D5DB', background: '#F3F4F6', cursor: 'pointer', fontSize: 22, display: 'grid', placeItems: 'center' }; }
