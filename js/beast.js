// The beast at the way into The Gauntlet. It fills the page, its eyes follow the reader, and its jaws are the button. It is put together from
// the parts sewn by Tools/make_patches.swift, which are three pixels to a point. Everything here is in points for a phone, and `k` scales it.
import { h } from './dom.js';
import { clamp } from './maths.js';
import { still } from './stage.js';

const parts = {};
const names = [...'abcd'].flatMap(n => [`top-${n}`, `low-${n}`]).concat('eye-l', 'eye-r', 'pupil', 'twill', 'fur');
let ready, all = false;
/** Fetches the parts, and those of the bite, which has to be there at once when it is wanted. */
export const fetched = () => ready ??= Promise.all([...names, 'wall-top', 'wall-low', 'frame'].map(n => {
  const i = parts[n] = new Image();
  i.src = `data/gauntlet/${n}.webp`;
  return i.decode();
})).then(() => { all = true; });

const EYES = [300, 104], MAW = [358, 148];
/** The teeth along each jaw: how far across, from -1 to 1, which one, and its size. */
const top = [
  [-.93, 'a', .72], [-.79, 'c', .86], [-.625, 'b', .8], [-.47, 'a', .82], [-.315, 'd', .8], [-.157, 'a', .78], [0, 'd', .76],
  [.157, 'a', .78], [.315, 'd', .8], [.47, 'a', .82], [.625, 'b', .8], [.79, 'c', .86], [.93, 'a', .72]];
const low = [
  [-.865, 'c', .74], [-.705, 'b', .76], [-.545, 'a', .84], [-.39, 'd', .76], [-.235, 'a', .8], [-.078, 'd', .72],
  [.078, 'a', .78], [.235, 'd', .74], [.39, 'a', .82], [.545, 'd', .78], [.705, 'b', .76], [.865, 'c', .74]];

/** Makes a canvas w by h points, drawn at `k` times the size. */
function sized(canvas, w, h, k) {
  const d = Math.min(devicePixelRatio || 1, 2);
  [canvas.width, canvas.height] = [Math.round(w * k * d), Math.round(h * k * d)];
  const c = canvas.getContext('2d');
  c.scale(k * d, k * d);
  return c;
}
/** A cloth to fill with. One repeat of it is `size` points wide. */
function cloth(c, name, size) {
  const p = c.createPattern(parts[name], 'repeat');
  p.setTransform(new DOMMatrix().scale(size / parts[name].width));
  return p;
}

/** The mouth. How far it is open bends the lips, and the teeth go with them. */
function jaws(c, fur, open) {
  const [w, tall] = MAW, cx = w / 2, cy = tall / 2, half = 167, lip = 8;
  const high = x => (58 + open) * Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 12)), up = x => cy - high(x), down = x => cy + high(x);
  const line = f => Array.from({ length: 61 }, (_, i) => { const x = i / 30 - 1; return [cx + x * half, f(x)]; });
  const trace = (points, by = 0, p = new Path2D()) => { points.forEach(([x, y], i) => i ? p.lineTo(x, y + by) : p.moveTo(x, y + by)); return p; };
  const inside = trace([...line(up), ...line(down).reverse()]), dark = c.createRadialGradient(cx, cy, 4, cx, cy, half);
  dark.addColorStop(0, '#010203');
  dark.addColorStop(1, '#10161f');
  c.fillStyle = dark;
  c.fill(inside);
  const tooth = (name, x, f, s, way) => {
    const i = parts[name], wide = i.width / 3 * s, long = i.height / 3 * s, root = 9 * s;
    c.save();
    c.translate(cx + x * half, f(x) - 3 * way);
    c.rotate(Math.atan((f(x + .02) - f(x - .02)) / (.04 * half)) * .7);
    c.drawImage(i, -wide / 2, way > 0 ? -root : root - long, wide, long);
    c.restore();
  };
  for (const [x, n, s] of low) tooth(`low-${n}`, x, down, s, -1);
  for (const [x, n, s] of top) tooth(`top-${n}`, x, up, s, 1);
  c.lineCap = c.lineJoin = 'round';
  for (const [f, way] of [[up, 1], [down, -1]]) {
    const edge = line(f);
    c.save();
    c.shadowColor = 'rgb(0 0 0 / .7)';
    c.shadowBlur = 5 * c.getTransform().a;
    c.shadowOffsetY = (way > 0 ? 3 : -2) * c.getTransform().a;
    c.lineWidth = lip;
    c.strokeStyle = fur;
    c.stroke(trace(edge, way * (1 - lip / 2)));
    c.restore();
    c.lineWidth = 1.2;
    c.strokeStyle = 'rgb(150 175 200 / .22)';
    c.stroke(trace(edge, way > 0 ? 1 - lip : 1));
  }
}

let pad;
/** Both eyes. `look` is where they point, from -1 to 1 each way, and `lid` how far they are open. */
function eyes(c, look, lid) {
  pad ??= document.createElement('canvas');
  for (const f of [-1, 1]) {
    const i = parts[f < 0 ? 'eye-l' : 'eye-r'], p = parts.pupil, w = i.width / 3 * 1.06, tall = i.height / 3 * 1.06;
    [pad.width, pad.height] = [i.width, i.height];
    const e = pad.getContext('2d'), shade = e.createLinearGradient(0, 0, 0, i.height);
    e.drawImage(i, 0, 0);
    e.globalCompositeOperation = 'source-atop';
    e.drawImage(p, i.width / 2 - p.width / 2 + look[0] * 62 - f * 8, i.height / 2 - p.height / 2 + 8 + look[1] * 22);
    shade.addColorStop(.1, 'rgb(5 8 12 / .62)');
    shade.addColorStop(.55, 'rgb(5 8 12 / 0)');
    e.fillStyle = shade;
    e.fillRect(0, 0, i.width, i.height);
    c.save();
    c.translate(EYES[0] / 2 + f * (w / 2 + 5), EYES[1] / 2);
    c.scale(1, Math.max(.04, lid));
    c.drawImage(pad, -w / 2, -tall / 2, w, tall);
    c.restore();
  }
}

/** The beast's back against the night, with its eyes about `x`, `y`, all in points. */
function den(c, w, tall, x, y) {
  let a = 3;
  const chance = () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
  // It has broad shoulders where there is room for them.
  const rx = 232 + Math.max(0, w - 390) * .32, ry = 452, cy = y + 364, n = Math.round((rx + ry) / 7.1), head = new Path2D();
  for (let i = 0; i < n * 2; i++) {
    const t = i / n * Math.PI, tuft = i % 2 ? 26 * (.55 + chance() * .9) : 0, lean = i % 2 ? (chance() - .5) * .02 : 0;
    head.lineTo(x + Math.cos(t + lean) * (rx + tuft), cy + Math.sin(t) * (ry + tuft));
  }
  head.closePath();
  c.fillStyle = cloth(c, 'twill', 80);
  c.fillRect(0, 0, w, tall);
  c.save();
  c.shadowColor = 'rgb(0 0 0 / .6)';
  c.shadowBlur = 16 * c.getTransform().a;
  c.shadowOffsetY = 4 * c.getTransform().a;
  c.fillStyle = cloth(c, 'fur', 85);
  c.fill(head);
  c.restore();
  c.strokeStyle = 'rgb(160 185 210 / .16)';
  c.lineWidth = 1.2;
  c.stroke(head);
  const dusk = c.createRadialGradient(x, y + 234, 120, x, y + 234, Math.max(560, Math.hypot(w / 2, tall / 2) * 1.15));
  dusk.addColorStop(0, 'rgb(0 0 0 / 0)');
  dusk.addColorStop(1, 'rgb(2 5 9 / .62)');
  c.fillStyle = dusk;
  c.fillRect(0, 0, w, tall);
}

/** The beast for a page: a canvas for its back, one for its eyes, and the button, which has `label` on it and `says` more to a screen reader.
    `lair` holds them all, and `page` is what is shown and hidden. */
export function beast({ page, lair, label, says, onclick }) {
  const canvas = kind => h(`canvas${kind}`, { 'aria-hidden': 'true' });
  const back = canvas('.den'), face = canvas('.eyes'), mouth = canvas(''), words = h('b', null, label);
  const maw = h('button.maw', { 'aria-label': says, onclick() { if (gone) return; gone = true; want = 2; go(); onclick(); } }, mouth, words);
  let k = 0, was = '', eye, jaw, fur, running = false, last = 0, time = 0;
  /** Where the reader last pointed, and when. Its eyes go there, or wander. */
  let aim = null, seen = 0, look = [0, 0];
  /** How far the mouth is open, how far it should be, and whether it has been entered. Then how long until it blinks, and how shut its eyes are. */
  let open = 0, want = 0, gone = false, next = 2.2, shut = 0;

  function fit() {
    if (page.hidden || !page.isConnected || !all) return;
    // The menu is under the page on a phone, and over it on a wide screen.
    const style = getComputedStyle(lair);
    const room = page.clientHeight - parseFloat(style.paddingBottom) - parseFloat(style.getPropertyValue('scroll-margin-top'));
    k = clamp(Math.min(page.clientWidth / 390, room / 648), .74, 1.7);
    lair.style.setProperty('--k', k.toFixed(4));
    const bulk = face.offsetWidth / EYES[0]; // its eyes are bigger where its head is
    const w = lair.clientWidth, tall = lair.offsetHeight, now = [w, tall, k, devicePixelRatio].join();
    if (now === was) return;
    was = now;
    den(sized(back, w / k, tall / k, k), w / k, tall / k, w / k / 2, (face.offsetTop + face.offsetHeight / 2) / k);
    eye = sized(face, ...EYES, bulk);
    jaw = sized(mouth, ...MAW, k);
    fur = cloth(jaw, 'fur', 85);
    lair.classList.add('awake');
    draw();
  }

  function draw() {
    const calm = still(), breath = calm ? 0 : Math.sin(time * 1.9) * 2.2;
    eye.clearRect(0, 0, ...EYES);
    eyes(eye, look, (calm ? 1 : 1 - Math.sin(shut * Math.PI) * .97) * (1 + open * .05));
    jaw.clearRect(0, 0, ...MAW);
    jaws(jaw, fur, breath * .7 + open * 5);
    words.style.scale = 1 + open * .03;
  }

  function step(now) {
    if (page.hidden || !page.isConnected || document.hidden || still()) { running = false; return; }
    const dt = Math.min((now - last) / 1000, .05), idle = [Math.sin(time * .7) * .55 + Math.sin(time * .23) * .3, Math.sin(time * .5 + 1) * .3];
    const to = aim && now - seen < 4000 ? aim : idle;
    last = now;
    time += dt;
    look = look.map((v, i) => v + (to[i] - v) * Math.min(1, dt * 7));
    open += (want - open) * Math.min(1, dt * (want > 1.5 ? 16 : 9));
    if (gone) shut = 0; else next -= dt;
    if (next < 0) { shut = 1; next = 2.5 + Math.random() * 4; }
    shut = Math.max(0, shut - dt * 5.5);
    draw();
    requestAnimationFrame(step);
  }
  function go() {
    if (!eye) return;
    if (still()) { [open, look] = [Math.min(want, 1), [0, .2]]; draw(); return; }
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); }
  }

  const watch = e => {
    if (page.hidden) return;
    const b = face.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
    aim = [clamp(x / (innerWidth * .4), -1, 1), clamp(y / (innerHeight * .4), -1, 1)];
    seen = performance.now();
  };
  addEventListener('pointermove', watch, { passive: true });
  addEventListener('pointerdown', watch, { passive: true });
  document.addEventListener('visibilitychange', go);
  const gapes = { pointerenter: .45, pointerleave: 0, pointerdown: 1, pointercancel: 0, focus: .45, blur: 0 };
  for (const [name, to] of Object.entries(gapes)) maw.addEventListener(name, () => { if (!gone) { want = to; go(); } });
  new ResizeObserver(fit).observe(lair);
  new ResizeObserver(fit).observe(page);

  return { back, face, maw,
    /** The page is on show again, with the mouth as it was at first. */
    wake() {
      [gone, open, want, next, shut] = [false, 0, 0, 2.2, 0];
      fetched().then(() => { fit(); go(); }, () => lair.classList.add('awake'));
    } };
}
