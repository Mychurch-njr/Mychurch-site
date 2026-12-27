'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';

// Conversation d'une personne avec la page d'un média (les réponses sont signées du média)
export default function MessagerieMedia({ mediaId, nomMedia }) {
  const { t, langue } = useLangue();
  const [msgs, setMsgs] = useState(null);
  const [texte, setTexte] = useState('');
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);
  const bas = useRef(null);

  const charger = useCallback(async () => {
    const { data } = await supabase.rpc('messages_avec_media', { p_media: mediaId });
    setMsgs(data || []);
  }, [mediaId]);
  useEffect(() => { if (supabase) charger().catch(() => setMsgs([])); }, [charger]);
  useEffect(() => { if (bas.current) bas.current.scrollIntoView({ block: 'nearest' }); }, [msgs]);

  async function envoyer(e) {
    e.preventDefault(); setInfo('');
    if (!texte.trim()) return;
    setOccupe(true);
    const r = await supabase.rpc('ecrire_au_media', { p_media: mediaId, p_texte: texte });
    setOccupe(false);
    if (r.error) return setInfo(/Trop de/.test(r.error.message) ? t('Trop de messages, réessayez plus tard.') : t('Envoi impossible. Le SQL 088 est-il lancé ?'));
    setTexte(''); charger();
  }

  return (
    <div className="panneau" style={{ display: 'grid', gap: 8 }}>
      <strong>{t('Message à')} {nomMedia}</strong>
      <div style={{ display: 'grid', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
        {msgs === null ? <span className="discret">{t('Chargement…')}</span> : msgs.length ? msgs.map((x) => (
          <div key={x.id} style={{ justifySelf: x.de_equipe ? 'start' : 'end', maxWidth: '85%', background: x.de_equipe ? 'var(--trait, #e5e7eb)' : '#1877F2', color: x.de_equipe ? 'inherit' : '#fff', borderRadius: 14, padding: '8px 12px', whiteSpace: 'pre-wrap' }}>
            {x.de_equipe ? <div style={{ fontSize: 12, fontWeight: 700 }}>{nomMedia}</div> : null}
            {x.texte}
            <div style={{ fontSize: 11, opacity: 0.7 }}>{ilYa(x.cree_le, langue)}</div>
          </div>
        )) : <span className="discret">{t('Posez votre question : l’équipe de la page vous répond ici.')}</span>}
        <div ref={bas} />
      </div>
      <form className="ligne" style={{ gap: 8 }} onSubmit={envoyer}>
        <input value={texte} maxLength={2000} placeholder={t('Votre message…')} aria-label={t('Votre message…')} onChange={(e) => setTexte(e.target.value)} style={{ flex: 1 }} />
        <button type="submit" className="bouton petit" disabled={occupe}>{t('Envoyer')}</button>
      </form>
      {info ? <span role="status" className="discret">{info}</span> : null}
    </div>
  );
}
