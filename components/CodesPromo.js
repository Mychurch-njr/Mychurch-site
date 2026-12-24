'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Administration : codes promo (pourcentage de réduction sur annonces, publicités, abonnements et promotions)
export default function CodesPromo() {
  const [liste, setListe] = useState([]);
  const [code, setCode] = useState('');
  const [pourcent, setPourcent] = useState(20);
  const [jusqu, setJusqu] = useState('');
  const [max, setMax] = useState('');
  const [msg, setMsg] = useState('');
  const charger = useCallback(() => {
    supabase.from('codes_promo').select('*').order('cree_le', { ascending: false }).limit(100).then(({ data }) => setListe(data || []), () => {});
  }, []);
  useEffect(() => { charger(); }, [charger]);

  async function creer(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('codes_promo').insert({
      code: code.trim().toUpperCase(), pourcent: Number(pourcent),
      jusqu: jusqu ? new Date(`${jusqu}T23:59:59`).toISOString() : null, max_utilisations: max ? Number(max) : null,
    });
    if (error) { setMsg(error.message); return; }
    setCode(''); setMax(''); setJusqu(''); charger();
  }
  async function basculer(c) { await supabase.from('codes_promo').update({ actif: !c.actif }).eq('code', c.code); charger(); }
  return (
    <>
      <form onSubmit={creer} className="grille-form">
        <label>Code (3 à 30 caractères)<input className="champ" value={code} minLength={3} maxLength={30} required onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
        <label>Réduction (%) — 100 = gratuit<input className="champ" type="number" min="1" max="100" value={pourcent} onChange={(e) => setPourcent(e.target.value)} /></label>
        <label>Valable jusqu’au (facultatif)<input className="champ" type="date" value={jusqu} onChange={(e) => setJusqu(e.target.value)} /></label>
        <label>Nombre d’utilisations maximum (facultatif)<input className="champ" type="number" min="1" value={max} onChange={(e) => setMax(e.target.value)} /></label>
        <button type="submit" className="bouton">Créer le code</button>
        {msg ? <p role="alert" style={{ margin: 0 }}>{msg}</p> : null}
      </form>
      <div className="liste">
        {liste.map((c) => (
          <div key={c.code} className="element">
            <span className="element-info"><strong>{c.code}</strong> · −{c.pourcent} %<span className="discret">{c.utilisations}{c.max_utilisations ? ` / ${c.max_utilisations}` : ''} utilisation(s){c.jusqu ? ` · jusqu’au ${new Date(c.jusqu).toLocaleDateString('fr-FR')}` : ''}{c.actif ? '' : ' · désactivé'}</span></span>
            <button type="button" className="bouton secondaire petit" onClick={() => basculer(c)}>{c.actif ? 'Désactiver' : 'Réactiver'}</button>
          </div>
        ))}
        {liste.length === 0 ? <p className="discret">Aucun code promo.</p> : null}
      </div>
    </>
  );
}
