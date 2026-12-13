'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { useLangue } from '@/lib/i18n';

const CHAMPS = [
  ['titre_pro', 'Titre professionnel', 'input', 'Ex. Comptable, enseignant, infirmier…'],
  ['resume', 'Présentation', 'area', ''],
  ['experiences', 'Expériences', 'area', 'Poste, organisation, période, missions…'],
  ['formation', 'Formation et diplômes', 'area', ''],
  ['competences', 'Compétences', 'area', ''],
  ['langues', 'Langues', 'input', 'Français, lingala, anglais…'],
];

export default function MonCV() {
  const router = useRouter();
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [v, setV] = useState({ titre_pro: '', resume: '', experiences: '', formation: '', competences: '', langues: '' });
  const [nom, setNom] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/mon-cv'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('cv_numeriques').select('*').eq('utilisateur', utilisateur.id).maybeSingle().then(({ data }) => { if (data) setV({ ...v, ...Object.fromEntries(CHAMPS.map(([k]) => [k, data[k] || ''])) }); });
    supabase.from('profils').select('prenom, nom').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setNom(data ? [data.prenom, data.nom].filter(Boolean).join(' ') : ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utilisateur]);

  async function enregistrer(e) {
    e.preventDefault();
    const ligne = { utilisateur: utilisateur.id, maj_le: new Date().toISOString() };
    CHAMPS.forEach(([k]) => { ligne[k] = v[k].trim() || null; });
    const { error } = await supabase.from('cv_numeriques').upsert(ligne);
    setMsg(error ? error.message : t('CV enregistré.'));
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/opportunites" className="discret">← {t('Retour aux annonces')}</Link>
      <h1 style={{ fontSize: 26 }}>{t('Mon CV numérique')}</h1>
      <p className="discret" style={{ margin: 0 }}>{t('Votre CV n’est transmis qu’aux annonceurs auprès desquels vous postulez. Il n’est jamais public.')}</p>
      <form onSubmit={enregistrer} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>{nom || t('Complétez votre profil pour afficher votre nom.')}</strong>
        {CHAMPS.map(([k, label, genre, ph]) => (
          <div key={k} className="champ"><label htmlFor={`cv-${k}`}>{t(label)}</label>
            {genre === 'input' ? <input id={`cv-${k}`} maxLength={k === 'titre_pro' ? 120 : 200} placeholder={ph} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
              : <textarea id={`cv-${k}`} maxLength={k === 'experiences' ? 3000 : k === 'formation' ? 2000 : k === 'resume' ? 1000 : 600} placeholder={ph} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} style={{ minHeight: 90 }} />}
          </div>
        ))}
        <div className="ligne"><button className="bouton" type="submit">{t('Enregistrer')}</button><button type="button" className="bouton secondaire" onClick={() => window.print()}>{t('Imprimer ou enregistrer en PDF')}</button></div>
        {msg ? <span role="status" className="discret">{msg}</span> : null}
      </form>
    </div>
  );
}
