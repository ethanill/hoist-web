// Orienteering: a map of neighbouring countries and ten of their flags. Drag each flag to where it belongs, against the clock.
import { atlas, country, read } from './atlas.js';
import { describe } from './art.js';
import { aimed, arranged, fitted, holster, lines, outlines, placed } from './chart.js';
import { backButton, bar, chancesLeft, h, pips, unloaded } from './dom.js';
import { go, leave } from './app.js';
import { flagImage } from './flags.js';
import { clamp } from './maths.js';
import { anyFlag } from './passage.js';
import { stampPicture } from './passport.js';
import { conclude, penalty, playBar, stopwatch, warn } from './playing.js';
import { progress } from './progress.js';
import { pick } from './random.js';
import { mark, results } from './results.js';
import { aToZ, Round, route, timed } from './round.js';
import { Stage, still } from './stage.js';

/** Shapes are made by the browser from the letters of a path, so they go in as text. Only our own maps do. */
function drawing(className, viewBox, inside) {
  const el = h('span');
  el.innerHTML = `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true">${inside}</svg>`;
  return el.firstChild;
}

// MARK: The list of maps

let tiles = null, last = null;

export function orienteeringHome() {
  const stage = new Stage({ className: 'header' }), cards = h('div.regions');
  const surprise = () => go(`#/orienteering/${pick(atlas.regions.filter(r => r.id !== last)).id}`);
  const el = h('main.page.orienteering', { tabindex: '-1' }, bar(backButton(() => leave('#/games'))),
    h('div.scroll', null, h('div.column', null, stage.el, h('h1', null, 'Orienteering'),
      h('p', null, 'Ten flags, one map and a ticking clock. Drop each flag into the holster of its own country. '
        + 'Get one wrong and it costs you ten seconds and a chance.'),
      h('button.filled.surprise', { onclick: surprise }, 'Surprise me'), cards)));

  /** A map that has been finished has its stamp from the passport on it, turned the same way. The stamp says the best time. */
  function sealed(id) {
    const s = atlas.stamps.find(s => s.id === id), el = stampPicture(s, true);
    el.style.setProperty('--w', String(s.w));
    el.style.setProperty('--turn', `${s.tall[2]}deg`);
    return el;
  }

  function little({ rest, land, dots }) {
    const shapes = [...land.map(d => `<path d="${d}"/>`), ...dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13"/>`)];
    return drawing('land', `0 0 ${tiles.w} ${tiles.h}`, `<path class="rest" d="${rest}"/>${shapes.join('')}`);
  }
  function card({ id, name }) {
    const best = progress.route(id), flawless = progress.flawlessRoute(id), tile = tiles?.maps[id];
    const says = [name, best && `Finished. Best ${timed(best)}`, flawless && 'Flawless run'].filter(Boolean).join('. ');
    return h(`button.region${best ? '.stamped' : ''}`, { 'aria-label': says, onclick: () => go(`#/orienteering/${id}`) },
      h('span.little', null, tile && little(tile), best && sealed(id), flawless && h('img', { src: 'data/levels/flawless.webp', alt: '' })),
      h('b', null, name));
  }
  const fill = () => cards.replaceChildren(...atlas.regions.map(card));
  return { el, title: 'Orienteering', leave: () => leave('#/games'), shown() {
    fill();
    // The names are enough to play by, so the pictures may come later, or not at all.
    if (!tiles) read('maps/tiles').then(t => { tiles = t; fill(); }, () => {});
    stage.show(stage.wanted ?? anyFlag());
    stage.wake();
  } };
}

// MARK: One map

let made = 0;
/** What a flag is planted in, 10 to each side of the foot of its pole. */
const HOLSTER = '<ellipse class="call" rx="10" ry="4.600"/><g><path d="M-10 0V8.500A10 4.600 0 0 0 10 8.500V0Z"/><ellipse rx="10" ry="4.600"/>'
  + '<ellipse class="hole" rx="7.600" ry="3"/></g>';
/** A map with the flags that have been planted. It fits itself to whatever space it is given. */
class Chart {
  constructor(map, codes) {
    const id = `map${made++}`, path = (d, more = '') => `<path d="${d}"${more}/>`, mine = codes.map(c => map.lands[c].d);
    const others = [...map.rest, ...Object.keys(map.lands).filter(c => !codes.includes(c)).map(c => map.lands[c].d)];
    this.map = map;
    this.codes = codes;
    this.done = new Set();
    this.lands = Object.fromEntries(codes.map(c => [c, outlines(map.lands[c].d)]));
    // A country that goes on past the edge of the map ends in a dashed line, and fades out beyond it.
    this.svg = drawing('land', '0 0 10 10', `<defs><clipPath id="${id}">${mine.map(d => path(d, ' clip-rule="evenodd"')).join('')}</clipPath></defs>
      <g class="to-scale"><g class="rest">${others.map(d => path(d)).join('')}</g>
      <g>${codes.map(c => path(map.lands[c].d, ` data-code="${c}"`)).join('')}</g></g>
      <g class="ends" clip-path="url(#${id})"><path class="beyond" fill-rule="evenodd"/><rect/></g>
      <g class="holsters">${codes.map(c => `<g data-code="${c}">${HOLSTER}</g>`).join('')}</g>`);
    // The clip is measured in the map's own units, so it is laid out along with it.
    this.scaled = [...this.svg.querySelectorAll('.to-scale'), ...this.svg.querySelectorAll('clipPath path')];
    this.shape = Object.fromEntries(codes.map(c => [c, this.svg.querySelectorAll(`[data-code="${c}"]`)]));
    this.pins = Object.fromEntries(codes.map(c => [c, h('div.pin', { hidden: true }, h('i'), flagImage(c), h('b'))]));
    this.el = h('div.chart', null, h('span.sea'), this.svg, Object.values(this.pins));
    new ResizeObserver(() => this.lay()).observe(this.el);
  }

  lay() {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    if (!W || !H || W === this.W && H === this.H) return;
    Object.assign(this, { W, H, fit: fitted(this.map, W, H) });
    this.spots = placed(this.map, this.codes, this.fit);
    const { k, x, y } = this.fit, e = 11, set = (el, props) => { for (const [n, v] of Object.entries(props)) el.setAttribute(n, v); };
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    for (const g of this.scaled) g.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
    set(this.svg.querySelector('.ends rect'), { x: e, y: e, width: W - 2 * e, height: H - 2 * e });
    this.svg.querySelector('.beyond').setAttribute('d', `M0 0H${W}V${H}H0ZM${e} ${e}H${W - e}V${H - e}H${e}Z`);
    this.cup = holster(this.spots, this.fit.u);
    // Those further south are nearer, so they go in front.
    for (const s of [...this.spots].sort((a, b) => a.y - b.y)) {
      const el = this.svg.querySelector(`g[data-code="${s.code}"]`);
      set(el, { transform: `translate(${s.x} ${s.y}) scale(${this.cup / 10})` });
      el.parentNode.append(el);
      this.el.append(this.pins[s.code]);
    }
    this.arrange();
  }
  /** Where every flag and name will go is known from the start. */
  arrange() {
    const { W, H, fit: { u } } = this;
    const pen = document.createElement('canvas').getContext('2d'), type = getComputedStyle(this.el), size = parseFloat(type.fontSize) * u;
    this.el.style.setProperty('--u', u);
    pen.font = `${size}px ${type.fontFamily}`;
    const wide = t => pen.measureText(t).width;
    const pins = this.spots.map(s => {
      const c = country(s.code), text = lines(c.spokenName, wide, 88 * u), fh = Math.min(20 * u, 31 * u / c.aspect);
      return { ...s, text, fw: fh * c.aspect, fh, w: Math.max(...text.map(wide)) + 2, h: text.length * size * 1.02 };
    });
    arranged(pins, W, H, u, this.cup).forEach((a, i) => {
      const p = pins[i], el = this.pins[p.code], [pole, img, name, cross] = el.children;
      Object.assign(el.style, { left: `${p.x}px`, top: `${p.y}px` });
      const put = (el, [x, y, w, h]) => Object.assign(el.style, { left: `${x - p.x}px`, top: `${y - p.y}px`, width: `${w}px`, height: `${h}px` });
      put(pole, a.pole);
      put(img, a.flag);
      put(name, a.name);
      if (cross) { cross.style.left = `${a.pole[0] + a.pole[2] / 2 - p.x}px`; cross.style.top = `${a.pole[1] - p.y}px`; }
      name.replaceChildren(...p.text.map(t => h('span', null, t)));
    });
  }

  /** The country at a point of the window, or null. */
  aim(px, py) {
    const r = this.el.getBoundingClientRect();
    if (!this.spots || px < r.left || px > r.right || py < r.top || py > r.bottom) return null;
    return aimed(this.spots, this.lands, this.done, this.fit, px - r.left, py - r.top);
  }
  /** Where the holster of a country is in the window, if a flag at this point is close enough to click into it. */
  click(code, px, py) {
    const s = this.spots.find(s => s.code === code), r = this.el.getBoundingClientRect();
    return s && Math.hypot(r.left + s.x - px, r.top + s.y - py) < 40 * this.fit.u ? [r.left + s.x, r.top + s.y] : null;
  }
  mark(code) {
    if (code === this.marked) return;
    for (const [c, on] of [[this.marked, false], [code, true]]) this.shape[c]?.forEach(el => el.classList.toggle('over', on));
    this.marked = code;
  }
  plant(code, { slotted } = {}) {
    this.done.add(code);
    this.el.classList.remove('new');
    this.pins[code].classList.toggle('slotted', !!slotted);
    this.shape[code].forEach(el => el.classList.add('done'));
    this.pins[code].hidden = false;
  }
}

/** A map after a round, with every flag in its place, those that were never reached as well. The mistakes can be found on it by their crosses. */
export function finishedMap(region, map, sheet) {
  const chart = new Chart(map, sheet.map(m => m.flag));
  for (const m of sheet) {
    chart.plant(m.flag);
    if (m.mark === 'mixed') chart.pins[m.flag].append(mark('mixed'));
  }
  const style = { '--shape': String(clamp(map.w / map.h, 0.9, 1.7)) };
  const el = h('div.finished', { role: 'img', 'aria-label': `${region.name}, with every flag in its place`, style }, chart.el);
  return Object.assign(el, { lay: () => chart.lay() });
}

/** One round. For `relay`, see `gamePage`. */
export function routePage(id, relay) {
  const el = relay?.el ?? h('main.page.game.route', { tabindex: '-1' });
  const region = atlas.regions.find(g => g.id === id), level = route(region), home = () => leave('#/orienteering');
  let stop = () => {}, map = null, news = [], playing = false;
  const out = relay?.leave ?? (() => { if (playing) warn({ el, leave: home, stop, again: play }); else home(); });
  if (!relay) last = id;

  function play() {
    [news, playing] = [[], true];
    const round = new Round(relay ? { ...level, limit: relay.left } : level), chart = new Chart(map, round.flags);
    const watch = stopwatch(relay && { limit: relay.time, mistakes: () => round.mistakes, late() {
      round.runOut();
      hold(null);
      say("Time's up.");
      over();
    } });
    let held = null, quiet = 0;
    const tally = h('span.tally'), left = h('span.unseen', { 'aria-live': 'polite' }), dots = pips(relay?.of ?? round.limit);
    const note = h('p.told', { role: 'status' });
    const tray = h('div.tray', { role: 'group', 'aria-label': 'Flags' });
    const lands = h('div.lands', { role: 'group', 'aria-label': 'Countries, A to Z' });

    function score() {
      const chances = round.limit - round.mistakes;
      tally.replaceChildren(`${round.matched.size} of ${round.flags.length}`, h('span', null, ' planted'));
      left.textContent = chancesLeft(chances);
      dots.left(chances);
    }
    function say(text) {
      clearTimeout(quiet);
      note.textContent = text;
      note.classList.toggle('shown', !!text);
      if (text) quiet = setTimeout(() => note.classList.remove('shown'), 2600);
    }
    function hold(b) {
      held?.setAttribute('aria-pressed', 'false');
      held = b;
      held?.setAttribute('aria-pressed', 'true');
      chart.el.classList.toggle('ready', !!held);
    }

    /** A flag in the tray. Drag it on to the map, or tap it and then tap the country. */
    function piece(code) {
      const b = h('button.spot', { 'aria-label': describe(code), 'aria-pressed': 'false' }, flagImage(code));
      let from = null, at = null, ghost = null, moved = false;
      // A finger would hide what it points at, so the flag is on a pole and the foot of the pole does the aiming, a little above the finger.
      const foot = touch => [at[0], at[1] - (touch ? Math.min(46, Math.max(0, innerHeight - at[1]) * 0.9) : 0)];
      // Close to a holster it clicks into it, so that where it would go can be seen before it is let go.
      const follow = touch => {
        const p = foot(touch), to = chart.aim(...p), slot = to && chart.click(to, ...p), [x, y] = slot || p;
        ghost.classList.toggle('slotted', !!slot);
        ghost.style.transform = `translate(${x}px, ${y}px)`;
        chart.mark(to);
      };
      const end = (drop, touch) => {
        from = null;
        if (!ghost) return;
        const to = drop && chart.aim(...foot(touch)), box = ghost.querySelector('.flag').getBoundingClientRect(), slotted = ghost.matches('.slotted');
        ghost.remove();
        ghost = null;
        chart.mark(null);
        chart.el.classList.remove('ready');
        b.classList.remove('gone');
        if (!to || !match(b, to, slotted)) spring(b, box);
      };
      b.addEventListener('pointerdown', e => {
        if (e.button || !e.isPrimary || b.disabled || !playing) return;
        from = at = [e.clientX, e.clientY];
        moved = false;
        b.setPointerCapture(e.pointerId);
      });
      b.addEventListener('pointermove', e => {
        if (!from || !e.isPrimary) return;
        const touch = e.pointerType !== 'mouse';
        at = [e.clientX, e.clientY];
        if (!ghost && Math.hypot(at[0] - from[0], at[1] - from[1]) > 5) {
          moved = true;
          hold(null);
          say('');
          ghost = h('div.held', { 'aria-hidden': 'true' }, h('span', null, h('i'), flagImage(code)));
          ghost.style.setProperty('--u', chart.fit.u);
          el.append(ghost);
          chart.el.classList.add('ready');
          b.classList.add('gone');
        }
        if (ghost) follow(touch);
      });
      b.addEventListener('pointerup', e => end(moved, e.pointerType !== 'mouse'));
      b.addEventListener('pointercancel', () => end(false));
      b.addEventListener('click', () => {
        if (moved) { moved = false; return; }
        if (!b.disabled && playing) hold(held === b ? null : b);
      });
      b.code = code;
      return b;
    }
    /** Back to its place in the tray, from where it was let go. */
    function spring(b, box) {
      if (still()) return;
      const img = b.firstChild, to = img.getBoundingClientRect();
      const x = box.x + box.width / 2 - to.x - to.width / 2, y = box.y + box.height / 2 - to.y - to.height / 2;
      const transform = [`translate(${x}px, ${y}px) scale(${box.width / to.width})`, 'none'];
      img.animate({ transform }, { duration: 320, easing: 'cubic-bezier(.3, 1.2, .5, 1)' });
    }

    /** True when the flag has been planted. */
    function match(b, code, slotted) {
      if (!playing) return false;
      const focused = b.matches(':focus-visible'), right = round.place(code, b.code);
      hold(null);
      if (right) {
        say('');
        chart.plant(code, { slotted });
        b.disabled = true;
        b.setAttribute('aria-label', `${country(code).spokenName}, planted`);
        lands.querySelector(`[data-code="${code}"]`).disabled = true;
        if (focused || lands.contains(document.activeElement)) [...tray.children].find(x => !x.disabled)?.focus();
        if (round.isOver) over(code);
      } else {
        // It does not say which country that was, or a mistake would give an answer away.
        const chances = round.limit - round.mistakes;
        say(`Not there.${chances === 1 ? ' One chance left.' : chances ? penalty(relay) : ''}`);
        b.classList.remove('shake');
        b.getBoundingClientRect();
        b.classList.add('shake');
        if (round.isLost) over();
      }
      score();
      return right;
    }
    /** It is over, with this as the last flag, or with none when it was lost. */
    function over(code) {
      conclude({ el, relay, round, watch, stop, pause: 1, record: s => progress.recordRoute(s, id), show: result, map }, code);
    }

    // With a flag chosen, a tap on the map plants it.
    chart.el.addEventListener('click', e => { const to = held && chart.aim(e.clientX, e.clientY); if (to) match(held, to); });
    chart.el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && held) chart.mark(chart.aim(e.clientX, e.clientY)); });
    chart.el.addEventListener('pointerleave', () => { if (held) chart.mark(null); });
    // The same for the keyboard and for anyone who cannot see the map: every country, by name.
    lands.append(...aToZ(round.flags).map(c => h('button', {
      'data-code': c, 'aria-label': country(c).spokenName,
      onfocus: () => chart.mark(c), onblur: () => chart.mark(null),
      onclick(e) { e.stopPropagation(); if (held) match(held, c); },
    })));
    chart.el.append(lands);
    tray.append(...round.flags.map(piece));
    el.replaceChildren(playBar(out, h('div.where', null, h('h1', null, region.name), h('span.score', null, tally, dots, left)), watch.el),
      h('div.field', null, h('div.ground', null, chart.el, note), tray));
    stop = () => { playing = false; watch.stop(); clearTimeout(quiet); };
    chart.el.classList.add('new');
    chart.lay();
    score();
  }

  const words = { done: 'planted', said: 'You tried', fastest: 'Your fastest on this map yet.' };
  function result(round, how) {
    const picture = finishedMap(region, map, round.sheet), flawless = how.s?.mistakes === 0 && region.name;
    el.replaceChildren(...results({ round, ...how, ...words, news, flawless, picture, out, again: play }));
    picture.lay();
  }

  async function begin() {
    el.replaceChildren(playBar(out));
    try { map = await read(`maps/${id}`); } catch { return el.append(unloaded('The map', begin)); }
    if (!gone) play();
  }
  let begun = false, gone = false;
  return {
    el, title: `Orienteering, ${region.name}`, leave: out,
    news(ids) { news = ids; },
    shown() { if (!begun) { begun = true; begin(); } },
    gone() { gone = true; stop(); },
  };
}
