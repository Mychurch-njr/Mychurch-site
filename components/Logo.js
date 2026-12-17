// Logo MYCHURCH Kongo : épingle de carte (trouver son église) contenant la colombe de la marque sur un disque doré.
// fond=true : épingle blanche (sur fond bleu, en-tête) ; fond=false : épingle bleue (sur fond clair). `taille` = hauteur.
export default function Logo({ taille = 36, fond = true }) {
  return (
    <svg width={Math.round(taille * 0.8)} height={taille} viewBox="0 0 240 300" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mc-or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFD36B" /><stop offset="1" stopColor="#F2A93B" /></linearGradient>
        <linearGradient id="mc-bleu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3C63E0" /><stop offset="1" stopColor="#0F2566" /></linearGradient>
      </defs>
      <path d="M120 296C120 296 18 192 18 112A102 102 0 0 1 222 112C222 192 120 296 120 296Z" fill={fond ? '#FFFFFF' : 'url(#mc-bleu)'} />
      <circle cx="120" cy="112" r="80" fill="none" stroke={fond ? '#16348C' : '#FFFFFF'} strokeWidth="5" />
      <g transform="translate(120 112) scale(0.3) translate(-256 -256)">
        <circle cx="256" cy="256" r="240" fill="url(#mc-or)" />
        <g transform="translate(111 123) scale(1.45)" dangerouslySetInnerHTML={{ __html: '<path d="M122 96C108 66 90 38 64 16C58 48 72 86 100 112Z" fill="#9DB6F0"/><path d="M180 76L160 70C156 56 138 54 132 68C128 80 116 92 100 100C80 110 50 130 22 152C56 152 84 150 106 142C134 132 156 112 160 88C166 86 172 82 180 76Z" fill="#16348C"/><path d="M112 100C94 74 70 52 42 34C42 66 60 98 92 120C102 116 108 110 112 100Z" fill="#4C74DB"/><path d="M104 108C86 90 62 74 30 64C36 92 58 118 90 130C98 126 102 118 104 108Z" fill="#16348C"/><path d="M104 108C86 90 62 74 30 64" fill="none" stroke="#4C74DB" stroke-width="2"/><circle cx="150" cy="70" r="2.8" fill="#fff"/><path d="M180 76C181 62 176 50 166 40" fill="none" stroke="#16348C" stroke-width="3" stroke-linecap="round"/><g fill="#16348C"><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(180 66) rotate(-125)"/><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(178 54) rotate(-30)"/><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(175 52) rotate(-140)"/><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(171 45) rotate(-20)"/></g>' }} />
      </g>
    </svg>
  );
}
