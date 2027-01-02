'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { definirLangue, langueActuelle, useLangue } from '@/lib/i18n';
import { envoyerAvatar } from '@/lib/photos';

const LANGUES = [{ id: 'fr', nom: 'Français' }, { id: 'en', nom: 'English' }, { id: 'ln', nom: 'Lingála' }];

// Accueil après l'inscription, comme Facebook : quelques étapes courtes, toutes facultatives
export default function Demarrer() {
  const router = useRouter();
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [etape, setEtape] = useState(0);
  const [ado, setAdo] = useState(false);
  const [photo, setPhoto] = useState('');
  const [ville, setVille] = useState('');
  const [langue, setLangue] = useState('fr');
  const [eglises, setEglises] = useState([]);
  const [personnes, setPersonnes] = useState([]);
  const [suivis, setSuivis] = useState({});
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState('');
  const champFichier = useRef(null);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/demarrer'); }, [charge, utilisateur, router]);
  useEffect(() => { setLangue(langueActuelle()); }, []);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('profils').select('naissance, photo_url, ville').eq('id', utilisateur.id).maybeSingle().then(({ data }) => {
      if (!data) return;
      setPhoto(data.photo_url || ''); setVille(data.ville || '');
      if (data.naissance) { const lim = new Date(); lim.setFullYear(lim.getFullYear() - 18); setAdo(new Date(data.naissance) > lim); }
    });
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;

  // Les comptes ados (13–17 ans) n'ont pas l'étape « personnes à suivre »
  const etapes = ado ? ['photo', 'ville', 'eglises'] : ['photo', 'ville', 'eglises', 'personnes'];
  const courante = etapes[etape];

  async function terminer() {
    try { await supabase.auth.updateUser({ data: { accueil_fait: true } }); } catch {}
    router.replace('/');
  }
  async function suivant() {
    setErreur('');
    if (etape + 1 >= etapes.length) { await terminer(); return; }
    const prochaine = etapes[etape + 1];
    if (prochaine === 'eglises' && eglises.length === 0) {
      const { data } = await supabase.rpc('eglises_suggerees', { p_ville: ville || null, p_limite: 8 });
      setEglises(data || []);
    }
    if (prochaine === 'personnes' && personnes.length === 0) {
      const { data } = await supabase.rpc('personnes_suggerees', { p_limite: 8 });
      setPersonnes(data || []);
    }
    setEtape(etape + 1);
  }

  async function choisirPhoto(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    setOccupe(true); setErreur('');
    try {
      const url = await envoyerAvatar(utilisateur.id, f);
      const { error } = await supabase.from('profils').upsert({ id: utilisateur.id, photo_url: url, maj_le: new Date().toISOString() });
      if (error) throw new Error(error.message);
      setPhoto(url);
    } catch (err) { setErreur(err.message || t('Une erreur est survenue. Réessayez.')); }
    setOccupe(false);
  }

  async function enregistrerVille() {
    setOccupe(true); setErreur('');
    definirLangue(langue);
    if (ville.trim()) {
      const { error } = await supabase.from('profils').upsert({ id: utilisateur.id, ville: ville.trim(), maj_le: new Date().toISOString() });
      if (error) { setErreur(error.message); setOccupe(false); return; }
    }
    setOccupe(false);
    await suivant();
  }

  async function basculerEglise(id) {
    const deja = suivis['e' + id];
    setSuivis((s) => ({ ...s, ['e' + id]: !deja }));
    const res = deja
      ? await supabase.from('abonnements').delete().eq('utilisateur', utilisateur.id).eq('lieu_id', id)
      : await supabase.from('abonnements').insert({ utilisateur: utilisateur.id, lieu_id: id });
    if (res.error) setSuivis((s) => ({ ...s, ['e' + id]: deja }));
  }
  async function basculerPersonne(id) {
    const { data, error } = await supabase.rpc('basculer_suivi_profil', { p_id: id });
    if (!error) setSuivis((s) => ({ ...s, ['p' + id]: !!data }));
  }

  const initiale = ((utilisateur.user_metadata && (utilisateur.user_metadata.prenom || utilisateur.user_metadata.nom)) || utilisateur.email || '?').slice(0, 1).toUpperCase();
  const Progression = () => <p className="discret" style={{ margin: 0 }}>{t('Étape')} {etape + 1} / {etapes.length}</p>;

  return (
    <div className="conteneur section" style={{ maxWidth: 520 }}>
      <div className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Progression />
        {courante === 'photo' ? (
          <>
            <h1 style={{ fontSize: 24, margin: 0 }}>{t('Ajoutez votre photo')}</h1>
            <p className="discret" style={{ margin: 0 }}>{t('Vos frères et sœurs vous reconnaîtront plus facilement. Facultatif.')}</p>
            <div style={{ width: 120, height: 120, borderRadius: '50%', overflow: 'hidden', background: 'var(--marque-2, #2F5BD6)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 44, fontWeight: 700, alignSelf: 'center' }}>
              {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initiale}
            </div>
            <input ref={champFichier} type="file" accept="image/*" onChange={choisirPhoto} style={{ display: 'none' }} aria-label={t('Choisir une photo')} />
            <button type="button" className="bouton secondaire" disabled={occupe} onClick={() => champFichier.current && champFichier.current.click()}>{occupe ? t('Un instant…') : photo ? t('Changer la photo') : t('Choisir une photo')}</button>
          </>
        ) : null}

        {courante === 'ville' ? (
          <>
            <h1 style={{ fontSize: 24, margin: 0 }}>{t('Votre ville et votre langue')}</h1>
            <p className="discret" style={{ margin: 0 }}>{t('Pour vous proposer des églises proches de vous. Facultatif.')}</p>
            <div className="champ"><label htmlFor="d-ville">{t('Ville')}</label>
              <input id="d-ville" autoComplete="address-level2" maxLength={80} value={ville} onChange={(e) => setVille(e.target.value)} placeholder="Kinshasa" />
            </div>
            <div className="champ"><span style={{ fontWeight: 600 }}>{t('Langue')}</span>
              <div className="puces" role="radiogroup" aria-label={t('Langue')}>
                {LANGUES.map((l) => <button key={l.id} type="button" role="radio" aria-checked={langue === l.id} className="puce" aria-pressed={langue === l.id} onClick={() => { setLangue(l.id); definirLangue(l.id); }}>{l.nom}</button>)}
              </div>
            </div>
          </>
        ) : null}

        {courante === 'eglises' ? (
          <>
            <h1 style={{ fontSize: 24, margin: 0 }}>{t('Églises à suivre')}</h1>
            <p className="discret" style={{ margin: 0 }}>{t('Suivez des églises pour voir leurs annonces et leurs événements. Vous pouvez en changer à tout moment.')}</p>
            {eglises.length === 0 ? <p className="discret" style={{ margin: 0 }}>{t('Aucune suggestion pour le moment.')}</p> : null}
            {eglises.map((l) => (
              <div key={l.id} className="ligne entre" style={{ gap: 10 }}>
                <span style={{ minWidth: 0 }}><strong>{l.nom}</strong><br /><span className="discret" style={{ fontSize: 13 }}>{l.commune || l.ville}</span></span>
                <button type="button" className={suivis['e' + l.id] ? 'bouton secondaire petit' : 'bouton petit'} aria-pressed={!!suivis['e' + l.id]} onClick={() => basculerEglise(l.id)}>{suivis['e' + l.id] ? t('Suivie') : t('Suivre')}</button>
              </div>
            ))}
          </>
        ) : null}

        {courante === 'personnes' ? (
          <>
            <h1 style={{ fontSize: 24, margin: 0 }}>{t('Personnes à suivre')}</h1>
            <p className="discret" style={{ margin: 0 }}>{t('Retrouvez des fidèles de votre communauté. Facultatif.')}</p>
            {personnes.length === 0 ? <p className="discret" style={{ margin: 0 }}>{t('Aucune suggestion pour le moment.')}</p> : null}
            {personnes.map((p) => (
              <div key={p.id} className="ligne entre" style={{ gap: 10 }}>
                <span className="ligne" style={{ gap: 10, minWidth: 0 }}>
                  <span style={{ width: 40, height: 40, borderRadius: '50%', overflow: 'hidden', background: '#e5e7eb', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                    {p.photo_url ? <img src={p.photo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (p.nom || '?').slice(0, 1)}
                  </span>
                  <span style={{ minWidth: 0 }}><strong>{p.nom}</strong>{p.ville ? <><br /><span className="discret" style={{ fontSize: 13 }}>{p.ville}</span></> : null}</span>
                </span>
                <button type="button" className={suivis['p' + p.id] ? 'bouton secondaire petit' : 'bouton petit'} aria-pressed={!!suivis['p' + p.id]} onClick={() => basculerPersonne(p.id)}>{suivis['p' + p.id] ? t('Suivi') : t('Suivre')}</button>
              </div>
            ))}
          </>
        ) : null}

        {erreur ? <p className="erreur" role="alert" style={{ margin: 0 }}>{erreur}</p> : null}
        <div className="ligne" style={{ justifyContent: 'space-between', gap: 10 }}>
          <button type="button" className="bouton secondaire" onClick={suivant} disabled={occupe}>{t('Passer')}</button>
          <button type="button" className="bouton" disabled={occupe} onClick={courante === 'ville' ? enregistrerVille : suivant}>{etape + 1 >= etapes.length ? t('Terminer') : t('Continuer')}</button>
        </div>
      </div>
    </div>
  );
}
