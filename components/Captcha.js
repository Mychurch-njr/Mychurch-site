'use client';

import { useEffect, useRef } from 'react';
import { CLE_TURNSTILE } from '@/lib/captcha';

// Contrôle anti-robot Cloudflare Turnstile. Ne s'affiche pas tant que la clé n'est pas renseignée.
// onToken(token) à chaque validation ; changer `relance` demande un nouveau contrôle (un jeton ne sert qu'une fois).
export default function Captcha({ onToken, relance }) {
  const zone = useRef(null);
  const widget = useRef(null);
  const rappel = useRef(onToken);
  rappel.current = onToken;

  useEffect(() => {
    if (!CLE_TURNSTILE || !zone.current) return undefined;
    let annule = false;
    function afficher() {
      if (annule || !window.turnstile || !zone.current || widget.current !== null) return;
      widget.current = window.turnstile.render(zone.current, {
        sitekey: CLE_TURNSTILE,
        callback: (t) => rappel.current && rappel.current(t),
        'expired-callback': () => rappel.current && rappel.current(''),
        'error-callback': () => rappel.current && rappel.current(''),
        language: 'auto',
      });
    }
    if (window.turnstile) afficher();
    else {
      let s = document.getElementById('turnstile-script');
      if (!s) {
        s = document.createElement('script');
        s.id = 'turnstile-script';
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        document.head.appendChild(s);
      }
      s.addEventListener('load', afficher);
    }
    return () => {
      annule = true;
      if (widget.current !== null && window.turnstile) { try { window.turnstile.remove(widget.current); } catch (e) {} }
      widget.current = null;
    };
  }, []);

  useEffect(() => {
    if (relance && widget.current !== null && window.turnstile) {
      rappel.current && rappel.current('');
      try { window.turnstile.reset(widget.current); } catch (e) {}
    }
  }, [relance]);

  if (!CLE_TURNSTILE) return null;
  return <div ref={zone} style={{ minHeight: 65 }} />;
}
