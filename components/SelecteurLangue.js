'use client';

import { useEffect, useRef, useState } from 'react';
import Icone from '@/components/Icones';
import { definirLangue, useLangue } from '@/lib/i18n';

const LANGUES = [
  { id: 'fr', nom: 'Français', court: 'FR' },
  { id: 'en', nom: 'English', court: 'EN' },
  { id: 'ln', nom: 'Lingála', court: 'LN' },
];

export default function SelecteurLangue() {
  const { langue } = useLangue();
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef(null);

  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e) => { if (boite.current && !boite.current.contains(e.target)) setOuvert(false); };
    const echap = (e) => { if (e.key === 'Escape') setOuvert(false); };
    document.addEventListener('pointerdown', fermer);
    document.addEventListener('keydown', echap);
    return () => { document.removeEventListener('pointerdown', fermer); document.removeEventListener('keydown', echap); };
  }, [ouvert]);

  const actuelle = LANGUES.find((l) => l.id === langue) || LANGUES[0];

  return (
    <div className="langue-menu" ref={boite}>
      <button type="button" className="langue-bouton" aria-haspopup="listbox" aria-expanded={ouvert} aria-label={`Langue : ${actuelle.nom}`} onClick={() => setOuvert(!ouvert)}>
        <Icone nom="globe" taille={20} />
        <span>{actuelle.court}</span>
      </button>
      {ouvert ? (
        <ul className="langue-liste" role="listbox" aria-label="Langue">
          {LANGUES.map((l) => (
            <li key={l.id} role="option" aria-selected={l.id === langue}>
              <button type="button" onClick={() => { definirLangue(l.id); setOuvert(false); }}>
                <span>{l.nom}</span>
                {l.id === langue ? <Icone nom="verifie" taille={18} /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
