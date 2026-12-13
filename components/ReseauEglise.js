'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';
import { NIVEAUX } from '@/lib/reseaux';

// Espace responsable : rattachement de l'église à un réseau (diocèse, siège…)
export default function ReseauEglise({ lieu }) {
  const [liste, setListe] = useState([]);
  const [msg, setMsg] = useState('');
  const charger = useCallback(async () => {
    const { data, error } = await supabase.rpc('demandes_rattachement', { p_lieu: lieu.id });
    if (error) { setMsg('Exécutez d’abord le fichier SQL 030 dans Supabase.'); return; }
    setListe(data || []);
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);
  async function repondre(n, ok) {
    const { error } = await supabase.rpc('repondre_rattachement', { p_noeud: n.noeud, p_accepte: ok });
    if (error) setMsg(error.message); else charger();
  }
  return (
    <details className="pliant">
      <summary><Icone nom="groupe" /> Réseau et hiérarchie</summary>
      <div className="pliant-corps" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="discret" style={{ margin: 0 }}>Un réseau (siège, diocèse…) peut demander à rattacher votre église. S’il est accepté, il voit uniquement des chiffres agrégés (membres actifs, abonnés, événements, présence moyenne), jamais de noms ni de finances.</p>
        {liste.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune demande de rattachement.</p> : liste.map((n) => (
          <div key={n.noeud} style={{ border: '1px solid var(--trait)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong>{n.reseau_nom}</strong>
            <span className="discret">{NIVEAUX[n.niveau]} · {n.nom_noeud}</span>
            {n.statut === 'demande' ? (
              <div className="ligne"><button type="button" className="bouton petit" onClick={() => repondre(n, true)}>Accepter</button><button type="button" className="bouton secondaire petit" onClick={() => repondre(n, false)}>Refuser</button></div>
            ) : <div className="ligne"><span className="tag tag-ok">rattachée</span><button type="button" className="bouton secondaire petit" onClick={() => repondre(n, false)}>Me détacher</button></div>}
          </div>
        ))}
        <Link className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} href="/reseau">Gérer mon propre réseau</Link>
        {msg ? <span role="alert" className="discret">{msg}</span> : null}
      </div>
    </details>
  );
}
