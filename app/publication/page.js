'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication, { Avatar } from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { chargerFil, chargerCommentaires, commenter, supprimerCommentaire, signaler, ilYa } from '@/lib/social';

function Detail() {
  const id = useSearchParams().get('id');
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [pub, setPub] = useState(undefined);
  const [coms, setComs] = useState([]);
  const [texte, setTexte] = useState('');
  const [msg, setMsg] = useState('');

  const chargerComs = useCallback(() => { if (id) chargerCommentaires(id).then(setComs).catch(() => setComs([])); }, [id]);
  useEffect(() => {
    if (!supabase || !id || !charge) return;
    chargerFil({ id, limite: 1 }).then((d) => setPub(d[0] || null)).catch(() => setPub(null));
    chargerComs();
  }, [id, charge, utilisateur, chargerComs]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (pub === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!pub) return <div className="conteneur section"><div className="vide">{t('Publication introuvable ou retirée.')} <Link href="/communaute">{t('Retour à la communauté')}</Link></div></div>;

  async function envoyer(e) {
    e.preventDefault();
    setMsg('');
    if (!texte.trim()) return;
    try { await commenter(pub.id, utilisateur.id, texte.trim()); setTexte(''); setPub({ ...pub, nb_commentaires: pub.nb_commentaires + 1 }); chargerComs(); }
    catch (err) { setMsg(err.message); }
  }
  async function retirerCom(c) {
    if (!window.confirm(t('Supprimer ce commentaire ?'))) return;
    await supprimerCommentaire(c.id);
    setPub({ ...pub, nb_commentaires: Math.max(0, pub.nb_commentaires - 1) });
    chargerComs();
  }
  async function signalerCom(c) {
    if (!utilisateur) { router.push(`/connexion?retour=${encodeURIComponent(`/publication?id=${id}`)}`); return; }
    const motif = window.prompt(t('Pourquoi signalez-vous ce commentaire ? (facultatif)'));
    if (motif === null) return;
    try { await signaler('commentaire', c.id, utilisateur.id, motif.trim()); setMsg(t('Merci, signalement envoyé.')); } catch (e) { setMsg(e.message); }
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/communaute" className="discret">← {t('Communauté')}</Link>
      <Publication pub={pub} utilisateur={utilisateur} detail onChange={setPub} onRetire={() => router.replace('/communaute')} />

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Commentaires')}</h2>
        {coms.map((c) => (
          <div key={c.id} className="ligne" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 10 }}>
            <Avatar nom={c.auteur_nom} photo={c.auteur_photo} taille={34} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div><strong>{c.auteur_nom === 'Un fidèle' ? t('Un fidèle') : c.auteur_nom}</strong> <span className="discret" style={{ fontSize: 12 }}>{ilYa(c.cree_le, langue)}</span></div>
              <p style={{ margin: '2px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.texte}</p>
              <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, textDecoration: 'underline', cursor: 'pointer' }} onClick={() => (c.a_moi ? retirerCom(c) : signalerCom(c))}>{c.a_moi ? t('Supprimer') : t('Signaler')}</button>
            </div>
          </div>
        ))}
        {coms.length === 0 ? <p className="discret">{t('Pas encore de commentaire.')}</p> : null}

        {utilisateur ? (
          <form onSubmit={envoyer} className="ligne" style={{ flexWrap: 'nowrap' }}>
            <label htmlFor="com" style={{ position: 'absolute', left: -9999 }}>{t('Votre commentaire')}</label>
            <input id="com" value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={800} placeholder={t('Écrire un commentaire…')} style={{ flex: 1, minHeight: 46, border: '1px solid var(--trait)', borderRadius: 12, padding: '0 12px', background: 'var(--fond)', color: 'var(--texte)', fontSize: 15 }} />
            <button className="bouton" type="submit" disabled={!texte.trim()}>{t('Envoyer')}</button>
          </form>
        ) : (
          <div className="encadre ligne entre"><span>{t('Connectez-vous pour commenter.')}</span><Link className="bouton petit" href={`/connexion?retour=${encodeURIComponent(`/publication?id=${id}`)}`}>{t('Se connecter')}</Link></div>
        )}
        {msg ? <span role="status" className="discret">{msg}</span> : null}
      </section>
    </div>
  );
}

export default function PagePublication() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Detail /></Suspense>;
}
