/**
 * Configuração visual dos bonecos de agente.
 * Puro JS (sem JSX) para servir tanto o componente quanto a validação da API.
 */

export const MASCOT_SHAPES = [
  { id: 'round', label: 'Redondo' },
  { id: 'tall', label: 'Alto' },
  { id: 'wide', label: 'Largo' },
  { id: 'diamond', label: 'Losango' },
  { id: 'drop', label: 'Gota' },
];

export const MASCOT_SHAPE_PATHS = {
  round: 'M50 13 C 71 13 87 31 87 52 C 87 74 72 88 50 88 C 28 88 13 74 13 52 C 13 31 29 13 50 13 Z',
  tall: 'M50 10 C 66 10 78 26 78 46 C 78 68 68 92 50 92 C 32 92 22 68 22 46 C 22 26 34 10 50 10 Z',
  wide: 'M50 19 C 75 19 91 33 91 54 C 91 76 74 87 50 87 C 26 87 9 76 9 54 C 9 33 25 19 50 19 Z',
  diamond: 'M50 9 C 63 9 91 37 91 50 C 91 63 63 91 50 91 C 37 91 9 63 9 50 C 9 37 37 9 50 9 Z',
  drop: 'M50 9 C 62 9 79 30 81 48 C 84 68 70 90 50 90 C 30 90 16 68 19 48 C 21 30 38 9 50 9 Z',
};

// topo de cada silhueta — âncora do chapéu
export const MASCOT_SHAPE_TOP = { round: 14, tall: 11, wide: 20, diamond: 10, drop: 10 };

export const MASCOT_COLORS = [
  { id: 'mauve', label: 'Lilás', hex: '#D8C3D5' },
  { id: 'rose', label: 'Rosa', hex: '#E79A93' },
  { id: 'blue', label: 'Azul', hex: '#9CC0E4' },
  { id: 'sage', label: 'Sálvia', hex: '#B9DFC0' },
  { id: 'amber', label: 'Âmbar', hex: '#E7D7A1' },
  { id: 'bone', label: 'Marfim', hex: '#E6DECB' },
  { id: 'lilac', label: 'Lavanda', hex: '#BDB2E8' },
  { id: 'mint', label: 'Menta', hex: '#8FDCC8' },
  { id: 'peach', label: 'Pêssego', hex: '#F0BFA0' },
  { id: 'slate', label: 'Ardósia', hex: '#A9B4C2' },
];

export const MASCOT_HATS = [
  { id: 'none', label: 'Sem chapéu' },
  { id: 'cap', label: 'Boné' },
  { id: 'tophat', label: 'Cartola' },
  { id: 'beanie', label: 'Gorro' },
  { id: 'crown', label: 'Coroa' },
  { id: 'cowboy', label: 'Caubói' },
];

export const MASCOT_MUSTACHES = [
  { id: 'none', label: 'Sem bigode' },
  { id: 'handlebar', label: 'Bigode' },
  { id: 'walrus', label: 'Bigodão' },
  { id: 'pencil', label: 'Fino' },
];

export const MASCOT_OUTFITS = [
  { id: 'none', label: 'Sem roupa' },
  { id: 'shirt', label: 'Camisa' },
  { id: 'tie', label: 'Gravata' },
  { id: 'scarf', label: 'Cachecol' },
  { id: 'overalls', label: 'Jardineira' },
  { id: 'hoodie', label: 'Moletom' },
];

export const MASCOT_GLASSES = [
  { id: 'none', label: 'Sem óculos' },
  { id: 'round', label: 'Redondo' },
  { id: 'sun', label: 'Escuro' },
  { id: 'monocle', label: 'Monóculo' },
];

export const MASCOT_EXPRESSIONS = [
  { id: 'neutro', label: 'Neutro' },
  { id: 'feliz', label: 'Feliz' },
  { id: 'bravo', label: 'Bravo' },
  { id: 'triste', label: 'Triste' },
  { id: 'debochado', label: 'Debochado' },
  { id: 'surpreso', label: 'Surpreso' },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

const PALETTES = {
  bone: { base: '#E6DECB', shade: '#AFA48A', glow: '#FFFBF0' },
  sage: { base: '#A6D8AE', shade: '#679B71', glow: '#EEFFF2' },
  amber: { base: '#E5CE86', shade: '#A88F45', glow: '#FFF8DF' },
  blue: { base: '#9CC0E4', shade: '#5C84AC', glow: '#EDF6FF' },
  rose: { base: '#E79A93', shade: '#AD5F58', glow: '#FFEEEB' },
  mauve: { base: '#CBA3C8', shade: '#8B6588', glow: '#FDF2FB' },
};

// tons que só existem como preset ganham paleta derivada da própria cor
for (const preset of MASCOT_COLORS) {
  if (!PALETTES[preset.id]) PALETTES[preset.id] = toneFromHex(preset.hex);
}

const ROLE_LOOK = [
  { test: /l[ií]der|orquestr|coord|chief|chefe|leader/i, shape: 'round', color: 'mauve' },
  { test: /narra|voz|voice|audio|speech|[aá]udio/i, shape: 'tall', color: 'rose' },
  { test: /edit|v[ií]deo|timeline|montagem/i, shape: 'wide', color: 'blue' },
  { test: /thumb|imagem|image|art|design|visual/i, shape: 'diamond', color: 'sage' },
  { test: /seo|an[aá]lise|analy|search|dados|data/i, shape: 'drop', color: 'amber' },
];

const FALLBACKS = [
  { shape: 'round', color: 'mauve' },
  { shape: 'tall', color: 'rose' },
  { shape: 'wide', color: 'blue' },
  { shape: 'diamond', color: 'sage' },
  { shape: 'drop', color: 'amber' },
];

export function hashString(input) {
  let h = 0;
  const value = String(input || 'agente');
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.min(100, Math.max(0, s)) / 100;
  const light = Math.min(100, Math.max(0, l)) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let rgb;
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return `#${rgb.map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Deriva sombra e brilho a partir de uma cor base, mantendo o volume do blob. */
export function toneFromHex(hex) {
  const safe = HEX_RE.test(hex || '') ? hex : '#D8C3D5';
  const { h, s, l } = hexToHsl(safe);
  return {
    base: safe.toUpperCase(),
    shade: hslToHex(h, s + 6, Math.max(10, l - 30)),
    glow: hslToHex(h, Math.max(0, s - 6), Math.min(98, l + 22)),
  };
}

export function toneFor(colorId, fallbackHex) {
  if (colorId && PALETTES[colorId]) return PALETTES[colorId];
  if (colorId && HEX_RE.test(colorId)) return toneFromHex(colorId);
  const preset = MASCOT_COLORS.find(c => c.id === colorId);
  if (preset) return toneFromHex(preset.hex);
  return toneFromHex(fallbackHex || '#D8C3D5');
}

/** Olhar padrão derivado do papel do agente. */
export function defaultLook(role, seed) {
  const match = ROLE_LOOK.find(entry => entry.test.test(role || ''));
  if (match) return { shape: match.shape, color: match.color };
  return FALLBACKS[hashString(seed) % FALLBACKS.length];
}

/** Normaliza o que vem do banco/API. Campos vazios caem no padrão do papel. */
export function resolveMascot(config, role, seed) {
  const base = defaultLook(role, seed);
  const raw = config && typeof config === 'object' ? config : {};
  const shape = MASCOT_SHAPES.some(s => s.id === raw.shape) ? raw.shape : base.shape;
  const color = typeof raw.color === 'string' && (PALETTES[raw.color] || HEX_RE.test(raw.color)) ? raw.color : base.color;
  return {
    shape,
    color,
    tone: toneFor(color, undefined),
    hat: MASCOT_HATS.some(h => h.id === raw.hat) ? raw.hat : 'none',
    mustache: MASCOT_MUSTACHES.some(m => m.id === raw.mustache) ? raw.mustache : 'none',
    glasses: MASCOT_GLASSES.some(g => g.id === raw.glasses) ? raw.glasses : 'none',
    outfit: MASCOT_OUTFITS.some(o => o.id === raw.outfit) ? raw.outfit : 'none',
    expression: MASCOT_EXPRESSIONS.some(e => e.id === raw.expression) ? raw.expression : 'neutro',
  };
}

/** Sanitiza antes de gravar. Devolve string JSON ou null. */
export function serializeMascotConfig(input) {
  if (!input || typeof input !== 'object') return null;
  const raw = input;
  const out = {};
  if (MASCOT_SHAPES.some(s => s.id === raw.shape)) out.shape = raw.shape;
  if (typeof raw.color === 'string' && (PALETTES[raw.color] || HEX_RE.test(raw.color))) out.color = raw.color;
  if (MASCOT_HATS.some(h => h.id === raw.hat)) out.hat = raw.hat;
  if (MASCOT_MUSTACHES.some(m => m.id === raw.mustache)) out.mustache = raw.mustache;
  if (MASCOT_GLASSES.some(g => g.id === raw.glasses)) out.glasses = raw.glasses;
  if (MASCOT_OUTFITS.some(o => o.id === raw.outfit)) out.outfit = raw.outfit;
  if (MASCOT_EXPRESSIONS.some(e => e.id === raw.expression)) out.expression = raw.expression;
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

export function parseMascotConfig(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** Escolhe um visual completo de forma determinística a partir do agente. */
export function autoMascotConfig(seed, index = 0, salt = 0) {
  const h = hashString(`${seed}:${index}:${salt}`);
  const i = Math.abs(index);

  // formato e cor giram pela posição, então agentes vizinhos nunca repetem
  const shape = MASCOT_SHAPES[i % MASCOT_SHAPES.length].id;
  const color = MASCOT_COLORS[(i * 3 + (h >>> 4)) % MASCOT_COLORS.length].id;

  const moods = ['neutro', 'feliz', 'feliz', 'neutro', 'debochado', 'surpreso', 'bravo', 'triste', 'debochado', 'feliz'];
  const expression = moods[(h >>> 8) % moods.length];

  const hatPool = MASCOT_HATS.filter(x => x.id !== 'none');
  const mustachePool = MASCOT_MUSTACHES.filter(x => x.id !== 'none');
  const outfitPool = MASCOT_OUTFITS.filter(x => x.id !== 'none');
  const glassPool = MASCOT_GLASSES.filter(
    x => x.id !== 'none' && !(x.id === 'sun' && ['feliz', 'triste', 'surpreso', 'bravo'].includes(expression))
  );

  return {
    shape,
    color,
    expression,
    hat: (h >>> 12) % 10 < 4 ? hatPool[(h >>> 14) % hatPool.length].id : 'none',
    mustache: (h >>> 16) % 10 < 2 ? mustachePool[(h >>> 18) % mustachePool.length].id : 'none',
    glasses: (h >>> 20) % 10 < 3 ? glassPool[(h >>> 22) % glassPool.length].id : 'none',
    outfit: (h >>> 24) % 10 < 5 ? outfitPool[(h >>> 26) % outfitPool.length].id : 'none',
  };
}
