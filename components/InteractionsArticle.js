'use client';

import { useEffect, useState } from 'react';
import Icone from '@/components/Icones';
import { Avatar } from '@/components/Publication';
import { useLangue } from '@/lib/i18n';
import { REACTIONS, ilYa } from '@/lib/social';
import { reagirArticle, basculerEnregistrementArticle, commentairesArticle, commenterArticle, retirerCommentaireArticle } from '@/lib/mediaSocial';

const VIDE = { reactions: {}, nb_reactions: 0, nb_commentaires: 0, ma_reaction: null, enregistre: false };

// Barre d'interactions d'un contenu de média : réactions, commentaires, partage, enregistrement
export default function InteractionsArticle({ article, stats, utilisateur, ouvert = false, onStats }) {
  const { t, langue } = useLangue();
  const [s, setS] = useState({ ...VIDE, ...(stats || {}) });
  const [choix, setChoix] = useState(false);
  const [coms, setComs] = useState(null);
  const [voirComs, setVoirComs] = useState(ouvert);
  const [texte, setTexte] = useState('');
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);

  useEffect(() => { if (stats) setS({ ...VIDE, ...stats }); }, [stats]);
  useEffect(() => {
    if (!voirComs) return;
    commentairesArticle(article.id).then(setComs, () => setComs([]));
  }, [voirComs, article.id]);

  const retourConnexion = () => { window.location.href = `/connexion?retour=${encodeURIComponent(`/article?id=${article.id}`)}`; };
  const maj = (n) => { setS(n); if (onStats) onStats(article.id, n); };

  async function reagir(type) {
    if (!utilisateur) { retourConnexion(); return; }
    setChoix(false); setInfo('');
    const avant = s;
    const reactions = { ...s.reactions };
    if (s.ma_reaction) { reactions[s.ma_reaction] = Math.max(0, (reactions[s.ma_reaction] || 1) - 1); if (!reactions[s.ma_reaction]) delete reactions[s.ma_reaction]; }
    const meme = s.ma_reaction === type;
    if (!meme) reactions[type] = (reactions[type] || 0) + 1;
    maj({ ...s, reactions, ma_reaction: meme ? null : type, nb_reactions: Object.values(reactions).reduce((x, y) => x + y, 0) });
    try { await reagirArticle(article.id, type); } catch (e) { maj(avant); setInfo(e.message); }
  }
  async function enregistrer() {
    if (!utilisateur) { retourConnexion(); return; }
    setInfo('');
    try { const ok = await basculerEnregistrementArticle(article.id); maj({ ...s, enregistre: !!ok }); setInfo(ok ? t('Enregistré') : t('Retiré des enregistrés')); } catch (e) { setInfo(e.message); }
  }
  async function partager() {
    const url = `${window.location.origin}/article?id=${article.id}`;
    if (navigator.share) { try { await navigator.share({ title: article.titre, url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(url); setInfo(t('Lien copié')); } catch { setInfo(url); }
  }
  async function envoyer(e) {
    e.preventDefault();
    if (!utilisateur) { retourConnexion(); return; }
    if (!texte.trim() || occupe) return;
    setOccupe(true); setInfo('');
    try {
      await commenterArticle(article.id, texte);
      setTexte('');
      setComs(await commentairesArticle(article.id));
      maj({ ...s, nb_commentaires: s.nb_commentaires + 1 });
    } catch (err) { setInfo(err.message); }
    setOccupe(false);
  }
  async function retirer(c) {
    if (!window.confirm(t('Supprimer ce commentaire ?'))) return;
    try { await retirerCommentaireArticle(c.id); setComs((l) => l.filter((x) => x.id !== c.id)); maj({ ...s, nb_commentaires: Math.max(0, s.nb_commentaires - 1) }); } catch (err) { setInfo(err.message); }
  }

  const top = Object.entries(s.reactions || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const mienne = s.ma_reaction ? REACTIONS[s.ma_reaction] : null;
  const bouton = { background: 'none', border: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 6px', fontWeight: 700, fontSize: 14, color: 'var(--discret, #6b7280)', flex: 1, justifyContent: 'center' };
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {s.nb_reactions || s.nb_commentaires ? (
        <div className="ligne entre discret" style={{ fontSize: 13 }}>
          <span>{top.length ? <><span aria-hidden="true">{top.map(([k]) => REACTIONS[k] && REACTIONS[k].e).join('')}</span> {s.nb_reactions}</> : null}</span>
          {s.nb_commentaires ? <button type="button" style={{ background: 'none', border: 0, cursor: 'pointer', color: 'inherit', fontSize: 13 }} onClick={() => setVoirComs(!voirComs)}>{s.nb_commentaires} {s.nb_commentaires > 1 ? t('commentaires') : t('commentaire')}</button> : null}
        </div>
      ) : null}
      <div style={{ display: 'flex', borderTop: '1px solid var(--trait, #ddd)', borderBottom: choix ? 0 : '1px solid var(--trait, #ddd)', position: 'relative' }}>
        <button type="button" style={{ ...bouton, color: mienne ? mienne.c : bouton.color }} aria-pressed={!!mienne} onClick={() => reagir(s.ma_reaction || 'jaime')} onContextMenu={(e) => { e.preventDefault(); setChoix(true); }}>
          {mienne ? <span aria-hidden="true">{mienne.e}</span> : <Icone nom="coeur" taille={20} contour />} {mienne ? t(mienne.l) : t('J’aime')}
        </button>
        <button type="button" aria-label={t('Choisir une réaction')} aria-expanded={choix} style={{ ...bouton, flex: '0 0 34px', padding: '8px 0' }} onClick={() => setChoix(!choix)}>▾</button>
        <button type="button" style={bouton} onClick={() => setVoirComs(!voirComs)}><Icone nom="message" taille={20} /> {t('Commenter')}</button>
        <button type="button" style={bouton} onClick={partager}><Icone nom="partage" taille={20} /> {t('Partager')}</button>
        <button type="button" style={{ ...bouton, flex: '0 0 44px', color: s.enregistre ? '#7C3AED' : bouton.color }} aria-pressed={s.enregistre} aria-label={s.enregistre ? t('Retirer des enregistrés') : t('Enregistrer')} onClick={enregistrer}><Icone nom="enregistre" taille={20} /></button>
      </div>
      {choix ? (
        <div role="menu" style={{ display: 'flex', gap: 4, justifyContent: 'space-around', padding: 6, borderRadius: 999, background: 'var(--surface, #fff)', border: '1px solid var(--trait, #ddd)', boxShadow: '0 4px 14px rgba(0,0,0,.18)' }}>
          {Object.entries(REACTIONS).map(([k, r]) => (
            <button key={k} type="button" role="menuitem" aria-label={t(r.l)} onClick={() => reagir(k)} style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 28, lineHeight: 1, padding: 4 }}>{r.e}</button>
          ))}
        </div>
      ) : null}
      {voirComs ? (
        <div style={{ display: 'grid', gap: 10, paddingTop: 4 }}>
          {coms === null ? <span className="discret">{t('Chargement…')}</span> : null}
          {(coms || []).map((c) => (
            <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <Avatar nom={c.nom} photo={c.photo_url} taille={32} />
              <div style={{ background: 'var(--fond-doux, rgba(127,127,127,.12))', borderRadius: 14, padding: '6px 12px', minWidth: 0, flex: 1 }}>
                <strong style={{ fontSize: 13 }}>{c.nom}</strong>
                <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.texte}</div>
                <span className="discret" style={{ fontSize: 12 }}>{ilYa(c.cree_le, langue)}{c.peut_retirer ? <> · <button type="button" onClick={() => retirer(c)} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'inherit', fontSize: 12, textDecoration: 'underline' }}>{t('Supprimer')}</button></> : null}</span>
              </div>
            </div>
          ))}
          {coms && !coms.length ? <span className="discret">{t('Aucun commentaire pour le moment.')}</span> : null}
          <form onSubmit={envoyer} className="ligne" style={{ gap: 8 }}>
            <input value={texte} maxLength={1000} onChange={(e) => setTexte(e.target.value)} placeholder={utilisateur ? t('Écrire un commentaire…') : t('Connectez-vous pour commenter')} aria-label={t('Commentaire')} style={{ flex: 1, borderRadius: 999, padding: '10px 14px', border: '1px solid var(--trait, #ddd)', background: 'transparent', color: 'inherit', fontSize: 16 }} />
            <button type="submit" className="bouton petit" disabled={occupe || !texte.trim()}>{t('Envoyer')}</button>
          </form>
        </div>
      ) : null}
      {info ? <span role="status" className="discret" style={{ fontSize: 13 }}>{info}</span> : null}
    </div>
  );
}
