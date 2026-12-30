// A place where a painted flag flaps in the wind. Show another and the old one blows away as the new one is painted.
// Decoration only: the accurate flag is always shown elsewhere, and screen readers skip these.
import { clamp } from './maths.js';
import { FAR, painter } from './painter.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), night = matchMedia('(prefers-color-scheme: dark)');
export const still = () => calm.matches;
const live = new Set();
let running = 0, last = 0;

function tick(now) {
  // A page that takes a moment to load slows the brush. It must not make it jump.
  const dt = Math.min((now - (last || now)) / 1000, 1 / 15);
  last = now;
  for (const s of live) s.step(dt);
  running = live.size ? requestAnimationFrame(tick) : 0;
  if (!running) last = 0;
}
function wake(stage) {
  live.add(stage);
  if (!running) running = requestAnimationFrame(tick);
}
for (const m of [calm, night]) m.addEventListener('change', () => document.querySelectorAll('canvas.stage').forEach(c => wake(c.stage)));

const ease = x => { x = clamp(x); return x * x * (3 - 2 * x) * 0.6 + x * 0.4; };

export class Stage {
  constructor({ className = '', margin = 16, brushTime = 0.75, blowTime = 0.5, hang } = {}) {
    this.el = document.createElement('canvas');
    this.el.className = `stage ${className}`;
    this.el.setAttribute('aria-hidden', 'true');
    this.el.stage = this;
    Object.assign(this, { margin, brushTime, blowTime, flying: [], wanted: null });
    // Where the cloth hangs. The last of the paint drifts about a quarter as far again.
    this.hang = hang ?? ((w, h, aspect) => {
      const tall = Math.min(h * 0.72, w * 0.72 / aspect);
      return { x: w * 0.045, y: h * 0.5 - tall * 0.46, width: tall * aspect, height: tall };
    });
    new ResizeObserver(() => { if (this.flying.length) wake(this); }).observe(this.el);
  }

  /** Paints a flag, first letting go of the one that is there. Null just lets go. */
  async show(cloth) {
    if ((cloth?.key ?? null) === (this.wanted?.key ?? null)) return;
    this.wanted = cloth;
    const had = this.flying.some(f => f.leaving === null);
    for (const f of this.flying) f.leaving ??= 0;
    wake(this);
    if (!cloth) return;
    let image;
    try { image = await cloth.image(); } catch { return; } // offline, and never seen before
    if (this.wanted !== cloth) return;
    if (still()) this.clear();
    this.flying.push({ image, seed: cloth.seed, paint: null, age: had && !still() ? -0.16 : 0, leaving: null });
    wake(this);
  }

  clear() { for (const f of this.flying) this.drop(f); this.flying = []; }
  drop(f) { if (f.paint && !f.paint.painter.lost) f.paint.painter.release(f.paint); f.paint = null; }

  step(dt) {
    const { el } = this, w = el.clientWidth, h = el.clientHeight;
    if (!el.isConnected || !w || !h) { live.delete(this); if (!el.isConnected) this.clear(); return; }
    const box = el.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight || box.right < 0 || getComputedStyle(el).visibility === 'hidden') return;
    const p = painter(), quiet = still();
    if (!p) { live.delete(this); return; }

    for (const f of this.flying) { f.age += dt; if (f.leaving !== null) f.leaving += dt; }
    this.flying = this.flying.filter(f => f.leaving === null || (!quiet && f.leaving < this.blowTime) || void this.drop(f));

    // Brush strokes do not need the last bit of sharpness, and phones are glad to be spared it.
    const scale = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * scale), H = Math.round(h * scale);
    if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
    const ctx = this.ctx ??= el.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    if (this.flying.length) {
      p.begin(W, H);
      for (const f of this.flying) {
        if (f.paint?.painter !== p) f.paint = p.prepare(f.image, f.seed);
        const age = Math.max(f.age, 0), out = f.leaving;
        p.draw(f.paint, {
          ...this.hang(w, h, f.paint.aspect), w, h, pixel: 1 / scale, margin: this.margin, dark: night.matches,
          time: quiet ? 0.75 : age + 0.2, head: quiet ? FAR : FAR * ease(f.age / this.brushTime),
          tail: out === null ? -1 : -0.4 + (FAR + 0.4) * ease(out / this.blowTime),
          gust: quiet ? 1 : 1 + 0.55 * Math.exp(-age) + (out ?? 0),
        });
      }
      p.copy(ctx, W, H);
    }
    // With Reduce Motion on, a flag is a still painting that simply appears.
    if (quiet || !this.flying.length) live.delete(this);
  }

  /** A small secret, so nothing points to it: touching the cloth lets it go, and another flag is painted. */
  changes(next) {
    const { el } = this;
    el.addEventListener('mousedown', e => { if (e.detail > 1) e.preventDefault(); }); // a quick second click would select the title
    el.addEventListener('click', async e => {
      const f = this.flying.find(f => f.leaving === null), box = el.getBoundingClientRect();
      if (!f?.paint) return;
      const r = this.hang(el.clientWidth, el.clientHeight, f.paint.aspect), x = e.clientX - box.left - r.x, y = e.clientY - box.top - r.y;
      if (x < -12 || y < -12 || x > r.width + 12 || y > r.height + 12) return;
      const cloth = next(this.wanted?.key);
      try { await cloth.image(); } catch { return; } // offline, and never seen before: keep the one that is there
      this.show(cloth);
    });
  }

  /** Call when the page it is on comes back into view. */
  wake() { if (this.flying.length) wake(this); }
}
