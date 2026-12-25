'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

const SUGGESTIONS = ['Culte', 'Baptême', 'Louange', 'Famille', 'Mission', 'Mariage', 'Prière', 'Voyage'];

// Créer, modifier, supprimer mes « stories à la une » (choix parmi mes stories en cours et archivées)
export default function GererStoriesUne({ unes, onFerme, onChange }) {
  const { t } = useLangue();
  const [vue, setVue] = useState('liste');       // liste | edition
  const [edit, setEdit] = useState(null);         // { id, titre, audience, ids }
  const [stories, setStories] = useState(null);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => { supabase.rpc('mes_stories_toutes').then((r) => setStories(r.error ? [] : r.data || []), () => setStories([])); }, []);

  async function ouvrir(u) {
    setMsg('');
    if (!u) { setEdit({ id: null, titre: '', audience: 'amis', ids: [] }); setVue('edition'); return; }
    const r = await supabase.rpc('une_stories_ids', { p_une: u.id });
    setEdit({ id: u.id, titre: u.titre, audience: u.audience, ids: r.error ? [] : r.data || [] }); setVue('edition');
  }
  const bascule = (id) => setEdit((e) => ({ ...e, ids: e.ids.includes(id) ? e.ids.filter((x) => x !== id) : e.ids.length >= 50 ? e.ids : [...e.ids, id] }));
  async function enregistrer() {
    setOccupe(true); setMsg('');
    const r = await supabase.rpc('enregistrer_une_stories', { p_id: edit.id, p_titre: edit.titre, p_audience: edit.audience, p_stories: edit.ids });
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange(); onFerme();
  }
  async function supprimer() {
    if (!window.confirm(t('Supprimer cette « à la une » ? Les stories restent dans votre archive.'))) return;
    setOccupe(true);
    const r = await supabase.rpc('supprimer_une_stories', { p_id: edit.id });
    setOccupe(false);
    if (r.error) { setMsg(r.error.message); return; }
    onChange(); onFerme();
  }
  if (typeof document === 'undefined') return null;
  const mini = { width: '100%', aspectRatio: '9 / 16', objectFit: 'cover', borderRadius: 8, display: 'block' };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Stories à la une')} onClick={onFerme} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div className="feuille" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 18 }}>{t('Stories à la une')}</h2>
        {vue === 'liste' ? (
          <>
            {unes.map((u) => <button key={u.id} type="button" className="bouton secondaire plein" onClick={() => ouvrir(u)}>⭐ {u.titre} · {u.nb}</button>)}
            <button type="button" className="bouton plein" onClick={() => ouvrir(null)}>+ {t('Nouvelle « à la une »')}</button>
            <button type="button" className="bouton secondaire plein" onClick={onFerme}>{t('Fermer')}</button>
          </>
        ) : (
          <>
            <label>{t('Nom')}
              <input className="champ" value={edit.titre} maxLength={24} onChange={(e) => setEdit({ ...edit, titre: e.target.value })} placeholder={t('Ex. Culte')} />
            </label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {SUGGESTIONS.map((s) => <button key={s} type="button" className="bouton secondaire petit" onClick={() => setEdit({ ...edit, titre: t(s) })}>{t(s)}</button>)}
            </div>
            <label>{t('Qui peut la voir ?')}
              <select className="champ" value={edit.audience} onChange={(e) => setEdit({ ...edit, audience: e.target.value })}>
                <option value="amis">{t('Amis')}</option>
                <option value="public">{t('Tout le monde')}</option>
              </select>
            </label>
            <strong>{t('Choisir les stories')} ({edit.ids.length})</strong>
            {stories === null ? <div className="discret">{t('Chargement…')}</div>
              : stories.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {stories.map((s) => (
                    <button key={s.id} type="button" aria-pressed={edit.ids.includes(s.id)} onClick={() => bascule(s.id)} style={{ padding: 0, border: edit.ids.includes(s.id) ? '3px solid #F2A93B' : '3px solid transparent', borderRadius: 10, background: 'none', cursor: 'pointer', lineHeight: 0 }}>
                      <img src={s.url} alt="" loading="lazy" style={mini} />
                    </button>
                  ))}
                </div>
              ) : <div className="vide">{t('Aucune story pour le moment. Publiez une story, elle sera gardée dans votre archive.')}</div>}
            {msg ? <p role="alert" style={{ margin: 0 }}>{msg}</p> : null}
            <button type="button" className="bouton plein" disabled={occupe} onClick={enregistrer}>{t('Enregistrer')}</button>
            {edit.id ? <button type="button" className="bouton secondaire plein" disabled={occupe} onClick={supprimer}>{t('Supprimer cette « à la une »')}</button> : null}
            <button type="button" className="bouton secondaire plein" onClick={() => setVue('liste')}>{t('Retour')}</button>
          </>
        )}
      </div>
    </div>, document.body);
}
