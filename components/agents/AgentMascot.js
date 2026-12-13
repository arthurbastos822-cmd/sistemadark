'use client';

import { resolveMascot, hashString, MASCOT_SHAPE_PATHS, MASCOT_SHAPE_TOP } from '@/lib/mascot';

/**
 * AgentMascot — boneco macio (blob 3D) de cada agente, com personalização.
 * Sem imagem: forma, cor, roupa e movimento são desenhados em SVG + CSS.
 *
 * Props:
 * - seed: string estável (id do agente)
 * - role: papel do agente — define o visual padrão
 * - config: { shape, color, hat, mustache, glasses, outfit }
 * - size: lado em px
 * - delay: atraso da animação em segundos
 */

const SHAPES = MASCOT_SHAPE_PATHS;
const SHAPE_TOP = MASCOT_SHAPE_TOP;

const INK = '#171717';
const STEEL = '#33333A';
const IVORY = '#EDE8DD';
// traço do rosto: escuro o bastante para aparecer em qualquer cor de corpo
const FACE_INK = '#2A2420';

function Hat({ kind, top, tone }) {
  if (!kind || kind === 'none') return null;
  const hatFill = tone?.shade || INK;
  const g = (children, extra = '') => (
    <g transform={`translate(50 ${top}) scale(1.12) ${extra}`}>{children}</g>
  );
  switch (kind) {
    case 'cap':
      return g(
        <>
          <path d="M -17 3 C -17 -14 17 -14 17 3 Z" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.4" />
          <path d="M 12 2 C 27 0 33 6 29 10 L 10 6 Z" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M -15 2 C -8 -1 8 -1 15 2" fill="none" stroke={IVORY} strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="0" cy="-13" r="2.2" fill={IVORY} opacity=".9" />
        </>,
        'rotate(-5)'
      );
    case 'tophat':
      return g(
        <>
          <rect x="-11" y="-24" width="22" height="18" rx="2.5" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.2" />
          <rect x="-17" y="-8" width="34" height="6" rx="3" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.2" />
          <rect x="-11" y="-12" width="22" height="4.4" fill={IVORY} opacity=".9" />
          <rect x="-7" y="-21" width="3.4" height="8" rx="1.7" fill={IVORY} opacity=".25" />
        </>
      );
    case 'beanie':
      return g(
        <>
          <path d="M -17 1 C -17 -17 17 -17 17 1 Z" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.3" />
          <rect x="-17" y="-3" width="34" height="8" rx="4" fill={IVORY} />
          <path d="M -17 -3 L 17 -3" stroke="#0A0A0A" strokeOpacity=".18" strokeWidth="1.4" />
          <circle cx="0" cy="-21" r="4.2" fill={IVORY} />
        </>
      );
    case 'crown':
      return g(
        <>
          <path d="M -16 14 L -16 -4 L -6 5 L 0 -10 L 6 5 L 16 -4 L 16 14 Z" fill={IVORY} stroke="#0A0A0A" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="-16" cy="-4" r="2.6" fill={INK} />
          <circle cx="0" cy="-10" r="2.6" fill={INK} />
          <circle cx="16" cy="-4" r="2.6" fill={INK} />
        </>
      );
    case 'cowboy':
      return g(
        <>
          <ellipse cx="0" cy="1" rx="21" ry="5" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.3" />
          <path d="M -11 2 C -11 -14 11 -14 11 2 Z" fill={hatFill} stroke="#F1EEE6" strokeOpacity=".18" strokeWidth="1.3" />
          <rect x="-11.5" y="-3" width="23" height="4" fill={IVORY} opacity=".85" />
        </>
      );
    default:
      return null;
  }
}

function Mustache({ kind }) {
  if (!kind || kind === 'none') return null;
  const wrap = children => <g transform="translate(50 65) scale(.78) translate(-50 -65)">{children}</g>;
  if (kind === 'handlebar') {
    return wrap(
      <path
        d="M50 63 C 44 59 35 59 32 65 C 29 71 36 73 40 68 C 44 63 47 64 50 66 C 53 64 56 63 60 68 C 64 73 71 71 68 65 C 65 59 56 59 50 63 Z"
        fill={INK}
      />
    );
  }
  if (kind === 'walrus') {
    return wrap(
      <g fill={INK}>
        <path d="M50 62 C 43 58 33 60 31 67 C 29 74 39 76 45 70 C 47 68 48 66 50 65 Z" />
        <path d="M50 62 C 57 58 67 60 69 67 C 71 74 61 76 55 70 C 53 68 52 66 50 65 Z" />
      </g>
    );
  }
  return wrap(<rect x="39" y="63.5" width="22" height="3.2" rx="1.6" fill={INK} />);
}

function Glasses({ kind }) {
  if (!kind || kind === 'none') return null;
  if (kind === 'monocle') {
    return (
      <g>
        <circle cx="60.8" cy="52.4" r="8.4" fill="#FFF" fillOpacity=".14" stroke={STEEL} strokeWidth="2" />
        <path d="M 67 58 C 72 62 70 68 65 71" fill="none" stroke={STEEL} strokeWidth="1.4" strokeLinecap="round" />
      </g>
    );
  }
  const dark = kind === 'sun';
  return (
    <g>
      <circle cx="39.2" cy="52.4" r="7.8" fill={dark ? INK : '#FFF'} fillOpacity={dark ? 0.82 : 0.12} stroke={STEEL} strokeWidth="2" />
      <circle cx="60.8" cy="52.4" r="7.8" fill={dark ? INK : '#FFF'} fillOpacity={dark ? 0.82 : 0.12} stroke={STEEL} strokeWidth="2" />
      <path d="M 47.2 51.8 Q 50 50.4 52.8 51.8" fill="none" stroke={STEEL} strokeWidth="2" strokeLinecap="round" />
      <path d="M 31.6 50.4 L 27 48.6" stroke={STEEL} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M 68.4 50.4 L 73 48.6" stroke={STEEL} strokeWidth="1.9" strokeLinecap="round" />
      {dark && <path d="M 35 49 L 39 46" stroke="#FFF" strokeOpacity=".35" strokeWidth="1.8" strokeLinecap="round" />}
    </g>
  );
}

function Outfit({ kind }) {
  if (!kind || kind === 'none') return null;
  const hem = (y, fill = STEEL) => <rect x="-12" y={y} width="124" height="130" fill={fill} />;
  switch (kind) {
    case 'shirt':
      return (
        <g>
          {hem(84)}
          <path d="M 40 83.5 L 50 92 L 60 83.5" fill="none" stroke={IVORY} strokeOpacity=".85" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="50" cy="97" r="1.7" fill={IVORY} opacity=".7" />
          <circle cx="50" cy="103" r="1.7" fill={IVORY} opacity=".7" />
        </g>
      );
    case 'tie':
      return (
        <g>
          {hem(88)}
          <path d="M 43.5 83 L 56.5 83 L 53 89 L 47 89 Z" fill={INK} />
          <path d="M 47 89 L 53 89 L 55.5 101 L 50 106 L 44.5 101 Z" fill={INK} />
          <path d="M 50 91 L 50 101" stroke={IVORY} strokeOpacity=".45" strokeWidth="1.4" />
          <path d="M 38 88 C 42 82.5 58 82.5 62 88" fill="none" stroke={IVORY} strokeOpacity=".55" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'scarf':
      return (
        <g>
          <rect x="-12" y="78" width="124" height="10" fill={IVORY} stroke={INK} strokeOpacity=".35" strokeWidth="1.4" />
          <rect x="56" y="86" width="12" height="18" rx="2.5" fill={IVORY} stroke={INK} strokeOpacity=".35" strokeWidth="1.4" />
          <path d="M 56 91 L 68 91" stroke={INK} strokeOpacity=".25" strokeWidth="1.3" />
          <path d="M 56 96 L 68 96" stroke={INK} strokeOpacity=".25" strokeWidth="1.3" />
        </g>
      );
    case 'overalls':
      return (
        <g>
          {hem(86, '#2A2A30')}
          <rect x="33" y="70" width="6" height="20" rx="3" fill="#2A2A30" />
          <rect x="61" y="70" width="6" height="20" rx="3" fill="#2A2A30" />
          <circle cx="36" cy="87" r="2.3" fill={IVORY} />
          <circle cx="64" cy="87" r="2.3" fill={IVORY} />
          <rect x="42" y="92" width="16" height="12" rx="2" fill="none" stroke={IVORY} strokeOpacity=".35" strokeWidth="1.4" />
        </g>
      );
    case 'hoodie':
      return (
        <g>
          {hem(88)}
          <path d="M 26 88 C 30 78 70 78 74 88 Z" fill="#3A3A42" />
          <path d="M 45 90 L 44 102" stroke={IVORY} strokeWidth="2" strokeLinecap="round" />
          <path d="M 55 90 L 56 102" stroke={IVORY} strokeWidth="2" strokeLinecap="round" />
          <circle cx="44" cy="103" r="1.7" fill={IVORY} />
          <circle cx="56" cy="103" r="1.7" fill={IVORY} />
        </g>
      );
    default:
      return null;
  }
}
function Brows({ expression }) {
  const c = FACE_INK;
  switch (expression) {
    case 'bravo':
      return (
        <g stroke={c} strokeWidth="3" strokeLinecap="round" fill="none" opacity=".92">
          <path d="M 32.6 43.6 L 44.6 48.8" />
          <path d="M 67.4 43.6 L 55.4 48.8" />
        </g>
      );
    case 'triste':
      return (
        <g stroke={c} strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".8">
          <path d="M 33.4 46.4 L 44.6 41.8" />
          <path d="M 66.6 46.4 L 55.4 41.8" />
        </g>
      );
    case 'surpreso':
      return (
        <g stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity=".72">
          <path d="M 33.4 40.8 Q 39 38 44.6 41" />
          <path d="M 55.4 41 Q 61 38 66.6 40.8" />
        </g>
      );
    case 'debochado':
      return (
        <g stroke={c} strokeLinecap="round" fill="none">
          <path d="M 33.6 45.8 Q 39 43.8 44.4 46" strokeWidth="2.2" opacity=".72" />
          <path d="M 55.4 40.4 Q 61 37.4 66.6 41.4" strokeWidth="2.6" opacity=".92" />
        </g>
      );
    case 'feliz':
      return (
        <g stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity=".62">
          <path d="M 33.6 42.2 Q 39 39.2 44.4 42" />
          <path d="M 55.6 42 Q 61 39.2 66.4 42.2" />
        </g>
      );
    default:
      return null;
  }
}

function Mouth({ expression }) {
  switch (expression) {
    case 'feliz':
      return (
        <g>
          <path d="M 41 67.2 Q 50 78.4 59 67.2 Q 50 71.4 41 67.2 Z" fill="#161616" opacity=".9" />
          <path d="M 43.6 68.4 Q 50 73.6 56.4 68.4" stroke={IVORY} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'bravo':
      return (
        <path d="M 43.4 72.6 Q 50 67.4 56.6 72.6" fill="none" stroke={FACE_INK} strokeWidth="2.8" strokeLinecap="round" />
      );
    case 'triste':
      return (
        <path d="M 45.2 71.2 Q 50 67.6 54.8 71.2" fill="none" stroke={FACE_INK} strokeWidth="2.4" strokeLinecap="round" />
      );
    case 'debochado':
      return (
        <path d="M 42.8 69.4 Q 50 74.8 58 68.2" fill="none" stroke={FACE_INK} strokeWidth="2.6" strokeLinecap="round" />
      );
    case 'surpreso':
      return <ellipse cx="50" cy="70.8" rx="3.4" ry="4.2" fill={FACE_INK} opacity=".92" />;
    default:
      return <path d="M 45.4 69.4 Q 50 72.4 54.6 69.4" fill="none" stroke={FACE_INK} strokeOpacity=".65" strokeWidth="2" strokeLinecap="round" />;
  }
}

function Eyes({ expression, tone, eyeFill }) {
  const c = tone.shade;
  const eyeShadow = (cx) => <ellipse cx={cx} cy="53.6" rx="6.2" ry="7.4" fill={c} opacity=".3" />;
  const eyeWhite = (cx) => (
    <ellipse cx={cx} cy="52.4" rx="6.2" ry="7.4" fill={eyeFill} stroke={c} strokeOpacity=".55" strokeWidth=".9" />
  );
  const glint = (cx) => <ellipse cx={cx - 1.6} cy="50.2" rx="2.1" ry="1.5" fill="#fff" opacity=".85" />;

  if (expression === 'feliz') {
    return (
      <g className="agent-mascot-eyes" fill="none" stroke={c} strokeWidth="2.8" strokeLinecap="round">
        <path d="M 33.4 55.4 Q 39.2 46 45 55.4" />
        <path d="M 55 55.4 Q 60.8 46 66.6 55.4" />
      </g>
    );
  }

  if (expression === 'bravo') {
    return (
      <g className="agent-mascot-eyes">
        <ellipse cx="39.2" cy="53.8" rx="6" ry="4.4" fill="#161616" opacity=".92" transform="rotate(-9 39.2 53.8)" />
        <ellipse cx="60.8" cy="53.8" rx="6" ry="4.4" fill="#161616" opacity=".92" transform="rotate(9 60.8 53.8)" />
        <ellipse cx="37.6" cy="52.4" rx="1.5" ry="1.1" fill="#fff" opacity=".75" />
        <ellipse cx="59.2" cy="52.4" rx="1.5" ry="1.1" fill="#fff" opacity=".75" />
      </g>
    );
  }

  if (expression === 'triste') {
    return (
      <g className="agent-mascot-eyes">
        {eyeShadow(39.2)}
        {eyeWhite(39.2)}
        <path d="M 33.4 50.2 Q 39.2 47.6 45 50.2" fill={c} opacity=".35" />
        {glint(39.2)}
        {eyeShadow(60.8)}
        {eyeWhite(60.8)}
        <path d="M 55 50.2 Q 60.8 47.6 66.6 50.2" fill={c} opacity=".35" />
        {glint(60.8)}
        <g className="agent-mascot-tear">
          <path d="M 33 58.6 C 30.6 62 32.2 65 34.7 65 C 37.2 65 38.7 62 36.4 58.6 Z" fill="#BFD9F0" opacity=".92" />
          <ellipse cx="33.2" cy="62.2" rx="1.1" ry="1.5" fill="#fff" opacity=".75" />
        </g>
      </g>
    );
  }

  if (expression === 'debochado') {
    return (
      <g className="agent-mascot-eyes">
        {eyeShadow(39.2)}
        {eyeWhite(39.2)}
        <path d="M 33 52.6 A 6.2 7.4 0 0 1 45.4 52.6 Z" fill={tone.base} />
        <path d="M 33.2 52.6 Q 39.2 50.2 45.2 52.6" fill="none" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
        {glint(39.2)}
        {eyeShadow(60.8)}
        {eyeWhite(60.8)}
        <path d="M 54.6 52.6 A 6.2 7.4 0 0 1 67 52.6 Z" fill={tone.base} />
        <path d="M 54.8 52.6 Q 60.8 50.2 66.8 52.6" fill="none" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
        {glint(60.8)}
      </g>
    );
  }

  if (expression === 'surpreso') {
    return (
      <g className="agent-mascot-eyes">
        <ellipse cx="39.2" cy="53.6" rx="6.8" ry="8.4" fill={c} opacity=".28" />
        <ellipse cx="39.2" cy="52" rx="6.8" ry="8.4" fill={eyeFill} stroke={c} strokeOpacity=".55" strokeWidth=".9" />
        <ellipse cx="60.8" cy="53.6" rx="6.8" ry="8.4" fill={c} opacity=".28" />
        <ellipse cx="60.8" cy="52" rx="6.8" ry="8.4" fill={eyeFill} stroke={c} strokeOpacity=".55" strokeWidth=".9" />
        <ellipse cx="37.2" cy="49.4" rx="2.2" ry="1.6" fill="#fff" opacity=".9" />
        <ellipse cx="58.8" cy="49.4" rx="2.2" ry="1.6" fill="#fff" opacity=".9" />
      </g>
    );
  }

  return (
    <g className="agent-mascot-eyes">
      <g className="agent-mascot-eye">
        {eyeShadow(39.2)}
        {eyeWhite(39.2)}
        {glint(39.2)}
      </g>
      <g className="agent-mascot-eye">
        {eyeShadow(60.8)}
        {eyeWhite(60.8)}
        {glint(60.8)}
      </g>
    </g>
  );
}

export function AgentMascot({
  role = '',
  seed = 'agente',
  config = null,
  size = 76,
  delay = 0,
  className = '',
  title,
  ...props
}) {
  const look = resolveMascot(config, role, seed);
  const { tone } = look;
  const bodyPath = SHAPES[look.shape] || SHAPES.round;
  const top = SHAPE_TOP[look.shape] ?? 14;
  // id estável por visual: bonecos iguais compartilham o mesmo gradiente,
  // bonecos diferentes nunca colidem (evita depender de useId no SSR).
  const uid = `m${hashString(`${tone.base}${tone.shade}${tone.glow}${look.shape}`).toString(36)}`;

  return (
    <svg
      viewBox="0 -22 100 126"
      width={size}
      height={size * 1.26}
      className={`agent-mascot ${className}`}
      data-expr={look.expression}
      role="img"
      aria-label={title || 'Boneco do agente'}
      style={{ '--mascot-delay': `${delay}s` }}
      {...props}
    >
      <defs>
        <radialGradient id={`m-body-${uid}`} cx="34%" cy="24%" r="86%">
          <stop offset="0%" stopColor={tone.glow} stopOpacity=".55" />
          <stop offset="16%" stopColor={tone.base} />
          <stop offset="70%" stopColor={tone.base} />
          <stop offset="100%" stopColor={tone.shade} />
        </radialGradient>
        <linearGradient id={`m-under-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="42%" stopColor={tone.shade} stopOpacity="0" />
          <stop offset="100%" stopColor={tone.shade} stopOpacity=".92" />
        </linearGradient>
        <radialGradient id={`m-eye-${uid}`} cx="38%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#F5F1E6" />
          <stop offset="100%" stopColor="#D9D2BF" />
        </radialGradient>
        <filter id={`m-blur-${uid}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        <filter id={`m-soft-${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <clipPath id={`m-clip-${uid}`}>
          <path d={bodyPath} />
        </clipPath>
      </defs>

      {/* sombra de contato */}
      <ellipse
        cx="50"
        cy="98"
        rx="27"
        ry="4"
        fill="#000"
        opacity=".55"
        filter={`url(#m-blur-${uid})`}
        className="agent-mascot-shadow"
      />

      <g className="agent-mascot-body">
        <path d={bodyPath} fill={`url(#m-body-${uid})`} />
        <g clipPath={`url(#m-clip-${uid})`}>
          <ellipse cx="50" cy="99" rx="46" ry="20" fill={tone.shade} opacity=".75" filter={`url(#m-blur-${uid})`} />
          <ellipse cx="84" cy="74" rx="17" ry="11" fill={tone.glow} opacity=".3" filter={`url(#m-blur-${uid})`} />
        </g>
        <path d={bodyPath} fill={`url(#m-under-${uid})`} opacity=".45" />
        <path d={bodyPath} fill="none" stroke={tone.glow} strokeOpacity=".38" strokeWidth="1.3" />
        <ellipse
          cx="35"
          cy="32"
          rx="13"
          ry="7.5"
          fill="#fff"
          opacity=".45"
          transform="rotate(-28 35 32)"
          filter={`url(#m-soft-${uid})`}
        />
        <ellipse cx="30" cy="29" rx="3.6" ry="2.1" fill="#fff" opacity=".85" transform="rotate(-28 30 29)" />

        {/* roupa fica dentro da silhueta */}
        <g clipPath={`url(#m-clip-${uid})`}>
          <Outfit kind={look.outfit} />
        </g>

        {/* rosto — cada expressão tem olhos, sobrancelhas e boca próprios */}
        <Brows expression={look.expression} />
        <Eyes expression={look.expression} tone={tone} eyeFill={`url(#m-eye-${uid})`} />
        <ellipse
          cx="30"
          cy="64"
          rx="5"
          ry="2.6"
          fill={tone.shade}
          opacity={look.expression === 'feliz' ? '.5' : look.expression === 'bravo' ? '.18' : '.35'}
        />
        <ellipse
          cx="70"
          cy="64"
          rx="5"
          ry="2.6"
          fill={tone.shade}
          opacity={look.expression === 'feliz' ? '.5' : look.expression === 'bravo' ? '.18' : '.35'}
        />
        <g transform={look.mustache && look.mustache !== 'none' ? 'translate(0 4.5)' : undefined}>
          <Mouth expression={look.expression} />
        </g>

        <Mustache kind={look.mustache} />
        <Glasses kind={look.glasses} />
        <Hat kind={look.hat} top={top} tone={tone} />
      </g>
    </svg>
  );
}

export default AgentMascot;