'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useLangue } from '@/lib/i18n';

const ETAT = { en_attente: 'en attente de validation', approuvee: 'approuvée', refusee: 'refusée' };

// Compte « responsable d'église » : demander l'accès à son église (validé par l'administrateur)
export default function DemandeResponsable({ utilisateur }) {
  const { t } = useLangue();
  const [demandes, setDemandes] = useState([]);
  const [rech, setRech] = useState('');
  const [trouves, setTrouves] = useState([]);
  const [lieu, setLieu] = useState(null);
  const [f, setF] = useState({ fonction: '', telephone: '', justification: '' });
  const [msg, setMsg] = useState('');

  const charger = useCallback(async () => {
    const { data } = await supabase.from('demandes_responsable').select('id, statut, note_admin, lieux(nom, ville)').eq('utilisateur', utilisateur.id).order('cree_le', { ascending: false }).limit(10);
    setDemandes(data || []);
  }, [utilisateur]);
  useEffect(() => { charger(); }, [charger]);

  async function chercher(e) {
    e.preventDefault();
    if (rech.trim().length < 2) return;
    const { data } = await supabase.from('lieux').select('id, nom, commune, ville').ilike('nom', `%${rech.trim()}%`).limit(8);
    setTrouves(data || []); if ((data || []).length === 0) setMsg(t('Aucune église trouvée. Vous pouvez la proposer.'));
  }
  async function envoyer(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('demandes_responsable').insert({ utilisateur: utilisateur.id, lieu_id: lieu.id, fonction: f.fonction.trim(), telephone: f.telephone.trim() || null, justification: f.justification.trim() || null });
    if (error) { setMsg(/duplicate|unique/i.test(error.message) ? t('Vous avez déjà une demande en attente pour cette église.') : error.message); return; }
    setLieu(null); setTrouves([]); setRech(''); setF({ fonction: '', telephone: '', justification: '' }); setMsg(t('Demande envoyée. Vous serez prévenu(e) après vérification.')); charger();
  }
  return (
    <div className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <strong>{t('Compte responsable d’église')}</strong>
      <span className="discret">{t('Pour gérer votre église (fiche, événements, membres, finances…), demandez l’accès : l’équipe MYCHURCH Kongo vérifie votre demande.')}</span>
      {demandes.map((d) => <span key={d.id} className="discret">{d.lieux?.nom} · {t(ETAT[d.statut])}{d.note_admin ? ` — ${d.note_admin}` : ''}</span>)}
      {!lieu ? (
        <>
          <form onSubmit={chercher} className="ligne">
            <label htmlFor="dr-q" style={{ position: 'absolute', left: -9999 }}>{t('Nom de votre église')}</label>
            <input id="dr-q" value={rech} onChange={(e) => setRech(e.target.value)} placeholder={t('Nom de votre église')} style={{ flex: 1 }} />
            <button className="bouton petit" type="submit">{t('Chercher')}</button>
          </form>
          {trouves.map((l) => <button key={l.id} type="button" className="bouton secondaire petit" style={{ alignSelf: 'flex-start' }} onClick={() => setLieu(l)}>{l.nom} · {l.commune || l.ville}</button>)}
          <Link href="/proposer" className="discret">{t('Mon église n’est pas dans la liste : la proposer')}</Link>
        </>
      ) : (
        <form onSubmit={envoyer} className="grille-form">
          <div className="champ plein"><strong>{lieu.nom}</strong> <button type="button" className="discret" style={{ background: 'none', border: 0, textDecoration: 'underline', cursor: 'pointer' }} onClick={() => setLieu(null)}>{t('Changer')}</button></div>
          <div className="champ plein"><label htmlFor="dr-f">{t('Votre fonction (pasteur, prêtre, diacre…)')}</label><input id="dr-f" required minLength={2} maxLength={80} value={f.fonction} onChange={(e) => setF({ ...f, fonction: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor="dr-t">{t('Téléphone (pour vous joindre)')}</label><input id="dr-t" inputMode="tel" maxLength={40} value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></div>
          <div className="champ plein"><label htmlFor="dr-j">{t('Informations utiles (facultatif)')}</label><textarea id="dr-j" maxLength={600} value={f.justification} onChange={(e) => setF({ ...f, justification: e.target.value })} /></div>
          <div className="ligne plein"><button className="bouton" type="submit">{t('Envoyer la demande')}</button></div>
        </form>
      )}
      {msg ? <span role="status" className="discret">{msg}</span> : null}
    </div>
  );
}
