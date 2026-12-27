'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { Avatar } from '@/components/Publication';
import StatsMedia from '@/components/StatsMedia';
import DonsProprietaire from '@/components/DonsProprietaire';
import { useLangue } from '@/lib/i18n';
import { ilYa } from '@/lib/social';

const ROLES = {
  redacteur: ['Rédacteur', 'Publie et modifie les contenus, albums, émissions et directs.'],
  moderateur: ['Modérateur', 'Répond aux messages et aux avis, retire les commentaires.'],
  analyste: ['Analyste', 'Consulte les statistiques de la page.'],
};

function Fil({ conv, nomMedia, onLu }) {
  const { t, langue } = useLangue();
  const [msgs, setMsgs] = useState(null);
  const [texte, setTexte] = useState('');
  const [info, setInfo] = useState('');
  const charger = useCallback(async () => {
    const { data } = await supabase.rpc('messages_conversation_media', { p_conv: conv.id });
    setMsgs(data || []);
    if (onLu) onLu();
  }, [conv.id, onLu]);
  useEffect(() => { charger().catch(() => setMsgs([])); }, [charger]);
  async function repondre(e) {
    e.preventDefault(); setInfo('');
    if (!texte.trim()) return;
    const r = await supabase.rpc('repondre_conversation_media', { p_conv: conv.id, p_texte: texte });
    if (r.error) return setInfo(t('Envoi impossible.'));
    setTexte(''); charger();
  }
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'grid', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
        {msgs === null ? <span className="discret">{t('Chargement…')}</span> : msgs.map((x) => (
          <div key={x.id} style={{ justifySelf: x.de_equipe ? 'end' : 'start', maxWidth: '85%', background: x.de_equipe ? '#1877F2' : 'var(--trait, #e5e7eb)', color: x.de_equipe ? '#fff' : 'inherit', borderRadius: 14, padding: '8px 12px', whiteSpace: 'pre-wrap' }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>{x.de_equipe ? `${nomMedia} · ${x.nom}` : x.nom}</div>
            {x.texte}
            <div style={{ fontSize: 11, opacity: 0.7 }}>{ilYa(x.cree_le, langue)}</div>
          </div>
        ))}
      </div>
      <form className="ligne" style={{ gap: 8 }} onSubmit={repondre}>
        <input value={texte} maxLength={2000} placeholder={t('Répondre au nom du média…')} aria-label={t('Répondre au nom du média…')} onChange={(e) => setTexte(e.target.value)} style={{ flex: 1 }} />
        <button type="submit" className="bouton petit">{t('Envoyer')}</button>
      </form>
      {info ? <span role="status" className="discret">{info}</span> : null}
    </div>
  );
}

function Page() {
  const id = useSearchParams().get('id');
  const { t } = useLangue();
  const { utilisateur, charge } = useUtilisateur();
  const [media, setMedia] = useState(undefined);
  const [role, setRole] = useState(null);
  const [convs, setConvs] = useState([]);
  const [ouverte, setOuverte] = useState(null);
  const [equipe, setEquipe] = useState([]);
  const [q, setQ] = useState('');
  const [trouves, setTrouves] = useState([]);
  const [roleNouveau, setRoleNouveau] = useState('moderateur');
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const [m, r] = await Promise.all([supabase.from('organes_media').select('id, nom').eq('id', id).maybeSingle(), supabase.rpc('role_media', { p_media: id })]);
    setMedia(m.data || null); setRole(r.data || null);
    if (r.data === 'proprietaire' || r.data === 'moderateur') {
      const c = await supabase.rpc('conversations_media', { p_media: id }); setConvs(c.data || []);
    }
    if (r.data === 'proprietaire') {
      const e = await supabase.rpc('equipe_media', { p_media: id }); setEquipe(e.data || []);
    }
  }, [id]);
  useEffect(() => { if (supabase && id && utilisateur) charger().catch(() => setMedia(null)); }, [id, utilisateur, charger]);

  async function chercher(e) {
    e.preventDefault(); setMsg('');
    const r = await supabase.rpc('rechercher_personnes', { p_texte: q, p_limite: 10 });
    setTrouves(r.data || []);
    if (!(r.data || []).length) setMsg(t('Aucune personne trouvée (profil public, 18 ans et plus).'));
  }
  async function ajouter(p) {
    setMsg('');
    const r = await supabase.rpc('ajouter_equipe_media', { p_media: id, p_utilisateur: p.id, p_role: roleNouveau });
    if (r.error) return setMsg(t('Ajout impossible. Le SQL 088 est-il lancé ?'));
    setTrouves([]); setQ(''); setMsg(t('Membre ajouté.')); charger();
  }
  async function retirer(u) {
    if (!window.confirm(t('Retirer cette personne de l’équipe ?'))) return;
    await supabase.rpc('retirer_equipe_media', { p_media: id, p_utilisateur: u });
    charger();
  }
  const surLu = useRef(null);
  surLu.current = () => setConvs((l) => l.map((c) => (ouverte && c.id === ouverte ? { ...c, non_lu: false } : c)));
  const onLu = useCallback(() => { if (surLu.current) surLu.current(); }, []);

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!charge || media === undefined) return <div className="conteneur section discret">{t('Chargement…')}</div>;
  if (!utilisateur) return <div className="conteneur section"><Link href={`/connexion?retour=/equipe-media?id=${id}`}>{t('Connectez-vous')}</Link></div>;
  if (!media || !role) return <div className="conteneur section"><div className="vide">{t('Accès réservé à l’équipe de cette page.')}</div></div>;

  const proprio = role === 'proprietaire';
  const modere = proprio || role === 'moderateur';
  const roleInfo = ROLES[role];

  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'grid', gap: 16 }}>
      <Link href={`/media?id=${media.id}`} className="discret">← {media.nom}</Link>
      <h1 style={{ fontSize: 24 }}>{t('Équipe et messages')}</h1>
      <div className="panneau"><strong>{t('Votre rôle')} : {proprio ? t('Propriétaire') : t(roleInfo[0])}</strong>{roleInfo ? <div className="discret">{t(roleInfo[1])}</div> : null}</div>
      {msg ? <span role="status" className="discret">{msg}</span> : null}

      {proprio || role === 'analyste' ? (
        <section style={{ display: 'grid', gap: 8 }}>
          <h2 style={{ fontSize: 18 }}>{t('Statistiques')}</h2>
          <StatsMedia mediaId={media.id} />
        </section>
      ) : null}

      {proprio ? (
        <section style={{ display: 'grid', gap: 8 }}>
          <h2 style={{ fontSize: 18 }}>💛 {t('Dons')}</h2>
          <DonsProprietaire mediaId={media.id} />
        </section>
      ) : null}

      {modere ? (
        <section style={{ display: 'grid', gap: 8 }}>
          <h2 style={{ fontSize: 18 }}>{t('Boîte de réception')}</h2>
          {convs.length ? convs.map((c) => (
            <div key={c.id} className="panneau" style={{ display: 'grid', gap: 8 }}>
              <button type="button" onClick={() => setOuverte(ouverte === c.id ? null : c.id)} style={{ background: 'none', border: 0, padding: 0, display: 'flex', gap: 10, alignItems: 'center', textAlign: 'left', cursor: 'pointer', color: 'inherit' }}>
                <Avatar nom={c.nom} photo={c.photo_url} taille={40} />
                <span style={{ flex: 1, minWidth: 0 }}><strong>{c.nom}</strong>{c.non_lu ? <span style={{ color: '#DC2626' }}> ●</span> : null}<br /><span className="discret" style={{ fontSize: 13 }}>{c.apercu}</span></span>
              </button>
              {ouverte === c.id ? <Fil conv={c} nomMedia={media.nom} onLu={onLu} /> : null}
            </div>
          )) : <div className="vide">{t('Aucun message pour le moment.')}</div>}
        </section>
      ) : null}

      {proprio ? (
        <section className="panneau" style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>{t('Équipe de la page')}</h2>
          {equipe.length ? equipe.map((e) => (
            <div key={e.utilisateur} className="ligne entre" style={{ gap: 8 }}>
              <span className="ligne" style={{ gap: 8 }}><Avatar nom={e.nom} photo={e.photo_url} taille={36} /><span><strong>{e.nom}</strong><br /><span className="discret" style={{ fontSize: 13 }}>{t(ROLES[e.role][0])}</span></span></span>
              <button type="button" className="bouton secondaire petit" onClick={() => retirer(e.utilisateur)}>{t('Retirer')}</button>
            </div>
          )) : <span className="discret">{t('Vous êtes seul(e) pour le moment.')}</span>}
          <strong style={{ fontSize: 15 }}>{t('Ajouter quelqu’un')}</strong>
          <div className="champ"><label htmlFor="eq-r">{t('Rôle')}</label>
            <select id="eq-r" value={roleNouveau} onChange={(e) => setRoleNouveau(e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{t(v[0])} — {t(v[1])}</option>)}</select></div>
          <form className="ligne" style={{ gap: 8 }} onSubmit={chercher}>
            <input value={q} placeholder={t('Nom de la personne')} aria-label={t('Nom de la personne')} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
            <button type="submit" className="bouton secondaire petit">{t('Chercher')}</button>
          </form>
          {trouves.map((p) => (
            <div key={p.id} className="ligne entre" style={{ gap: 8 }}>
              <span className="ligne" style={{ gap: 8 }}><Avatar nom={p.nom} photo={p.photo_url} taille={36} /><strong>{p.nom}</strong></span>
              <button type="button" className="bouton petit" onClick={() => ajouter(p)}>{t('Ajouter')}</button>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

export default function EquipeMedia() { return <Suspense fallback={null}><Page /></Suspense>; }
