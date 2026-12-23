'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import Publication, { Avatar } from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { chargerFil, chargerCommentaires, commenter, supprimerCommentaire, signaler, ilYa, modifierCommentaire, basculerJaimeCommentaire } from '@/lib/social';
import { IcWA } from '@/components/Icones';

function Detail() {
  const id = useSearchParams().get('id');
  const router = useRouter();
  const { t, langue } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [pub, setPub] = useState(undefined);
  const [coms, setComs] = useState([]);
  const [texte, setTexte] = useState('');
  const [msg, setMsg] = useState('');
  const [reponse, setReponse] = useState(null);
  const [photoCom, setPhotoCom] = useState(null);
  const [edition, setEdition] = useState(null);
  const [texteEd, setTexteEd] = useState('');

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
    if (!texte.trim() && !photoCom) return;
    try {
      await commenter(pub.id, utilisateur.id, texte.trim() || '📷', { parent: reponse ? reponse.id : null, photo: photoCom });
      setTexte(''); setPhotoCom(null); setReponse(null);
      setPub({ ...pub, nb_commentaires: pub.nb_commentaires + 1 }); chargerComs();
    } catch (err) { setMsg(err.message); }
  }
  async function aimerCom(c) {
    if (!utilisateur) { router.push(`/connexion?retour=${encodeURIComponent(`/publication?id=${id}`)}`); return; }
    setComs((l) => l.map((x) => (x.id === c.id ? { ...x, jaime: !x.jaime, nb_jaimes: x.nb_jaimes + (x.jaime ? -1 : 1) } : x)));
    try { await basculerJaimeCommentaire(c.id); } catch (e) { setMsg(e.message); chargerComs(); }
  }
  async function sauverEdition() {
    try { await modifierCommentaire(edition, texteEd); setEdition(null); chargerComs(); } catch (e) { setMsg(e.message); }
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

  const LigneCom = ({ c }) => (
    <div className="ligne" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 10 }}>
      <Avatar nom={c.auteur_nom} photo={c.auteur_photo} taille={34} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div><strong>{c.auteur_nom === 'Un fidèle' ? t('Un fidèle') : c.auteur_nom}</strong> <span className="discret" style={{ fontSize: 12 }}>{ilYa(c.cree_le, langue)}{c.modifie_le ? ` · ${t('modifié')}` : ''}</span></div>
        {edition === c.id ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <textarea value={texteEd} maxLength={800} onChange={(e) => setTexteEd(e.target.value)} style={{ width: '100%', minHeight: 70, borderRadius: 10, border: '1px solid var(--trait)', padding: 8, font: 'inherit', background: 'var(--surface)', color: 'inherit' }} />
            <div className="ligne"><button type="button" className="bouton petit" onClick={sauverEdition}>{t('Enregistrer')}</button><button type="button" className="bouton secondaire petit" onClick={() => setEdition(null)}>{t('Annuler')}</button></div>
          </div>
        ) : (
          <>
            {c.texte && c.texte !== '📷' ? <p style={{ margin: '2px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.texte}</p> : null}
            {c.photo_url ? <img src={c.photo_url} alt="" loading="lazy" style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 12, marginTop: 4 }} /> : null}
          </>
        )}
        <div className="ligne" style={{ gap: 14, fontSize: 13 }}>
          <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontWeight: c.jaime ? 800 : 600, color: c.jaime ? '#1877F2' : undefined }} onClick={() => aimerCom(c)}>{t('J’aime')}{c.nb_jaimes > 0 ? ` · ${c.nb_jaimes}` : ''}</button>
          {utilisateur && peutCommenter && !c.parent_id ? <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontWeight: 600 }} onClick={() => { setReponse(c); }}>{t('Répondre')}</button> : null}
          {c.a_moi ? <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontWeight: 600 }} onClick={() => { setEdition(c.id); setTexteEd(c.texte === '📷' ? '' : c.texte); }}>{t('Modifier')}</button> : null}
          <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontWeight: 600 }} onClick={() => (c.a_moi ? retirerCom(c) : signalerCom(c))}>{c.a_moi ? t('Supprimer') : t('Signaler')}</button>
        </div>
      </div>
    </div>
  );
  const mode = pub.commentaires_mode || 'tous';
  const peutCommenter = !!utilisateur && mode !== 'personne';

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Link href="/communaute" className="discret">← {t('Communauté')}</Link>
      <Publication pub={pub} utilisateur={utilisateur} detail onChange={setPub} onRetire={() => router.replace('/communaute')} />

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 18 }}>{t('Commentaires')}</h2>
        {coms.filter((c) => !c.parent_id).map((c) => (
          <div key={c.id} style={{ display: 'grid', gap: 8 }}>
            {LigneCom({ c })}
            {coms.filter((r) => r.parent_id === c.id).map((r) => (
              <div key={r.id} style={{ marginLeft: 44 }}>{LigneCom({ c: r })}</div>
            ))}
          </div>
        ))}
        {coms.length === 0 ? <p className="discret">{t('Pas encore de commentaire.')}</p> : null}

        {utilisateur ? (mode === 'personne' ? <p className="discret">{t('Les commentaires sont désactivés pour cette publication.')}</p> : (
          <form onSubmit={envoyer} style={{ display: 'grid', gap: 6 }}>
            {reponse ? <span className="discret" style={{ fontSize: 13 }}>↩ {t('Réponse à')} {reponse.auteur_nom} · <button type="button" style={{ background: 'none', border: 0, textDecoration: 'underline', cursor: 'pointer', color: 'inherit' }} onClick={() => setReponse(null)}>{t('Annuler')}</button></span> : null}
            {photoCom ? <span className="discret" style={{ fontSize: 13 }}>📷 {photoCom.name} · <button type="button" style={{ background: 'none', border: 0, textDecoration: 'underline', cursor: 'pointer', color: 'inherit' }} onClick={() => setPhotoCom(null)}>{t('Retirer')}</button></span> : null}
            <div className="ligne" style={{ flexWrap: 'nowrap' }}>
              <label htmlFor="com" style={{ position: 'absolute', left: -9999 }}>{t('Votre commentaire')}</label>
              <input id="com" value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={800} placeholder={reponse ? t('Écrire une réponse…') : t('Écrire un commentaire…')} style={{ flex: 1, minHeight: 46, border: '1px solid var(--trait)', borderRadius: 12, padding: '0 12px', background: 'var(--surface)', color: 'inherit' }} />
              <label className="bouton secondaire" style={{ cursor: 'pointer', padding: '0 12px' }} aria-label={t('Photo')}><IcWA n="image" t={22} />
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const x = e.target.files && e.target.files[0]; e.target.value = ''; if (x) setPhotoCom(x); }} />
              </label>
              <button className="bouton" type="submit" disabled={!texte.trim() && !photoCom}>{t('Envoyer')}</button>
            </div>
          </form>
        )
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
