'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { NonConfigure } from '@/components/Elements';
import LecteurMedia from '@/components/LecteurMedia';
import { useLangue } from '@/lib/i18n';
import { useUtilisateur } from '@/lib/auth';

const TRANCHES = { enfants: 'Enfants (6–11 ans)', ados: 'Ados (12–17 ans)', jeunes: 'Jeunes (18–30 ans)' };
const TYPES = { meditation: 'Méditation', enseignement: 'Enseignement', chant: 'Chant', histoire: 'Histoire biblique', activite: 'Activité', video: 'Vidéo' };
const cadre = { border: '1px solid var(--trait)', borderRadius: 18, padding: 12, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 8 };

export default function Jeunesse() {
  const { t, locale } = useLangue();
  const { utilisateur } = useUtilisateur();
  const [tranche, setTranche] = useState('ados');
  const [onglet, setOnglet] = useState('contenus');
  const [contenus, setContenus] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [evts, setEvts] = useState([]);
  const [info, setInfo] = useState('');
  // quiz
  const [i, setI] = useState(0);
  const [choix, setChoix] = useState(null);
  const [score, setScore] = useState(0);
  const [fini, setFini] = useState(false);

  useEffect(() => { try { const v = window.localStorage.getItem('mychurch-tranche'); if (v && TRANCHES[v]) setTranche(v); } catch {} }, []);
  function choisir(k) { setTranche(k); setI(0); setChoix(null); setScore(0); setFini(false); try { window.localStorage.setItem('mychurch-tranche', k); } catch {} }

  useEffect(() => {
    if (!supabase) return;
    setContenus(null); setQuiz(null);
    supabase.from('contenus_jeunesse').select('*').eq('tranche', tranche).eq('publie', true).order('cree_le', { ascending: false }).then(({ data }) => setContenus(data || []));
    supabase.from('quiz_jeunesse').select('*').eq('tranche', tranche).then(({ data }) => setQuiz((data || []).sort(() => Math.random() - 0.5)));
  }, [tranche]);
  useEffect(() => {
    if (!supabase || onglet !== 'evenements') return;
    supabase.from('evenements').select('id, titre, debut, lieux(nom)').eq('type', 'Jeunesse').gte('debut', new Date().toISOString()).order('debut').limit(20).then(({ data }) => setEvts(data || []));
  }, [onglet]);

  async function signaler(c) {
    if (!utilisateur) { setInfo(t('Connectez-vous pour signaler un contenu.')); return; }
    const { error } = await supabase.from('jeunesse_signalements').insert({ contenu: c.id, utilisateur: utilisateur.id });
    setInfo(error ? error.message : t('Merci, le contenu sera revu.'));
  }
  const q = useMemo(() => (quiz && quiz[i]) || null, [quiz, i]);
  function repondre(k) { if (choix !== null) return; setChoix(k); if (k === q.bonne) setScore((s) => s + 1); }
  function suite() { if (i + 1 >= quiz.length) setFini(true); else { setI(i + 1); setChoix(null); } }
  function recommencer() { setQuiz([...quiz].sort(() => Math.random() - 0.5)); setI(0); setChoix(null); setScore(0); setFini(false); }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t('Jeunesse et enfants')}</h1>
      <div className="encadre">{t('Espace sans messages ni photos : les contenus sont choisis par MYCHURCH Kongo. Si quelque chose te met mal à l’aise, parle-en à un adulte de confiance (parent, responsable de ton église). Les enfants sont invités à utiliser MYCHURCH Kongo avec un adulte.')}</div>
      <div className="puces" role="group" aria-label={t('Tranche d’âge')}>
        {Object.entries(TRANCHES).map(([k, l]) => <button key={k} type="button" className="puce" aria-pressed={tranche === k} onClick={() => choisir(k)}>{t(l)}</button>)}
      </div>
      <div className="puces" role="group">
        {[['contenus', 'Contenus'], ['quiz', 'Quiz biblique'], ['evenements', 'Événements jeunesse']].map(([k, l]) => <button key={k} type="button" className="puce" aria-pressed={onglet === k} onClick={() => setOnglet(k)}>{t(l)}</button>)}
      </div>
      {info ? <p className="discret" role="status" style={{ margin: 0 }}>{info}</p> : null}

      {onglet === 'contenus' ? (
        contenus === null ? <p className="discret">{t('Chargement…')}</p> : contenus.length === 0 ? <div className="vide">{t('Rien pour le moment.')}</div> : contenus.map((c) => (
          <article key={c.id} style={cadre}>
            <span className="discret">{t(TYPES[c.type])}</span>
            <strong>{c.titre}</strong>
            {c.texte ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.texte}</p> : null}
            {c.url ? <LecteurMedia url={c.url} titre={c.titre} /> : null}
            <button type="button" className="discret" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' }} onClick={() => signaler(c)}>{t('Signaler ce contenu')}</button>
          </article>
        ))
      ) : onglet === 'quiz' ? (
        quiz === null ? <p className="discret">{t('Chargement…')}</p> : quiz.length === 0 ? <div className="vide">{t('Pas encore de quiz pour cette tranche d’âge.')}</div> : fini ? (
          <div style={cadre}>
            <strong>{t('Bravo !')} {score} / {quiz.length}</strong>
            <button type="button" className="bouton" onClick={recommencer}>{t('Rejouer')}</button>
          </div>
        ) : q ? (
          <div style={cadre}>
            <span className="discret">{t('Question')} {i + 1} / {quiz.length}</span>
            <strong>{q.question}</strong>
            {q.options.map((o, k) => (
              <button key={k} type="button" className={`bouton ${choix !== null && k === q.bonne ? '' : 'secondaire'}`} aria-pressed={choix === k} onClick={() => repondre(k)} style={{ textAlign: 'left' }}>
                {o}{choix !== null && k === q.bonne ? ' ✓' : choix === k ? ' ✗' : ''}
              </button>
            ))}
            {choix !== null ? <>
              {q.explication ? <p className="discret" style={{ margin: 0 }}>{q.explication}</p> : null}
              <button type="button" className="bouton" onClick={suite}>{i + 1 >= quiz.length ? t('Voir mon score') : t('Question suivante')}</button>
            </> : null}
          </div>
        ) : null
      ) : (
        evts.length === 0 ? <div className="vide">{t('Aucun événement jeunesse à venir.')}</div> : evts.map((e) => (
          <Link key={e.id} href={`/evenement?id=${e.id}`} style={{ ...cadre, textDecoration: 'none', color: 'inherit' }}>
            <strong>{e.titre}</strong>
            <span className="discret">{e.lieux?.nom} · {new Date(e.debut).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </Link>
        ))
      )}
      <p className="discret" style={{ margin: 0 }}><Link href="/bible">{t('Lire la Bible')}</Link> · <Link href="/priere">{t('Prière')}</Link> · <Link href="/musique">{t('Musique gospel')}</Link></p>
    </div>
  );
}
