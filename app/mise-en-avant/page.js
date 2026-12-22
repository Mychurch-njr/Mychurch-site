'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';

const SCRIPT = 'https://appwezapay.wezafiles.com/widget.js';
const prix = (m, d) => `${Number(m).toLocaleString('fr-FR')} ${d}`;
const dateLongue = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function chargerWidget() {
  return new Promise((ok, ko) => {
    if (window.WezaPay) { ok(); return; }
    let s = document.querySelector(`script[src="${SCRIPT}"]`);
    if (!s) { s = document.createElement('script'); s.src = SCRIPT; s.async = true; document.head.appendChild(s); }
    const fin = setTimeout(() => ko(new Error('Le service de paiement ne répond pas.')), 10000);
    const test = setInterval(() => { if (window.WezaPay) { clearTimeout(fin); clearInterval(test); ok(); } }, 150);
    s.addEventListener('error', () => { clearTimeout(fin); clearInterval(test); ko(new Error('Le service de paiement est inaccessible.')); }, { once: true });
  });
}

export default function MiseEnAvant() {
  const { utilisateur } = useUtilisateur();
  const [eglises, setEglises] = useState(null);
  const [offres, setOffres] = useState([]);
  const [lieu, setLieu] = useState('');
  const [offre, setOffre] = useState('mois');
  const [etat, setEtat] = useState('repos'); // repos | prepare | paiement | verification
  const [msg, setMsg] = useState('');
  const [commandes, setCommandes] = useState([]);
  const [fins, setFins] = useState({});
  const ref = useRef(null);

  const charger = useCallback(async () => {
    if (!supabase || !utilisateur) return;
    const [r, o, c] = await Promise.all([
      supabase.from('roles').select('lieu_id, niveau, lieux(nom)').eq('utilisateur', utilisateur.id).in('niveau', ['responsable']).not('lieu_id', 'is', null),
      supabase.from('offres_mise_en_avant').select('id, nom, jours, montant, devise').eq('actif', true).order('ordre'),
      supabase.from('commandes_mise_en_avant').select('reference, lieu_id, offre, montant, devise, statut, cree_le, payee_le').order('cree_le', { ascending: false }).limit(15),
    ]);
    const liste = (r.data || []).filter((x) => x.lieux);
    setEglises(liste); setOffres(o.data || []); setCommandes(c.data || []);
    if (liste[0]) setLieu((v) => v || liste[0].lieu_id);
    const f = {};
    await Promise.all(liste.map(async (x) => { const { data } = await supabase.rpc('lieu_en_avant', { p_lieu: x.lieu_id }); f[x.lieu_id] = data; }));
    setFins(f);
  }, [utilisateur]);
  useEffect(() => { charger(); }, [charger]);

  // Attend la confirmation du serveur (le callback WezaPay active la mise en avant)
  const attendreConfirmation = useCallback(async (reference) => {
    setEtat('verification'); setMsg('Paiement reçu. Activation en cours…');
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const { data } = await supabase.from('commandes_mise_en_avant').select('statut').eq('reference', reference).maybeSingle();
      if (data && data.statut === 'payee') { setMsg('Votre église est mise en avant. Merci !'); setEtat('repos'); charger(); return; }
    }
    setMsg('Paiement reçu, mais l’activation prend plus de temps que prévu. Revenez dans quelques minutes : si rien ne change, contactez-nous avec la référence ' + reference + '.');
    setEtat('repos'); charger();
  }, [charger]);

  useEffect(() => {
    const fin = (m) => (e) => { setMsg(m(e)); setEtat('repos'); };
    const succes = (e) => { const r = (e.detail && (e.detail.merchant_reference || e.detail.reference)) || ref.current; attendreConfirmation(ref.current || r); };
    const echec = fin(() => 'Le paiement a échoué. Aucun argent n’a été débité si vous n’avez pas reçu de SMS de confirmation.');
    const annule = fin(() => 'Paiement annulé.');
    const erreur = fin((e) => (e.detail && e.detail.message) || 'Erreur de paiement.');
    window.addEventListener('wezapay:success', succes); window.addEventListener('wezapay:failed', echec);
    window.addEventListener('wezapay:cancel', annule); window.addEventListener('wezapay:error', erreur);
    return () => { window.removeEventListener('wezapay:success', succes); window.removeEventListener('wezapay:failed', echec); window.removeEventListener('wezapay:cancel', annule); window.removeEventListener('wezapay:error', erreur); };
  }, [attendreConfirmation]);

  async function payer() {
    setMsg(''); setEtat('prepare');
    try {
      const { data } = await supabase.auth.getSession();
      const jeton = data && data.session && data.session.access_token;
      const r = await fetch('/api/wezapay-commande', { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ lieu, offre }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erreur || 'Impossible de préparer le paiement.');
      ref.current = j.reference;
      await chargerWidget();
      setEtat('paiement');
      window.WezaPay.checkout(j.token);
    } catch (e) { setMsg(e.message); setEtat('repos'); }
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section" style={{ maxWidth: 620 }}><div className="encadre"><Link href="/connexion">Connectez-vous</Link> pour mettre votre église en avant.</div></div>;
  if (eglises === null) return <div className="conteneur section discret">Chargement…</div>;
  if (eglises.length === 0) return <div className="conteneur section" style={{ maxWidth: 620 }}><div className="encadre">Seul le responsable d’une église peut la mettre en avant. <Link href="/compte">Retour au profil</Link></div></div>;

  const o = offres.find((x) => x.id === offre);
  const nomLieu = (id) => { const e = eglises.find((x) => x.lieu_id === id); return e ? e.lieux.nom : ''; };
  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Mettre mon église en avant</h1>
      <p className="discret" style={{ margin: 0 }}>Votre église apparaît dans « Églises à la une » sur la page d’accueil et reçoit le badge « En avant » sur sa page. Paiement par Mobile Money (Orange Money, M-Pesa, Airtel Money).</p>

      <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="champ"><label htmlFor="eglise">Église</label>
          <select id="eglise" value={lieu} onChange={(e) => setLieu(e.target.value)}>{eglises.map((e) => <option key={e.lieu_id} value={e.lieu_id}>{e.lieux.nom}</option>)}</select>
          {fins[lieu] ? <span className="discret" style={{ fontSize: 13 }}>Déjà en avant jusqu’au {dateLongue(fins[lieu])} : un nouveau paiement prolonge cette date.</span> : null}
        </div>
        <div role="radiogroup" aria-label="Durée" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {offres.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={offre === x.id} className="element" onClick={() => setOffre(x.id)}
              style={{ textAlign: 'left', border: `2px solid ${offre === x.id ? 'var(--marque)' : 'var(--trait)'}`, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <strong>{x.nom}</strong><span>{prix(x.montant, x.devise)}</span>
            </button>
          ))}
        </div>
        <button type="button" className="bouton" disabled={etat !== 'repos' || !o || !lieu} onClick={payer}>
          {etat === 'prepare' ? 'Préparation…' : etat === 'paiement' ? 'Paiement en cours…' : etat === 'verification' ? 'Vérification…' : o ? `Payer ${prix(o.montant, o.devise)} par Mobile Money` : 'Choisissez une durée'}
        </button>
        {msg ? <p role="status" style={{ margin: 0 }}>{msg}</p> : null}
        <p className="discret" style={{ margin: 0, fontSize: 12.5 }}>Le paiement est traité par WezaPay. MYCHURCH Kongo ne voit ni ne conserve votre numéro ni votre code secret. La mise en avant est une promotion de visibilité : elle ne remplace pas la vérification de l’église. <Link href="/conditions#remboursement">Règle de remboursement</Link>.</p>
      </section>

      {commandes.length > 0 ? (
        <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Mes paiements</h2>
          <div className="liste">
            {commandes.map((c) => (
              <div key={c.reference} className="element">
                <span className="element-info"><strong>{nomLieu(c.lieu_id) || 'Église'}</strong><span className="discret">{prix(c.montant, c.devise)} · {dateLongue(c.cree_le)} · {c.statut === 'payee' ? 'payé' : 'en attente'}</span></span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
