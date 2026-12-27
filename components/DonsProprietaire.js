'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';

const OPS = [['mpesa', 'M-Pesa'], ['orange', 'Orange Money'], ['airtel', 'Airtel Money'], ['africell', 'Africell Money'], ['autre', 'Autre']];

// Réglages des dons et suivi pour le propriétaire de la page
export default function DonsProprietaire({ mediaId }) {
  const { t, langue } = useLangue();
  const [f, setF] = useState({ actif: false, numero: '', operateur: 'mpesa' });
  const [res, setRes] = useState(null);
  const [msg, setMsg] = useState('');
  const charger = useCallback(async () => {
    const [r, s] = await Promise.all([supabase.rpc('reglages_dons_media', { p_media: mediaId }), supabase.rpc('dons_media_resume', { p_media: mediaId })]);
    if (r.data && r.data[0]) setF({ actif: !!r.data[0].actif, numero: r.data[0].numero || '', operateur: r.data[0].operateur || 'mpesa' });
    if (!s.error) setRes(s.data);
    if (r.error || s.error) setMsg(t('Le SQL 091 est-il lancé ?'));
  }, [mediaId, t]);
  useEffect(() => { charger(); }, [charger]);

  async function enregistrer(e) {
    e.preventDefault(); setMsg('');
    const r = await supabase.rpc('regler_dons_media', { p_media: mediaId, p_actif: f.actif, p_numero: f.numero, p_operateur: f.operateur });
    setMsg(r.error ? (/numéro/.test(r.error.message) ? t('Indiquez le numéro mobile money qui recevra les dons.') : t('Enregistrement impossible.')) : t('Réglages enregistrés.'));
  }
  const fmt = (n, d) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${d === 'USD' ? '$' : 'FC'}`;

  return (
    <div className="panneau" style={{ display: 'grid', gap: 10 }}>
      <form style={{ display: 'grid', gap: 8 }} onSubmit={enregistrer}>
        <label className="ligne" style={{ gap: 10 }}><input type="checkbox" checked={f.actif} onChange={(e) => setF({ ...f, actif: e.target.checked })} /> <strong>{t('Recevoir des dons sur ma page')}</strong></label>
        <div className="champ"><label htmlFor="dn-o">{t('Opérateur')}</label><select id="dn-o" value={f.operateur} onChange={(e) => setF({ ...f, operateur: e.target.value })}>{OPS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
        <div className="champ"><label htmlFor="dn-n">{t('Numéro qui reçoit les dons (jamais affiché publiquement)')}</label><input id="dn-n" inputMode="tel" placeholder="+243…" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} /></div>
        <button type="submit" className="bouton petit" style={{ justifySelf: 'start' }}>{t('Enregistrer')}</button>
        <span className="discret" style={{ fontSize: 12 }}>{t('Les dons sont encaissés par MYCHURCH, puis reversés sur ce numéro par l’administration.')}</span>
      </form>
      {msg ? <span role="status" className="discret">{msg}</span> : null}
      {res ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <strong>{t('Dons reçus')}</strong>
          {(res.par_devise || []).length ? res.par_devise.map((x) => <div key={x.devise}>{fmt(x.total, x.devise)} · {x.nb} {t('dons')} · <strong>{fmt(x.a_recevoir, x.devise)}</strong> {t('à recevoir')}</div>) : <span className="discret">{t('Aucun don pour le moment.')}</span>}
          {(res.derniers || []).map((d, i) => (
            <div key={i} className="discret" style={{ fontSize: 13 }}>💛 {d.nom || t('Anonyme')} · {fmt(d.montant, d.devise)} · {ilYa(d.cree_le, langue)}{d.message ? ` — « ${d.message} »` : ''}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
