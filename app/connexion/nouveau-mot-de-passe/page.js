'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';

export default function NouveauMotDePasse() {
  const router = useRouter();
  const [pret, setPret] = useState(false);
  const [expire, setExpire] = useState(false);
  const [mdp, setMdp] = useState('');
  const [mdp2, setMdp2] = useState('');
  const [erreur, setErreur] = useState('');
  const [fini, setFini] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((evt, session) => {
      if (evt === 'PASSWORD_RECOVERY' || (evt === 'SIGNED_IN' && session)) setPret(true);
    });
    supabase.auth.getSession().then(({ data: d }) => { if (d.session) setPret(true); });
    const t = setTimeout(() => setExpire(true), 4000);
    return () => { data.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  async function valider(e) {
    e.preventDefault();
    setErreur('');
    if (mdp.length < 8) { setErreur('Le mot de passe doit faire au moins 8 caractères.'); return; }
    if (mdp !== mdp2) { setErreur('Les deux mots de passe ne sont pas identiques.'); return; }
    const { error } = await supabase.auth.updateUser({ password: mdp });
    if (error) { setErreur(error.message); return; }
    setFini(true);
    setTimeout(() => router.replace('/compte'), 1500);
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 520 }}>
      <form className="panneau" onSubmit={valider}>
        <h1 style={{ fontSize: 26 }}>Nouveau mot de passe</h1>
        {fini ? <p className="encadre" role="status" style={{ margin: 0 }}>Mot de passe modifié ✔ Redirection…</p> : !pret ? (
          <p className="discret" style={{ margin: 0 }}>
            {expire ? 'Lien invalide ou expiré. Demandez un nouveau lien depuis la page Connexion > « Mot de passe oublié ? ».' : 'Vérification du lien…'}
          </p>
        ) : (
          <>
            <div className="champ"><label htmlFor="n1">Nouveau mot de passe (8 caractères minimum)</label><input id="n1" type="password" autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} required /></div>
            <div className="champ"><label htmlFor="n2">Confirmer</label><input id="n2" type="password" autoComplete="new-password" value={mdp2} onChange={(e) => setMdp2(e.target.value)} required /></div>
            {erreur ? <p className="erreur" role="alert" style={{ margin: 0 }}>{erreur}</p> : null}
            <button className="bouton" type="submit">Enregistrer</button>
          </>
        )}
      </form>
    </div>
  );
}
