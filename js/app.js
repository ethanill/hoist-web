// Pages, tabs and the way between them.
import { brought } from './moved.js'; // first, as it tidies the address
import { atlas, load, thumb } from './atlas.js';
import { h, unloaded } from './dom.js';
import { mark, slide } from './glass.js';
import { painter } from './painter.js';
import { anyFlag, bite, turn } from './passage.js';
import { flagPage, indexPage, zoomPage } from './flags.js';
import { gamesPage } from './games.js';
import { cardsPage, learnPage } from './learn.js';
import { pairsPage } from './pairs.js';
import { colourPage } from './colour.js';
import { flaggleHome, gamePage } from './flaggle.js';
import { able, curtain, globePage } from './globe.js';
import { levels } from './round.js';
import { orienteeringHome, routePage } from './orienteering.js';
import { gauntletHome, gauntletPage } from './gauntlet.js';
import { generatorPage } from './generator.js';
import { aboutPage } from './about.js';
import { passportPage, stampNews } from './passport.js';
import { onStamps, progress } from './progress.js';

const app = document.getElementById('app');
/** The main pages, each with the tab it belongs to. */
const mains = {
  flags: ['flags', indexPage], globe: ['flags', globePage], games: ['games', gamesPage], learn: ['games', learnPage],
  flaggle: ['games', flaggleHome], orienteering: ['games', orienteeringHome], generator: ['games', generatorPage],
  gauntlet: ['games', gauntletHome], passport: ['games', passportPage], about: ['about', aboutPage],
};
const known = code => atlas.byCode.has(code);

/** The Gauntlet has no way in until it is open, not even by its address. */
const allowed = hash => /^#\/gauntlet\b/.test(hash) && progress.locked ? '#/games' : hash;

/**
 * A page is { el, title, tab?, night?, shown?(painted), arriving?(), enter?(swap), exit?(gone), gone?(), leave?(), news?(stamps) }.
 * One with a tab keeps the tab bar, and one with `night` is dark whatever the reader has chosen.
 */
const roots = {};
function build(hash) {
  const [, id = 'flags', a, b] = hash.split('/');
  if (id === 'flags' && known(a)) return b === 'zoom' ? zoomPage(a) : flagPage(a);
  if (id === 'learn' && a === 'colour' && known(b)) return colourPage(b);
  if (id === 'learn' && a === 'cards') return cardsPage();
  if (id === 'learn' && a === 'pairs') return pairsPage();
  if (id === 'flaggle' && levels.some(l => l.id === a)) return gamePage(a);
  if (id === 'orienteering' && atlas.regions.some(r => r.id === a)) return routePage(a);
  if (id === 'gauntlet' && a === 'play') return gauntletPage();
  const main = Object.hasOwn(mains, id) && (able || id !== 'globe') ? id : 'flags', [tab, make] = mains[main];
  // Main pages are made once, and stay as they were left.
  return roots[main] ??= Object.assign(make(), { tab });
}

let stack = [], at = -1, page = null;

function reveal(next, painted = false) {
  const old = page !== next && page;
  if (old) old.top = old.el.querySelector('.scroll')?.scrollTop;
  page = next;
  if (!next.el.isConnected) app.append(next.el);
  next.el.hidden = false;
  next.el.classList.remove('waiting');
  // The globe goes back to its corner over the index, and gets out of the way by itself.
  if (old && !(next === roots.flags && old.exit?.(() => { if (page !== old) old.el.hidden = true; }))) old.el.hidden = true;
  const scroll = next.el.querySelector('.scroll');
  if (scroll && next.top) scroll.scrollTop = next.top;
  frame(next);
  next.shown?.(painted);
  next.el.focus({ preventScroll: true });
}

const metas = [...document.querySelectorAll('meta[name=theme-color]')].map(m => [m, m.content]);
/** Turns the lights out for a dark page, or on again. Browsers have bars round the page that go with it. */
function dim(night) {
  if (night === document.documentElement.classList.contains('night')) return;
  document.documentElement.classList.toggle('night', night);
  for (const [m, colour] of metas) m.content = night ? '#25313f' : colour;
  // Safari takes the colours of its bars from what is fixed to the edges of the page, and only looks again when there is something new there.
  if (!('GestureEvent' in window)) return;
  document.querySelectorAll('.hem').forEach(e => e.remove());
  const hems = [h('i.hem.over'), h('i.hem.under')];
  document.body.append(...hems);
  if (!night) setTimeout(() => hems.forEach(e => e.remove()), 2000); // after the bite, which is on top of them, has gone
}

function frame(p) {
  document.body.classList.toggle('tabbed', !!p.tab);
  dim(!!p.night);
  document.title = p.title ? `${p.title} | Hoist` : 'Hoist: flags of the world';
  if (p.tab) mark(p.tab);
}

/** Lets go of pages that can no longer be gone forward to. */
function forget(pages) {
  for (const p of pages) if (p && !Object.values(roots).includes(p)) { p.gone?.(); if (p !== page) p.el.remove(); }
}

/** A flag and the globe lead on to each other without end, so each takes the place of the last one in the history. One step back then always
    leads out of them, to the index or wherever they were opened from. */
const roaming = /^#\/(flags\/\w\w|globe)$/;

/** Moves forward to a page. `flag` is what to paint on the way: any flag unless one is given, null for a page that paints its own.
    `raise` is for the globe: the country whose flag is raised on the way in. `bitten` is for The Gauntlet, which swallows the reader. */
export function go(hash, { flag, plain = false, raise, bitten = false } = {}) {
  if (hash === location.hash) return;
  if (hash === '#/flags' && page === roots.globe && (!at || stack[at - 1] === roots.flags)) return leave(hash);
  const next = build(hash), keepsTabs = !!next.tab && !!page?.tab;
  slide(next.tab); // at once, before the page has been painted
  const instead = roaming.test(location.hash) && roaming.test(hash), old = instead && stack[at];
  forget(stack.slice(at + 1));
  if (!instead) at++;
  stack = [...stack.slice(0, at), next];
  history[instead ? 'replaceState' : 'pushState']({ at }, '', hash);
  const show = painted => {
    if (stack[at] === next) reveal(next, painted); else next.el.hidden = true; // gone on elsewhere already
    if (old) forget([old]);
  };
  // The globe finds its own way home to the index.
  if (plain || page === roots.globe && next === roots.flags) { next.arriving?.(); return reveal(next); }
  if (raise && next.raise) { next.raise(raise); flag = null; }
  else if (next.enter && page === roots.flags) {
    // It makes its own way here, over the page that is being left.
    next.el.classList.add('waiting');
    if (!next.el.isConnected) app.append(next.el);
    next.el.hidden = false;
    return next.enter(() => { if (stack[at] === next) reveal(next); else next.el.hidden = true; });
  }
  if (flag === null) {
    // The new page goes on top at once with only its painting showing, while the brush clears the old one away.
    let lifted = false;
    turn({ flag: null, keepsTabs, swap: () => show(lifted), lift() {
      lifted = true;
      next.el.classList.add('waiting');
      app.append(next.el);
      next.el.hidden = false;
      next.arriving?.();
    } });
  } else {
    if (!next.el.isConnected) { next.el.hidden = true; app.append(next.el); }
    if (bitten) bite(() => show(true)); else turn({ flag: flag ?? anyFlag(), keepsTabs, swap: () => show(true) });
  }
}

/** A step back that is being painted: where to, and the pages it leaves behind. */
let leaving = null;
/** A page that was shown before the browser had gone back to it. */
let ahead = null;
/** Leaves a page: back to where the reader came from, or up to its section if they came straight here. Leaving a game or the passport is painted, as
    the way in was. The pages about flags go back at once. */
export function leave(up) {
  if (leaving) return;
  const painted = !up.startsWith('#/flags');
  if (at > 0 && !painted) return history.back();
  const old = page, step = leaving = { to: Math.max(at - 1, 0), left: [] };
  if (at === 0) {
    history.replaceState({ at }, '', up);
    step.left = [old];
    stack[0] = build(up);
  }
  // The browser may take its time to go back, so neither the paint nor the page waits for it.
  const swap = () => {
    leaving = null;
    old.el.inert = false;
    const next = stack[step.to];
    if (page !== old || !next) return; // gone on elsewhere already, or a page from before a reload, which comes with the browser
    if (at !== step.to) ahead = next;
    reveal(next, painted);
    forget(step.left);
  };
  if (at > 0) history.back();
  old.el.inert = painted; // it is over, though it can be seen until the paint has covered it
  if (painted) turn({ flag: anyFlag(), keepsTabs: !!old.tab && !!stack[step.to]?.tab, swap }); else swap();
}

/** Changes the address without a new step in the history. */
export function rename(hash, title) {
  history.replaceState({ at }, '', hash);
  page.title = title;
  frame(page);
}

addEventListener('popstate', e => {
  let to = e.state?.at;
  if (to === undefined) { to = at + 1; history.replaceState({ at: to }, '', allowed(location.hash)); stack = stack.slice(0, to); } // typed in by hand
  at = to;
  // A game or a quiz that has been left is over. Going forward to it starts another.
  const next = stack[to] ??= build(location.hash), left = stack.slice(to + 1), shown = ahead === next;
  stack.length = to + 1;
  ahead = null;
  if (leaving?.to === to) { leaving.left = left; return; } // it is shown once the paint has covered this one
  if (!shown) reveal(next);
  forget(left);
});

// Links to other pages are painted too, unless they are being opened in a new tab.
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  const hash = a.getAttribute('href');
  // The passport opens by itself, so nothing is painted on the way to it.
  go(hash, { flag: /^#\/flags\/\w\w$/.test(hash) ? null : undefined, plain: hash === '#/passport' });
});
addEventListener('keydown', e => {
  // A dialog is closed by the browser, which would do so at once with one that this same press has opened.
  if (e.key !== 'Escape' || leaving || !page?.leave || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  page.leave();
});

// A page that has a place of its own for new stamps shows them there.
onStamps(ids => {
  if (page?.news) return page.news(ids);
  document.querySelector('.toast')?.remove();
  const note = h('div.toast', { role: 'status', onclick: () => note.remove() }, stampNews(ids));
  document.body.append(note);
  setTimeout(() => note.remove(), 6000);
});

/** The font for titles, as maps and stamps measure words before they are drawn. If it is slow to come, the page does not wait for it. */
const lettering = () => Promise.race([document.fonts.load('1em "Hoist Bodoni"').catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

async function start() {
  const opening = curtain();
  try { await Promise.all([load(), lettering()]); } catch (e) {
    console.error(e);
    opening?.lift();
    app.replaceChildren(h('div.page', null, unloaded('The flags', () => location.reload())));
    return;
  }
  if (brought) progress.receive(brought);
  progress.openPassport();
  // After a reload, earlier pages are made again when they are gone back to.
  at = history.state?.at ?? 0;
  history.replaceState({ at }, '', allowed(location.hash) || '#/flags');
  stack[at] = build(location.hash);
  reveal(stack[at]);
  opening?.play();
  // Get the brush ready once the page is up, so the first turn of a page does not stutter.
  setTimeout(painter, opening ? 8000 : 400);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.search.includes('offline'))) {
    await navigator.serviceWorker.register('sw.js').catch(() => {});
    if (matchMedia('(display-mode: standalone)').matches) {
      navigator.storage?.persist?.();
      const { active } = await navigator.serviceWorker.ready;
      const flags = atlas.countries.flatMap(c => [thumb(c.code), `data/art/${c.code}.json`]);
      const globe = ['flags', 'flags-dark', 'border-a', 'border-b'].map(f => `data/globe/${f}.webp`);
      const maps = ['tiles', ...atlas.regions.map(r => r.id)].map(f => `data/maps/${f}.json`);
      active.postMessage({ keep: [...flags, ...globe, ...maps, 'data/maps/sea.webp'] });
    }
  }
}
start();
