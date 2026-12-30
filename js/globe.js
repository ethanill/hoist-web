// The opening, in which a figure raises a flag and the whole world follows, and the globe it leaves behind to spin.
import { country, thumb } from './atlas.js';
import { photo } from './art.js';
import { backButton, h, unloaded } from './dom.js';
import { leave } from './app.js';
import { clamp, smooth } from './maths.js';
import { EDGE, sheet } from './passage.js';
import { still } from './stage.js';
import {
  closest, degrees, dress, HOME, latitude, layout, LEAVES, LENGTH, LETTERS, longitude, north, PAUSE, pinch, small, south, THERE, WHOLE, world, wrap,
} from './world.js';

const night = matchMedia('(prefers-color-scheme: dark)'), touch = matchMedia('(pointer: coarse)');
/** Browsers without it do without the globe. */
export const able = 'WebGL2RenderingContext' in window;

/** Draws the paper across a page. At 1 it has gone, and at 0 it covers everything. */
const slide = (paper, W, k) => { paper.style.transform = `translate3d(${-EDGE + (W + EDGE) * k}px,0,0)`; };
/** Where the little globe is in the corner of the index, measured from `box`. */
function corner(box) {
  const r = document.querySelector('.index:not([hidden]) .orb img')?.getBoundingClientRect();
  return r?.width ? {
    x: r.left - box.left, y: r.top - box.top, width: r.width, height: r.height,
  } : { x: box.width - 58, y: 6, width: 44, height: 44 };
}
/** Shows or hides the little globe, so that there is only ever one. It comes back just before the other has quite landed on it. */
const orb = shown => document.documentElement.classList.toggle('away', !shown);

// The opening

/** Covers the page at once and starts fetching. Null when there is to be no opening: it plays once a visit, in full, and only on the way in to the index.
    With Reduce Motion on it is one still picture, on the first visit alone. */
export function curtain() {
  let seen = true, before = true;
  try { seen = !!sessionStorage.opened; before = !!localStorage.opened; } catch { /* no storage: no opening */ }
  if (!able || seen || history.state || document.hidden || !['', '#/', '#/flags'].includes(location.hash) || (before && still())) return null;
  const paper = sheet(), word = h('p.word', null, [...'Hoist'].map(l => h('span', { style: { opacity: 0 } }, l)), h('i'));
  const el = h('div.opening', { 'aria-hidden': 'true' }, paper, word);
  slide(paper, innerWidth, 0);
  document.body.append(el);
  const ready = (async () => {
    const [w, ki] = await Promise.all([world(), photo(thumb('ki')).catch(() => null)]);
    if (!w || !ki) return null;
    w.meet(w.hero, ki);
    dress(w, night.matches);
    return w;
  })();
  return { lift: () => el.remove(), play: () => play({ el, paper, word, ready }).catch(e => { console.error(e); orb(true); el.remove(); }) };
}

async function play({ el, paper, word, ready }) {
  const w = await Promise.race([ready, new Promise(r => setTimeout(r, 2500, null))]);
  const away = () => { el.classList.add('fading'); setTimeout(() => el.remove(), 300); };
  if (!w || !el.isConnected) return away();
  try { sessionStorage.opened = localStorage.opened = '1'; } catch { /* it will play again */ }
  el.append(w.canvas);
  const letters = [...word.querySelectorAll('span')], quiet = still();
  let t = 0, wind = 0, last = 0, held = 0, dressed = false, over = false;
  dress(w, night.matches).then(ok => { dressed = ok; });

  function draw() {
    const box = el.getBoundingClientRect(), W = box.width, H = box.height, page = layout(W, H), off = smooth(LEAVES - 0.25, LEAVES + 0.12, t);
    w.opening(t, { W, H, dock: corner(box), dark: night.matches, wind });
    slide(paper, W, smooth(LEAVES + 0.10, LEAVES + 0.85, t) ** 1.3);
    const type = page.word / measure().wide;
    word.style.fontSize = `${type}px`;
    word.style.left = `${page.base.x}px`;
    word.style.bottom = `${H - page.base.y - type * measure().below}px`;
    letters.forEach((l, i) => {
      const from = LETTERS + i * 0.09;
      l.style.opacity = smooth(from, from + 0.5, t) * (1 - off);
      l.style.clipPath = `inset(${100 - 100 * smooth(from, from + 0.48, t)}% -20% -10% -20%)`;
    });
  }
  /** How wide the word is, and how much of its box is below the line it stands on, for each pixel of type. */
  function measure() {
    return measure.is ??= (() => {
      word.style.fontSize = '100px';
      const box = word.getBoundingClientRect();
      return { wide: box.width / 100, below: (box.bottom - word.lastChild.getBoundingClientRect().bottom) / 100 };
    })();
  }
  const end = () => { if (over) return; over = true; orb(true); w.canvas.remove(); el.remove(); removeEventListener('keydown', skip); };
  const skip = e => { if (!e.key || ['Escape', 'Enter', ' '].includes(e.key)) t = Math.max(t, LEAVES); };
  el.addEventListener('pointerdown', skip);
  addEventListener('keydown', skip);
  if (quiet) { // one still picture
    t = 5.6;
    while (!dressed && held++ < 20) await new Promise(r => setTimeout(r, 100));
    draw();
    await new Promise(r => setTimeout(r, 1200));
    away();
    return setTimeout(end, 300);
  }
  orb(false);
  requestAnimationFrame(function tick(now) {
    if (over) return;
    const dt = Math.min((now - (last || now)) / 1000, 0.05);
    last = now;
    wind += dt;
    // If the other flags are still on their way, the first one waits for them in the wind.
    if (!dressed && t + dt > PAUSE && t < LEAVES) { t = PAUSE; held += dt; if (held > 5) { orb(true); end(); return; } } else t += dt;
    if (t >= LENGTH) return end();
    if (t > LENGTH - 0.15) orb(true);
    // Whatever goes wrong here, the page underneath has to be reached.
    try { draw(); } catch (e) { console.error(e); orb(true); return end(); }
    requestAnimationFrame(tick);
  });
  // If the page is hidden part way, it is over by the time anyone is back.
  document.addEventListener('visibilitychange', end, { once: true });
}

// The globe

const cap = (x, most) => clamp(x, -most, most);

export function globePage() {
  const canvas = h('div.sky', {
    tabindex: '0', role: 'application',
    'aria-label': 'Globe of flags. The arrow keys turn it, plus and minus zoom, and Enter picks the flag in the middle.',
  });
  const names = h('canvas.captions');
  const paper = sheet(), hint = h('p.hint', { 'aria-hidden': 'true' }), name = h('b'), capital = h('span');
  const see = h('a.filled', null, 'See this flag');
  const card = h('div.picked', { hidden: true }, h('div', { 'aria-live': 'polite' }, name, capital), see);
  const back = backButton(() => leave('#/flags')), wait = unloaded('The globe', () => begin(), { hidden: true });
  const el = h('main.page.globe', { tabindex: '-1' }, paper, canvas, names, wait, h('div.way', null, back), hint, card);

  const now = { ...HOME, zoom: 0, star: null, since: 9, focus: 0, leave: 0 };
  let w = null, chosen = null, goal = null, vx = 0, vy = 0, idle = true, clock = LENGTH, last = 0, running = false, size = { W: 0, H: 0 };
  /** 'open' while it is there to be turned. On the way in and out, `fly` is how far it is from the reader's hands. */
  let mode = 'shut', fly = 0, done = null, stale = true;
  /** While it is 'raising' one country's flag: whose, and for how long so far. */
  let rise = null;

  // Drawing

  const wake = () => {
    stale = true;
    if (!running && w && el.isConnected && !el.hidden && !(mode === 'raising' && rise.man === null)) { running = true; last = 0; requestAnimationFrame(tick); }
  };
  function tick(time) {
    if (!running) return;
    if (el.hidden || !el.isConnected || w.lost || (mode === 'raising' && rise.man === null)) { running = false; return; }
    const dt = Math.min((time - (last || time)) / 1000, 0.05), quiet = still();
    last = time;
    clock += quiet ? 0 : dt;
    if (mode === 'opening') {
      fly -= dt / 0.95;
      if (fly <= 0 || quiet) {
        [fly, mode] = [0, 'open'];
        settle();
        arrived();
        if (el.hidden) { mode = 'shut'; running = false; return; } // gone back already
      }
    }
    if (mode === 'closing') {
      fly += dt / 0.85;
      now.zoom *= Math.exp(-dt * 9);
      now.lat += (HOME.lat - now.lat) * (1 - Math.exp(-dt * 5));
      now.lon += wrap(HOME.lon - now.lon) * (1 - Math.exp(-dt * 7));
      now.focus = Math.max(0, now.focus - dt * 4);
      if (fly > 0.84) orb(true);
      if (fly >= 1 || quiet) { fly = 1; mode = 'shut'; running = false; return finish(); }
    }
    if (mode === 'raising') climb(dt);
    const moving = mode !== 'open' || turn(dt, quiet);
    // With Reduce Motion on nothing stirs by itself, so there is nothing to draw until something is touched.
    if (!quiet || moving || stale) draw();
    stale = false;
    if (!quiet || moving) requestAnimationFrame(tick); else running = false;
  }
  function draw() {
    const box = el.getBoundingClientRect(), W = box.width, H = box.height;
    if (!W || !H) return;
    size = { W, H };
    if (mode === 'raising') return w.raising(rise.man, rise.t, there(rise.man), { time: clock, W, H, dark: night.matches });
    now.leave = smooth(0, 1, fly);
    w.held(now, { time: clock, W, H, dock: now.leave ? corner(box) : null, dark: night.matches });
    slide(paper, W, smooth(0.12, 1, fly));
    label(W, H);
  }
  /** The way in to one country, as in the opening. */
  function climb(dt) {
    // If the other flags are still on their way, this one waits for them in the wind.
    rise.t = !rise.dressed && rise.t < WHOLE ? Math.min(rise.t + dt, PAUSE) : rise.t + dt;
    if (rise.t >= WHOLE && chosen === null) introduce(chosen = rise.man);
    if (rise.t >= THERE) arrive();
  }
  function arrive() {
    const { man } = rise;
    [rise, mode] = [null, 'open'];
    if (man === null) return;
    Object.assign(now, { ...there(man), star: man, since: 9, focus: 1 });
    if (chosen === null) introduce(chosen = man);
  }
  /** Nobody has to sit through it: a touch goes on to the whole world, and another to the country. */
  const hurry = () => { rise.t = rise.t < WHOLE ? WHOLE : THERE; wake(); };
  function settle() {
    slide(paper, el.clientWidth, 0);
    orb(true); // it is out of sight now, and has to be there for whoever comes back another way
    hint.classList.toggle('on', idle && !chosen);
  }

  /** Names under the figures, once you are close enough to want them. */
  function label(W, H) {
    const near = (W < H ? smooth(0.66, 0.86, now.zoom) : smooth(0.84, 0.97, now.zoom)) * (now.star === null ? 1 : 0.35);
    const k = Math.min(devicePixelRatio || 1, 2), x = names.getContext('2d');
    if (mode !== 'open' || near <= 0) { if (names.width) names.width = 0; return; }
    if (names.width !== Math.round(W * k) || names.height !== Math.round(H * k)) {
      names.width = Math.round(W * k);
      names.height = Math.round(H * k);
    }
    const { paperColour, inkColour } = label.is ??= {
      paperColour: getComputedStyle(el).getPropertyValue('--paper'), inkColour: getComputedStyle(el).getPropertyValue('--ink'),
    };
    x.setTransform(k, 0, 0, k, 0, 0);
    x.clearRect(0, 0, W, H);
    Object.assign(x, {
      textAlign: 'center', lineJoin: 'round', lineWidth: 3.5, strokeStyle: paperColour, fillStyle: inkColour,
      font: '500 11.5px -apple-system, system-ui, sans-serif',
    });
    for (const o of w.hits) {
      // Where a figure has had to be small to fit, there is no room for a name either.
      const seen = near * smooth(0.72, 0.84, o.facing) * smooth(0.6, 0.8, o.fits);
      if (seen <= 0 || o.man === now.star) continue;
      const [px, py] = w.place(o.foot, W, H), lines = [''];
      for (const word of country(w.men[o.man].code).spokenName.split(' ')) {
        const n = lines.length - 1;
        if (lines[n] && (lines[n] + ' ' + word).length > 15) lines.push(word);
        else lines[n] += (lines[n] ? ' ' : '') + word;
      }
      x.globalAlpha = seen;
      lines.forEach((l, i) => { x.strokeText(l, px, py + 12 + i * 13); x.fillText(l, px, py + 12 + i * 13); });
    }
  }

  // Turning

  const keep = () => {
    now.zoom = Math.max(now.zoom, 0);
    now.lat = clamp(now.lat, south(now.zoom), north(now.zoom));
    now.lon = wrap(now.lon);
    now.zoom = Math.min(now.zoom, limit(now.lat, now.lon));
  };
  const limit = (lat, lon) => w ? closest(w.men, lat, lon) : 1;
  /** True while there is something still to move. */
  function turn(dt, quiet) {
    now.since += dt;
    now.focus += ((chosen === null ? 0 : 1) - now.focus) * (quiet ? 1 : 1 - Math.exp(-dt * 7));
    if (chosen === null && now.focus < 0.01) { now.focus = 0; now.star = null; }
    let moving = fingers.size > 0;
    if (goal) {
      const k = quiet ? 1 : 1 - Math.exp(-dt * 5.2), far = wrap(goal.lon - now.lon);
      now.lat += (goal.lat - now.lat) * k;
      now.lon += far * k;
      now.zoom += (goal.zoom - now.zoom) * k;
      if (Math.abs(goal.lat - now.lat) + Math.abs(far) + Math.abs(goal.zoom - now.zoom) * 40 < 0.05) goal = null;
      moving = true;
    } else if (!fingers.size) {
      if (idle && !quiet) now.lon -= dt * 5; // it turns west with the sun until it is touched
      else if (Math.abs(vx) + Math.abs(vy) > 0.05) {
        now.lon += vx * dt;
        now.lat += vy * dt;
        const f = Math.exp(-dt * 3.2);
        vx *= f;
        vy *= f;
        moving = true;
      }
    }
    keep();
    return moving;
  }
  const touched = () => { goal = null; if (idle) { idle = false; hint.classList.remove('on'); } wake(); };
  const within = (lat, lon, zoom) => {
    zoom = Math.max(zoom, 0);
    lat = clamp(lat, south(zoom), north(zoom));
    return { lat, lon, zoom: Math.min(zoom, limit(lat, lon)) };
  };
  const aim = (lat, lon, zoom) => { goal = within(lat, lon, zoom); vx = vy = 0; wake(); };
  /** Where to be to see one country's flag. */
  const there = (man, zoom = 0) => within(latitude(w.men[man].home), longitude(w.men[man].home), Math.max(zoom, 0.66));

  async function choose(i) {
    chosen = i;
    wake();
    if (i === null) { card.classList.remove('on'); see.tabIndex = -1; return; }
    const image = await photo(thumb(w.men[i].code)).catch(() => null);
    if (chosen !== i || !w) return;
    if (image) w.meet(i, image);
    Object.assign(now, { star: i, since: still() ? 9 : -0.15 });
    [goal, vx, vy] = [there(i, now.zoom), 0, 0];
    wake();
    introduce(i);
  }
  /** Its name, on a card with the way to its page. */
  function introduce(i) {
    const c = country(w.men[i].code);
    name.textContent = c.spokenName;
    capital.textContent = c.capital;
    see.href = `#/flags/${c.code}`;
    see.tabIndex = 0;
    see.setAttribute('aria-label', `See the flag of ${c.spokenName}`);
    card.hidden = false;
    card.getBoundingClientRect(); // so that it slides in
    card.classList.add('on');
  }

  const fingers = new Map();
  let moved = 0, apart = 0, zoomed = 0;
  const under = (e, slack) => {
    const r = el.getBoundingClientRect();
    return w ? w.find(e.clientX - r.left, e.clientY - r.top, size.W, size.H, slack) : null;
  };
  const span = () => { const [a, b] = [...fingers.values()]; return Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1); };
  canvas.addEventListener('pointerdown', e => {
    if (mode === 'raising' && rise.man !== null) return hurry();
    if (mode !== 'open' || e.button > 0) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, at: performance.now() });
    moved = fingers.size > 1 ? 99 : 0;
    vx = vy = 0;
    if (fingers.size === 2) { apart = span(); zoomed = now.zoom; }
    touched();
    canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', e => {
    if (mode !== 'open') return;
    const f = fingers.get(e.pointerId);
    if (!f) { if (e.pointerType === 'mouse') canvas.classList.toggle('on', under(e, 12) !== null); return; }
    const dx = e.clientX - f.x, dy = e.clientY - f.y, at = performance.now();
    if (moved < 6 && Math.hypot(dx, dy) < 6) return;
    moved += Math.hypot(dx, dy);
    const k = degrees(now.zoom, size.W, size.H) / fingers.size, ax = -dx * k / Math.max(Math.cos(now.lat * Math.PI / 180), 0.35);
    const ay = dy * k, dt = Math.max((at - f.at) / 1000, 0.008), m = Math.min(dt * 14, 1), close = Math.min(now.zoom, 1);
    const less = small(now.zoom);
    now.lon += ax;
    now.lat += ay;
    vx = cap(vx + (ax / dt - vx) * m, (150 - 110 * close) * less);
    vy = cap(vy + (ay / dt - vy) * m, (45 - 25 * close) * less);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, at });
    if (fingers.size === 2) { now.zoom = zoomed + pinch(span() / apart, size.W, size.H); vx = vy = 0; }
    keep();
    wake();
  });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, e => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (!fingers.size) canvas.classList.remove('held');
    if (performance.now() - f.at > 90 || fingers.size || still()) vx = vy = 0;
    if (fingers.size || end === 'pointercancel' || moved >= 6) return;
    const i = under(e, e.pointerType === 'mouse' ? 14 : 24);
    if (i !== chosen || i === null) choose(i === chosen ? null : i);
  });
  canvas.addEventListener('wheel', e => {
    if (mode !== 'open') return;
    e.preventDefault();
    touched();
    now.zoom -= e.deltaY * (e.ctrlKey ? 0.009 : 0.001) * (e.deltaMode ? 16 : 1);
    keep();
  }, { passive: false });
  for (const n of ['gesturestart', 'gesturechange']) canvas.addEventListener(n, e => e.preventDefault());
  el.addEventListener('keydown', e => {
    if (mode !== 'open' || !w || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('a, button')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const i = w.find(size.W / 2, size.H / 2, size.W, size.H, Math.min(size.W, size.H) / 3);
      if (i !== null) { touched(); choose(i); }
      return;
    }
    const d = {
      ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], '+': [0, 0, 1], '=': [0, 0, 1],
      '-': [0, 0, -1], _: [0, 0, -1],
    }[e.key];
    if (!d) return;
    e.preventDefault();
    const from = goal ?? now, by = 14 * (1 - 0.8 * Math.min(now.zoom, 1)) * small(now.zoom);
    touched();
    if (chosen !== null) choose(null);
    aim(from.lat + d[1] * by, from.lon + d[0] * by, from.zoom + d[2] * 0.18);
  });

  // Coming and going

  /** Loads what is needed. False when it cannot be had. */
  async function begin() {
    wait.hidden = true;
    const next = await world(), dark = night.matches;
    if (next && next !== w) {
      w = next;
      canvas.replaceChildren(w.canvas);
      Object.assign(now, { star: null, focus: 0 });
      if (chosen !== null) choose(null);
    }
    const ok = !!next && await dress(next, dark);
    if (!ok && mode !== 'closing') { wait.hidden = false; hint.classList.remove('on'); return false; }
    if (next && !w.canvas.isConnected) canvas.replaceChildren(w.canvas);
    wake();
    return ok;
  }
  /** As it is in the corner of the index, with nobody picked. */
  function fresh() {
    Object.assign(now, { ...HOME, zoom: 0, star: null, focus: 0, since: 9 });
    [idle, goal, fly, chosen, rise] = [true, null, 0, null, null];
    card.classList.remove('on');
    see.tabIndex = -1;
  }
  function finish() {
    el.classList.remove('homing', 'waiting');
    orb(true);
    fresh();
    arrived();
  }
  const arrived = () => { const f = done; done = null; f?.(); };
  night.addEventListener('change', () => { label.is = null; if (w && !el.hidden) dress(w, night.matches).then(wake); });
  addEventListener('resize', wake);
  document.addEventListener('visibilitychange', wake);
  see.tabIndex = -1;

  return {
    el, title: 'Globe of flags',
    leave: () => { if (mode === 'raising' && rise.man !== null) hurry(); else if (chosen !== null) choose(null); else leave('#/flags'); },
    shown() {
      hint.textContent = touch.matches ? 'Drag to spin, pinch to zoom, tap a flag' : 'Drag to spin, scroll to zoom, click a flag';
      if (mode === 'raising' && !rise.seen) { rise.seen = true; return settle(); }
      if (mode === 'raising') arrive(); // it was left half way
      [mode, fly] = ['open', 0];
      settle();
      begin();
    },
    /** One country raises its flag as in the opening, and the world stays to show where it is. The page comes in over the old one as it starts. */
    raise(code) {
      fresh();
      const mine = rise = { t: 0, man: null, dressed: false, seen: false }, quiet = still();
      [mode, idle] = [quiet ? 'open' : 'raising', false];
      canvas.replaceChildren();
      slide(paper, innerWidth, 1);
      const image = photo(thumb(code)).catch(() => null), ready = begin();
      Promise.all([world(), image, quiet && ready]).then(([next, flag]) => {
        if (rise !== mine || !next) return;
        const man = next.men.findIndex(m => m.code === code);
        if (quiet) { rise = null; return choose(man); }
        if (flag) next.meet(man, flag);
        mine.man = man;
        canvas.replaceChildren(next.canvas);
        wake();
      });
      ready.then(ok => { if (rise !== mine) return; mine.dressed = ok; if (!ok) [rise, mode] = [null, 'open']; });
    },
    arriving: wake,
    /** From the corner of the index out to the whole page. `swap` changes the page once this one covers it. */
    async enter(swap) {
      if (mode === 'closing') { [mode, done] = ['opening', swap]; el.classList.remove('homing'); return; }
      fresh();
      slide(paper, innerWidth, 1);
      // If it has to be fetched first, that is better waited for on a page of its own.
      if (still() || !await Promise.race([begin(), new Promise(r => setTimeout(r, 400, false))])) { mode = 'shut'; return swap(); }
      [mode, done, fly] = ['opening', swap, 1];
      canvas.replaceChildren(w.canvas);
      draw();
      orb(false);
      wake();
    },
    /** Back to the corner of the index, which is showing underneath by now. False if it should just go. */
    exit(gone) {
      card.classList.remove('on');
      hint.classList.remove('on');
      goal = null;
      fingers.clear();
      if (still() || !w || w.lost || mode !== 'open' || !wait.hidden) { mode = 'shut'; finish(); return false; }
      chosen = null;
      el.classList.add('homing');
      [mode, done] = ['closing', gone];
      orb(false);
      wake();
      return true;
    },
  };
}
