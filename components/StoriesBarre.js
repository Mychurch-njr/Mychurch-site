'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';
import { Avatar } from '@/components/Publication';
import { storiesActives, storiesGroupe, voirStory, supprimerStory, purgerStories } from '@/lib/stories';
import EditeurStory from '@/components/EditeurStory';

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

// Barre de stories façon réseau social : cartes verticales, « Créer une story » en premier
export default function StoriesBarre() {
  const { t } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [groupes, setGroupes] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [editeur, setEditeur] = useState(null); // { fichier: File | null }
  const [choix, setChoix] = useState(false);
  const [eglises, setEglises] = useState([]);
  const [info, setInfo] = useState('');
  const [moiPhoto, setMoiPhoto] = useState(null);

  const charger = useCallback(() => { if (supabase) storiesActives().then(setGroupes).catch(() => setGroupes([])); }, []);
  useEffect(() => { if (supabase) { purgerStories().catch(() => {}); } charger(); }, [charger, utilisateur]);
  useEffect(() => {
    if (!supabase || !utilisateur) { setEglises([]); setMoiPhoto(null); return; }
    supabase.from('roles').select('lieu_id, lieux(nom)').eq('utilisateur', utilisateur.id).eq('niveau', 'responsable').not('lieu_id', 'is', null)
      .then(({ data }) => setEglises(data || []));
    supabase.from('profils').select('photo_url').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setMoiPhoto((data && data.photo_url) || null), () => {});
  }, [utilisateur]);

  if (!supabase) return null;
  const liste = groupes || [];
  if (!utilisateur && !liste.length) return null;
  const moi = utilisateur ? `u:${utilisateur.id}` : null;
  const W = 112; const Ht = 190;
  const carte = { position: 'relative', flex: 'none', width: W, height: Ht, borderRadius: 14, overflow: 'hidden', border: 0, padding: 0, cursor: 'pointer', color: '#fff', background: '#1B2647', boxShadow: '0 2px 8px rgba(0,0,0,.18)', textAlign: 'left' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '2px 2px 8px', scrollbarWidth: 'none' }}>
        {utilisateur ? (
          <button type="button" onClick={() => setChoix(true)} style={{ ...carte, color: 'inherit', background: 'var(--surface)', border: '1px solid var(--trait)', display: 'flex', flexDirection: 'column' }} aria-label={t('Créer une story')}>
            <span style={{ flex: 1, background: '#16348C', display: 'block', position: 'relative' }}>
              {moiPhoto ? <img src={moiPhoto} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ display: 'grid', placeItems: 'center', height: '100%', fontSize: 38, opacity: 0.5 }}>🙂</span>}
            </span>
            <span style={{ position: 'absolute', left: '50%', top: Ht * 0.62 - 20, transform: 'translateX(-50%)', width: 40, height: 40, borderRadius: '50%', background: '#2F5BD6', color: '#fff', border: '3px solid var(--surface)', display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 700 }} aria-hidden="true">+</span>
            <span style={{ height: Ht * 0.38, display: 'grid', placeItems: 'end center', paddingBottom: 8, fontSize: 12, fontWeight: 700 }}>{t('Créer une story')}</span>
          </button>
        ) : null}
        {liste.map((gr, k) => (
          <button key={gr.cle} type="button" onClick={() => setOuvert(k)} style={carte} aria-label={gr.nom}>
            {gr.miniature ? <img src={gr.miniature} alt="" loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
            <span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 35%, transparent 55%, rgba(0,0,0,.7) 100%)' }} />
            <span style={{ position: 'absolute', left: 8, top: 8, width: 38, height: 38, borderRadius: '50%', padding: 2, background: gr.tout_vu ? 'rgba(255,255,255,.55)' : 'linear-gradient(135deg, #2F5BD6, #60A5FA)', display: 'grid', placeItems: 'center' }}>
              <span style={{ width: 32, height: 32, borderRadius: '50%', overflow: 'hidden', border: '2px solid #0B0F1A', display: 'block' }}><Avatar nom={gr.nom} photo={gr.photo} taille={32} /></span>
            </span>
            <span style={{ position: 'absolute', left: 8, right: 8, bottom: 8, fontSize: 12, fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>{gr.cle === moi ? t('Votre story') : gr.nom}</span>
          </button>
        ))}
      </div>
      {info ? <span role="status" className="discret">{info}</span> : null}

      {choix ? (
        <div role="dialog" aria-modal="true" onClick={() => setChoix(false)} style={{ position: 'fixed', inset: 0, zIndex: 290, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} className="panneau" style={{ width: '100%', maxWidth: 480, borderRadius: '20px 20px 0 0', gap: 10, paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
            <h2 style={{ fontSize: 18 }}>{t('Créer une story')}</h2>
            <label className="bouton plein" style={{ cursor: 'pointer' }}>
              📷 {t('Photo')}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) { setChoix(false); setInfo(''); setEditeur({ fichier: f }); } }} />
            </label>
            <button type="button" className="bouton secondaire plein" onClick={() => { setChoix(false); setInfo(''); setEditeur({ fichier: null }); }}>Aa {t('Texte')}</button>
            <button type="button" className="bouton secondaire plein" onClick={() => setChoix(false)}>{t('Annuler')}</button>
          </div>
        </div>
      ) : null}
      {editeur ? <EditeurStory fichier={editeur.fichier} eglises={eglises} utilisateurId={utilisateur.id} onAnnuler={() => setEditeur(null)} onFini={() => { setEditeur(null); setInfo(t('Story publiée pour 24 h.')); charger(); }} /> : null}
      {ouvert !== null && liste[ouvert] ? <Visionneuse groupes={liste} depart={ouvert} onFermer={() => { setOuvert(null); charger(); }} onChange={charger} /> : null}
    </div>
  );
}
