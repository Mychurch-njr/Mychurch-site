'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import CodeQR from '@/components/CodeQR';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';

const TYPES = { fidele: 'Carte de fidèle', membre_verifie: 'Membre vérifié', benevole: 'Bénévole', serviteur: 'Serviteur', responsable: 'Responsable religieux' };
const dateFr = (d, locale) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

export default function MaCarte() {
  const router = useRouter();
  const { t, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [cartes, setCartes] = useState(null);
  const [profil, setProfil] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/ma-carte'); }, [charge, utilisateur, router]);

  const charger = useCallback(async () => {
    setMsg('');
    const c = await supabase.rpc('ma_carte_fidele');
    if (c.error) { setMsg(c.error.message); setCartes([]); return; }
    const { data, error } = await supabase.rpc('mes_cartes');
    if (error) { setMsg(error.message); setCartes([]); return; }
    setCartes(data || []);
  }, []);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    charger();
    supabase.from('profils').select('prenom, nom, photo_url').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setProfil(data || null));
  }, [utilisateur, charger]);

  async function action(nom, id) {
    const { error } = await supabase.rpc(nom, { p_id: id });
    if (error) setMsg(error.message); else charger();
  }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  const nom = (profil && [profil.prenom, profil.nom].filter(Boolean).join(' ')) || (utilisateur.user_metadata && utilisateur.user_metadata.nom) || utilisateur.email.split('@')[0];
  const origine = typeof window !== 'undefined' ? window.location.origin : 'https://mychurch-site.pages.dev';

  return (
    <div className="conteneur section" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t('Ma carte numérique')}</h1>
      {!profil || !profil.nom ? <div className="encadre ligne entre"><span>{t('Complétez votre profil pour que votre nom figure sur la carte.')}</span><Link className="bouton petit" href="/compte/profil">{t('Modifier mon profil')}</Link></div> : null}
      {msg ? <div className="encadre" role="alert">{msg}</div> : null}
      {cartes === null ? <p className="discret">{t('Chargement…')}</p> : cartes.map((c) => {
        const expiree = new Date(`${c.expire_le}T23:59:59`) < new Date();
        const valide = c.active && !expiree;
        return (
          <article key={c.id} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', textAlign: 'center', opacity: valide ? 1 : 0.65 }}>
            <strong style={{ letterSpacing: 1 }}>MYCHURCH Kongo</strong>
            <span className="tag tag-ok">{t(TYPES[c.type])}</span>
            <h2 style={{ fontSize: 22 }}>{nom}</h2>
            {c.lieu_nom ? <span>{c.lieu_nom}{c.lieu_verifie ? ' ✓' : ''}</span> : null}
            <CodeQR texte={`${origine}/carte-verification?c=${c.code}`} etiquette={t('QR code de la carte')} />
            <span style={{ fontFamily: 'monospace', letterSpacing: 2 }}>{c.code}</span>
            <span className="discret">{valide ? `${t('Valable jusqu’au')} ${dateFr(c.expire_le, locale)}` : c.active ? t('Carte expirée') : t('Carte désactivée')}</span>
            {c.type === 'fidele' ? (
              <div className="ligne" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                <button type="button" className="bouton petit" onClick={() => action('renouveler_carte', c.id)}>{valide ? t('Prolonger d’un an') : t('Renouveler')}</button>
                {c.active ? <button type="button" className="bouton secondaire petit" onClick={() => { if (window.confirm(t('Désactiver cette carte ? Son QR code ne sera plus valable.'))) action('desactiver_carte', c.id); }}>{t('Désactiver')}</button> : null}
              </div>
            ) : <span className="discret">{t('Délivrée par votre église ; elle peut la renouveler ou la désactiver.')}</span>}
          </article>
        );
      })}
      <p className="discret" style={{ margin: 0 }}><Icone nom="verifie" taille={16} /> {t('Une carte MYCHURCH Kongo ne constitue pas une reconnaissance religieuse ou administrative officielle. Elle permet seulement de vérifier une identité sur MYCHURCH Kongo.')}</p>
    </div>
  );
}
