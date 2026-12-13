'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import Icone from '@/components/Icones';
import BilletEvenement from '@/components/BilletEvenement';
import { useLangue } from '@/lib/i18n';
import { quand } from '@/lib/outils';
import { telechargerCsv, telechargerIcs } from '@/lib/evenements';

function Detail() {
  const id = useSearchParams().get('id');
  const { t, locale } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [ev, setEv] = useState(undefined);
  const [info, setInfo] = useState({ nb_inscrits: 0, inscrit: false });
  const [gere, setGere] = useState(false);
  const [parts, setParts] = useState(null);
  const [msg, setMsg] = useState('');
  const [occupe, setOccupe] = useState(false);

  const chargerInfo = useCallback(() => {
    if (!id) return;
    supabase.rpc('info_inscription', { p_evenement: id }).then(({ data }) => { if (data && data[0]) setInfo(data[0]); }, () => {});
  }, [id]);

  useEffect(() => {
    if (!supabase || !id) return;
    supabase.from('evenements').select('*, lieux(id, nom, commune, quartier, avenue)').eq('id', id).maybeSingle()
      .then(({ data }) => setEv(data || null), () => setEv(null));
    chargerInfo();
  }, [id, chargerInfo, utilisateur]);

  useEffect(() => {
    if (!supabase || !utilisateur || !ev) { setGere(false); return; }
    supabase.from('roles').select('niveau, lieu_id').eq('utilisateur', utilisateur.id)
      .then(({ data }) => setGere((data || []).some((r) => r.niveau === 'central' || (r.niveau === 'responsable' && r.lieu_id === ev.lieu_id))));
  }, [utilisateur, ev]);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (ev === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!ev) return <div className="conteneur section"><div className="vide">{t('Événement introuvable.')} <Link href="/evenements">{t('Retour aux événements')}</Link></div></div>;

  const lieu = ev.lieux;
  const lieuTexte = ev.adresse || [lieu && lieu.nom, lieu && lieu.avenue, lieu && lieu.commune].filter(Boolean).join(', ');
  const termine = new Date(ev.fin || new Date(new Date(ev.debut).getTime() + 3 * 3600 * 1000)) < new Date();
  const complet = ev.capacite != null && info.nb_inscrits >= ev.capacite;
  const retour = encodeURIComponent(`/evenement?id=${ev.id}`);

  async function inscrire() {
    if (!utilisateur) { window.location.href = `/connexion?retour=${retour}`; return; }
    setOccupe(true); setMsg('');
    const { error } = await supabase.from('inscriptions_evenements').insert({ evenement_id: ev.id, utilisateur: utilisateur.id });
    setOccupe(false);
    if (error) { setMsg(error.message); return; }
    chargerInfo();
  }
  async function desinscrire() {
    setOccupe(true); setMsg('');
    await supabase.from('inscriptions_evenements').delete().eq('evenement_id', ev.id).eq('utilisateur', utilisateur.id);
    setOccupe(false);
    chargerInfo();
  }
  async function partager() {
    const adresse = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: ev.titre, url: adresse }); } catch {} return; }
    try { await navigator.clipboard.writeText(adresse); setMsg(t('Lien copié')); setTimeout(() => setMsg(''), 2000); } catch {}
  }

  async function chargerParticipants() {
    const { data, error } = await supabase.rpc('participants_evenement', { p_evenement: ev.id });
    if (error) { setMsg(error.message); return; }
    setParts(data || []);
  }
  async function basculerPresent(p) {
    await supabase.rpc('marquer_present', { p_evenement: ev.id, p_utilisateur: p.utilisateur, p_present: !p.present });
    setParts((l) => l.map((x) => (x.utilisateur === p.utilisateur ? { ...x, present: !x.present } : x)));
  }
  function exporter() {
    telechargerCsv(`participants-${ev.titre.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 40)}.csv`,
      [['Prénom', 'Nom', 'Inscrit le', 'Présent'], ...parts.map((p) => [p.prenom, p.nom, new Date(p.cree_le).toLocaleString('fr-FR'), p.present ? 'oui' : 'non'])]);
  }

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Link href="/evenements" className="discret">← {t('Événements')}</Link>
      <div>
        {ev.type ? <span className="tag">{t(ev.type)}</span> : null}
        <h1 style={{ fontSize: 26, marginTop: 6 }}>{ev.titre}</h1>
        <p className="discret" style={{ margin: '4px 0 0' }}>{quand(ev.debut, locale)}{ev.fin ? ` → ${new Date(ev.fin).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
        {lieu ? <p style={{ margin: '4px 0 0' }}><Link href={`/lieu?id=${lieu.id}`}><strong>{lieu.nom}</strong></Link>{lieu.commune ? <span className="discret"> · {lieu.commune}</span> : null}</p> : null}
        {ev.adresse ? <p className="discret" style={{ margin: '2px 0 0' }}>{ev.adresse}</p> : null}
      </div>

      {ev.description ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{ev.description}</p> : null}
      {ev.video_url ? <LecteurMedia url={ev.video_url} titre={ev.titre} /> : null}

      {ev.inscription_ouverte ? (
        <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong>{info.nb_inscrits} {info.nb_inscrits > 1 ? t('inscrits') : t('inscrit')}{ev.capacite != null ? ` / ${ev.capacite} ${t('places')}` : ''}</strong>
          {termine ? <span className="discret">{t('Cet événement est terminé.')}</span>
            : info.inscrit ? (
              <><div className="ligne"><span className="tag tag-ok">{t('Vous êtes inscrit(e)')}</span><button type="button" className="bouton secondaire petit" onClick={desinscrire} disabled={occupe}>{t('Me désinscrire')}</button></div><BilletEvenement evenementId={ev.id} /></>
            ) : complet ? <span className="tag tag-attente">{t('Complet')}</span>
              : <button type="button" className="bouton" onClick={inscrire} disabled={occupe}>{t('M’inscrire')}</button>}
          {!info.inscrit && !termine && !complet ? <span className="discret" style={{ fontSize: 13 }}>{t('L’église verra votre nom dans la liste des inscrits.')}</span> : null}
        </section>
      ) : null}

      <div className="ligne">
        <button type="button" className="bouton secondaire petit" onClick={() => telechargerIcs(ev, lieuTexte)}><Icone nom="calendrier" taille={18} /> {t('Ajouter à mon calendrier')}</button>
        <button type="button" className="bouton secondaire petit" onClick={partager}><Icone nom="partage" taille={18} /> {t('Partager')}</button>
        {msg ? <span role="status" className="discret">{msg}</span> : null}
      </div>

      {gere ? (
        <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>Participants</h2>
          <Link className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} href="/billet">Contrôler un billet (QR)</Link>
          {parts === null ? <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={chargerParticipants}>Afficher la liste des inscrits ({info.nb_inscrits})</button> : (
            <>
              <div className="liste">
                {parts.map((p) => (
                  <div key={p.utilisateur} className="element">
                    <span className="element-info"><strong>{[p.prenom, p.nom].filter(Boolean).join(' ') || 'Participant'}</strong><span className="discret">Inscrit le {new Date(p.cree_le).toLocaleDateString('fr-FR')}</span></span>
                    <button type="button" className={`bouton petit ${p.present ? '' : 'secondaire'}`} aria-pressed={p.present} onClick={() => basculerPresent(p)}>{p.present ? 'Présent ✔' : 'Marquer présent'}</button>
                  </div>
                ))}
                {parts.length === 0 ? <p className="discret" style={{ margin: 0 }}>Personne n’est encore inscrit.</p> : null}
              </div>
              {parts.length ? <button type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={exporter}>Exporter la liste (Excel)</button> : null}
            </>
          )}
        </section>
      ) : null}
      {!charge ? null : null}
    </div>
  );
}

export default function PageEvenement() {
  return <Suspense fallback={<div className="conteneur section discret">…</div>}><Detail /></Suspense>;
}
