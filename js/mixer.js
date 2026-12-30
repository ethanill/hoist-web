// Builds new flags out of the parts of real ones. The same rules as Mixer.swift.
// A design is { layout, colours, emblem, turn }: whose stripes, whose colours, whose emblem, and how the colours are dealt.
import { atlas, country } from './atlas.js';
import { chance, pick, Seeded, shuffled } from './random.js';
import { contrast, distance, luminance, rgb } from './color.js';

const W = 96, H = 64;
const fields = new Map();

/** The field of a real flag as [colour or null] for each cell of a 96 × 64 map. */
function field(code) {
  if (!fields.has(code)) {
    const { colours, map } = atlas.fields[code], cells = [];
    for (const [, k, n] of map.matchAll(/([a-z.])(\d*)/g)) {
      const c = k === '.' ? null : colours[k.charCodeAt(0) - 97];
      for (let i = Number(n || 1); i > 0; i--) cells.push(c);
    }
    fields.set(code, cells);
  }
  return fields.get(code);
}

/** Field colours of the layout, and what each becomes in the borrowed palette. */
export function dye(r) {
  const dealt = shuffled(atlas.kit[r.colours].palette, new Seeded(r.turn));
  return atlas.kit[r.layout].field.map((from, i) => ({ from, to: dealt[i % dealt.length] }));
}

export function dyer(r) {
  const pairs = dye(r), known = new Map();
  return c => {
    if (!known.has(c)) known.set(c, pairs.reduce((a, b) => distance(b.from, c) < distance(a.from, c) ? b : a).to);
    return known.get(c);
  };
}

function dyedField(r) {
  const to = dyer(r);
  return field(r.layout).map(c => c && to(c));
}

/** True when a person would call the two the same flag, allowing for slightly different shades. */
function looksLike(a, b) {
  let off = 0;
  for (let i = 0; i < a.length; i += 7) {
    if (a[i] === b[i]) continue;
    const p = a[i] ? rgb(a[i]) : [0, 0, 0], q = b[i] ? rgb(b[i]) : [0, 0, 0];
    if (p.some((x, k) => Math.abs(x - q[k]) * 255 > 70) && ++off > Math.floor(W * H / 175)) return false;
  }
  return true;
}

/** The country whose real flag this design turns out to be, if any. */
export function realFlag(r) {
  // With no emblem, any country can turn up from any layout: Malawi's stripes without the sun are also
  // Hungary's. A flag that has only lost its emblem is not a new flag either.
  const mine = dyedField(r);
  return (r.emblem ? [r.emblem] : atlas.countries.map(c => c.code)).find(code => looksLike(field(code), mine)) ?? null;
}

let layouts, emblems;

/** One deal of the cards, with no check on what comes out. `locked` holds the parts to keep. */
export function deal(old, locked = new Set(), rng = chance) {
  const { kit } = atlas;
  if (!layouts) {
    // Grouped so that forty plain tricolours count as one choice, not forty.
    const groups = new Map();
    for (const code of Object.keys(kit).sort()) groups.set(kit[code].layout, [...(groups.get(kit[code].layout) ?? []), code]);
    layouts = [...groups].sort((a, b) => a[0] - b[0]).map(g => g[1]);
    emblems = Object.keys(kit).filter(c => kit[c].motif > 0).sort();
  }
  const r = { ...(old ?? { layout: 'no', colours: 'jm', emblem: null, turn: 0 }) };
  if (!locked.has('layout')) r.layout = pick(pick(layouts, rng), rng);
  if (!locked.has('colours')) {
    const need = kit[r.layout].field.length;
    r.colours = pick(Object.keys(kit).filter(c => kit[c].palette.length >= Math.min(Math.max(need, 2), 5)).sort(), rng);
  }
  if (!locked.has('emblem')) r.emblem = kit[r.layout].field.length >= 2 && rng.below(6) === 0 ? null : pick(emblems, rng);
  r.turn = rng.below(10000);
  return r;
}

export function shuffle(old, locked) {
  let r = deal(old, locked);
  // Stripes from France in the colours of Ireland are just Ireland. Deal again.
  for (let i = 0; i < 30 && realFlag(r) !== null; i++) r = deal(old, locked);
  return r;
}

/** Open on a flag with an emblem: it shows off the idea. */
export function first() {
  for (;;) {
    const r = deal(null);
    if (r.emblem && realFlag(r) === null) return r;
  }
}

/** Where the emblem goes, how much to scale it, and the one colour to print it in, if it needs one.
    `art` is the layout's artwork and `box` the emblem's own bounds there: x, y, width, height. */
export function placeEmblem(r, art, box) {
  const cells = dyedField(r), w = art.w, h = art.h;
  // The commonest colour inside a rectangle, and the share of it that colour covers.
  const main = ([x, y, rw, rh]) => {
    const x0 = Math.max(0, Math.trunc(x / w * W)), x1 = Math.min(W - 1, Math.trunc((x + rw) / w * W));
    const y0 = Math.max(0, Math.trunc(y / h * H)), y1 = Math.min(H - 1, Math.trunc((y + rh) / h * H));
    const tally = new Map();
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const c = cells[j * W + i]; if (c) tally.set(c, (tally.get(c) ?? 0) + 1); }
    if (!tally.size) return { colour: '#ffffff', share: 0 };
    const [colour, n] = [...tally].reduce((a, b) => b[1] > a[1] || (b[1] === a[1] && b[0] > a[0]) ? b : a);
    return { colour, share: n / ((x1 - x0 + 1) * (y1 - y0 + 1)) };
  };

  let slot, ground;
  if (art.box) {
    // The layout's own emblem position, if it has one.
    const [ox, oy, ow, oh] = art.box, sw = Math.min(Math.max(ow, h * 0.3), w * 0.6), sh = Math.min(Math.max(oh, h * 0.3), h * 0.72);
    const inside = (v, size, room) => Math.min(Math.max(v, 0), Math.max(0, room - size));
    slot = [inside(ox + ow / 2 - sw / 2, sw, w), inside(oy + oh / 2 - sh / 2, sh, h), sw, sh];
    ground = main(slot).colour;
  } else {
    // Otherwise whichever of the usual places has the calmest background.
    // Places for an emblem: the middle, across and down, its size, and how much it is liked.
    const places = [
      [0.5, 0.5, 0.52, 0.12], [0.5, 0.5, 0.32, 0.10], [0.2, 0.5, 0.32, 0.06], [0.22, 0.24, 0.34, 0.04],
      [0.72, 0.5, 0.42, 0.02], [0.74, 0.26, 0.3, 0], [0.74, 0.74, 0.3, 0]];
    const spots = places.map(([x, y, s, like]) => {
      const at = [w * x - h * s * 0.6, h * y - h * s / 2, h * s * 1.2, h * s], m = main(at);
      return { at, ground: m.colour, score: m.share + like };
    });
    const best = spots.reduce((a, b) => b.score >= a.score ? b : a);
    slot = best.at;
    ground = best.ground;
  }

  // A one-colour emblem takes a colour from the borrowed palette that shows up on its background.
  let tint = null;
  if (atlas.kit[r.emblem].motif === 1) {
    const used = new Set(dye(r).map(d => d.to)), worth = c => contrast(c, ground) * (used.has(c) ? 1 : 1.15);
    const top = [...atlas.kit[r.colours].palette].sort((a, b) => worth(b) - worth(a))[0];
    tint = top && contrast(top, ground) >= 1.7 ? top : luminance(ground) > 0.35 ? '#000000' : '#ffffff';
  }
  return { x: slot[0] + slot[2] / 2, y: slot[1] + slot[3] / 2, scale: Math.min(slot[2] / box[2], slot[3] / box[3]), tint };
}

// Words

const skip = new Set([
  'the', 'of', 'and', 'saint', 'north', 'south', 'new', 'united', 'republic', 'dr', 'côte', "d'ivoire", 'central', 'san', 'el', 'são',
  'states', 'city', 'arab'
]);

/** The one telling word of a country's name. */
function stem(code) {
  // These endings join up into words nobody wants on a flag.
  const safe = { me: 'Montene', cv: 'Verde', tm: 'Turkmen' }[code];
  if (safe) return safe;
  const words = country(code).spokenName.split(/[ -]/).filter(Boolean);
  return words.find(w => !skip.has(w.toLowerCase()) && w.length > 3) ?? words.at(-1);
}

/** Joins the front of one name to the back of another: Norway and Jamaica make Noraica. */
function blend(front, back) {
  const vowel = c => 'aeiouyáéíóúàèìòùâêîôûãõäëïöü'.includes(c.toLowerCase());
  const a = [...stem(front)], b = [...stem(back)];
  let from = b.findIndex((c, i) => i >= Math.floor(b.length * 2 / 5) && vowel(c));
  if (from < 0) from = Math.floor(b.length / 2);
  const end = b.slice(from).join('').toLowerCase();
  const safe = { ne: 'Niger', ng: 'Niger', mh: 'Marsh', hr: 'Croat', es: 'Spani' }[front];
  if (safe) return safe + end;
  let cut = Math.max(2, Math.floor((a.length + 1) / 2));
  while (cut > 2 && vowel(a[cut - 1])) cut--;
  if (vowel(a[cut - 1]) && cut < a.length && !vowel(a[cut])) cut++;
  return a.slice(0, cut).join('') + end;
}

let taken;

/** A made-up country name from two of the donors, never the name of a real country. */
export function nameOf(r) {
  taken ??= new Set(atlas.countries.flatMap(c => [c.name, c.spokenName, ...c.spokenName.split(/[ -]/)]));
  const e = r.emblem ?? r.colours;
  const names = [[r.layout, e], [r.layout, r.colours], [r.colours, r.layout], [e, r.layout]].map(p => blend(...p));
  return names.find(n => !taken.has(n)) ?? stem(r.layout) + 'land';
}

/** What the borrowed parts stand for on the flags they came from. */
export function meanings(r) {
  const used = dye(r).map(d => d.to), inUse = p => p.colors?.some(c => used.some(u => distance(u, c) < 0.25));
  const out = country(r.colours).parts.filter(inUse).map(p => ({ source: r.colours, title: p.title, text: p.text }));
  const p = r.emblem && country(r.emblem).parts.find(p => !p.colors && p.paths.length);
  return p ? [{ source: r.emblem, title: p.title, text: p.text }, ...out] : out;
}
