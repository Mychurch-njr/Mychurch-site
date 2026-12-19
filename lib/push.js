import { supabase } from '@/lib/supabase';

// Clé publique VAPID (publique par nature ; la clé privée reste dans Cloudflare)
const CLE_PUBLIQUE = 'BKWUnLOvawQ9sxzqBoc839H21WX8oBIsgJdQpX4aW1je5D5v7NyqYzMTmHtSUqIi3gA8Vc-fumfbl8E50Q9vW8s';

const versOctets = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function pushPossible() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
export const estInstallee = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
export const surIphone = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

async function abonnementActuel() {
  const reg = await navigator.serviceWorker.ready;
  return { reg, sub: await reg.pushManager.getSubscription() };
}
export async function pushActif() {
  if (!pushPossible() || Notification.permission !== 'granted') return false;
  const { sub } = await abonnementActuel();
  if (!sub) return false;
  const { data } = await supabase.rpc('push_actif', { p_endpoint: sub.endpoint });
  return data === true;
}
// À appeler depuis un geste de l'utilisateur (touche d'un bouton)
export async function activerPush() {
  if (!pushPossible()) throw new Error('Ce navigateur ne gère pas les notifications. Sur iPhone, ajoutez d’abord le site à l’écran d’accueil.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications refusées. Autorisez-les dans les réglages du téléphone.');
  const { reg, sub: ancien } = await abonnementActuel();
  const sub = ancien || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(CLE_PUBLIQUE) });
  const j = sub.toJSON();
  const { error } = await supabase.rpc('enregistrer_push', { p_endpoint: sub.endpoint, p_p256dh: j.keys.p256dh || b64u(sub.getKey('p256dh')), p_auth: j.keys.auth || b64u(sub.getKey('auth')) });
  if (error) throw new Error(error.message);
}
export async function desactiverPush() {
  const { sub } = await abonnementActuel();
  if (!sub) return;
  await supabase.rpc('retirer_push', { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}
