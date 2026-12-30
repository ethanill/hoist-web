// Colours are kept as they are in the flag files: "#ce1126".
const cache = new Map();

/** [r, g, b], each 0...1. */
export function rgb(hex) {
  let c = cache.get(hex);
  if (!c) {
    const v = parseInt(hex.slice(1), 16);
    c = [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
    cache.set(hex, c);
  }
  return c;
}

const hex = (r, g, b) => '#' + [r, g, b].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');

export function luminance(c) {
  const [r, g, b] = rgb(c).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** How different two colours look, 0 to about 3. */
export function distance(a, b) {
  const p = rgb(a), q = rgb(b), m = (p[0] + q[0]) / 2, dr = p[0] - q[0], dg = p[1] - q[1], db = p[2] - q[2];
  return Math.sqrt((2 + m) * dr * dr + 4 * dg * dg + (3 - m) * db * db);
}

export function name(c) {
  if (c === '#f2a800') return 'orange'; // Armenia's apricot, which measures as yellow
  const [r, g, b] = rgb(c), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, s = hi === 0 ? 0 : d / hi;
  if (hi < 0.18) return 'black';
  if (s < 0.12) return hi > 0.85 ? 'white' : hi < 0.25 ? 'black' : 'grey';
  let h = hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  h = (h * 60 + 360) % 360;
  if (h >= 14 && h < 44 && hi < 0.68) return 'brown';
  if (h >= 14 && h < 39) return 'orange';
  if (h >= 39 && h < 68) return 'yellow';
  if (h >= 68 && h < 178) return 'green';
  if (h >= 178 && h < 255) return 'blue';
  if (h >= 255 && h < 335) return 'purple';
  return 'red';
}

/** Names for a set of colours, with the shade added where two would otherwise sound the same. */
export function names(colours) {
  const out = new Map();
  const kinds = Map.groupBy ? Map.groupBy(colours, name) : colours.reduce((m, c) => m.set(name(c), [...(m.get(name(c)) ?? []), c]), new Map());
  for (const [kind, all] of kinds) {
    const shades = [...all].sort((a, b) => luminance(a) - luminance(b)), n = shades.length;
    const called = i => n === 1 ? kind : i === 0 ? `dark ${kind}` : i === n - 1 ? `light ${kind}` : n === 3 ? kind : `${kind}, shade ${i + 1} of ${n}`;
    shades.forEach((c, i) => out.set(c, called(i)));
  }
  return out;
}

export function grey(c) {
  const [r, g, b] = rgb(c), y = 0.299 * r + 0.587 * g + 0.114 * b;
  return hex(y, y, y);
}

export function mixed(a, b, t) {
  const p = rgb(a), q = rgb(b);
  return hex(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
}
