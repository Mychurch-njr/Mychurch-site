'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';
import Captcha from '@/components/Captcha';
import { CLE_TURNSTILE } from '@/lib/captcha';

const GOOGLE_ACTIF = process.env.NEXT_PUBLIC_GOOGLE_AUTH === '1';

function traduire(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return 'Adresse e-mail non confirmée. Ouvrez le message de confirmation reçu par e-mail.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cet e-mail. Connectez-vous.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Trop de tentatives. Patientez quelques minutes puis réessayez.';
  if (m.includes('password') && m.includes('characters')) return 'Le mot de passe doit faire au moins 8 caractères.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'Les inscriptions sont désactivées pour le moment.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Connexion internet indisponible. Réessayez.';
  return msg || 'Une erreur est survenue. Réessayez.';
}

function Formulaire() {
  const { t: tr } = useLangue();
  const router = useRouter();
  const retour = useSearchParams().get('retour') || '/compte';
  const { utilisateur, charge } = useUtilisateur();
  const [mode, setMode] = useState('connexion'); // connexion | inscription | lien | oublie
  const [nom, setNom] = useState('');
  const [typeCompte, setTypeCompte] = useState('fidele');
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [mdp2, setMdp2] = useState('');
  const [voir, setVoir] = useState(false);
  const [etat, setEtat] = useState('saisie');
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const [renvoi, setRenvoi] = useState(false);
  const [jeton, setJeton] = useState('');
  const [relance, setRelance] = useState(0);

  useEffect(() => { if (charge && utilisateur) router.replace(retour); }, [charge, utilisateur, retour, router]);

  if (!supabase) return <NonConfigure />;

  function changer(id) { setMode(id); setErreur(''); setMessage(''); setRenvoi(false); }

  async function envoyer(e) {
    e.preventDefault();
    setErreur(''); setMessage(''); setRenvoi(false);
    const adresse = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(adresse)) { setErreur('Saisissez une adresse e-mail valide.'); return; }
    if ((mode === 'connexion' || mode === 'inscription') && mdp.length < 8) { setErreur('Le mot de passe doit faire au moins 8 caractères.'); return; }
    if (mode === 'inscription') {
      if (!nom.trim()) { setErreur('Indiquez votre nom.'); return; }
      if (mdp !== mdp2) { setErreur('Les deux mots de passe ne sont pas identiques.'); return; }
    }
    if (CLE_TURNSTILE && !jeton) { setErreur('Patientez un instant : la vérification anti-robot n’est pas terminée.'); return; }
    setEtat('envoi');
    const captchaToken = jeton || undefined;
    const origine = window.location.origin;
    let res;
    try {
      if (mode === 'connexion') res = await supabase.auth.signInWithPassword({ email: adresse, password: mdp, options: { captchaToken } });
      else if (mode === 'inscription') res = await supabase.auth.signUp({ email: adresse, password: mdp, options: { captchaToken, data: { nom: nom.trim(), type_compte: typeCompte }, emailRedirectTo: `${origine}/compte` } });
      else if (mode === 'oublie') res = await supabase.auth.resetPasswordForEmail(adresse, { redirectTo: `${origine}/connexion/nouveau-mot-de-passe`, captchaToken });
      else res = await supabase.auth.signInWithOtp({ email: adresse, options: { captchaToken, emailRedirectTo: `${origine}/compte` } });
    } catch (err) {
      res = { error: { message: String(err && err.message) } };
    }
    setEtat('saisie');
    if (CLE_TURNSTILE) { setJeton(''); setRelance((n) => n + 1); }
    if (res.error) {
      const msg = traduire(res.error.message);
      setErreur(msg);
      if (/non confirmée/.test(msg)) setRenvoi(true);
      return;
    }
    if (mode === 'connexion') { router.replace(retour); return; }
    if (mode === 'inscription') {
      // E-mail déjà utilisé : Supabase renvoie un utilisateur sans identité
      if (res.data.user && res.data.user.identities && res.data.user.identities.length === 0) { setErreur('Un compte existe déjà avec cet e-mail. Connectez-vous.'); return; }
      if (res.data.session) { router.replace(retour); return; }
      setMessage('Compte créé. Ouvrez le message de confirmation envoyé à votre adresse e-mail (pensez à regarder les courriers indésirables), puis revenez vous connecter.');
      setRenvoi(true);
      return;
    }
    if (mode === 'oublie') { setMessage('Si un compte existe avec cette adresse, un lien pour choisir un nouveau mot de passe vient d’être envoyé.'); return; }
    setMessage('Un lien de connexion vient de vous être envoyé par e-mail. Ouvrez-le sur cet appareil.');
  }

  async function renvoyer() {
    setErreur('');
    if (CLE_TURNSTILE && !jeton) { setErreur('Patientez un instant : la vérification anti-robot n’est pas terminée.'); return; }
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { captchaToken: jeton || undefined, emailRedirectTo: `${window.location.origin}/compte` } });
    if (CLE_TURNSTILE) { setJeton(''); setRelance((n) => n + 1); }
    if (error) setErreur(traduire(error.message)); else setMessage('Message de confirmation renvoyé.');
  }

  async function google() {
    setErreur('');
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}${retour}` } });
    if (error) setErreur(traduire(error.message));
  }

  const titres = { connexion: 'Se connecter', inscription: 'Créer un compte', lien: 'Recevoir un lien de connexion', oublie: 'Mot de passe oublié' };
  const avecMdp = mode === 'connexion' || mode === 'inscription';

  return (
    <form className="panneau" onSubmit={envoyer} noValidate>
      <div className="puces" role="group" aria-label="Choisir une action">
        {Object.entries({ connexion: 'Connexion', inscription: 'Inscription', lien: 'Lien par e-mail' }).map(([id, t]) => (
          <button key={id} type="button" className="puce" aria-pressed={mode === id} onClick={() => changer(id)}>{tr(t)}</button>
        ))}
      </div>
      <h1 style={{ fontSize: 26 }}>{tr(titres[mode])}</h1>

      {mode === 'inscription' ? (
        <fieldset className="champ" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, marginBottom: 6 }}>{tr('Je suis…')}</legend>
          <div className="puces" role="radiogroup" aria-label={tr('Type de compte')}>
            <button type="button" role="radio" aria-checked={typeCompte === 'fidele'} className="puce" aria-pressed={typeCompte === 'fidele'} onClick={() => setTypeCompte('fidele')}>{tr('Fidèle')}</button>
            <button type="button" role="radio" aria-checked={typeCompte === 'responsable'} className="puce" aria-pressed={typeCompte === 'responsable'} onClick={() => setTypeCompte('responsable')}>{tr('Responsable d’église')}</button>
          </div>
          {typeCompte === 'responsable' ? <span className="discret" style={{ fontSize: 13 }}>{tr('Après l’inscription, vous demanderez l’accès à votre église depuis votre compte ; l’équipe MYCHURCH Kongo vérifie la demande.')}</span> : null}
        </fieldset>
      ) : null}
      {mode === 'inscription' ? (
        <div className="champ"><label htmlFor="nom">{tr('Votre nom')}</label>
          <input id="nom" autoComplete="name" value={nom} onChange={(e) => setNom(e.target.value)} required />
        </div>
      ) : null}
      <div className="champ"><label htmlFor="email">{tr('Adresse e-mail')}</label>
        <input id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      {avecMdp ? (
        <div className="champ"><label htmlFor="mdp">{mode === 'inscription' ? tr('Mot de passe (8 caractères minimum)') : tr('Mot de passe')}</label>
          <input id="mdp" type={voir ? 'text' : 'password'} autoComplete={mode === 'connexion' ? 'current-password' : 'new-password'} value={mdp} onChange={(e) => setMdp(e.target.value)} required />
        </div>
      ) : null}
      {mode === 'inscription' ? (
        <div className="champ"><label htmlFor="mdp2">{tr('Confirmer le mot de passe')}</label>
          <input id="mdp2" type={voir ? 'text' : 'password'} autoComplete="new-password" value={mdp2} onChange={(e) => setMdp2(e.target.value)} required />
        </div>
      ) : null}
      {avecMdp ? (
        <label className="ligne" style={{ gap: 8, fontSize: 14 }}>
          <input type="checkbox" checked={voir} onChange={(e) => setVoir(e.target.checked)} /> {tr('Afficher le mot de passe')}
        </label>
      ) : null}
      {mode === 'lien' ? <p className="discret" style={{ margin: 0 }}>{tr('Nous vous envoyons un lien : un clic suffit, sans mot de passe.')}</p> : null}
      {mode === 'oublie' ? <p className="discret" style={{ margin: 0 }}>{tr('Saisissez votre e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.')}</p> : null}

      {erreur ? <p className="erreur" role="alert" style={{ margin: 0 }}>{erreur}</p> : null}
      {message ? <p className="encadre" role="status" style={{ margin: 0 }}>{message}</p> : null}
      {renvoi ? <button type="button" className="bouton secondaire petit" onClick={renvoyer}>{tr('Renvoyer le message de confirmation')}</button> : null}

      <Captcha onToken={setJeton} relance={relance} />

      <button className="bouton" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? tr('Un instant…') : tr(titres[mode])}</button>

      {mode === 'connexion' ? (
        <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer', textAlign: 'left', padding: 0 }} onClick={() => changer('oublie')}>{tr('Mot de passe oublié ?')}</button>
      ) : null}
      {mode === 'oublie' ? (
        <button type="button" className="voir-tout" style={{ background: 'none', border: 0, cursor: 'pointer', textAlign: 'left', padding: 0 }} onClick={() => changer('connexion')}>{tr('← Retour à la connexion')}</button>
      ) : null}

      {GOOGLE_ACTIF && (mode === 'connexion' || mode === 'inscription') ? (
        <button type="button" className="bouton secondaire" onClick={google}>{tr('Continuer avec Google')}</button>
      ) : null}

      <p className="discret" style={{ margin: 0 }}>
        En continuant, vous acceptez les <Link href="/conditions">conditions d’utilisation</Link>.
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
