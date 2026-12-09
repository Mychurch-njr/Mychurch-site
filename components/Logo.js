// Logo MYCHURCH : colombe bleu nuit sur disque doré
export default function Logo({ taille = 36, fond = true }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs><linearGradient id="mc-or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFD36B" /><stop offset="1" stopColor="#F2A93B" /></linearGradient></defs>
      {fond ? <circle cx="256" cy="256" r="240" fill="url(#mc-or)" /> : null}
      <g transform="translate(111 123) scale(1.45)" dangerouslySetInnerHTML={{ __html: '<path d="M122 96C108 66 90 38 64 16C58 48 72 86 100 112Z" fill="#9DB6F0"/><path d="M180 76L160 70C156 56 138 54 132 68C128 80 116 92 100 100C80 110 50 130 22 152C56 152 84 150 106 142C134 132 156 112 160 88C166 86 172 82 180 76Z" fill="#16348C"/><path d="M112 100C94 74 70 52 42 34C42 66 60 98 92 120C102 116 108 110 112 100Z" fill="#4C74DB"/><path d="M104 108C86 90 62 74 30 64C36 92 58 118 90 130C98 126 102 118 104 108Z" fill="#16348C"/><path d="M104 108C86 90 62 74 30 64" fill="none" stroke="#4C74DB" stroke-width="2"/><circle cx="150" cy="70" r="2.8" fill="#fff"/><path d="M180 76C181 62 176 50 166 40" fill="none" stroke="#16348C" stroke-width="3" stroke-linecap="round"/><g fill="#16348C"><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(180 66) rotate(-125)"/><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(178 54) rotate(-30)"/><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(175 52) rotate(-140)"/><path d="M0 0C5-4.5 12-4.5 16 0C12 4.5 5 4.5 0 0Z" transform="translate(171 45) rotate(-20)"/></g>' }} />
    </svg>
  );
}
