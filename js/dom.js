// Small helpers for making pages.
import { atlas } from './atlas.js';

/** h('button.wide', { onclick }, 'Text', child) */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.'), el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (name === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'style') for (const [s, x] of Object.entries(v)) el.style.setProperty(s, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'role' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
  return el;
}

const shapes = {
  flag: '<path d="M5 21V4"/><path d="M5 4.5c3-1.6 5.300 1.400 8.500.6 2-.5 3.500-1.100 5.500-.9v9.300c-2-.2-3.500.4-5.500.9-3.200.8-5.500-2.200-8.500-.6z"/>',
  brush: '<path d="M20.500 3.500c-4 1.800-8 5.600-10.300 9l2.300 2.300c3.400-2.300 6.800-6.600 8-11.300z"/><path d="M9 13.700c-2.300.2-3.300 1.700-3.500 3.500-.1 1.300-.9 2.200-2.200 2.600 3.700 1.200 7.600.2 7.900-3.700z"/>',
  shuffle: '<path d="M3 7h3.500c5 0 6 10 11 10H21"/><path d="M3 17h3.500c1.700 0 3-1.200 4-2.800M13.500 9.800c1-1.600 2.300-2.800 4-2.800H21"/><path d="M18.300 4.200 21 7l-2.700 2.800M18.300 14.200 21 17l-2.700 2.800"/>',
  filter: '<path d="M4 7.500h16M7 12h10M10 16.500h4"/>',
  // Filled in, for the menu.
  flagged: '<path d="M5 21V4"/><path fill="currentColor" d="M5 4.5c3-1.6 5.300 1.400 8.500.6 2-.5 3.500-1.100 5.500-.9v9.300c-2-.2-3.500.4-5.500.9-3.200.8-5.500-2.200-8.500-.6z"/>',
  piece: '<path fill="currentColor" d="M4 8.500h4.200c.5 0 .7-.5.5-.9a2.300 2.300 0 1 1 4.200 0c-.2.4 0 .9.500.9H18v4.200c0 .5.500.7.900.5a2.100 2.100 0 1 1 0 3.900c-.4-.2-.9 0-.9.500V21H4v-3.500c0-.5.500-.7.900-.5a2.200 2.200 0 1 0 0-4c-.4.2-.9 0-.9-.5z"/>',
  about: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 2.200a9.800 9.800 0 1 0 0 19.600 9.800 9.800 0 0 0 0-19.600zM11.900 5.900a1.450 1.450 0 1 1 0 2.900 1.450 1.450 0 0 1 0-2.900zM10.300 10.400h2.700v5.300h1.300v1.600H9.800v-1.600h1.400V12h-.9z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', back: '<path d="m14.500 5-7 7 7 7"/>', up: '<path d="m5 15 7-7 7 7"/>', down: '<path d="m5 9 7 7 7-7"/>',
  check: '<path d="m4.500 12.500 5 5 10-11"/>', cross: '<path d="m7 7 10 10M17 7 7 17"/>',
  none: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>',
  lock: '<rect x="5.500" y="11" width="13" height="9" rx="2" fill="currentColor"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  open: '<rect x="5.500" y="11" width="13" height="9" rx="2"/><path d="M8.500 11V7.500a3.500 3.500 0 0 1 6.800-1.200"/>',
  save: '<path d="M7 4h10v16l-5-4-5 4z"/>', saved: '<path d="M7 4h10v16l-5-4-5 4z" fill="currentColor"/>',
  share: '<path d="M12 15V3.500M8.300 7 12 3.300 15.700 7"/><path d="M8 10.500H5.500V20.500h13V10.500H16"/>',
  search: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/>',
  ruler: '<rect x="2.500" y="8" width="19" height="8" rx="1"/><path d="M6.500 8v3.500M10 8v2.500M13.500 8v3.500M17 8v2.500"/>',
};
export function icon(name, className = '') {
  const el = h(`span.icon${className && '.' + className}`, { 'aria-hidden': 'true' });
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round">'
    + `${shapes[name]}</svg>`;
  return el;
}
export const iconButton = (name, label, onclick, className = '') =>
  h(`button.round${className}`, { 'aria-label': label, title: label, onclick }, icon(name));
const sewn = (tag, name, alt = '') => h(tag, { src: `data/${name}.webp`, alt, width: 94, height: 94 });
/** An embroidered patch, from Tools/make_patches.swift. Something else can be sewn over it, which has the room of a whole patch round it. */
export const patch = (name, over) => over ? h('span.patch', null, sewn('img', `games/${name}`), sewn('img', ...overs[over])) : sewn('img.patch', `games/${name}`);
const overs = { padlock: ['games/padlock'], cleared: ['games/cleared', 'Cleared'], flawless: ['levels/flawless', 'Flawless run'] };
/** A flag for each chance: a dove. `left(n)` turns those that are gone into Jolly Rogers. */
export function pips(n) {
  const el = h('span.pips', { 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('i')));
  el.left = n => [...el.children].forEach((p, i) => {
    const used = i >= n;
    if (p.firstChild && used === p.classList.contains('used')) return;
    const shapes = atlas.chances[used ? 'lost' : 'left'].map(({ c, d }) => `<path fill="${c}" d="${d}"/>`);
    p.innerHTML = `<svg viewBox="0 0 48 32">${shapes.join('')}</svg>`;
    p.classList.toggle('used', used);
  });
  return el;
}
/** The bar across the top of a page: something on the left, a title, and something on the right. */
export const bar = (left, title, right) => h('header.bar', null, left ?? h('span'),
  typeof title === 'string' ? h('h1.title', null, title) : title ?? h('span'), right ?? h('span'));
export const backButton = onclick => iconButton('back', 'Back', onclick);
/** The name of a game over its score, for the bar at the top. */
export const named = (name, tally) => h('span.named', null, h('b.title', null, name), tally);
/** Says that something could not be loaded, with a button to try again. */
export const unloaded = (what, again, props) => h('div.empty', { role: 'status', ...props }, h('h2', null, `${what} could not be loaded`),
  h('p', null, 'Check your connection, then try again.'), h('button.filled', { onclick: again }, 'Try again'));

/** A canvas drawn in a space of the given size, redrawn sharply whenever it is laid out at another size. */
export function vector(w, h_, draw, props) {
  const el = h('canvas', props);
  let done = 0;
  el.redraw = () => {
    const width = Math.round(el.clientWidth * Math.min(devicePixelRatio || 1, 3));
    if (!width) return;
    el.width = done = width;
    el.height = Math.round(width * h_ / w);
    const ctx = el.getContext('2d');
    ctx.scale(el.width / w, el.height / h_);
    el.paint(ctx);
  };
  el.paint = draw;
  el.style.aspectRatio = `${w} / ${h_}`;
  new ResizeObserver(() => { if (Math.round(el.clientWidth * Math.min(devicePixelRatio || 1, 3)) !== done) el.redraw(); }).observe(el);
  return el;
}

export const wait = s => new Promise(r => setTimeout(r, s * 1000));
export const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** How many more mistakes a round will stand. */
export const chancesLeft = n => `${n ? count(n, 'chance') : 'No chances'} left`;
