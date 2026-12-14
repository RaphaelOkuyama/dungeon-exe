/** Letras desenhadas na grade do logotipo. */
const letters: Record<string, string> = {
  D: 'M0 0H5V1H6V2H7V8H6V9H5V10H0ZM2 2V8H4V7H5V3H4V2Z',
  U: 'M0 0H2V8H5V0H7V9H6V10H1V9H0Z',
  N: 'M0 0H2V2H3V3H4V5H5V0H7V10H5V8H4V7H3V5H2V10H0Z',
  G: 'M1 0H6V1H7V3H5V2H2V8H5V6H4V4H7V10H1V9H0V1H1Z',
  E: 'M0 0H7V2H2V4H6V6H2V8H7V10H0Z',
  O: 'M1 0H6V1H7V9H6V10H1V9H0V1H1ZM2 2V8H5V2Z',
  X: 'M0 0H2V2H3V4H4V2H5V0H7V3H6V4H5V6H6V7H7V10H5V8H4V6H3V8H2V10H0V7H1V6H2V4H1V3H0Z',
  '.': 'M0 8H2V10H0Z',
};
function line(text: string) {
  let x = 0;
  return [...text].map((letter, i) => {
    const glyph = <path key={i} d={letters[letter]} transform={`translate(${x} 0)`} />;
    x += letter === '.' ? 3 : 8;
    return glyph;
  });
}
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      className="wordmark"
      aria-hidden="true"
      viewBox={compact ? '0 0 82 10' : '0 0 55 20'}
      fillRule="evenodd"
      shapeRendering="crispEdges"
    >
      <defs>
        <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fffce4" />
          <stop offset=".5" stopColor="#fff5ce" />
          <stop offset=".5" stopColor="#ffde97" />
          <stop offset="1" stopColor="#e8ad5f" />
        </linearGradient>
      </defs>
      {!compact && (
        <g transform="translate(0 1)" fill="#793f2c">
          {line('DUNGEON')}
        </g>
      )}
      <g fill={compact ? '#f9ecd0' : 'url(#metal)'}>{line('DUNGEON')}</g>
      <g transform={compact ? 'translate(56 0)' : 'translate(17 13) scale(.75 .7)'} fill="#60f3ce">
        {line('.EXE')}
      </g>
      {!compact && <path fill="#dbad65" d="M0 16H12V15H14V17H12V16.4H0ZM55 16H43V15H41V17H43V16.4H55Z" />}
    </svg>
  );
}
