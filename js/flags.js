// The index of flags, one flag's page, and a flag on its own to look at closely.
import { atlas, country, lookAlikes, thumb } from './atlas.js';
import { cloth, drawing, pickOut } from './art.js';
import { distance } from './color.js';
import { able } from './globe.js';
import { backButton, bar, h, icon, iconButton, vector } from './dom.js';
import { go, leave, rename } from './app.js';
import { clamp } from './maths.js';
import { progress } from './progress.js';
import { find } from './search.js';
import { Stage, still } from './stage.js';

const continents = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];

export const flagImage = (code, props) => h(`img.flag${code === 'np' ? '.cut' : ''}`, {
  src: thumb(code), alt: '', decoding: 'async', draggable: 'false', ...props,
});
/** A flag hanging in a 3:2 space from the same line as its neighbours, whatever its proportions. */
export const hung = (code, props) => h('span.hung', null, flagImage(code, props));

/** The little globe in the corner of the index, just as the opening leaves it. */
const orb = () => h('a.round.orb', { href: '#/globe', title: 'Globe', 'aria-label': 'Globe of flags' },
  h('picture', null,
    h('source', { srcset: 'data/globe/small-dark.webp', media: '(prefers-color-scheme: dark)' }),
    h('img', { src: 'data/globe/small.webp', alt: '', width: 44, height: 44, draggable: 'false' })));

export function indexPage() {
  const list = h('div.list'), scrub = h('div.scrub', { 'aria-hidden': 'true' }), scroll = h('div.scroll', null, list);
  const title = h('h1.title', null, 'Flag Index');
  const box = h('input', {
    type: 'search', placeholder: 'Country, capital or symbol', 'aria-label': 'Search by country, capital or symbol',
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: render,
  });
  const clear = h('button.clear', { 'aria-label': 'Clear text', onclick() { box.value = ''; render(); box.focus(); } }, icon('close'));
  const where = h('select', { 'aria-label': 'Continent', onchange: render },
    h('option', { value: '' }, 'All continents'), continents.map(c => h('option', { value: c }, c)));
  box.addEventListener('keydown', e => { if (e.key === 'Enter') box.blur(); });

  function cell(c, why = []) {
    const done = progress.painted(c.code);
    return h('a.cell', {
      href: `#/flags/${c.code}`, 'data-code': c.code,
      'aria-label': [c.spokenName, ...why, ...(done ? ['coloured from memory'] : [])].join(', '),
    },
      hung(c.code, { loading: 'lazy', width: 540, height: 360 }),
      h('span.name', null, c.name, done && icon('brush', 'badge')),
      why.map(w => h('span.why', null, w)));
  }

  function render() {
    const sought = box.value.trim(), only = where.value, here = c => !only || c.continent === only;
    const found = sought ? find(sought) : { named: atlas.countries, showing: [], insteadOf: null };
    const named = found.named.filter(here), showing = found.showing.filter(x => here(x.country)), letters = [...new Set(named.map(c => c.letter))];
    title.textContent = only || 'Flag Index';
    clear.hidden = !box.value;
    where.parentElement.classList.toggle('on', !!only);
    list.classList.toggle('searching', !!sought);
    list.replaceChildren(...letters.map(l => h('section.letter', { 'data-letter': l },
      h('h2', null, l), h('div.grid', null, named.filter(c => c.letter === l).map(c => cell(c))))));
    if (showing.length) {
      list.append(h('section.found', null,
        h('h2', null, `${showing.length} ${showing.length === 1 ? 'flag' : 'flags'} with “${found.insteadOf ?? sought}”`),
        found.insteadOf && h('p.quiet', null, `Nothing matches “${sought}” exactly.`),
        h('div.grid', null, showing.map(x => cell(x.country, x.why)))));
    }
    if (!named.length && !showing.length) {
      list.append(h('div.empty', { role: 'status' }, icon('flag'), h('h2', null, `No flag matches “${sought}”`),
        h('p', null, only ? `You are only searching ${only}. Choose All continents to widen the search.`
          : 'Try a country, a capital, or something on a flag, such as bird, green star or cross.')));
    }
    scrub.hidden = !!sought;
    scrub.replaceChildren(...letters.map(l => h('b', null, l)));
    scroll.scrollTop = 0;
  }

  // Touch the letters and slide to jump.
  let current = null;
  const jump = e => {
    const all = [...scrub.children], r = all[0].getBoundingClientRect();
    const i = clamp(Math.floor((e.clientY - r.top) / r.height), 0, all.length - 1);
    if (all[i] === current) return;
    current?.classList.remove('on');
    current = all[i];
    current.classList.add('on');
    scroll.scrollTop = list.querySelector(`[data-letter="${current.textContent}"]`).offsetTop - 8;
  };
  scrub.addEventListener('pointerdown', e => { scrub.setPointerCapture(e.pointerId); jump(e); });
  scrub.addEventListener('pointermove', e => { if (scrub.hasPointerCapture(e.pointerId)) jump(e); });
  for (const end of ['pointerup', 'pointercancel']) scrub.addEventListener(end, () => { current?.classList.remove('on'); current = null; });

  const el = h('main.page.index', { tabindex: '-1' },
    bar(null, title, able ? orb() : null),
    h('div.search', null, icon('search'), box, clear, h('label.pick', { title: 'Continent' }, icon('filter'), where)), scroll, scrub);
  render();
  let known = progress.paintedCount;
  return { el, title: '', shown() {
    if (known !== progress.paintedCount) { known = progress.paintedCount; const top = scroll.scrollTop; render(); scroll.scrollTop = top; }
  } };
}

/** The full vector flag, able to pick out one part. */
export function flagCanvas(code, props) {
  const c = country(code), holder = h('span.canvas', { style: { 'aspect-ratio': String(c.aspect) }, role: 'img', ...props });
  let base = null;
  holder.pick = async part => {
    const d = await drawing(code);
    for (const old of holder.querySelectorAll('.pick')) { old.classList.remove('in'); setTimeout(() => old.remove(), 260); }
    if (!part) return;
    const top = vector(d.art.w, d.art.h, ctx => d.draw(ctx, { recolor: pickOut(part) }), { class: 'pick' });
    holder.append(top);
    top.redraw();
    top.getBoundingClientRect(); // so that it fades in
    top.classList.add('in');
  };
  // The small picture stands in until the shapes arrive.
  holder.append(flagImage(code, { class: 'stand-in' }));
  drawing(code).then(d => {
    base = vector(d.art.w, d.art.h, ctx => d.draw(ctx));
    holder.prepend(base);
    base.redraw();
    holder.querySelector('.stand-in')?.remove();
  }, () => {});
  return holder;
}

/** Just the emblem, on a square of whatever lies behind it. */
export function emblemCrop(code) {
  const holder = h('span.crop');
  drawing(code).then(d => {
    const [x, y, w, t] = d.art.box ?? [0, 0, d.art.w, d.art.h], side = Math.max(w, t) * 1.12;
    const v = vector(side, side, ctx => { ctx.translate(side / 2 - x - w / 2, side / 2 - y - t / 2); d.draw(ctx); });
    holder.append(v);
    v.redraw();
  }, () => {});
  return holder;
}

/** A flag drawn the way flag laws draw it: with its hoist and fly measured. */
function measured(c, flag) {
  const [hoist, fly] = [c.ratio.split(':')[0], c.ratio.split(':').at(-1)];
  return h('div.measured', { style: { 'max-width': `calc(var(--tall) * ${c.aspect} + 26px)` } },
    h('span.dim.v', { 'aria-hidden': 'true' }, h('b', null, hoist)), flag, h('span'), h('span.dim', { 'aria-hidden': 'true' }, h('b', null, fly)));
}

export function flagPage(code) {
  const stage = new Stage({ className: 'header' }), scroll = h('div.scroll'), all = atlas.countries;
  const el = h('main.page.detail', { tabindex: '-1' },
    bar(backButton(() => leave('#/flags')), null, h('span.pair', null,
      iconButton('up', 'Previous flag', () => step(-1)), iconButton('down', 'Next flag', () => step(1)))), scroll);
  const page = { el, title: country(code).spokenName, tab: 'flags', leave: () => leave('#/flags') };

  function step(n) { select(all[(all.indexOf(country(code)) + n + all.length) % all.length].code); }
  function select(next) {
    code = next;
    fill();
    scroll.scrollTop = 0;
    rename(`#/flags/${code}`, country(code).spokenName);
    stage.show(cloth.country(code));
  }
  el.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

  function fill() {
    const c = country(code), flag = flagCanvas(code, { 'aria-hidden': 'true' });
    let picked = null;
    const parts = c.parts.map(p => {
      const row = h('button.part', { 'aria-pressed': 'false', disabled: !p.paths.length, onclick() {
        picked = picked === p ? null : p;
        for (const r of rows.children) r.setAttribute('aria-pressed', String(r === row && picked === p));
        flag.pick(picked);
      } }, swatch(p, code), h('span', null, h('b', null, p.title), h('span', null, p.text)));
      return row;
    });
    const rows = h('div.parts', null, parts), pairs = lookAlikes(code), closer = `#/flags/${code}/zoom`;
    const facts = [['Adopted', c.adopted], ['Proportions', c.ratio], ['Capital', c.capital], ['Continent', c.continent]];
    scroll.replaceChildren(h('div.column', null,
      h('div.hoisted', null, stage.el),
      h(`h1.country.settle${c.spokenName.length > 17 ? '.long' : ''}`, null, c.spokenName),
      h('a.pinned.settle', {
        href: closer, 'aria-label': `Flag of ${c.spokenName}, ${c.ratio}. Opens full screen.`,
        onclick(e) { e.preventDefault(); e.stopPropagation(); go(closer, { plain: true }); },
      }, measured(c, flag)),
      h('div.about.settle', null,
        h('dl', null, facts.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))),
        h('p', null, c.history),
        h('section', null, h('h2', null, 'Reading the flag'), h('p.quiet', null, 'Tap a part to pick it out above.'), rows),
        pairs.length > 0 && h('section', null, h('h2', null, 'Easily confused with'), pairs.map(p => {
          const other = country(p.a === code ? p.b : p.a);
          return h('button.alike', { onclick: () => select(other.code) }, flagImage(other.code, { class: `flag${other.code === 'np' ? ' cut' : ''}` }),
            h('span', null, h('b', null, other.spokenName), h('span', null, p.tell)));
        })),
        able && h('button.filled', { onclick: () => go('#/globe', { raise: code }) }, 'See it on the globe'))));
  }

  fill();
  const settle = () => { el.classList.add('arrived'); };
  // The painting begins large and low, then settles into its place at the head of the page.
  page.arriving = () => { el.classList.add('arrival'); stage.show(cloth.country(code)); };
  page.shown = painted => {
    // The words come up once the old page has gone.
    if (painted && !still()) requestAnimationFrame(settle); else settle();
    stage.show(cloth.country(code));
    stage.wake();
  };
  return page;
}

function swatch(p, code) {
  if (p.colors) {
    const shades = p.colors.reduce((out, c) => out.some(o => distance(o, c) < 0.25) ? out : [...out, c], []);
    return h('span.swatch', null, shades.map(c => h('i', { style: { background: c } })));
  }
  return p.paths.length ? h('span.swatch', null, emblemCrop(code)) : h('span.swatch.plain', null, icon('ruler'));
}

/** Full screen. Pinch, scroll or double-tap to look closer. Drawn from the shapes again at each size. */
export function zoomPage(code) {
  const c = country(code), canvas = h('canvas', { role: 'img', 'aria-label': `Flag of ${c.spokenName}` }), touches = new Map();
  const el = h('main.page.zoom', { tabindex: '-1' }, canvas, iconButton('close', 'Close', () => leave(`#/flags/${code}`), '.float'));
  let d = null, view = { k: 1, x: 0, y: 0 }, drawn = { ...view }, timer = 0, lastTap = 0, moved = false;

  const fit = () => {
    const W = el.clientWidth, H = el.clientHeight, w = Math.min(W - 24, (H - 160) * c.aspect);
    return { W, H, w, h: w / c.aspect };
  };
  function keep() {
    const { W, H, w, h } = fit(), rx = Math.max(0, (w * view.k - W) / 2 + 12), ry = Math.max(0, (h * view.k - H) / 2 + 12);
    view.x = clamp(view.x, -rx, rx);
    view.y = clamp(view.y, -ry, ry);
  }
  function draw() {
    if (!d) return;
    const { W, H, w } = fit(), s = Math.min(devicePixelRatio || 1, 3);
    if (!W) return;
    canvas.width = W * s;
    canvas.height = H * s;
    const ctx = canvas.getContext('2d'), k = w / d.art.w * view.k;
    ctx.scale(s, s);
    ctx.translate(W / 2 + view.x, H / 2 + view.y);
    ctx.scale(k, k);
    ctx.translate(-d.art.w / 2, -d.art.h / 2);
    d.draw(ctx);
    drawn = { ...view };
    canvas.style.transform = '';
  }
  /** Stretches the last drawing while fingers are moving, and draws it afresh once they rest. */
  function move() {
    keep();
    const k = view.k / drawn.k;
    canvas.style.transform = `translate(${view.x - drawn.x * k}px, ${view.y - drawn.y * k}px) scale(${k})`;
    clearTimeout(timer);
    timer = setTimeout(draw, 120);
  }
  function zoom(k, px, py) {
    const { W, H } = fit(), to = clamp(k, 1, 12), f = to / view.k, ax = px - W / 2, ay = py - H / 2;
    view = { k: to, x: ax - (ax - view.x) * f, y: ay - (ay - view.y) * f };
    move();
  }
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    moved = touches.size > 1;
  });
  canvas.addEventListener('pointermove', e => {
    const old = touches.get(e.pointerId);
    if (!old) return;
    const now = [e.clientX, e.clientY], other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    if (Math.hypot(now[0] - old[0], now[1] - old[1]) > 2) moved = true;
    touches.set(e.pointerId, now);
    if (other) {
      const was = Math.hypot(old[0] - other[0], old[1] - other[1]), is = Math.hypot(now[0] - other[0], now[1] - other[1]);
      view.x += (now[0] - old[0]) / 2;
      view.y += (now[1] - old[1]) / 2;
      zoom(view.k * is / Math.max(was, 1), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    } else { view.x += now[0] - old[0]; view.y += now[1] - old[1]; move(); }
  });
  canvas.addEventListener('pointerup', e => {
    touches.delete(e.pointerId);
    if (moved) return;
    if (e.timeStamp - lastTap >= 320) { lastTap = e.timeStamp; return; }
    lastTap = 0;
    if (view.k > 1.01) { view = { k: 1, x: 0, y: 0 }; move(); } else zoom(4, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', e => touches.delete(e.pointerId));
  el.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(view.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY);
  }, { passive: false });
  new ResizeObserver(() => { view = { k: 1, x: 0, y: 0 }; draw(); }).observe(el);
  drawing(code).then(x => { d = x; draw(); }, () => {});
  return { el, title: c.spokenName, leave: () => leave(`#/flags/${code}`) };
}
