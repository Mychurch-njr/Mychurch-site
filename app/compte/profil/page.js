'use client';

import PseudoChamp from '@/components/PseudoChamp';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { envoyerAvatar, retirerAvatar, envoyerCouverture, retirerCouverture } from '@/lib/photos';
import { publier } from '@/lib/social';
import { useLangue } from '@/lib/i18n';

const VISIBILITE_DEFAUT = { nom: 'public', photo: 'public', ville_origine: 'contacts', etudes: 'contacts', metier: 'contacts', situation: 'contacts', ministere: 'public', verset: 'public', ville: 'contacts', eglise: 'contacts', fonction: 'contacts', naissance: 'prive', sexe: 'prive' };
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
  const [avant, setAvant] = useState(null);
  const [partage, setPartage] = useState(null);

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
      setAvant(data ? { lieu_id: data.lieu_id || null, ministere: data.ministere || '', ville: data.ville || '', fonction: data.fonction || '' } : { lieu_id: null, ministere: '', ville: '', fonction: '' });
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
      bio: (p.bio || '').trim() || null,
      ville_origine: (p.ville_origine || '').trim() || null,
      etudes: (p.etudes || '').trim() || null,
      metier: (p.metier || '').trim() || null,
      situation: p.situation || null,
      ministere: (p.ministere || '').trim() || null,
      verset: (p.verset || '').trim() || null,
      telephone_contact: (p.telephone_contact || '').trim() || null,
      email_contact: (p.email_contact || '').trim() || null,
      montrer_amis: !!p.montrer_amis,
      visibilite: p.visibilite,
      maj_le: new Date().toISOString(),
    });
    setOccupe(false);
    setMessage(error ? `${t('Échec')} : ${error.message}` : t('Profil enregistré ✔'));
    if (!error && avant) {
      const nv = { lieu_id: p.lieu_id || null, ministere: (p.ministere || '').trim(), ville: p.ville.trim(), fonction: p.fonction.trim() };
      const phrases = [];
      if (nv.lieu_id && nv.lieu_id !== avant.lieu_id && eglise) phrases.push(`${t('Je rejoins l’église')} ${eglise.nom}${eglise.ville ? ` (${eglise.ville})` : ''}.`);
      if (nv.ministere && nv.ministere !== avant.ministere) phrases.push(`${t('Mon ministère')} : ${nv.ministere}.`);
      if (nv.fonction && nv.fonction !== avant.fonction) phrases.push(`${t('Ma fonction')} : ${nv.fonction}.`);
      if (nv.ville && nv.ville !== avant.ville) phrases.push(`${t('J’habite maintenant à')} ${nv.ville}.`);
      setAvant(nv);
      setPartage(phrases.length ? { texte: phrases.join(' '), audience: 'amis' } : null);
    }
  }

  async function partagerMiseAJour() {
    setOccupe(true);
    try { await publier({ utilisateurId: utilisateur.id, texte: partage.texte, type: 'publication', audience: partage.audience }); setPartage(null); setMessage(t('Publié dans le fil ✔')); }
    catch (err) { setMessage(`${t('Échec')} : ${err.message}`); }
    setOccupe(false);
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
          <span className="discret" style={{ fontSize: 13 }}>{t('La photo de profil est toujours publique.')}</span>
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
        <span className="discret" style={{ fontSize: 13 }}>{t('La photo de couverture est toujours publique.')}</span>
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
        <h2 style={{ fontSize: 18, margin: '8px 0 0' }}>{t('Présentation')}</h2>
        <div className="grille-form">
          <div className="champ plein"><label htmlFor="bio">{t('Bio (100 caractères max, toujours publique)')}</label><input id="bio" maxLength={100} value={p.bio || ''} onChange={maj('bio')} placeholder={t('Ex. : Serviteur de Dieu à Kinshasa')} /></div>
          <div className="champ"><label htmlFor="metier">{t('Métier / profession')}</label><input id="metier" maxLength={120} value={p.metier || ''} onChange={maj('metier')} /><Visibilite cle="metier" /></div>
          <div className="champ"><label htmlFor="etudes">{t('Études / formation')}</label><input id="etudes" maxLength={120} value={p.etudes || ''} onChange={maj('etudes')} /><Visibilite cle="etudes" /></div>
          <div className="champ"><label htmlFor="vo">{t('Ville d’origine')}</label><input id="vo" maxLength={80} value={p.ville_origine || ''} onChange={maj('ville_origine')} /><Visibilite cle="ville_origine" /></div>
          <div className="champ"><label htmlFor="sit">{t('Situation')}</label>
            <select id="sit" value={p.situation || ''} onChange={maj('situation')}><option value="">{t('Non précisé')}</option><option value="celibataire">{t('Célibataire')}</option><option value="fiance">{t('Fiancé(e)')}</option><option value="marie">{t('Marié(e)')}</option><option value="veuf">{t('Veuf / veuve')}</option><option value="divorce">{t('Divorcé(e)')}</option></select>
            <Visibilite cle="situation" /></div>
        </div>
        <h2 style={{ fontSize: 18, margin: '8px 0 0' }}>{t('Vie spirituelle')}</h2>
        <div className="grille-form">
          <div className="champ plein"><label htmlFor="min">{t('Ministère / service')}</label><input id="min" maxLength={120} value={p.ministere || ''} onChange={maj('ministere')} placeholder={t('Ex. : chorale, intercession, jeunesse')} /><Visibilite cle="ministere" /></div>
          <div className="champ plein"><label htmlFor="ver">{t('Verset préféré')}</label><textarea id="ver" maxLength={200} value={p.verset || ''} onChange={maj('verset')} /><Visibilite cle="verset" /></div>
        </div>
        <h2 style={{ fontSize: 18, margin: '8px 0 0' }}>{t('Contacts (visibles seulement par vos amis)')}</h2>
        <div className="grille-form">
          <div className="champ"><label htmlFor="tel">{t('Téléphone')}</label><input id="tel" maxLength={40} value={p.telephone_contact || ''} onChange={maj('telephone_contact')} autoComplete="tel" /></div>
          <div className="champ"><label htmlFor="em">{t('E-mail de contact')}</label><input id="em" type="email" maxLength={120} value={p.email_contact || ''} onChange={maj('email_contact')} /></div>
        </div>
        <PseudoChamp utilisateurId={utilisateur.id} />
        <label className="ligne" style={{ gap: 8 }}><input type="checkbox" checked={!!p.montrer_amis} onChange={(e) => setP({ ...p, montrer_amis: e.target.checked })} /><span>{t('Afficher ma liste d’amis sur mon profil')}</span></label>
        <div className="ligne">
          <button className="bouton" type="submit" disabled={occupe}>{t('Enregistrer')}</button>
          {message ? <span role="status">{message}</span> : null}
          {partage ? (
            <div className="panneau" style={{ display: 'grid', gap: 8 }}>
              <strong>{t('Partager cette mise à jour dans le fil ?')}</strong>
              <textarea className="champ" rows={3} maxLength={500} value={partage.texte} onChange={(e) => setPartage({ ...partage, texte: e.target.value })} />
              <select className="champ" value={partage.audience} onChange={(e) => setPartage({ ...partage, audience: e.target.value })} aria-label={t('Public')}>
                <option value="public">{t('Tout le monde')}</option>
                <option value="amis">{t('Amis')}</option>
              </select>
              <button type="button" className="bouton plein" disabled={occupe || !partage.texte.trim()} onClick={partagerMiseAJour}>{t('Publier')}</button>
              <button type="button" className="bouton secondaire plein" onClick={() => setPartage(null)}>{t('Non merci')}</button>
            </div>
          ) : null}
        </div>
      </form>
    </div>
  );
}
