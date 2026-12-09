'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';

export default function Contact() {
  const [f, setF] = useState({ nom: '', email: '', sujet: 'Question', message: '' });
  const [etat, setEtat] = useState('saisie');
  const [erreur, setErreur] = useState('');
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;

  async function envoyer(e) {
    e.preventDefault();
    if (!f.email.includes('@') || f.message.trim().length < 5) { setErreur('Indiquez votre e-mail et un message.'); return; }
    setErreur(''); setEtat('envoi');
    const { error } = await supabase.from('messages_contact').insert({ nom: f.nom.trim() || null, email: f.email.trim(), sujet: f.sujet, message: f.message.trim() });
    if (error) { setErreur(`L’envoi a échoué : ${error.message}`); setEtat('saisie'); return; }
    setEtat('envoye');
  }

  if (etat === 'envoye') {
    return (
      <div className="conteneur section" style={{ maxWidth: 640 }}>
        <div className="panneau"><h1 style={{ fontSize: 26 }}>Message envoyé</h1><p className="discret" style={{ margin: 0 }}>Merci. Nous vous répondrons à l’adresse indiquée.</p></div>
      </div>
    );
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: 30 }}>Contact</h1>
      <p className="discret">Une question, une erreur sur une fiche, une demande concernant vos données ? Écrivez-nous.</p>
      <form className="panneau" onSubmit={envoyer} noValidate>
        <div className="champ"><label htmlFor="nom">Nom (facultatif)</label><input id="nom" value={f.nom} onChange={maj('nom')} /></div>
        <div className="champ"><label htmlFor="email">Votre e-mail *</label><input id="email" type="email" value={f.email} onChange={maj('email')} required /></div>
        <div className="champ"><label htmlFor="sujet">Sujet</label>
          <select id="sujet" value={f.sujet} onChange={maj('sujet')}>
            {['Question', 'Erreur sur une fiche', 'Mes données personnelles', 'Partenariat', 'Autre'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="champ"><label htmlFor="message">Message *</label><textarea id="message" value={f.message} onChange={maj('message')} required /></div>
        {erreur ? <p className="erreur" role="alert" style={{ margin: 0 }}>{erreur}</p> : null}
        <button className="bouton" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Envoi…' : 'Envoyer'}</button>
      </form>
    </div>
  );
}
