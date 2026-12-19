'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';
import { lienSur } from '@/lib/securite';

// Équipe, départements, documents et nombre de membres d'une église (affiché sur sa fiche)
export default function ProfilEglise({ lieuId }) {
  const { t } = useLangue();
  const [equipe, setEquipe] = useState([]);
  const [deps, setDeps] = useState([]);
  const [docs, setDocs] = useState([]);
  const [membres, setMembres] = useState(0);

  useEffect(() => {
    if (!supabase || !lieuId) return;
    supabase.from('responsables_eglise').select('id, nom, titre, bio').eq('lieu_id', lieuId).order('ordre').order('cree_le').then(({ data }) => setEquipe(data || []), () => {});
    supabase.from('departements').select('id, nom, description, responsable').eq('lieu_id', lieuId).order('ordre').order('cree_le').then(({ data }) => setDeps(data || []), () => {});
    supabase.from('documents_lieux').select('id, titre, url').eq('lieu_id', lieuId).order('cree_le', { ascending: false }).then(({ data }) => setDocs(data || []), () => {});
    supabase.rpc('nb_membres', { p_lieu: lieuId }).then(({ data }) => setMembres(data || 0), () => {});
  }, [lieuId]);

  return (
    <>
      {membres > 0 ? <p className="discret" style={{ margin: 0 }}>{membres} {membres > 1 ? t('membres sur MYCHURCH Kongo') : t('membre sur MYCHURCH Kongo')}</p> : null}

      {equipe.length ? (
        <section>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t('Équipe dirigeante')}</h2>
          <div className="liste">
            {equipe.map((r) => (
              <div key={r.id} className="element" style={{ alignItems: 'flex-start' }}>
                <span className="element-info"><strong>{r.nom}</strong>{r.titre ? <span className="discret">{r.titre}</span> : null}{r.bio ? <span style={{ marginTop: 4 }}>{r.bio}</span> : null}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {deps.length ? (
        <section>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t('Départements et activités')}</h2>
          <div className="liste">
            {deps.map((d) => (
              <div key={d.id} className="element" style={{ alignItems: 'flex-start' }}>
                <span className="element-info"><strong>{d.nom}</strong>{d.responsable ? <span className="discret">{t('Responsable')} : {d.responsable}</span> : null}{d.description ? <span style={{ marginTop: 4 }}>{d.description}</span> : null}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {docs.length ? (
        <section>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t('Documents')}</h2>
          <div className="liste">
            {docs.map((d) => (
              <a key={d.id} className="element" href={lienSur(d.url)} target="_blank" rel="noopener noreferrer"><span className="element-info"><strong>{d.titre}</strong><span className="discret">{t('Ouvrir le document')}</span></span></a>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
