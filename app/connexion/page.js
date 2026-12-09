'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';

function Formulaire() {
  const router = useRouter();
  const retour = useSearchParams().get('retour') || '/compte';
  const { utilisateur, charge } = useUtilisateur();
  const [mode, setMode] = useState('connexion'); // connexion | inscription | lien
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [etat, setEtat] = useState('saisie');
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');

  useEffect(() => { if (charge && utilisateur) router.replace(retour); }, [charge, utilisateur, retour, router]);

  if (!supabase) return <NonConfigure />;

  async function envoyer(e) {
    e.preventDefault();
    setErreur(''); setMessage('');
    if (!email.includes('@')) { setErreur('Saisissez une adresse e-mail valide.'); return; }
    if (mode !== 'lien' && mdp.length < 8) { setErreur('Le mot de passe doit faire au moins 8 caractères.'); return; }
    setEtat('envoi');
    const redirection = `${window.location.origin}/compte`;
    let res;
    if (mode === 'connexion') res = await supabase.auth.signInWithPassword({ email, password: mdp });
    else if (mode === 'inscription') res = await supabase.auth.signUp({ email, password: mdp, options: { emailRedirectTo: redirection } });
    else res = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirection } });
    setEtat('saisie');
    if (res.error) {
      setErreur(res.error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : res.error.message);
      return;
    }
    if (mode === 'connexion') router.replace(retour);
    else if (mode === 'inscription' && res.data.session) router.replace(retour);
    else setMessage('Vérifiez votre boîte e-mail : un message de confirmation vient de vous être envoyé.');
  }

  const titres = { connexion: 'Se connecter', inscription: 'Créer un compte', lien: 'Recevoir un lien de connexion' };

  return (
    <form className="panneau" onSubmit={envoyer} noValidate>
      <div className="puces" role="group" aria-label="Choisir une action">
        {Object.entries({ connexion: 'Connexion', inscription: 'Inscription', lien: 'Lien par e-mail' }).map(([id, t]) => (
          <button key={id} type="button" className="puce" aria-pressed={mode === id} onClick={() => { setMode(id); setErreur(''); setMessage(''); }}>{t}</button>
        ))}
      </div>
      <h1 style={{ fontSize: 26 }}>{titres[mode]}</h1>
      <div className="champ"><label htmlFor="email">Adresse e-mail</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      {mode !== 'lien' ? (
        <div className="champ"><label htmlFor="mdp">Mot de passe</label>
          <input id="mdp" type="password" autoComplete={mode === 'connexion' ? 'current-password' : 'new-password'} value={mdp} onChange={(e) => setMdp(e.target.value)} required />
        </div>
      ) : <p className="discret" style={{ margin: 0 }}>Nous vous envoyons un lien : un clic suffit, sans mot de passe.</p>}
      {erreur ? <p className="erreur" role="alert" style={{ margin: 0 }}>{erreur}</p> : null}
      {message ? <p className="encadre" role="status" style={{ margin: 0 }}>{message}</p> : null}
      <button className="bouton" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Un instant…' : titres[mode]}</button>
      <p className="discret" style={{ margin: 0 }}>
        La connexion par SMS, Google et Apple sera ajoutée prochainement. En continuant, vous acceptez les{' '}
        <Link href="/conditions">conditions d’utilisation</Link>.
      </p>
    </form>
  );
}

export default function Connexion() {
  return (
    <div className="conteneur section" style={{ maxWidth: 520 }}>
      <Suspense fallback={<p className="discret">Chargement…</p>}><Formulaire /></Suspense>
    </div>
  );
}
