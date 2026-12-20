'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { lienValide } from '@/lib/media';
import { preparerAudio, libererAudio, compresserAudio, mo, mmss, formatAudio } from '@/lib/audio';

// Envoi d'un fichier audio par l'administrateur central : compression dans le téléphone, puis publication
export default function AjoutMusique({ utilisateurId, onAjoute }) {
  const [titre, setTitre] = useState('');
  const [artiste, setArtiste] = useState('');
  const [pochette, setPochette] = useState('');
  const [prep, setPrep] = useState(null);
  const [etape, setEtape] = useState('repos'); // repos | lecture | compression | envoi
  const [pct, setPct] = useState(0);
  const [msg, setMsg] = useState('');
  const [bilan, setBilan] = useState('');
  const annulation = useRef({ annule: false });
  const verrou = useRef(null);

  useEffect(() => () => { libererAudio(prep); }, [prep]);
  useEffect(() => () => { try { verrou.current && verrou.current.release(); } catch { /* ok */ } }, []);

  async function choisir(e) {
    const x = e.target.files && e.target.files[0]; e.target.value = '';
    if (!x) return;
    setMsg(''); setBilan(''); libererAudio(prep); setPrep(null); setEtape('lecture');
    try {
      const p = await preparerAudio(x); setPrep(p);
      if (!titre.trim()) setTitre(x.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    } catch (err) { setMsg(err.message); }
    setEtape('repos');
  }

  async function publier(e) {
    e.preventDefault();
    if (!prep) { setMsg('Choisissez d’abord un fichier audio.'); return; }
    if (!titre.trim()) { setMsg('Indiquez un titre.'); return; }
    if (pochette.trim() && !lienValide(pochette.trim())) { setMsg('Le lien de la couverture n’est pas valide.'); return; }
    setMsg(''); setBilan(''); setPct(0); annulation.current = { annule: false };
    try { if (navigator.wakeLock) verrou.current = await navigator.wakeLock.request('screen'); } catch { /* ok */ }
    setEtape('compression');
    let sortie;
    try { sortie = await compresserAudio(prep, setPct, annulation.current); }
    catch (err) { setMsg(err.message); setEtape('repos'); return; }
    finally { try { verrou.current && verrou.current.release(); } catch { /* ok */ } }
    setEtape('envoi'); setPct(100);
    try {
      const chemin = `${crypto.randomUUID()}.${sortie.ext}`;
      const { error: errUp } = await supabase.storage.from('musiques').upload(chemin, sortie.blob, { contentType: sortie.type, cacheControl: '31536000' });
      if (errUp) throw new Error(errUp.message);
      const url = supabase.storage.from('musiques').getPublicUrl(chemin).data.publicUrl;
      const { error } = await supabase.from('medias').insert({
        type: 'musique', titre: titre.trim(), artiste: artiste.trim() || null, url,
        pochette: pochette.trim() || null, fichier: chemin, duree: Math.round(sortie.duree), taille: sortie.blob.size, cree_par: utilisateurId,
      });
      if (error) { await supabase.storage.from('musiques').remove([chemin]); throw new Error(error.message); }
      const gain = Math.max(0, Math.round((1 - sortie.blob.size / prep.fichier.size) * 100));
      setBilan(`Publiée ✔ — ${mo(prep.fichier.size)} → ${mo(sortie.blob.size)}${gain > 0 ? ` (−${gain} %)` : ''}`);
      setTitre(''); setArtiste(''); setPochette(''); libererAudio(prep); setPrep(null);
      if (onAjoute) onAjoute();
    } catch (err) { setMsg(`Échec : ${err.message}`); }
    setEtape('repos');
  }

  const occupe = etape === 'compression' || etape === 'envoi' || etape === 'lecture';
  const possible = formatAudio() !== null;
  return (
    <section className="panneau" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2>Envoyer un fichier audio</h2>
      <p className="discret" style={{ margin: 0 }}>
        Choisissez un morceau (MP3, M4A, WAV…). Il est compressé automatiquement dans votre téléphone (96 kbit/s) avant d’être publié, pour économiser l’espace et les données.
        La compression dure aussi longtemps que le morceau (10 minutes maximum) : gardez l’écran allumé. N’ajoutez que des morceaux dont vous avez les droits.
      </p>
      {!possible ? <p role="alert" className="discret">Ce navigateur ne sait pas compresser l’audio : utilisez Safari ou Chrome à jour.</p> : null}
      <form onSubmit={publier} className="grille-form">
        <div className="champ plein"><label htmlFor="fichier-audio">Fichier audio *</label>
          <input id="fichier-audio" type="file" accept="audio/*" onChange={choisir} disabled={occupe || !possible} />
          {prep ? <span className="discret" style={{ fontSize: 13 }}>{prep.fichier.name} · {mmss(prep.duree)} · {mo(prep.fichier.size)}</span> : null}
        </div>
        <div className="champ"><label htmlFor="m-titre">Titre *</label><input id="m-titre" value={titre} onChange={(e) => setTitre(e.target.value)} disabled={occupe} required /></div>
        <div className="champ"><label htmlFor="m-artiste">Artiste</label><input id="m-artiste" value={artiste} onChange={(e) => setArtiste(e.target.value)} disabled={occupe} /></div>
        <div className="champ plein"><label htmlFor="m-pochette">Image de couverture (lien, facultatif)</label><input id="m-pochette" type="url" inputMode="url" value={pochette} onChange={(e) => setPochette(e.target.value)} disabled={occupe} /></div>
        {etape === 'compression' || etape === 'envoi' ? (
          <div className="plein" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ height: 10, borderRadius: 999, background: 'var(--trait)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: 'var(--marque)', transition: 'width .4s' }} /></div>
            <span className="discret" style={{ fontSize: 13 }}>{etape === 'compression' ? `Compression… ${pct} % — gardez l’écran allumé` : 'Envoi du fichier…'}</span>
          </div>
        ) : null}
        <div className="ligne plein">
          <button className="bouton" type="submit" disabled={occupe || !prep || !possible}>Compresser et publier</button>
          {etape === 'compression' ? <button type="button" className="bouton secondaire" onClick={() => { annulation.current.annule = true; }}>Annuler</button> : null}
        </div>
        {msg ? <p role="alert" className="plein" style={{ margin: 0 }}>{msg}</p> : null}
        {bilan ? <p role="status" className="plein" style={{ margin: 0 }}>{bilan}</p> : null}
      </form>
    </section>
  );
}
