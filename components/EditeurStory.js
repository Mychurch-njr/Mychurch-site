'use client';

import { IcWA } from '@/components/Icones';
import { useEffect, useRef, useState } from 'react';
import { useLangue } from '@/lib/i18n';
import { construireFond, composer, canvasEnBlob, L, H, FONDS, COULEURS, FILTRES, STICKERS, TAILLES_TEXTE } from '@/lib/storyCanvas';
import { publierStory } from '@/lib/stories';

let compteur = 0;
const nouvelId = () => `e${Date.now()}-${++compteur}`;

// Éditeur de story : outils à droite (Texte, Stickers, Effets), éléments déplaçables au doigt, « Partager » en bas
export default function EditeurStory({ fichier, eglises, utilisateurId, onFini, onAnnuler }) {
  const { t } = useLangue();
  const canvas = useRef(null);
  const fondCache = useRef(null);
  const boites = useRef([]);
  const glisse = useRef(null);
  const [image, setImage] = useState(null);
  const [fondIdx, setFondIdx] = useState(0);
  const [filtre, setFiltre] = useState('aucun');
  const [items, setItems] = useState(() => (fichier ? [] : [{ id: nouvelId(), k: 't', texte: '', couleur: '#FFFFFF', taille: 2, bandeau: false, x: 0.5, y: 0.45 }]));
  const [sel, setSel] = useState(() => null);
  const [panneau, setPanneau] = useState(fichier ? null : 'texte'); // texte | stickers | effets | null
  const [lieu, setLieu] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => { if (!fichier) setSel((s) => s || items[0].id); /* eslint-disable-next-line */ }, []);
  useEffect(() => {
    let vivant = true;
    if (fichier) createImageBitmap(fichier).then((b) => { if (vivant) setImage(b); }).catch(() => setErreur(t('Image illisible')));
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fichier]);

  // Fond (photo + filtre) : recalculé seulement quand il change
  useEffect(() => {
    if (fichier && !image) return;
    if (!fondCache.current) fondCache.current = document.createElement('canvas');
    construireFond(fondCache.current, { image, fond: fondIdx, filtre });
    if (canvas.current) boites.current = composer(canvas.current, fondCache.current, items, sel);
  }, [image, fichier, fondIdx, filtre]); // eslint-disable-line react-hooks/exhaustive-deps
  // Éléments : redessinés à chaque changement
  useEffect(() => { if (canvas.current && fondCache.current) boites.current = composer(canvas.current, fondCache.current, items, sel); }, [items, sel]);

  const courant = items.find((i) => i.id === sel) || null;
  const maj = (id, p) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));

  function ajouterTexte() {
    const ex = items.find((i) => i.k === 't' && !(i.texte || '').trim());
    if (ex) { setSel(ex.id); setPanneau('texte'); return; }
    const it = { id: nouvelId(), k: 't', texte: '', couleur: '#FFFFFF', taille: 2, bandeau: false, x: 0.5, y: 0.45 };
    setItems((l) => [...l, it]); setSel(it.id); setPanneau('texte');
  }
  function ajouterSticker(e) {
    const it = { id: nouvelId(), k: 's', emoji: e, px: 260, x: 0.5, y: 0.5 };
    setItems((l) => [...l, it]); setSel(it.id); setPanneau(null);
  }
  function supprimer() { setItems((l) => l.filter((i) => i.id !== sel)); setSel(null); setPanneau(null); }

  // Glisser les éléments au doigt
  const pos = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * L, y: ((e.clientY - r.top) / r.height) * H }; };
  function enBas(e) {
    const p = pos(e);
    const touche = [...boites.current].reverse().find((b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1);
    if (touche) {
      const it = items.find((i) => i.id === touche.id);
      setSel(touche.id); if (it.k === 't' && sel === touche.id) setPanneau('texte');
      glisse.current = { id: touche.id, dx: p.x - it.x * L, dy: p.y - it.y * H, bouge: false };
      canvas.current.setPointerCapture(e.pointerId);
    } else { setSel(null); if (panneau === 'texte') setPanneau(null); }
  }
  function enMouvement(e) {
    const g = glisse.current; if (!g) return;
    const p = pos(e); g.bouge = true;
    maj(g.id, { x: Math.min(0.97, Math.max(0.03, (p.x - g.dx) / L)), y: Math.min(0.97, Math.max(0.03, (p.y - g.dy) / H)) });
  }
  const enHaut = () => { glisse.current = null; };

  async function partager() {
    const vides = items.filter((i) => i.k === 's' || (i.texte || '').trim());
    if (!fichier && !vides.length) { setErreur(t('Écrivez un texte ou choisissez une photo.')); return; }
    setEnvoi(true); setErreur('');
    try {
      const sortie = document.createElement('canvas');
      composer(sortie, fondCache.current, vides, null);
      const blob = await canvasEnBlob(sortie);
      await publierStory({ utilisateurId, blob, lieuId: lieu || null });
      onFini();
    } catch (e) { setErreur(e.message); setEnvoi(false); }
  }

  const rond = { width: 52, height: 52, borderRadius: '50%', border: 0, background: 'rgba(60,60,60,.72)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700, cursor: 'pointer', flex: 'none' };
  const ombre = { color: '#fff', fontWeight: 800, fontSize: 17, textShadow: '0 1px 4px rgba(0,0,0,.7)' };
  const outil = (id, label, icone) => (
    <button key={id} type="button" onClick={() => { if (id === 'texte') ajouterTexte(); else { setPanneau(panneau === id ? null : id); } }} style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', background: 'none', border: 0, cursor: 'pointer', padding: 0 }}>
      <span style={ombre}>{label}</span><span style={rond}>{icone}</span>
    </button>
  );
  const pillule = (actif) => ({ border: actif ? '2px solid #fff' : '2px solid transparent', borderRadius: 999, padding: '6px 12px', background: actif ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.12)', color: '#fff', cursor: 'pointer', fontSize: 14, whiteSpace: 'nowrap' });

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Nouvelle story')} style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0, position: 'relative', margin: 'env(safe-area-inset-top) 0 0' }}>
        <canvas ref={canvas} onPointerDown={enBas} onPointerMove={enMouvement} onPointerUp={enHaut} onPointerCancel={enHaut}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', borderRadius: 18, touchAction: 'none', background: '#000' }} />

        <button type="button" onClick={onAnnuler} disabled={envoi} aria-label={t('Retour')} style={{ ...rond, position: 'absolute', left: 12, top: 12, background: 'rgba(0,0,0,.45)', fontSize: 28 }}><IcWA n="retour" t={24} /></button>

        {courant ? (
          <div style={{ position: 'absolute', top: 12, left: 76, right: 12, display: 'flex', justifyContent: 'center', gap: 8 }}>
            {courant.k === 's' ? (
              <>
                <button type="button" style={pillule(false)} onClick={() => maj(courant.id, { px: Math.max(90, courant.px - 50) })}>A−</button>
                <button type="button" style={pillule(false)} onClick={() => maj(courant.id, { px: Math.min(700, courant.px + 50) })}>A+</button>
              </>
            ) : (
              <>
                <button type="button" style={pillule(false)} onClick={() => maj(courant.id, { taille: Math.max(0, (courant.taille ?? 2) - 1) })}>A−</button>
                <button type="button" style={pillule(false)} onClick={() => maj(courant.id, { taille: Math.min(TAILLES_TEXTE.length - 1, (courant.taille ?? 2) + 1) })}>A+</button>
              </>
            )}
            <button type="button" style={pillule(false)} onClick={supprimer} aria-label={t('Supprimer')}><IcWA n="corbeille" t={20} /></button>
          </div>
        ) : null}

        <div style={{ position: 'absolute', right: 14, top: '22%', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {outil('stickers', t('Stickers'), <IcWA n="sourire" t={24} />)}
          {outil('texte', t('Texte'), <IcWA n="texteAa" t={24} />)}
          {outil('effets', t('Effets'), <IcWA n="etincelle" t={22} />)}
        </div>
      </div>

      {panneau ? (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5, background: 'rgba(15,15,20,.94)', borderRadius: '20px 20px 0 0', padding: '12px 14px calc(14px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '48vh', overflowY: 'auto' }}>
          {panneau === 'texte' && courant && courant.k === 't' ? (
            <>
              <textarea autoFocus aria-label={t('Texte de la story')} placeholder={t('Écrivez votre texte…')} value={courant.texte} maxLength={200} rows={2} onChange={(e) => maj(courant.id, { texte: e.target.value })}
                style={{ borderRadius: 12, border: '1px solid rgba(255,255,255,.3)', background: 'rgba(255,255,255,.08)', color: '#fff', padding: 10, fontSize: 16, resize: 'none' }} />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {COULEURS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => maj(courant.id, { couleur: c })} style={{ width: 30, height: 30, borderRadius: '50%', background: c, border: courant.couleur === c ? '3px solid #F2A93B' : '2px solid rgba(255,255,255,.5)', cursor: 'pointer' }} />)}
                <button type="button" onClick={() => maj(courant.id, { bandeau: !courant.bandeau })} style={pillule(courant.bandeau)}>{t('Fond')}</button>
                <button type="button" onClick={() => setPanneau(null)} style={{ ...pillule(false), marginLeft: 'auto', background: '#fff', color: '#000', fontWeight: 700 }}>OK</button>
              </div>
            </>
          ) : null}
          {panneau === 'stickers' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4 }}>
              {STICKERS.map((e) => <button key={e} type="button" onClick={() => ajouterSticker(e)} style={{ background: 'none', border: 0, fontSize: 30, cursor: 'pointer', padding: 4 }} aria-label={e}>{e}</button>)}
            </div>
          ) : null}
          {panneau === 'effets' ? (
            <>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                {FILTRES.map(([id, nom]) => <button key={id} type="button" onClick={() => setFiltre(id)} style={pillule(filtre === id)}>{t(nom)}</button>)}
              </div>
              {!fichier ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  {FONDS.map((f, k) => <button key={k} type="button" aria-label={t('Couleur de fond')} onClick={() => setFondIdx(k)} style={{ width: 34, height: 34, borderRadius: '50%', background: `linear-gradient(135deg, ${f[0]}, ${f[1]})`, border: fondIdx === k ? '3px solid #fff' : '2px solid rgba(255,255,255,.4)', cursor: 'pointer' }} />)}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px calc(12px + env(safe-area-inset-bottom))', background: '#000' }}>
        {eglises.length ? (
          <select aria-label={t('Publier en tant que')} value={lieu} onChange={(e) => setLieu(e.target.value)} style={{ borderRadius: 999, padding: '10px 12px', background: '#2B2B2E', color: '#fff', border: 0, fontSize: 14, maxWidth: '55%' }}>
            <option value="">{t('Mes amis')}</option>
            {eglises.map((e) => <option key={e.lieu_id} value={e.lieu_id}>{e.lieux && e.lieux.nom} · {t('Public')}</option>)}
          </select>
        ) : <span style={{ background: '#2B2B2E', borderRadius: 999, padding: '10px 14px', fontSize: 14 }}><IcWA n="amis" t={16} /> {t('Mes amis')}</span>}
        <button type="button" onClick={partager} disabled={envoi} style={{ background: '#fff', color: '#000', border: 0, borderRadius: 12, padding: '14px 34px', fontWeight: 800, fontSize: 18, cursor: 'pointer' }}>{envoi ? '…' : t('Partager')}</button>
      </div>
      {erreur ? <span role="alert" style={{ position: 'absolute', left: 14, right: 14, bottom: 84, zIndex: 6, background: '#7F1D1D', borderRadius: 10, padding: '8px 12px', fontSize: 13 }}>{erreur}</span> : null}
    </div>
  );
}
