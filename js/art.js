// Flags as vector shapes, drawn on a canvas in a space `w` × 1000 with y pointing down.
import { atlas, read, thumb } from './atlas.js';
import { distance, grey, mixed, name, rgb } from './color.js';
import { clamp } from './maths.js';
import { dyer, placeEmblem } from './mixer.js';
import { Seeded, shuffled } from './random.js';

const loading = new Map();

/** The artwork of one flag. */
export function drawing(code) {
  if (!loading.has(code)) {
    const p = read(`art/${code}`).then(a => new Drawing(a));
    p.catch(() => loading.delete(code)); // so that it can be tried again
    loading.set(code, p);
  }
  return loading.get(code);
}

function css(c, alpha) {
  if (alpha === undefined || alpha === 1) return c;
  const [r, g, b] = rgb(c);
  return `rgba(${r * 255},${g * 255},${b * 255},${alpha})`;
}

class Drawing {
  constructor(art) {
    this.art = art;
    this.paths = art.paths.map(p => new Path2D(p.d));
    this.clips = (art.clips ?? []).map(c => new Path2D(c.d));
  }

  clip(ctx, i) {
    for (const c of this.art.paths[i].c ?? []) ctx.clip(this.clips[c], this.art.clips[c].eo ? 'evenodd' : 'nonzero');
  }

  /** `only` limits which shapes are drawn. `recolor(i, colour)` can swap any colour, or leave a shape out with null. */
  draw(ctx, { only, recolor } = {}) {
    this.art.paths.forEach((s, i) => {
      if (only && !only.has(i)) return;
      const own = c => c && (recolor ? recolor(i, c) : c), f = own(s.f), k = own(s.s), rule = s.eo ? 'evenodd' : 'nonzero';
      ctx.save();
      this.clip(ctx, i);
      const fill = () => {
        if (!f) return;
        if (s.g && f === s.f) return gradient(ctx, s.g, this.paths[i], rule, this.art);
        ctx.fillStyle = css(f, s.fa);
        ctx.fill(this.paths[i], rule);
      };
      const stroke = () => {
        if (!k) return;
        pen(ctx, s);
        ctx.strokeStyle = css(k, s.sa);
        ctx.stroke(this.paths[i]);
      };
      if (s.sf) { stroke(); fill(); } else { fill(); stroke(); }
      ctx.restore();
    });
  }
}

function pen(ctx, s) {
  ctx.lineWidth = s.w ?? 1;
  ctx.lineCap = s.lc ?? 'butt';
  ctx.lineJoin = s.lj ?? 'miter';
  ctx.miterLimit = s.ml ?? 4;
}

function gradient(ctx, g, path, rule, art) {
  const paint = g.l ? ctx.createLinearGradient(...g.l) : ctx.createRadialGradient(g.r[3], g.r[4], 0, g.r[0], g.r[1], g.r[2]);
  for (const [at, c, a] of g.st) paint.addColorStop(clamp(at), css(c, a));
  ctx.save();
  ctx.clip(path, rule);
  // Fill the whole flag, seen from inside the gradient's own space.
  const back = new DOMMatrix(g.m).inverse();
  const at = [[0, 0], [art.w, 0], [0, art.h], [art.w, art.h]].map(([x, y]) => back.transformPoint({ x, y }));
  const xs = at.map(p => p.x), ys = at.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
  ctx.transform(...g.m);
  ctx.fillStyle = paint;
  ctx.fillRect(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
  ctx.restore();
}

/** Everything but the picked part goes quiet. */
export function pickOut(part) {
  const hit = new Set(part.paths), colours = part.colors && new Set(part.colors);
  return (i, c) => hit.has(i) && (!colours || colours.has(c)) ? c : mixed(grey(c), '#ccdbe6', 0.82);
}

/** An invented flag, ready to draw at any size: { w, h, draw(ctx) }. */
export async function compose(r) {
  const [base, source] = await Promise.all([drawing(r.layout), r.emblem && drawing(r.emblem)]);
  const { w, h, emblem = [] } = base.art, to = dyer(r), field = new Set(base.paths.keys());
  for (const i of emblem) field.delete(i);
  const drawField = ctx => base.draw(ctx, { only: field, recolor: (_, c) => to(c) });
  const box = source?.art.motifBox;
  if (!box) return { w, h, draw: drawField };
  const at = placeEmblem(r, base.art, box), motif = new Set(source.art.motif);
  return { w, h, draw(ctx) {
    drawField(ctx);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(at.scale, at.scale);
    ctx.translate(-box[0] - box[2] / 2, -box[1] - box[3] / 2);
    source.draw(ctx, { only: motif, recolor: at.tint && (() => at.tint) });
    ctx.restore();
  } };
}

/** A canvas `width` pixels across with something drawn in a space w × h. */
export function picture({ w, h, draw }, width) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round(width * h / w);
  const ctx = c.getContext('2d');
  ctx.scale(c.width / w, c.height / h);
  draw(ctx);
  return c;
}

/** A picture from a file, once it is ready to be drawn. */
export async function photo(src) {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}

const seedOf = (text, start) => [...new TextEncoder().encode(text)].reduce((h, b) => (h * 31n + BigInt(b)) & ((1n << 64n) - 1n), start);
/** What a painted flag is a painting of. */
export const cloth = {
  country: code => ({ key: code, seed: seedOf(code, 7n), image: () => photo(thumb(code)) }),
  design: r => ({
    key: JSON.stringify(r),
    seed: seedOf(r.layout + r.colours + (r.emblem ?? ''), 11n),
    image: async () => picture(await compose(r), 512),
  }),
  /** White cloth with nothing on it, for when showing a flag would give away the answer. */
  blank: {
    key: 'blank',
    seed: 3n,
    image: async () => picture({ w: 3, h: 2, draw(c) { c.fillStyle = '#fff'; c.fillRect(0, 0, 3, 2); } }, 48),
  },
};

// Colouring

const BLANK = '#d9e0e8', OUTLINE = '#73808c';
const decoys = ['#ce1126', '#ffffff', '#000000', '#009b3a', '#fcd116', '#0038a8', '#5eb6e4', '#ff7900', '#7b1634', '#003d1f'];

/** Outer bounds of a path, from its numbers. */
function bounds(d, pad) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, i = 0;
  for (const [n] of d.matchAll(/-?[\d.]+/g)) {
    const v = Number(n);
    if (i++ % 2) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); } else { x0 = Math.min(x0, v); x1 = Math.max(x1, v); }
  }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

/** A flag turned into a colouring sheet: which area is under a finger, and how it looks half done. */
export class PaintSheet {
  constructor(d) {
    this.drawing = d;
    this.regions = d.art.regions;
    this.w = d.art.w;
    this.h = d.art.h;
    const whole = new Map(), split = new Map();
    this.regions.forEach((r, k) => {
      for (const p of r.paths) {
        if (r.sub === undefined) whole.set(p, k); else split.set(p, (split.get(p) ?? new Map()).set(r.sub, k));
      }
    });
    this.pieces = d.art.paths.flatMap((s, i) => {
      const rule = s.eo ? 'evenodd' : 'nonzero', pad = s.s ? (s.w ?? 1) * 2 : 0;
      const piece = (region, path, d) => ({ shape: i, s, region, path, fill: !!s.f, stroke: !!s.s, rule, box: bounds(d, pad) });
      if (!split.has(i)) return [piece(whole.get(i), d.paths[i], s.d)];
      return s.d.split(/(?=M)/).map((sub, k) => ({ ...piece(split.get(i).get(k), new Path2D(sub), sub), fill: true, stroke: false }));
    });
    this.probe = document.createElement('canvas').getContext('2d');
  }

  exact(x, y) {
    const { probe, drawing: { art, clips } } = this;
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i], b = p.box;
      if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
      let hit = p.fill && probe.isPointInPath(p.path, x, y, p.rule);
      if (!hit && p.stroke) { pen(probe, p.s); hit = probe.isPointInStroke(p.path, x, y); }
      if (hit && (p.s.c ?? []).every(c => probe.isPointInPath(clips[c], x, y, art.clips[c].eo ? 'evenodd' : 'nonzero'))) return p.region ?? null;
    }
    return null;
  }

  /** Topmost paintable area at a point, forgiving small misses. */
  regionAt(x, y, slop = 26) { return this.nearest(x, y, Math.min(slop, this.spots.grab)); }

  nearest(x, y, slop) {
    const { regions } = this, hit = this.exact(x, y);
    if (hit !== null && regions[hit].area < 0.09) return hit;
    // A nearby small area (a star, a thin stripe) wins over the big field around it.
    for (const ring of [slop * 0.5, slop]) {
      let best = null;
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6, r = this.exact(x + ring * Math.cos(a), y + ring * Math.sin(a));
        if (r !== null && regions[r].area < 0.03 && (best === null || regions[r].area < regions[best].area)) best = r;
      }
      if (best !== null) return best;
    }
    return hit;
  }

  /** The roomiest point of every area, and how far a small area may reach for a tap without hiding its background. */
  get spots() {
    if (this.found) return this.found;
    const W = 66, H = 44, sx = this.w / W, sy = this.h / H, spot = (x, y) => [(x + 0.5) * sx, (y + 0.5) * sy];
    const map = Array.from({ length: W * H }, (_, i) => this.exact(...spot(i % W, Math.floor(i / W))) ?? -1);
    const room = new Float64Array(W * H);
    const near = (x, y, dx, dy) => {
      const nx = x + dx, ny = y + dy, step = Math.hypot(dx * sx, dy * sy);
      return nx < 0 || ny < 0 || nx >= W || ny >= H || map[ny * W + nx] !== map[y * W + x] ? step / 2 : room[ny * W + nx] + step;
    };
    // Once down the map and once back up, so that each place has heard from all round it.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      room[y * W + x] = Math.min(near(x, y, -1, 0), near(x, y, 0, -1), near(x, y, -1, -1), near(x, y, 1, -1));
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      room[y * W + x] = Math.min(room[y * W + x], near(x, y, 1, 0), near(x, y, 0, 1), near(x, y, 1, 1), near(x, y, -1, 1));
    }

    const anchors = this.regions.map((_, r) => {
      let best = -1;
      map.forEach((m, i) => { if (m === r && (best < 0 || room[i] >= room[best])) best = i; });
      if (best >= 0) return spot(best % W, Math.floor(best / W));
      // Too small for the map: look closely inside its own outline.
      const boxes = this.pieces.filter(p => p.region === r).map(p => p.box);
      for (const b of boxes) for (const n of [5, 15, 45]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const p = [b.x0 + (x + 0.5) / n * (b.x1 - b.x0), b.y0 + (y + 0.5) / n * (b.y1 - b.y0)];
        if (this.exact(...p) === r) return p;
      }
      return boxes.length ? [(boxes[0].x0 + boxes[0].x1) / 2, (boxes[0].y0 + boxes[0].y1) / 2] : [0, 0];
    });
    let grab = this.w * 0.04;
    while (grab > this.w * 0.002 && anchors.some((a, r) => this.nearest(...a, grab) !== r)) grab *= 0.7;
    return this.found = { anchors, grab };
  }

  /** `paint` maps an area to the player's colour for it. */
  draw(ctx, paint = new Map()) {
    for (const p of this.pieces) {
      const { s } = p, own = p.region !== undefined;
      // Detail too fine to colour is printed on the sheet in grey.
      const colour = own ? paint.get(p.region) ?? BLANK : mixed(grey(s.f ?? s.s ?? BLANK), BLANK, 0.55);
      ctx.save();
      this.drawing.clip(ctx, p.shape);
      if (p.fill) { ctx.fillStyle = colour; ctx.fill(p.path, p.rule); }
      if (p.stroke) {
        pen(ctx, s);
        const w = ctx.lineWidth;
        if (own && !p.fill) { ctx.lineWidth = w + 3; ctx.strokeStyle = OUTLINE; ctx.stroke(p.path); ctx.lineWidth = Math.max(0.5, w - 3); }
        // An outline in a second colour stays neutral, or it would give the answer away.
        ctx.strokeStyle = p.fill && distance(s.f, s.s) > 0.25 ? OUTLINE : colour;
        ctx.stroke(p.path);
      }
      if (own && p.fill) { ctx.lineWidth = 3; ctx.lineJoin = 'miter'; ctx.strokeStyle = OUTLINE; ctx.stroke(p.path); }
      ctx.restore();
    }
  }

  /** True colours plus believable wrong ones, scrambled. */
  palette(seed) {
    const rng = new Seeded(seed), out = [...new Set(this.regions.map(r => r.color))], goal = Math.max(6, out.length + 2);
    for (const c of shuffled(decoys, rng)) if (out.length < goal && out.every(o => distance(o, c) > 0.55)) out.push(c);
    return shuffled(out, rng);
  }
}

/** Describes a flag for screen readers without naming the country. */
export function describe(code) {
  const kit = atlas.kit[code], names = [...new Set(kit.palette.map(name))];
  return `Flag in ${new Intl.ListFormat('en').format(names)}${kit.motif ? ', with an emblem' : ''}`;
}
