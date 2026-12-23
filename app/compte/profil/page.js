'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { envoyerAvatar, retirerAvatar, envoyerCouverture, retirerCouverture } from '@/lib/photos';
import { useLangue } from '@/lib/i18n';

const VISIBILITE_DEFAUT = { nom: 'public', photo: 'public', ville: 'contacts', eglise: 'contacts', fonction: 'contacts', naissance: 'prive', sexe: 'prive' };
const VIDE = { prenom: '', nom: '', naissance: '', sexe: '', ville: '', lieu_id: null, fonction: '', photo_url: '', visibilite: VISIBILITE_DEFAUT };

export default function ProfilComplet() {
  const router = useRouter();
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [p, setP] = useState(VIDE);
  const [prete, setPrete] = useState(false);
  const [eglise, setEglise] = useState(null);
  const [recherche, setRecherche] = useState('');
  const [resultats, setResultats] = useState([]);
  const [message, setMessage] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => { if (charge && !utilisateur) router.replace(`/connexion?retour=${encodeURIComponent('/compte/profil')}`); }, [charge, utilisateur, router]);

  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.from('profils').select('*').eq('id', utilisateur.id).maybeSingle().then(async ({ data }) => {
      const nomMeta = (utilisateur.user_metadata && utilisateur.user_metadata.nom) || '';
      if (data) {
        setP({ ...VIDE, ...data, naissance: data.naissance || '', sexe: data.sexe || '', ville: data.ville || '', fonction: data.fonction || '', prenom: data.prenom || '', nom: data.nom || '', photo_url: data.photo_url || '', visibilite: { ...VISIBILITE_DEFAUT, ...(data.visibilite || {}) } });
        if (data.lieu_id) {
          const r = await supabase.from('lieux_publics').select('id, nom, ville').eq('id', data.lieu_id).maybeSingle();
          setEglise(r.data || null);
        }
      } else {
        setP({ ...VIDE, prenom: nomMeta });
      }
      setPrete(true);
    });
  }, [utilisateur]);

  useEffect(() => {
    const q = recherche.trim();
    if (!supabase || q.length < 2) { setResultats([]); return; }
    const id = setTimeout(() => {
      const motif = q.replace(/[%_,()]/g, ' ');
      supabase.from('lieux_publics').select('id, nom, ville, commune').ilike('nom', `%${motif}%`).limit(8).then(({ data }) => setResultats(data || []));
    }, 300);
    return () => clearTimeout(id);
  }, [recherche]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur || !prete) return <div className="conteneur section discret">{t('Chargement…')}</div>;

  const maj = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const vis = (k) => (e) => setP({ ...p, visibilite: { ...p.visibilite, [k]: e.target.value } });
  const Visibilite = ({ cle }) => (
    <select aria-label={t('Qui peut voir ?')} value={p.visibilite[cle]} onChange={vis(cle)} style={{ minHeight: 38, fontSize: 13 }}>
      <option value="public">{t('Public')}</option>
      <option value="contacts">{t('Mes contacts')}</option>
      <option value="prive">{t('Moi seul')}</option>
    </select>
  );

  async function changerPhoto(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setOccupe(true); setMessage('');
    try {
      const url = await envoyerAvatar(utilisateur.id, f);
      setP((x) => ({ ...x, photo_url: url }));
      await supabase.from('profils').upsert({ id: utilisateur.id, photo_url: url, maj_le: new Date().toISOString() });
      setMessage(t('Photo enregistrée ✔'));
    } catch (err) { setMessage(`${t('Échec')} : ${err.message}`); }
    setOccupe(false);
  }
  async function changerCouverture(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setOccupe(true); setMessage('');
    try {
      const url = await envoyerCouverture(utilisateur.id, f);
      setP((x) => ({ ...x, couverture_url: url }));
      await supabase.from('profils').upsert({ id: utilisateur.id, couverture_url: url, maj_le: new Date().toISOString() });
      setMessage(t('Photo de couverture enregistrée ✔'));
    } catch (err) { setMessage(`${t('Échec')} : ${err.message}`); }
    setOccupe(false);
  }
  async function enleverCouverture() {
    setOccupe(true);
    await retirerCouverture(utilisateur.id);
    await supabase.from('profils').upsert({ id: utilisateur.id, couverture_url: null, maj_le: new Date().toISOString() });
    setP((x) => ({ ...x, couverture_url: '' }));
    setOccupe(false);
  }
  async function enleverPhoto() {
    setOccupe(true);
    await retirerAvatar(utilisateur.id);
    await supabase.from('profils').upsert({ id: utilisateur.id, photo_url: null, maj_le: new Date().toISOString() });
    setP((x) => ({ ...x, photo_url: '' }));
    setOccupe(false);
  }

  async function enregistrer(e) {
    e.preventDefault();
    setMessage('');
    if (p.naissance && (p.naissance > new Date().toISOString().slice(0, 10) || p.naissance < '1900-01-01')) { setMessage(t('Date de naissance invalide.')); return; }
    setOccupe(true);
    const { error } = await supabase.from('profils').upsert({
      id: utilisateur.id,
      prenom: p.prenom.trim() || null,
      nom: p.nom.trim() || null,
      naissance: p.naissance || null,
      sexe: p.sexe || null,
      ville: p.ville.trim() || null,
      lieu_id: p.lieu_id || null,
      fonction: p.fonction.trim() || null,
      photo_url: p.photo_url || null,
      visibilite: p.visibilite,
      maj_le: new Date().toISOString(),
    });
    setOccupe(false);
    setMessage(error ? `${t('Échec')} : ${error.message}` : t('Profil enregistré ✔'));
  }

  const initiales = ((p.prenom || p.nom || utilisateur.email || '?').slice(0, 2)).toUpperCase();

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <Link href="/compte" className="discret">← {t('Mon profil')}</Link>
      <h1 style={{ fontSize: 26 }}>{t('Modifier mon profil')}</h1>

      <section className="panneau" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div className="avatar" style={{ overflow: 'hidden' }}>
          {p.photo_url ? <img src={p.photo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initiales}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label className="bouton secondaire petit" style={{ cursor: 'pointer' }}>
            {t('Changer la photo')}
            <input type="file" accept="image/*" onChange={changerPhoto} disabled={occupe} style={{ display: 'none' }} />
          </label>
          {p.photo_url ? <button type="button" className="bouton secondaire petit" onClick={enleverPhoto} disabled={occupe}>{t('Retirer la photo')}</button> : null}
          <Visibilite cle="photo" />
        </div>
      </section>

      <section className="panneau" style={{ display: 'grid', gap: 10 }}>
        <div style={{ aspectRatio: '16 / 6', borderRadius: 12, background: p.couverture_url ? `center / cover no-repeat url(${p.couverture_url})` : 'linear-gradient(135deg, #16348C, #2A4BC0)' }} />
        <div className="ligne" style={{ flexWrap: 'wrap' }}>
          <label className="bouton secondaire petit" style={{ cursor: 'pointer' }}>
            {t('Changer la photo de couverture')}
            <input type="file" accept="image/*" onChange={changerCouverture} disabled={occupe} style={{ display: 'none' }} />
          </label>
          {p.couverture_url ? <button type="button" className="bouton secondaire petit" onClick={enleverCouverture} disabled={occupe}>{t('Retirer')}</button> : null}
        </div>
        <span className="discret" style={{ fontSize: 13 }}>{t('Elle suit la même visibilité que votre photo de profil.')}</span>
      </section>

      <form onSubmit={enregistrer} className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="discret" style={{ margin: 0 }}>{t('Pour chaque information, choisissez qui peut la voir. « Mes contacts » sera actif avec le réseau social.')}</p>
        <div className="grille-form">
          <div className="champ"><label htmlFor="prenom">{t('Prénom')}</label><input id="prenom" value={p.prenom} onChange={maj('prenom')} autoComplete="given-name" /></div>
          <div className="champ"><label htmlFor="nom">{t('Nom')}</label><input id="nom" value={p.nom} onChange={maj('nom')} autoComplete="family-name" /></div>
          <div className="champ plein"><label>{t('Visibilité du nom')}</label><Visibilite cle="nom" /></div>

          <div className="champ"><label htmlFor="naissance">{t('Date de naissance')}</label><input id="naissance" type="date" value={p.naissance} onChange={maj('naissance')} /><Visibilite cle="naissance" /></div>
          <div className="champ"><label htmlFor="sexe">{t('Sexe')}</label>
            <select id="sexe" value={p.sexe} onChange={maj('sexe')}><option value="">{t('Non précisé')}</option><option value="homme">{t('Homme')}</option><option value="femme">{t('Femme')}</option></select>
            <Visibilite cle="sexe" /></div>

          <div className="champ"><label htmlFor="ville">{t('Ville de résidence')}</label><input id="ville" value={p.ville} onChange={maj('ville')} autoComplete="address-level2" /><Visibilite cle="ville" /></div>
          <div className="champ"><label htmlFor="fonction">{t('Fonction dans l’église')}</label><input id="fonction" value={p.fonction} onChange={maj('fonction')} placeholder={t('Ex. : choriste, diacre, jeunesse…')} /><Visibilite cle="fonction" /></div>

          <div className="champ plein">
            <label htmlFor="eglise">{t('Église de rattachement')} ({t('facultatif')})</label>
            <span className="discret" style={{ fontWeight: 400 }}>{t('En choisissant une église, vous acceptez qu’elle vous compte parmi ses membres et voie votre nom.')}</span>
            {p.lieu_id ? (
              <div className="ligne entre">
                <span><strong>{eglise ? eglise.nom : '…'}</strong>{eglise && eglise.ville ? <span className="discret"> · {eglise.ville}</span> : null}</span>
                <button type="button" className="bouton secondaire petit" onClick={() => { setP({ ...p, lieu_id: null }); setEglise(null); }}>{t('Retirer')}</button>
              </div>
            ) : (
              <>
                <input id="eglise" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={t('Rechercher mon église…')} />
                {resultats.length > 0 ? (
                  <div className="liste">
                    {resultats.map((r) => (
                      <button key={r.id} type="button" className="element" style={{ textAlign: 'left' }} onClick={() => { setP({ ...p, lieu_id: r.id }); setEglise(r); setRecherche(''); setResultats([]); }}>
                        <span className="element-info"><strong>{r.nom}</strong><span className="discret">{[r.commune, r.ville].filter(Boolean).join(', ')}</span></span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            )}
            <Visibilite cle="eglise" />
          </div>
        </div>
        <div className="ligne">
          <button className="bouton" type="submit" disabled={occupe}>{t('Enregistrer')}</button>
          {message ? <span role="status">{message}</span> : null}
        </div>
      </form>
    </div>
  );
}
