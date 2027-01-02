'use client';

import EnteteProfil from '@/components/EnteteProfil';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Icone from '@/components/Icones';
import DemandeResponsable from '@/components/DemandeResponsable';
import { useLangue } from '@/lib/i18n';
import { presenceVisible, reglerPresence } from '@/lib/presence';

export default function Compte() {
  const router = useRouter();
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [roles, setRoles] = useState([]);
  const [profil, setProfil] = useState(null);
  const [visible, setVisible] = useState(true);
  const [rappel, setRappel] = useState(null);
  useEffect(() => { if (supabase && utilisateur) presenceVisible().then(setVisible).catch(() => {}); }, [utilisateur]);
  async function basculerPresence() { const v = !visible; setVisible(v); try { await reglerPresence(v); } catch { setVisible(!v); } }

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/compte'); }, [charge, utilisateur, router]);
  useEffect(() => {
    if (!supabase || !utilisateur) return;
    supabase.rpc('rappel_abonnement').then(({ data }) => setRappel(typeof data === 'number' ? data : null), () => {});
    supabase.rpc('purger_comptes_echus').then(() => {}, () => {});
    supabase.from('roles').select('niveau').eq('utilisateur', utilisateur.id).then(({ data }) => setRoles(data || []));
    supabase.from('profils').select('prenom, nom, photo_url, couverture_url, naissance').eq('id', utilisateur.id).maybeSingle().then(({ data }) => setProfil(data || null));
  }, [utilisateur]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">{t('Chargement…')}</div>;

  async function deconnexion() { await supabase.auth.signOut(); router.replace('/'); }
  const typeCompte = (utilisateur.user_metadata && utilisateur.user_metadata.type_compte) || 'fidele';
  async function passerResponsable() { await supabase.auth.updateUser({ data: { type_compte: 'responsable' } }); }
  const lim18 = new Date(); lim18.setFullYear(lim18.getFullYear() - 18);
  const estAdo = !!(profil && profil.naissance && new Date(profil.naissance) > lim18);   // 13–17 ans : jamais Responsable
  const estResponsable = roles.some((r) => r.niveau === 'responsable');
  const estAdmin = roles.some((r) => r.niveau !== 'responsable');
  const estCentral = roles.some((r) => r.niveau === 'central');
  const nomProfil = profil && [profil.prenom, profil.nom].filter(Boolean).join(' ');
  const nom = nomProfil || (utilisateur.user_metadata && utilisateur.user_metadata.nom) || utilisateur.email.split('@')[0];
  const Ligne = ({ href, icone, texte, couleur }) => (
    <Link href={href}><span style={{ color: couleur }}><Icone nom={icone} /></span>{texte}<span className="fleche"><Icone nom="chevron" /></span></Link>
  );

  return (
    <div className="conteneur section" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ margin: '-24px -16px 0' }}>
        <EnteteProfil couverture={profil && profil.couverture_url} photo={profil && profil.photo_url} nom={nomProfil || t('Mon profil')}>
          <span className="discret" style={{ display: 'block', marginTop: 8 }}>{utilisateur.email}</span>
          <div className="ligne" style={{ marginTop: 10 }}>
            <Link className="bouton" href={`/personne?id=${utilisateur.id}`}>{t('Voir mon profil')}</Link>
            <Link className="bouton secondaire" href="/compte/profil">{t('Modifier mon profil')}</Link>
          </div>
        </EnteteProfil>
      </div>

      {rappel !== null && rappel <= 7 ? (
        <div className="encadre" role="status">
          {rappel > 0 ? `${t('Votre abonnement responsable se termine dans')} ${rappel} ${t('jour(s)')}.` : t('Votre abonnement responsable est terminé.')}{' '}
          <Link href="/abonnement"><strong>{t('Renouveler')}</strong></Link>
        </div>
      ) : null}

      <label className="panneau" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, cursor: 'pointer' }}>
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <strong>{t('Afficher mon statut en ligne')}</strong>
          <span className="discret" style={{ fontSize: 13 }}>{t('Seuls vos amis le voient. Si vous le masquez, vous ne voyez pas non plus celui des autres.')}</span>
        </span>
        <input type="checkbox" checked={visible} onChange={basculerPresence} style={{ width: 22, height: 22 }} />
      </label>

      <div className="menu-liste">
        <Ligne href="/compte/profil" icone="etoile" texte={t('Modifier mon profil')} couleur="#F2A93B" />
        <Ligne href="/compte/donnees" icone="verifie" texte={t('Mes données et mon compte')} couleur="#6B7280" />
        <Ligne href="/amis" icone="groupe" texte={t('Mes amis')} couleur="#2F5BD6" />
        <Ligne href="/mes-paiements" icone="verifie" texte={t('Mes paiements et promotions')} couleur="#C2410C" />
        <Ligne href="/enregistres" icone="coeur" texte={t('Mes enregistrés')} couleur="#2F5BD6" />
        <Ligne href="/favoris" icone="coeur" texte={t('Mes favoris')} couleur="#16348C" />
        <Ligne href="/favoris?onglet=evenements" icone="calendrier" texte={t('Mes événements')} couleur="#2F5BD6" />
        <Ligne href="/mes-avis" icone="etoile" texte={t('Mes avis')} couleur="#F2A93B" />
        <Ligne href="/opportunites" icone="etoile" texte={t('Emploi et opportunités')} couleur="#B45309" />
        <Ligne href="/annonceur" icone="annonce" texte={t('Publicité (espace annonceur)')} couleur="#B45309" />
        <Ligne href="/jeunesse" icone="groupe" texte={t('Jeunesse et enfants')} couleur="#0EA5E9" />
        <Ligne href="/marche" icone="etoile" texte={t('Marché chrétien')} couleur="#C2410C" />
        <Ligne href="/actualites" icone="annonce" texte={t('Actualités et médias')} couleur="#7C3AED" />
        <Ligne href="/formations" icone="livre" texte={t('Formations et Académie')} couleur="#0F766E" />
        <Ligne href="/missions" icone="coeur" texte={t('Bénévolat et missions')} couleur="#C2410C" />
        <Ligne href="/ma-carte" icone="verifie" texte={t('Ma carte numérique')} couleur="#2F5BD6" />
        <Ligne href="/messages" icone="message" texte={t('Messages')} couleur="#16348C" />
        <Ligne href="/notifications" icone="cloche" texte={t('Notifications')} couleur="#2F5BD6" />
        <Ligne href="/langue" icone="globe" texte={t('Langue')} couleur="#16348C" />
      </div>

      {estResponsable ? (
        <div className="menu-liste"><Ligne href="/espace-responsable" icone="stats" texte={t('Espace responsable d’église')} couleur="#16348C" /><Ligne href="/abonnement" icone="etoile" texte={t('Abonnement responsable')} couleur="#16348C" /><Ligne href="/mise-en-avant" icone="etoile" texte={t('Mettre mon église en avant')} couleur="#F2A93B" /></div>
      ) : null}
      {!estResponsable && !estAdo && typeCompte === 'responsable' ? <DemandeResponsable utilisateur={utilisateur} /> : null}
      {!estResponsable && !estAdo && typeCompte !== 'responsable' ? (
        <div className="encadre ligne entre"><span><strong>{t('Vous êtes responsable d’une église ?')}</strong> {t('Passez en compte responsable pour gérer votre église.')}</span><button type="button" className="bouton petit" onClick={passerResponsable}>{t('Compte responsable')}</button></div>
      ) : null}
      {estResponsable ? <p className="discret" style={{ margin: 0 }}><Link href="/proposer">{t('Proposer une autre église')}</Link></p> : null}
      {estCentral ? <div className="menu-liste"><Ligne href="/admin" icone="stats" texte="Administration (musique, clips, vidéos)" couleur="#F2A93B" /><Ligne href="/regional" icone="stats" texte="Tableau de bord (statistiques et lieux)" couleur="#F2A93B" /></div> : estAdmin ? <div className="menu-liste"><Ligne href="/regional" icone="stats" texte="Tableau de bord régional" couleur="#F2A93B" /></div> : null}

      <button type="button" className="bouton secondaire" onClick={deconnexion}>{t('Se déconnecter')}</button>
    </div>
  );
}
