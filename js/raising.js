// Two figures in ink raise a pair of flags, as one of them raises the first flag of the opening. False Flag has them bring in each new pair.
// The app's version is Raising.swift. The tests hold the two together.
import { read } from './atlas.js';
import { cloth, drawing, picture } from './art.js';
import { rgb } from './color.js';
import { h } from './dom.js';
import { dried, hands, LEFT, POLE, scene, TRAILS, WIDTH } from './figure.js';
import { figure, Ink, LINE, stroke } from './ink.js';
import { smooth } from './maths.js';
import { FAR, painter } from './painter.js';
import { clears } from './passage.js';
import { still } from './stage.js';

const night = matchMedia('(prefers-color-scheme: dark)'), SLATE = ['#1b2b45', '#33506f', '#54718f', '#7091b3'];
/** The inks that each country's figure is drawn with. */
let places = null;
const palette = () => places ??= read('globe/places').catch(() => { places = null; return []; });
/** Paint for these flags, as fine as the flags themselves. */
const mix = (brush, codes) => Promise.all(codes.map(async code => {
  const flag = await drawing(code), { w, h } = flag.art;
  return brush.prepare(picture({ w, h, draw: ctx => flag.draw(ctx) }, 1024), cloth.country(code).seed, true);
}));
/** The paint for the next pair, mixed while the reader has something to read, as it would hold up the figures. */
let ahead = null;
function take(brush, codes) {
  const mine = ahead?.brush === brush && String(ahead.codes) === String(codes) ? ahead.paints : null;
  if (!mine) ahead?.paints.then(old => old.forEach(p => ahead.brush.release(p)), () => {});
  ahead = null;
  return mine ?? mix(brush, codes);
}
/** Has flags to hand, and what it takes to paint them, for when they are wanted. */
export function fetchAhead(codes) {
  const brush = !still() && painter();
  if (!brush) return codes.forEach(c => drawing(c).catch(() => {}));
  palette();
  ahead = { brush, codes, paints: take(brush, codes) };
  ahead.paints.catch(() => {});
}

/**
 * Raises the pair of flags in `box`, each { code, cell, flag }: whose it is, the room it has, and the flag itself, which is only seen once it is up.
 * Returns a way to have it over with. Without the means to paint, the flags are simply there.
 */
export function raise(box, pair) {
  const brush = !still() && !document.hidden && painter();
  if (!brush) return () => {};
  const canvas = h('canvas.raising', { 'aria-hidden': 'true' }), ctx = canvas.getContext('2d'), ink = brush.ink ??= new Ink(brush.gl);
  let paints = null, inks = null, over = false;
  box.classList.add('hauling');
  box.append(canvas);
  /** The flags themselves come in under the paint, as it dries into just what they look like. */
  const reveal = () => box.classList.remove('hauling');
  function end() {
    if (over) return;
    over = true;
    reveal();
    canvas.classList.add('done');
    setTimeout(() => canvas.remove(), 200);
    if (!brush.lost) paints?.forEach(p => brush.release(p));
  }

  let t = 0, before = 0;
  function tick(now) {
    if (over) return;
    if (!canvas.isConnected || brush.lost || t > dried(true) + 0.1) return end();
    // A page that takes a moment to load slows them down. It must not make them jump.
    if (now >= clears) { t += Math.min((now - (before || now)) / 1000, 1 / 15); before = now; }
    if (t > dried(true) - 0.15) reveal();
    draw();
    requestAnimationFrame(tick);
  }

  /** The pole, the rope and then whoever is at it, in the inks of the flag. */
  function hauler(s, i, page) {
    const place = { uVP: page, uO: [...s.foot, 0, 1], uX: [s.unit, 0, 0, 0], uY: [0, s.unit, 0, 0], uInks: inks[i] };
    const line = (points, width, dry, seed) => {
      // Lines are drawn with the same brush, however thin they are, so it is their ends that are brought closer.
      const k = LINE / width;
      ink.draw({ ...place, uX: [s.unit / k, 0, 0, 0], uY: [0, s.unit / k, 0, 0], uA: [1, 0, 1, 1], strokes: [
        stroke({ points: points.map(p => p.map(v => v * k)), width: LINE, dry }, seed + i, s.drawn, s.gone, 1)] }, true);
    };
    const [a, b, pulling] = hands(s.x), hand = pulling ? b : a, top = -s.tall;
    line([[POLE, 0.02], [POLE, top / 2], [POLE, top]], 0.034, 0.12, 71);
    line([[POLE - 0.02, top + 0.03], hand, [POLE - 0.10, 0]], 0.009, 0, 81);
    // Not at once, as the last pair is still dropping out of sight.
    const drawn = from => smooth(0, 1, (s.since - 0.08 - from * 0.4) / 0.16);
    ink.draw({ ...place, uA: [1, LEFT, WIDTH, 0], strokes: figure(s.x, s.since + i * 1.7, drawn, s.gone, TRAILS) });
  }

  function draw() {
    // It is as wide as the window, and a little taller than the flags have, for the ribbons that trail behind the figures.
    const room = box.getBoundingClientRect(), w = innerWidth, tall = room.height + 40, scale = Math.min(devicePixelRatio || 1, 2);
    const [W, H] = [w, tall].map(v => Math.round(v * scale));
    if (canvas.width !== W || canvas.height !== H) {
      [canvas.width, canvas.height] = [W, H];
      for (const [k, v] of [['left', -room.left], ['width', w], ['height', tall]]) canvas.style.setProperty(k, `${v}px`);
    }
    const at = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top - room.top, w: r.width, h: r.height }; };
    const page = [2 / w, 0, 0, 0, 0, -2 / tall, 0, 0, 0, 0, 1, 0, -1, 1, 0, 1];
    const all = pair.map((p, i) => scene(t, at(p.cell), at(p.flag), i === 1));
    brush.begin(W, H);
    all.forEach((s, i) => hauler(s, i, page));
    all.forEach(({ flag: f, paint, dry }, i) => brush.draw(paints[i], {
      x: f.x, y: f.y, width: f.w / 0.92, height: f.h, w, h: tall, pixel: 1 / scale, margin: 0, dark: night.matches, time: 0.2 + t * 1.3 + i * 0.5, gust: 1.2,
      head: FAR * paint, tail: -1, dry,
    }));
    ctx.clearRect(0, 0, W, H);
    brush.copy(ctx, W, H);
  }

  Promise.all([palette(), take(brush, pair.map(p => p.code))]).then(([places, mixed]) => {
    if (over) return mixed.forEach(p => brush.release(p));
    const own = code => places.find(p => p.code === code)?.[night.matches ? 'night' : 'inks'] ?? SLATE;
    inks = pair.map(p => own(p.code).flatMap(rgb));
    paints = mixed;
    requestAnimationFrame(tick);
  }).catch(end);
  // Nobody waits long for a painting, or for a browser that draws it very slowly.
  const start = Math.max(0, clears - performance.now());
  setTimeout(() => { if (!paints) end(); }, start + 500);
  setTimeout(end, start + (dried(true) + 0.7) * 1000);
  return end;
}
