'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

// Nom d'utilisateur court (lien de profil partageable), modifiable une fois par mois
export default function PseudoChamp({ utilisateurId }) {
  const { t } = useLangue();
  const [valeur, setValeur] = useState('');
  const [actuel, setActuel] = useState('');
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    supabase.rpc('pseudo_de', { p_id: utilisateurId }).then((r) => { if (!r.error && r.data) { setActuel(r.data); setValeur(r.data); } }, () => {});
  }, [utilisateurId]);
  async function enregistrer() {
    setOccupe(true); setMsg('');
    const r = await supabase.rpc('definir_pseudo', { p_pseudo: valeur });
    if (r.error) setMsg(r.error.message); else { setActuel(r.data); setValeur(r.data); setMsg(t('Enregistré.')); }
    setOccupe(false);
  }
  return (
    <div className="champ">
      <label htmlFor="pseudo">{t('Nom d’utilisateur')}</label>
      <div className="ligne" style={{ gap: 8 }}>
        <input id="pseudo" maxLength={30} autoCapitalize="none" autoCorrect="off" value={valeur} placeholder="sayrus" onChange={(e) => setValeur(e.target.value.toLowerCase())} style={{ flex: 1 }} />
        <button type="button" className="bouton secondaire petit" disabled={occupe || !valeur || valeur === actuel} onClick={enregistrer}>{t('Enregistrer')}</button>
      </div>
      <span className="discret" style={{ fontSize: 12.5 }}>{t('Votre lien de profil : …/personne?u=')}{valeur || '…'} · {t('modifiable une fois par mois')}</span>
      {msg ? <span role="status" className="discret">{msg}</span> : null}
    </div>
  );
}
