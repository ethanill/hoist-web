// Goes to another page by painting it. A brush crosses the old page leaving a flag on clean paper, and the wind
// takes the flag off again to show the new page. Moves forward are painted, and so is leaving a game or the passport. Going
// back is immediate everywhere else, and nothing here ever gets in the way of a touch.
import { atlas, today } from './atlas.js';
import { cloth } from './art.js';
import { h } from './dom.js';
import { clamp, smooth } from './maths.js';
import { painter } from './painter.js';
import { pick, Seeded } from './random.js';
import { Stage, still } from './stage.js';

const SWEEP = 0.5, HOLD = 0.42, LENGTH = HOLD + 0.54;
/** How wide the edge of the paper is. */
export const EDGE = 190;
let busy = false, ended = -1e9, last = null;
/** When the page being turned to can be seen in full. A game's clock waits for this. */
export let clears = 0;

/** A flag to paint when any will do. Never today's, which the reader may yet colour from memory. */
export function anyFlag(besides = last) {
  const now = today().code;
  return cloth.country(pick(atlas.countries.filter(c => c.code !== now && c.code !== besides)).code);
}

/** Someone moving about quickly should not have to wait for a flag each time. */
const willPaint = () => !still() && !busy && performance.now() - ended > 600 && !document.hidden && !!painter();

/** The soft, uneven edge of a drying brush, as a mask. */
let bristle;
function edge() {
  if (bristle) return bristle;
  const c = document.createElement('canvas'), H = 520, rng = new Seeded(5);
  [c.width, c.height] = [EDGE, H];
  const ctx = c.getContext('2d'), px = ctx.createImageData(EDGE, H), knots = Array.from({ length: 40 }, () => rng.float());
  knots.push(knots[0]);
  for (let y = 0; y < H; y++) {
    const k = y / H * 39, i = Math.floor(k), t = k - i, lag = (knots[i] * (1 - t) + knots[i + 1] * t) * 80 + rng.float() * 22;
    for (let x = 0; x < EDGE; x++) px.data[(y * EDGE + x) * 4 + 3] = smooth(0, 88, x - lag) * 255;
  }
  ctx.putImageData(px, 0, 0);
  return bristle = `url(${c.toDataURL()})`;
}
/** A sheet of paper that a brush can draw across the page. */
export function sheet() {
  const style = { '--edge': edge() };
  return h('div.paper', null, h('i.left', { style }), h('i.full'), h('i.right', { style }));
}

/**
 * `flag`: what to paint. Null when the new page paints a flag of its own, so the brush only clears the way.
 * `swap`: changes the page. Called while the old one is covered, or at once when nothing is painted.
 * `lift`: for a null flag, puts the new page on top with only its painting showing, until the swap.
 */
export function turn({ flag, keepsTabs = false, swap, lift }) {
  if (!willPaint()) { clears = performance.now(); swap(); return false; }
  busy = true;
  const paper = sheet(), over = h(`div.passage${keepsTabs ? '.low' : ''}`, { 'aria-hidden': 'true' }, paper), W = innerWidth;
  let stage = null;
  if (flag) {
    last = flag.key;
    stage = new Stage({ margin: 0, brushTime: SWEEP * 1.3, blowTime: 0.5, hang(w, h, aspect) {
      const width = Math.min(w * 1.02, 760), tall = width / aspect;
      return { x: w / 2 - width * 0.6, y: h * 0.44 - tall / 2, width, height: tall };
    } });
    over.append(stage.el);
  }
  const at = x => { paper.style.transform = `translate3d(${x}px,0,0)`; }, away = -(W + 2 * EDGE);
  at(away);
  document.body.append(over);
  stage?.show(flag);
  lift?.();
  clears = performance.now() + (flag ? LENGTH : SWEEP) * 1000;

  let t = 0, before = 0, swapped = false;
  const cover = () => { if (!swapped) { swapped = true; swap(); } };
  const tick = now => {
    if (over.finished) return;
    t += Math.min((now - (before || now)) / 1000, 1 / 15);
    before = now;
    const covered = t >= (flag ? SWEEP - 0.03 : SWEEP);
    if (covered) cover();
    if (!flag && covered) return end();
    // The wind gathers speed, so the paper goes faster and faster.
    at(covered ? -EDGE + (W + EDGE) * clamp((t - HOLD - 0.06) / 0.44) ** 1.5 : away + (W + EDGE) * smooth(0, SWEEP, t));
    if (t > HOLD) stage?.show(null);
    if (t > LENGTH) return end();
    requestAnimationFrame(tick);
  };
  const end = () => {
    if (over.finished) return;
    over.finished = true;
    over.remove();
    stage?.clear();
    busy = false;
    ended = performance.now();
  };
  requestAnimationFrame(tick);
  // If the browser draws very slowly, or stops part way as when the phone is locked, still arrive.
  setTimeout(() => { cover(); end(); }, 2000);
  return true;
}

const GAPE = 260, SNAP = 190, HELD = 450, PART = 520;
/**
 * The way into The Gauntlet, and out of a run that was lost. Fangs shut over everything from above and below, and they part on the new page. `gape` is
 * how long the beast on the old page has to open wide first, where there is one.
 */
export function bite(swap, gape = GAPE) {
  if (still() || busy || document.hidden) { clears = performance.now(); swap(); return; }
  busy = true;
  const throat = h('i.throat'), jaws = [h('i.jaw.upper'), h('i.jaw.lower')], over = h('div.bite', { 'aria-hidden': 'true' }, throat, jaws);
  const move = (el, frames, duration, more) => el.animate(frames, { duration, fill: 'both', ...more }).finished;
  const away = i => `translateY(${i ? 101 : -101}%)`;
  let swapped = false, ended = false;
  const cover = () => { if (!swapped) { swapped = true; clears = performance.now() + HELD + PART * 0.6; swap(); } };
  const end = () => { if (!ended) { ended = true; over.remove(); busy = false; } };
  // Big fangs for a big screen.
  over.style.setProperty('--j', clamp(Math.min(innerHeight / 620, Math.max(1, innerWidth / 500)), 0.6, 1.7));
  document.body.append(over);
  (async () => {
    move(throat, { opacity: [0, 1] }, 150, { delay: gape + 60 });
    const shut = { delay: gape, easing: 'cubic-bezier(.6, 0, 1, .7)' }, open = { easing: 'cubic-bezier(.5, 0, .15, 1)' };
    await Promise.all(jaws.map((j, i) => move(j, { transform: [away(i), 'none'] }, SNAP, shut)));
    cover();
    move(over, { translate: ['0 0', '0 9px', '-5px -7px', '4px 5px', '-2px -2px', '0 0'] }, 240);
    await new Promise(r => setTimeout(r, HELD));
    over.style.pointerEvents = 'none';
    move(throat, { opacity: [1, 0] }, 160);
    await Promise.all(jaws.map((j, i) => move(j, { transform: ['none', away(i)] }, PART, open)));
    end();
  })();
  setTimeout(() => { cover(); end(); }, 2600);
}
