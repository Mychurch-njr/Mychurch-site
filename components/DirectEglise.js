'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

// Espace responsable : démarrer / arrêter un direct (lien YouTube, Facebook…)
export default function DirectEglise({ lieu }) {
  const [actif, setActif] = useState(null);
  const [titre, setTitre] = useState('');
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);
  const charger = useCallback(() => {
    supabase.rpc('directs_actifs').then((r) => setActif((r.data || []).find((d) => d.lieu_id === lieu.id) || null), () => {});
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function demarrer(e) {
    e.preventDefault(); setOccupe(true); setMsg('');
    const { error } = await supabase.rpc('demarrer_direct', { p_lieu: lieu.id, p_titre: titre, p_url: url.trim() });
    if (error) setMsg(error.message); else { setTitre(''); setUrl(''); setMsg('Direct démarré : vos abonnés sont prévenus.'); charger(); }
    setOccupe(false);
  }
  async function arreter() {
    setOccupe(true);
    await supabase.rpc('terminer_direct', { p_id: actif.id });
    setActif(null); setMsg('Direct terminé.'); setOccupe(false);
  }
  return (
    <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3>En direct</h3>
      {actif ? (
        <>
          <p style={{ margin: 0 }}>● <strong>{actif.titre}</strong> est en cours. <Link href={`/direct?id=${actif.id}`}>Voir</Link></p>
          <button type="button" className="bouton secondaire" disabled={occupe} onClick={arreter}>Terminer le direct</button>
        </>
      ) : (
        <form onSubmit={demarrer} className="grille-form">
          <p className="discret" style={{ margin: 0, fontSize: 13 }}>Lancez d’abord votre direct sur YouTube ou Facebook, puis collez ici son lien public. Il s’arrête tout seul après 6 h.</p>
          <label>Titre (ex. Culte du dimanche)<input className="champ" required minLength={3} maxLength={100} value={titre} onChange={(e) => setTitre(e.target.value)} /></label>
          <label>Lien du direct (https://…)<input className="champ" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} /></label>
          <button type="submit" className="bouton" disabled={occupe}>{occupe ? 'Veuillez patienter…' : 'Démarrer le direct'}</button>
        </form>
      )}
      {msg ? <p role="status" style={{ margin: 0 }}>{msg}</p> : null}
    </section>
  );
}
