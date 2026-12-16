'use client';

import { useState } from 'react';
import Link from 'next/link';
import Icone from '@/components/Icones';
import { useLangue } from '@/lib/i18n';
import { ouvrirConversation } from '@/lib/messagerie';
import { basculerJaime, bloquer, masquer, partagerPublication, signaler, supprimerPublication, ilYa } from '@/lib/social';

const TYPES = { publication: null, temoignage: 'Témoignage', annonce: 'Annonce' };

export function Avatar({ nom, photo, taille = 42 }) {
  return (
    <span className="avatar" style={{ width: taille, height: taille, fontSize: taille * 0.36, overflow: 'hidden', flex: 'none' }}>
      {photo ? <img loading="lazy" decoding="async" src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (nom || '?').slice(0, 2).toUpperCase()}
    </span>
  );
}

// Carte d'une publication. `onChange(pub)` met à jour la ligne, `onRetire(id)` la retire de la liste.
export default function Publication({ pub, utilisateur, onChange, onRetire, detail = false }) {
  const { t, langue } = useLangue();
  const [menu, setMenu] = useState(false);
  const [info, setInfo] = useState('');
  const connecte = !!utilisateur;
  const retour = encodeURIComponent(`/publication?id=${pub.id}`);

  async function aimer() {
    if (!connecte) { window.location.href = `/connexion?retour=${retour}`; return; }
    const actuel = pub.jaime;
    onChange({ ...pub, jaime: !actuel, nb_jaimes: pub.nb_jaimes + (actuel ? -1 : 1) });
    await basculerJaime(pub.id, utilisateur.id, actuel);
  }
  async function partager() {
    const r = await partagerPublication(pub.id, pub.texte);
    if (r === 'copie') { setInfo(t('Lien copié')); setTimeout(() => setInfo(''), 2000); }
  }
  async function actionSignaler() {
    setMenu(false);
    if (!connecte) { window.location.href = `/connexion?retour=${retour}`; return; }
    const motif = window.prompt(t('Pourquoi signalez-vous cette publication ? (facultatif)'));
    if (motif === null) return;
    try { await signaler('publication', pub.id, utilisateur.id, motif.trim()); setInfo(t('Merci, signalement envoyé.')); } catch (e) { setInfo(e.message); }
  }
  async function actionEcrire() {
    setMenu(false);
    try { window.location.href = `/conversation?id=${await ouvrirConversation(pub.auteur)}`; } catch (e) { setInfo(e.message); }
  }
  async function actionMasquer() { setMenu(false); await masquer(pub.id, utilisateur.id); onRetire(pub.id); }
  async function actionBloquer() {
    setMenu(false);
    if (!window.confirm(t('Bloquer cette personne ? Vous ne verrez plus ses publications ni ses commentaires.'))) return;
    await bloquer(pub.auteur, utilisateur.id);
    onRetire(pub.id);
  }
  async function actionSupprimer() {
    setMenu(false);
    if (!window.confirm(t('Supprimer cette publication ?'))) return;
    try { await supprimerPublication(pub); onRetire(pub.id); } catch (e) { window.alert(e.message); }
  }

  const etiquette = TYPES[pub.type];
  const nom = pub.lieu_id
    ? <Link href={`/lieu?id=${pub.lieu_id}`}><strong>{pub.auteur_nom}</strong></Link>
    : pub.auteur && pub.auteur_nom !== 'Un fidèle'
      ? <Link href={`/personne?id=${pub.auteur}`} style={{ color: 'inherit', textDecoration: 'none' }}><strong>{pub.auteur_nom}</strong></Link>
      : <strong>{pub.auteur_nom === 'Un fidèle' ? t('Un fidèle') : pub.auteur_nom}</strong>;

  return (
    <article className="publication">
      <header className="ligne" style={{ gap: 10, flexWrap: 'nowrap', alignItems: 'center' }}>
        <Avatar nom={pub.auteur_nom} photo={pub.auteur_photo} />
        <span className="element-info" style={{ flex: 1, minWidth: 0 }}>
          <span>{nom}{pub.lieu_id && pub.lieu_verifie ? <span className="verifie-icone" title={t('Profil vérifié')} style={{ marginLeft: 4 }}><Icone nom="verifie" taille={16} /></span> : null}</span>
          <span className="discret" style={{ fontSize: 13 }}>{ilYa(pub.cree_le, langue)}{etiquette ? ` · ${t(etiquette)}` : ''}</span>
        </span>
        <span style={{ position: 'relative' }}>
          <button type="button" className="rond" aria-label={t('Plus d’options')} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>
          {menu ? (
            <ul className="langue-liste" style={{ minWidth: 200 }}>
              {pub.a_moi ? <li><button type="button" onClick={actionSupprimer}>{t('Supprimer')}</button></li> : (
                <>
                  <li><button type="button" onClick={actionSignaler}>{t('Signaler')}</button></li>
                  {connecte && !pub.lieu_id ? <li><button type="button" onClick={actionEcrire}>{t('Écrire un message')}</button></li> : null}
                  {connecte ? <li><button type="button" onClick={actionMasquer}>{t('Masquer cette publication')}</button></li> : null}
                  {connecte ? <li><button type="button" onClick={actionBloquer}>{t('Bloquer cette personne')}</button></li> : null}
                </>
              )}
            </ul>
          ) : null}
        </span>
      </header>

      <p className="publication-texte">{pub.texte}</p>
      {pub.photo_url ? <img className="publication-photo" src={pub.photo_url} alt="" loading="lazy" /> : null}
      {pub.video_url ? <video src={pub.video_url} poster={pub.video_poster || undefined} controls playsInline preload="none" style={{ width: '100%', maxHeight: '70vh', borderRadius: 14, background: '#000' }} /> : null}

      <footer className="ligne" style={{ gap: 6, marginTop: 4 }}>
        <button type="button" className="bouton secondaire petit" aria-pressed={pub.jaime} onClick={aimer} style={pub.jaime ? { color: '#c0392b' } : undefined}>
          <Icone nom="coeur" rempli={pub.jaime} taille={18} /> {pub.nb_jaimes > 0 ? pub.nb_jaimes : ''} <span>{t('J’aime')}</span>
        </button>
        {detail ? (
          <span className="discret">{pub.nb_commentaires} {t('commentaires')}</span>
        ) : (
          <Link className="bouton secondaire petit" href={`/publication?id=${pub.id}`}>{pub.nb_commentaires > 0 ? pub.nb_commentaires : ''} {t('Commenter')}</Link>
        )}
        <button type="button" className="bouton secondaire petit" onClick={partager}><Icone nom="partage" taille={18} /> {t('Partager')}</button>
        {info ? <span role="status" className="discret">{info}</span> : null}
      </footer>
    </article>
  );
}
