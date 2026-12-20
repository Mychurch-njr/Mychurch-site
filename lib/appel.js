import { supabase } from '@/lib/supabase';

const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

// Serveurs de relais : /api/turn (Cloudflare) si configuré, sinon STUN seul (peut échouer sur certains réseaux mobiles)
async function serveursIce() {
  try {
    const { data } = await supabase.auth.getSession();
    const jeton = data && data.session && data.session.access_token;
    if (!jeton) return STUN;
    const r = await fetch('/api/turn', { headers: { Authorization: `Bearer ${jeton}` } });
    if (!r.ok) return STUN;
    const j = await r.json();
    return Array.isArray(j.iceServers) && j.iceServers.length ? j.iceServers : STUN;
  } catch { return STUN; }
}

const attendre = (canal, ms = 6000) => new Promise((ok, ko) => {
  const t = setTimeout(() => ko(new Error('Connexion au service d’appel impossible')), ms);
  canal.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); ok(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); ko(new Error('Connexion au service d’appel impossible')); } });
});

// Annonce l'appel sur le canal personnel de l'autre personne
export async function envoyerSonnerie(autreId, charge) {
  const canal = supabase.channel(`appels:${autreId}`);
  try { await attendre(canal); await canal.send({ type: 'broadcast', event: 'sonnerie', payload: charge }); } finally { setTimeout(() => supabase.removeChannel(canal), 1500); }
}
// Écoute les appels entrants de la personne connectée
export function ecouterAppels(userId, surSonnerie) {
  const canal = supabase.channel(`appels:${userId}`).on('broadcast', { event: 'sonnerie' }, ({ payload }) => surSonnerie(payload)).subscribe();
  return () => supabase.removeChannel(canal);
}

// Appel vocal pair à pair (WebRTC), signalisation par Supabase Realtime (canal appel:<conversation>)
export class Appel {
  constructor({ conv, role, onEtat, video = false, onFlux }) {
    this.conv = conv; this.role = role; this.onEtat = onEtat; this.video = video; this.onFlux = onFlux; this.facing = 'user';
    this.fini = false; this.debut = null; this.file = [];
  }
  etat(e) { if (this.onEtat) this.onEtat(e); }
  envoyer(event, payload = {}) { if (this.canal) this.canal.send({ type: 'broadcast', event, payload }).catch(() => {}); }

  async demarrer() {
    if (!navigator.mediaDevices || !window.RTCPeerConnection) throw new Error('Appels non pris en charge par ce navigateur');
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    try { this.micro = await navigator.mediaDevices.getUserMedia(this.video ? { audio, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } } : { audio }); }
    catch { throw new Error(this.video ? 'Caméra ou microphone refusé. Autorisez-les dans les réglages du téléphone.' : 'Microphone refusé. Autorisez-le dans les réglages du téléphone.'); }
    if (this.onFlux) this.onFlux();
    this.etat('connexion');
    const ice = await serveursIce();
    const pc = new RTCPeerConnection({ iceServers: ice });
    this.pc = pc;
    this.micro.getTracks().forEach((t) => pc.addTrack(t, this.micro));
    this.audio = new Audio(); this.audio.autoplay = true; this.audio.playsInline = true;
    pc.ontrack = (e) => { this.distant = e.streams[0]; this.audio.srcObject = e.streams[0]; this.audio.play().catch(() => {}); if (this.onFlux) this.onFlux(); };
    pc.onicecandidate = (e) => { if (e.candidate) this.envoyer('ice', { c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !this.debut) { this.debut = Date.now(); this.etat('en-cours'); }
      if (pc.connectionState === 'failed') this.terminer('echec', false);
      if (pc.connectionState === 'disconnected') { clearTimeout(this.tmCoupure); this.tmCoupure = setTimeout(() => { if (pc.connectionState !== 'connected') this.terminer('echec', false); }, 8000); }
    };

    const canal = supabase.channel(`appel:${this.conv}`, { config: { broadcast: { self: false } } });
    this.canal = canal;
    canal.on('broadcast', { event: 'pret' }, async () => {
      if (this.role !== 'appelant' || pc.localDescription) return;
      const offre = await pc.createOffer(); await pc.setLocalDescription(offre);
      this.envoyer('offre', { video: !!this.video, sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : offre });
      this.etat('connexion');
    });
    canal.on('broadcast', { event: 'offre' }, async ({ payload }) => {
      if (this.role !== 'appele' || pc.remoteDescription) return;
      await pc.setRemoteDescription(payload.sdp); await this.viderFile();
      // appel vidéo reçu sans caméra encore ouverte (ouverture via notification) : on l'ajoute avant de répondre
      if (payload.video && !this.video) {
        try {
          const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
          const piste = cam.getVideoTracks()[0]; this.micro.addTrack(piste); pc.addTrack(piste, this.micro); this.video = true;
          if (this.onFlux) this.onFlux();
        } catch { /* on répond sans caméra : l'autre personne nous entend et on la voit */ }
      }
      const rep = await pc.createAnswer(); await pc.setLocalDescription(rep);
      this.envoyer('reponse', { sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : rep });
    });
    canal.on('broadcast', { event: 'reponse' }, async ({ payload }) => {
      if (this.role !== 'appelant' || pc.remoteDescription) return;
      await pc.setRemoteDescription(payload.sdp); await this.viderFile();
    });
    canal.on('broadcast', { event: 'ice' }, async ({ payload }) => {
      if (pc.remoteDescription) { try { await pc.addIceCandidate(payload.c); } catch { /* candidat ignoré */ } } else this.file.push(payload.c);
    });
    canal.on('broadcast', { event: 'fin' }, () => this.terminer('distant', false));
    canal.on('broadcast', { event: 'refus' }, () => this.terminer('refuse', false));
    await attendre(canal);
    if (this.role === 'appele') this.envoyer('pret');
  }
  async viderFile() { for (const c of this.file.splice(0)) { try { await this.pc.addIceCandidate(c); } catch { /* ignoré */ } } }

  camera(on) { if (this.micro) this.micro.getVideoTracks().forEach((t) => { t.enabled = on; }); }
  async retourner() {
    if (!this.micro || !this.pc) return;
    const suivant = this.facing === 'user' ? 'environment' : 'user';
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: suivant }, width: { ideal: 640 }, height: { ideal: 480 } } });
      const neuve = cam.getVideoTracks()[0];
      const emetteur = this.pc.getSenders().find((x) => x.track && x.track.kind === 'video');
      const ancienne = this.micro.getVideoTracks()[0];
      if (emetteur) await emetteur.replaceTrack(neuve);
      if (ancienne) { this.micro.removeTrack(ancienne); ancienne.stop(); }
      this.micro.addTrack(neuve); this.facing = suivant;
      if (this.onFlux) this.onFlux();
    } catch { /* caméra indisponible */ }
  }
  muet(m) { if (this.micro) this.micro.getAudioTracks().forEach((t) => { t.enabled = !m; }); }
  duree() { return this.debut ? Math.round((Date.now() - this.debut) / 1000) : 0; }

  // raison : 'local' (raccroché par moi), 'distant', 'refuse', 'manque', 'echec'
  terminer(raison, prevenir = true) {
    if (this.fini) return;
    this.fini = true;
    if (prevenir) this.envoyer(raison === 'refuse-local' ? 'refus' : 'fin');
    const duree = this.duree();
    clearTimeout(this.tmCoupure);
    try { this.micro && this.micro.getTracks().forEach((t) => t.stop()); } catch { /* ok */ }
    try { this.pc && this.pc.close(); } catch { /* ok */ }
    try { if (this.audio) { this.audio.srcObject = null; } } catch { /* ok */ }
    const canal = this.canal;
    setTimeout(() => { if (canal) supabase.removeChannel(canal); }, 600);
    this.etat({ fin: raison, duree });
  }
}

// Sonnerie simple (Web Audio). Peut rester muette si le navigateur l'interdit : la notification téléphone sonne alors.
export function demarrerSonnerie(sortant = false) {
  let ctx; let stop = false; let tm;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC(); if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const bip = () => {
      if (stop) return;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = sortant ? 425 : 480; g.gain.value = 0.0001;
      o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime;
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.05); g.gain.setValueAtTime(0.18, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      o.start(t); o.stop(t + 1.05);
      tm = setTimeout(bip, sortant ? 3000 : 2200);
    };
    bip();
  } catch { /* pas de sonnerie */ }
  try { if (!sortant && navigator.vibrate) navigator.vibrate([400, 200, 400]); } catch { /* ok */ }
  return () => { stop = true; clearTimeout(tm); try { ctx && ctx.close(); } catch { /* ok */ } };
}
