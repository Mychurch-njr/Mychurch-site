'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import Icone from '@/components/Icones';

const TYPES = { membre_verifie: 'Membre vérifié', benevole: 'Bénévole', serviteur: 'Serviteur', responsable: 'Responsable religieux' };

// Cartes délivrées par l'église à ses membres (ceux qui l'ont choisie dans leur profil)
export default function CartesEglise({ lieu }) {
  const [membres, setMembres] = useState([]);
  const [cartes, setCartes] = useState([]);
  const [f, setF] = useState({ utilisateur: '', type: 'membre_verifie' });
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const [m, c] = await Promise.all([supabase.rpc('membres_eglise', { p_lieu: lieu.id }), supabase.rpc('cartes_eglise', { p_lieu: lieu.id })]);
    setMembres(m.data || []);
    if (c.error) setMsg('Exécutez d’abord le fichier SQL 020 dans Supabase.'); else setCartes(c.data || []);
  }, [lieu.id]);
  useEffect(() => { charger(); }, [charger]);

  async function emettre(e) {
    e.preventDefault(); setMsg('');
    if (!f.utilisateur) { setMsg('Choisissez une personne.'); return; }
    const { error } = await supabase.rpc('emettre_carte', { p_utilisateur: f.utilisateur, p_lieu: lieu.id, p_type: f.type });
    if (error) setMsg(error.message); else { setMsg('Carte délivrée. La personne la voit dans « Ma carte numérique ».'); charger(); }
  }
  async function action(nom, id) {
    const { error } = await supabase.rpc(nom, { p_id: id });
    if (error) setMsg(error.message); else charger();
  }

  return (
    <details className="pliant">
      <summary><Icone nom="verifie" /> Cartes numériques des membres</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="discret" style={{ margin: 0 }}>Vous pouvez délivrer une carte aux personnes qui ont choisi votre église dans leur profil. La carte se vérifie par son QR code ou son code, et ne constitue pas une reconnaissance officielle.</p>
        <form onSubmit={emettre} className="ligne" style={{ flexWrap: 'wrap' }}>
          <select aria-label="Personne" value={f.utilisateur} onChange={(e) => setF({ ...f, utilisateur: e.target.value })} style={{ flex: 1, minWidth: 160, minHeight: 40 }}>
            <option value="">Choisir une personne…</option>
            {membres.map((m) => <option key={m.id} value={m.id}>{[m.prenom, m.nom].filter(Boolean).join(' ') || 'Membre'}</option>)}
          </select>
          <select aria-label="Type de carte" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} style={{ minHeight: 40 }}>
            {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="bouton petit" type="submit">Délivrer</button>
        </form>
        {msg ? <span role="status" className="discret">{msg}</span> : null}
        <div className="liste">
          {cartes.map((c) => (
            <div key={c.id} className="element" style={{ flexWrap: 'wrap' }}>
              <span className="element-info"><strong>{c.titulaire || 'Membre'}</strong><span className="discret">{TYPES[c.type]} · {c.code} · {c.active ? `jusqu’au ${new Date(`${c.expire_le}T12:00:00`).toLocaleDateString('fr-FR')}` : 'désactivée'}</span></span>
              <span className="ligne" style={{ gap: 6 }}>
                <button type="button" className="bouton secondaire petit" onClick={() => action('renouveler_carte', c.id)}>Renouveler</button>
                {c.active ? <button type="button" className="bouton secondaire petit" onClick={() => action('desactiver_carte', c.id)}>Désactiver</button> : null}
              </span>
            </div>
          ))}
          {cartes.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune carte délivrée.</p> : null}
        </div>
      </div>
    </details>
  );
}
