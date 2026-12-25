'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

// Copie une photo (story) en version légère permanente dans photos-profils
async function copier(url, utilisateurId) {
  const rep = await fetch(url); if (!rep.ok) throw new Error('Photo introuvable');
  const bmp = await createImageBitmap(await rep.blob());
  const m = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * m); c.height = Math.round(bmp.height * m);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  const chemin = `${utilisateurId}/souvenir-${Date.now()}.jpg`;
  const r = await supabase.storage.from('photos-profils').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (r.error) throw new Error(r.error.message);
  return { chemin, url: supabase.storage.from('photos-profils').getPublicUrl(chemin).data.publicUrl };
}

// Fenêtre « Gérer À la une » : témoignage, photos choisies (6 max), souvenirs (stories gardées)
export default function GererALaUne({ utilisateurId, photosPossibles, une, onFerme, onChange }) {
  const { t } = useLangue();
  const [temoignage, setTemoignage] = useState((une && une.temoignage) || '');
  const [choisies, setChoisies] = useState((une && une.photos) || []);
  const [souvenirs, setSouvenirs] = useState((une && une.souvenirs) || []);
  const [stories, setStories] = useState([]);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  useEffect(() => { supabase.rpc('mes_stories_actives').then((r) => setStories(r.error ? [] : r.data || []), () => {}); }, []);
  const bascule = (u) => setChoisies((l) => (l.includes(u) ? l.filter((x) => x !== u) : l.length >= 6 ? l : [...l, u]));

  async function garder(s) {
    setOccupe(true); setMsg('');
    try {
      const { chemin, url } = await copier(s.url, utilisateurId);
      const r = await supabase.rpc('garder_souvenir', { p_url: url, p_chemin: chemin, p_legende: s.legende });
      if (r.error) throw new Error(r.error.message);
      setSouvenirs((l) => [{ id: r.data, url, legende: s.legende }, ...l]); setMsg(t('Story gardée dans votre profil.'));
    } catch (e) { setMsg(e.message); }
    setOccupe(false);
  }
  async function retirer(id) { await supabase.rpc('retirer_souvenir', { p_id: id }); setSouvenirs((l) => l.filter((x) => x.id !== id)); }
  async function enregistrer() {
    setOccupe(true); setMsg('');
    const r = await supabase.rpc('definir_une', { p_temoignage: temoignage, p_photos: choisies });
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange({ temoignage: temoignage.trim() || null, photos: choisies, souvenirs }); onFerme();
  }
  if (typeof document === 'undefined') return null;
  const mini = { width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, display: 'block' };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Gérer À la une')} onClick={onFerme} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="feuille" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '88vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 18 }}>{t('Gérer À la une')}</h2>
        <label>{t('Témoignage ou verset en grand')}
          <textarea className="champ" rows={3} maxLength={300} value={temoignage} onChange={(e) => setTemoignage(e.target.value)} placeholder={t('Ex. « L’Éternel est mon berger… »')} />
          <span className="discret" style={{ fontSize: 12 }}>{temoignage.length} / 300</span>
        </label>
        <strong>{t('Photos choisies')} ({choisies.length} / 6)</strong>
        {photosPossibles.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {photosPossibles.map((u) => (
              <button key={u} type="button" aria-pressed={choisies.includes(u)} onClick={() => bascule(u)} style={{ padding: 0, border: choisies.includes(u) ? '3px solid #F2A93B' : '3px solid transparent', borderRadius: 10, background: 'none', cursor: 'pointer' }}><img src={u} alt="" style={mini} /></button>
            ))}
          </div>
        ) : <p className="discret" style={{ margin: 0 }}>{t('Publiez d’abord des photos pour pouvoir les choisir.')}</p>}
        <strong>{t('Souvenirs')} ({souvenirs.length} / 12)</strong>
        {souvenirs.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {souvenirs.map((s) => <div key={s.id} style={{ position: 'relative' }}><img src={s.url} alt="" style={mini} /><button type="button" aria-label={t('Retirer')} onClick={() => retirer(s.id)} style={{ position: 'absolute', top: 2, right: 2, border: 0, borderRadius: '50%', width: 24, height: 24, background: 'rgba(0,0,0,.65)', color: '#fff', cursor: 'pointer' }}>×</button></div>)}
          </div>
        ) : null}
        {stories.length ? (
          <>
            <span className="discret" style={{ fontSize: 13 }}>{t('Mes stories en cours : touchez pour les garder.')}</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {stories.map((s) => <button key={s.id} type="button" disabled={occupe} onClick={() => garder(s)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer' }}><img src={s.url} alt="" style={mini} /></button>)}
            </div>
          </>
        ) : <p className="discret" style={{ margin: 0, fontSize: 13 }}>{t('Aucune story en cours à garder.')}</p>}
        {msg ? <p role="status" style={{ margin: 0 }}>{msg}</p> : null}
        <button type="button" className="bouton plein" disabled={occupe} onClick={enregistrer}>{t('Enregistrer')}</button>
        <button type="button" className="bouton secondaire plein" onClick={onFerme}>{t('Annuler')}</button>
      </div>
    </div>, document.body);
}
