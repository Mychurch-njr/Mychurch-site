'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { Avatar } from '@/components/Publication';
import { storiesActives, storiesGroupe, voirStory, supprimerStory, publierStory, purgerStories } from '@/lib/stories';

const DUREE = 6000;

function Visionneuse({ groupes, depart, onFermer, onChange }) {
  const { t, langue } = useLangue();
  const [g, setG] = useState(depart);
  const [items, setItems] = useState(null);
  const [i, setI] = useState(0);
  const [info, setInfo] = useState('');
  const tm = useRef(null);
  const groupe = groupes[g];

  useEffect(() => {
    let vivant = true; setItems(null); setI(0); setInfo('');
    storiesGroupe(groupe.cle).then((d) => {
      if (!vivant) return;
      if (!d.length) { suivantGroupe(); return; }
      setItems(d);
      const premier = d.findIndex((x) => !x.vu);
      setI(premier > 0 ? premier : 0);
    }).catch((e) => { if (vivant) setInfo(e.message); });
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);

  const courant = items && items[i];
  const suivantGroupe = useCallback(() => { if (g < groupes.length - 1) setG(g + 1); else onFermer(); }, [g, groupes.length, onFermer]);
  const suivant = useCallback(() => { if (items && i < items.length - 1) setI(i + 1); else suivantGroupe(); }, [items, i, suivantGroupe]);
  const precedent = () => { if (i > 0) setI(i - 1); else if (g > 0) setG(g - 1); };

  useEffect(() => {
    if (!courant) return undefined;
    voirStory(courant.id).catch(() => {});
    tm.current = setTimeout(suivant, DUREE);
    return () => clearTimeout(tm.current);
  }, [courant, suivant]);

  async function supprimer() {
    if (!window.confirm(t('Supprimer cette story ?'))) return;
    try { await supprimerStory(courant.id); onChange(); const reste = items.filter((x) => x.id !== courant.id); if (reste.length) { setItems(reste); setI(Math.min(i, reste.length - 1)); } else suivantGroupe(); }
    catch (e) { setInfo(e.message); }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Story')} style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', gap: 4, padding: 'calc(10px + env(safe-area-inset-top)) 10px 6px' }}>
        {(items || []).map((x, k) => (
          <span key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,.3)', overflow: 'hidden' }}>
            <span key={k === i ? `a${i}${g}` : `b${k}`} style={{ display: 'block', height: '100%', background: '#fff', width: k < i ? '100%' : '0%', animation: k === i ? `mc-story ${DUREE}ms linear forwards` : 'none' }} />
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 12px' }}>
        <Avatar nom={groupe.nom} photo={groupe.photo} taille={36} />
        <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{groupe.nom}</strong>
          {courant ? <span style={{ fontSize: 12, opacity: 0.8 }}>{ilYa(courant.cree_le, langue)}</span> : null}
        </span>
        <button type="button" onClick={onFermer} aria-label={t('Fermer')} style={{ background: 'none', border: 0, color: '#fff', fontSize: 28, cursor: 'pointer', padding: '0 8px' }}>×</button>
      </div>
      <div style={{ flex: 1, position: 'relative', display: 'grid', placeItems: 'center', minHeight: 0 }}>
        {courant ? <img src={courant.url} alt="" decoding="async" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /> : <span style={{ opacity: 0.7 }}>{info || t('Chargement…')}</span>}
        <button type="button" aria-label={t('Précédent')} onClick={precedent} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '35%', background: 'transparent', border: 0 }} />
        <button type="button" aria-label={t('Suivant')} onClick={suivant} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '65%', background: 'transparent', border: 0 }} />
      </div>
      <div style={{ padding: '10px 16px calc(14px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {courant && courant.legende ? <p style={{ margin: 0, textAlign: 'center' }}>{courant.legende}</p> : null}
        {courant && courant.peut_gerer ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
            <span>👁 {courant.nb_vues || 0}</span>
            <button type="button" onClick={supprimer} style={{ background: 'rgba(255,255,255,.15)', border: 0, color: '#fff', borderRadius: 999, padding: '6px 14px', cursor: 'pointer' }}>{t('Supprimer')}</button>
          </div>
        ) : null}
        {info && courant ? <span role="alert" style={{ fontSize: 12 }}>{info}</span> : null}
      </div>
    </div>
  );
}

function Publication({ fichier, eglises, utilisateurId, onFini, onAnnuler }) {
  const { t } = useLangue();
  const [legende, setLegende] = useState('');
  const [lieu, setLieu] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [aperc] = useState(() => URL.createObjectURL(fichier));
  useEffect(() => () => URL.revokeObjectURL(aperc), [aperc]);
  async function publier() {
    setEnvoi(true); setErreur('');
    try { await publierStory({ utilisateurId, fichier, legende: legende.trim(), lieuId: lieu || null }); onFini(); }
    catch (e) { setErreur(e.message); setEnvoi(false); }
  }
  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,.85)', display: 'grid', placeItems: 'center', padding: 16, overflow: 'auto' }}>
      <div className="panneau" style={{ width: '100%', maxWidth: 420, gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Nouvelle story')}</h2>
        <img src={aperc} alt="" style={{ width: '100%', maxHeight: '50vh', objectFit: 'contain', borderRadius: 12, background: '#000' }} />
        <input aria-label={t('Légende')} placeholder={t('Légende (facultatif)')} maxLength={200} value={legende} onChange={(e) => setLegende(e.target.value)} />
        {eglises.length ? (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="discret">{t('Publier en tant que')}</span>
            <select value={lieu} onChange={(e) => setLieu(e.target.value)}>
              <option value="">{t('Moi (visible par mes amis)')}</option>
              {eglises.map((e) => <option key={e.lieu_id} value={e.lieu_id}>{e.lieux && e.lieux.nom} {t('(visible par tous)')}</option>)}
            </select>
          </label>
        ) : null}
        <span className="discret" style={{ fontSize: 12 }}>{t('Elle disparaîtra automatiquement après 24 h.')}</span>
        {erreur ? <span role="alert" className="discret">{erreur}</span> : null}
        <div className="ligne">
          <button type="button" className="bouton" onClick={publier} disabled={envoi}>{envoi ? '…' : t('Publier')}</button>
          <button type="button" className="bouton secondaire" onClick={onAnnuler} disabled={envoi}>{t('Annuler')}</button>
        </div>
      </div>
    </div>
  );
}

// Barre de stories : photos visibles 24 h, façon réseau social
export default function StoriesBarre() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [groupes, setGroupes] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [fichier, setFichier] = useState(null);
  const [eglises, setEglises] = useState([]);
  const [info, setInfo] = useState('');

  const charger = useCallback(() => { if (supabase) storiesActives().then(setGroupes).catch(() => setGroupes([])); }, []);
  useEffect(() => { if (supabase) { purgerStories().catch(() => {}); } charger(); }, [charger, utilisateur]);
  useEffect(() => {
    if (!supabase || !utilisateur) { setEglises([]); return; }
    supabase.from('roles').select('lieu_id, lieux(nom)').eq('utilisateur', utilisateur.id).eq('niveau', 'responsable').not('lieu_id', 'is', null)
      .then(({ data }) => setEglises(data || []));
  }, [utilisateur]);

  if (!supabase) return null;
  const liste = groupes || [];
  if (!utilisateur && !liste.length) return null;
  const moi = utilisateur ? `u:${utilisateur.id}` : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '2px 2px 8px', scrollbarWidth: 'none' }}>
        {utilisateur ? (
          <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 'none', width: 68, cursor: 'pointer' }}>
            <span style={{ width: 62, height: 62, borderRadius: '50%', border: '2px dashed var(--marque-2)', display: 'grid', placeItems: 'center', fontSize: 28, color: 'var(--marque-2)' }} aria-hidden="true">+</span>
            <span style={{ fontSize: 12, textAlign: 'center' }}>{t('Ma story')}</span>
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { setInfo(''); setFichier(f); } }} />
          </label>
        ) : null}
        {liste.map((gr, k) => (
          <button key={gr.cle} type="button" onClick={() => setOuvert(k)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 'none', width: 68, background: 'none', border: 0, cursor: 'pointer', color: 'inherit', padding: 0 }}>
            <span style={{ width: 62, height: 62, borderRadius: '50%', padding: 3, background: gr.tout_vu ? 'var(--trait)' : 'linear-gradient(135deg, #F2A93B, #C2410C 55%, #2F5BD6)', display: 'grid', placeItems: 'center' }}>
              <span style={{ width: 56, height: 56, borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--fond)', display: 'block' }}>
                {gr.miniature ? <img src={gr.miniature} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Avatar nom={gr.nom} photo={gr.photo} taille={52} />}
              </span>
            </span>
            <span style={{ fontSize: 12, maxWidth: 68, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gr.cle === moi ? t('Ma story') : gr.nom}</span>
          </button>
        ))}
      </div>
      {info ? <span role="status" className="discret">{info}</span> : null}
      {fichier ? <Publication fichier={fichier} eglises={eglises} utilisateurId={utilisateur.id} onAnnuler={() => setFichier(null)} onFini={() => { setFichier(null); setInfo(t('Story publiée pour 24 h.')); charger(); }} /> : null}
      {ouvert !== null && liste[ouvert] ? <Visionneuse groupes={liste} depart={ouvert} onFermer={() => { setOuvert(null); charger(); }} onChange={charger} /> : null}
    </div>
  );
}
