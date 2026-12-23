'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useUtilisateur } from '@/lib/auth';
import { NonConfigure } from '@/components/Elements';
import { ouvrirConversation } from '@/lib/messagerie';
import { TYPES_OPP, AVERTISSEMENT } from '@/lib/opportunites';
import ReglesPublication from '@/components/ReglesPublication';

const ETAT = { en_attente: 'en vérification', publiee: 'publiée', refusee: 'refusée', fermee: 'clôturée' };
const VIDE = { organisation: '', type: 'emploi', titre: '', description: '', endroit: '', remuneration: '', lien_externe: '', date_limite: '' };

export default function MesAnnonces() {
  const [regles, setRegles] = useState(false);
  const router = useRouter();
  const { utilisateur, charge } = useUtilisateur();
  const [liste, setListe] = useState(null);
  const [f, setF] = useState(VIDE);
  const [msg, setMsg] = useState('');
  const [ouverte, setOuverte] = useState(null);
  const [candidats, setCandidats] = useState([]);

  useEffect(() => { if (charge && !utilisateur) router.replace('/connexion?retour=/mes-annonces'); }, [charge, utilisateur, router]);
  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('opportunites').select('*').eq('auteur', utilisateur.id).order('cree_le', { ascending: false });
    if (error) { setMsg('Exécutez d’abord le fichier SQL 024 dans Supabase.'); setListe([]); return; }
    setListe(data || []);
  }, [utilisateur]);
  useEffect(() => { if (supabase && utilisateur) charger(); }, [utilisateur, charger]);

  async function publier(e) {
    e.preventDefault(); setMsg('');
    if (!regles) { setMsg('Cochez d’abord l’acceptation des règles de publication.'); return; }
    if (f.lien_externe && !/^https?:\/\//i.test(f.lien_externe)) { setMsg('Le lien doit commencer par http ou https.'); return; }
    const { error } = await supabase.from('opportunites').insert({
      auteur: utilisateur.id, organisation: f.organisation.trim(), type: f.type, titre: f.titre.trim(), description: f.description.trim(),
      endroit: f.endroit.trim() || null, remuneration: f.remuneration.trim() || null, lien_externe: f.lien_externe.trim() || null, date_limite: f.date_limite || null,
    });
    if (error) { setMsg(error.message); return; }
    setF(VIDE); setMsg('Annonce publiée : elle est visible immédiatement.'); charger();
  }
  async function cloturer(o) { await supabase.from('opportunites').update({ statut: 'fermee' }).eq('id', o.id); charger(); }
  async function supprimer(o) { if (window.confirm('Supprimer cette annonce et ses candidatures ?')) { await supabase.from('opportunites').delete().eq('id', o.id); charger(); } }
  async function voir(o) {
    if (ouverte === o.id) { setOuverte(null); return; }
    const { data } = await supabase.rpc('candidats_opportunite', { p_opp: o.id });
    setCandidats(data || []); setOuverte(o.id);
  }
  async function statut(o, c, s) {
    await supabase.from('candidatures_opportunites').update({ statut: s }).eq('opportunite_id', o.id).eq('utilisateur', c.utilisateur);
    const { data } = await supabase.rpc('candidats_opportunite', { p_opp: o.id }); setCandidats(data || []);
  }
  async function ecrire(c) { try { window.location.href = `/conversation?id=${await ouvrirConversation(c.utilisateur)}`; } catch (e) { setMsg(e.message); } }

  if (!supabase) return <div className="conteneur section"><NonConfigure /></div>;
  if (!utilisateur) return <div className="conteneur section discret">Chargement…</div>;
  return (
    <div className="conteneur section" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Link href="/opportunites" className="discret">← Annonces</Link>
      <h1 style={{ fontSize: 26 }}>Mes annonces</h1>
      <div className="encadre">⚠️ Chaque annonce est vérifiée par l’administration avant publication. Il est interdit de demander de l’argent aux candidats. Les contacts passent par la messagerie MYCHURCH Kongo : ne publiez pas de numéro ni d’adresse e-mail dans le texte.</div>
      {msg ? <div className="encadre" role="status">{msg}</div> : null}
      <div className="liste">
        {(liste || []).map((o) => (
          <div key={o.id} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <span className="element-info"><strong>{o.titre}</strong><span className="discret">{TYPES_OPP[o.type]} · {ETAT[o.statut]}{o.verifiee ? ' · vérifiée ✓' : ''}</span>{o.note_admin ? <span className="discret">Message de l’administration : {o.note_admin}</span> : null}</span>
            <div className="ligne" style={{ flexWrap: 'wrap' }}>
              {o.statut === 'publiee' ? <Link className="bouton secondaire petit" href={`/opportunite?id=${o.id}`}>Voir</Link> : null}
              <button type="button" className="bouton secondaire petit" onClick={() => voir(o)}>{ouverte === o.id ? 'Masquer les candidats' : 'Candidats'}</button>
              {o.statut === 'publiee' ? <button type="button" className="bouton secondaire petit" onClick={() => cloturer(o)}>Clôturer</button> : null}
              <button type="button" className="bouton secondaire petit" onClick={() => supprimer(o)}>Supprimer</button>
            </div>
            {ouverte === o.id ? (
              <div className="liste">
                {candidats.map((c) => (
                  <div key={c.utilisateur} className="element" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                    <span className="element-info"><strong>{c.nom}</strong><span className="discret">{c.titre_pro || ''} · {c.statut}</span>
                      {c.message ? <span>« {c.message} »</span> : null}
                      {c.resume ? <span>{c.resume}</span> : null}
                      {c.experiences ? <span className="discret">Expériences : {c.experiences}</span> : null}
                      {c.formation ? <span className="discret">Formation : {c.formation}</span> : null}
                      {c.competences ? <span className="discret">Compétences : {c.competences}</span> : null}
                      {c.langues ? <span className="discret">Langues : {c.langues}</span> : null}</span>
                    <div className="ligne" style={{ flexWrap: 'wrap' }}>
                      <button type="button" className="bouton petit" onClick={() => statut(o, c, 'retenue')}>Retenir</button>
                      <button type="button" className="bouton secondaire petit" onClick={() => statut(o, c, 'refusee')}>Refuser</button>
                      <button type="button" className="bouton secondaire petit" onClick={() => ecrire(c)}>Écrire</button>
                    </div>
                  </div>
                ))}
                {candidats.length === 0 ? <p className="discret" style={{ margin: 0 }}>Aucune candidature.</p> : null}
              </div>
            ) : null}
          </div>
        ))}
        {liste && liste.length === 0 ? <p className="discret">Aucune annonce.</p> : null}
      </div>
      <form onSubmit={publier} className="panneau grille-form">
        <h2 className="plein" style={{ fontSize: 18 }}>Nouvelle annonce</h2>
        <div className="champ"><label htmlFor="ao">Organisation</label><input id="ao" required maxLength={120} value={f.organisation} onChange={(e) => setF({ ...f, organisation: e.target.value })} /></div>
        <div className="champ"><label htmlFor="aty">Type</label><select id="aty" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{Object.entries(TYPES_OPP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="champ plein"><label htmlFor="ati">Titre</label><input id="ati" required maxLength={140} value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} /></div>
        <div className="champ plein"><label htmlFor="ade">Description (20 caractères minimum)</label><textarea id="ade" required maxLength={5000} style={{ minHeight: 140 }} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="champ"><label htmlFor="aen">Lieu</label><input id="aen" maxLength={120} value={f.endroit} onChange={(e) => setF({ ...f, endroit: e.target.value })} /></div>
        <div className="champ"><label htmlFor="are">Rémunération (facultatif)</label><input id="are" maxLength={120} value={f.remuneration} onChange={(e) => setF({ ...f, remuneration: e.target.value })} /></div>
        <div className="champ"><label htmlFor="adl">Date limite</label><input id="adl" type="date" value={f.date_limite} onChange={(e) => setF({ ...f, date_limite: e.target.value })} /></div>
        <div className="champ"><label htmlFor="ali">Lien officiel (facultatif)</label><input id="ali" value={f.lien_externe} onChange={(e) => setF({ ...f, lien_externe: e.target.value })} /></div>
        <ReglesPublication accepte={regles} onChange={setRegles} />
        <div className="ligne plein"><button className="bouton petit" type="submit">Publier l’annonce</button></div>
      </form>
      <p className="discret" style={{ margin: 0 }}>{AVERTISSEMENT}</p>
    </div>
  );
}
