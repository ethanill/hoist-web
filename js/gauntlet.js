// The Gauntlet: Flaggle on Hard, a map of Orienteering and ten False Flags, one after another, each against the clock, with one lot of chances.
import { backButton, bar, count, h, patch, pips } from './dom.js';
import { go, leave } from './app.js';
import { beast, fetched } from './beast.js';
import { gamePage } from './flaggle.js';
import { finishedMap, routePage } from './orienteering.js';
import { pairsPage } from './pairs.js';
import { anyFlag, bite, turn } from './passage.js';
import { playBar, warn } from './playing.js';
import { progress } from './progress.js';
import { made, mark, resultsPage } from './results.js';
import { clock, gauntlet, Run, timed } from './round.js';

/** The three rounds: the game, what it brings, what is done to its flags and what goes before its wrong answers. */
const games = [
  { id: 'flaggle', title: 'Flaggle', text: () => '25 flags, on Hard', done: 'matched', tried: 'You said' },
  { id: 'orienteering', title: 'Orienteering', text: run => `Your map: ${run.region.name}`, done: 'planted', tried: 'You tried' },
  { id: 'pairs', title: 'False Flag', text: () => 'Ten pairs, the closest we have', done: 'spotted', tried: 'You picked' }];
const numbers = ['one', 'two', 'three'];

/** How far a run has got: its rounds, each with the patch of its game, joined by a running stitch. */
const legs = run => h('ol.legs', null, games.map(({ id, title, text, done }, i) => {
  const r = run.rounds[i], state = r ? 'done' : i === run.next ? 'now' : 'later';
  const score = r && `${r.got} ${done}, ${r.mistakes ? count(r.mistakes, 'mistake') : 'no mistakes'}`;
  return h(`li.leg.is-${state}`, null, h('span.sewn', null, patch(id), r && mark('right')),
    h('span', null, h('b', null, title), h('span', null, score ?? text(run))));
}));

/** The way in, once it is open: the beast itself. Until then its panel on the Games page says what has to be done first, and leads nowhere. */
export function gauntletHome() {
  const lair = h('div.lair'), el = h('main.page.gauntlet', { tabindex: '-1' }, bar(backButton(() => leave('#/games'))), h('div.scroll', null, lair));
  const enter = () => go('#/gauntlet/play', { bitten: true });
  const { back, face, maw, wake } = beast({ page: el, lair, label: 'Enter', says: 'Enter The Gauntlet', onclick: enter });
  const last = h('span'), ribbon = h('img.ribbon', { src: 'data/gauntlet/cleared.webp', alt: 'Cleared', draggable: 'false' });
  lair.append(
    back, face, h('h1', null, 'The Gauntlet'), h('p', null, 'Three rounds, ten chances. Tick tock. ', last),
    h('div.bitten', null, maw, ribbon),
    h('ol.trio', { 'aria-label': 'The rounds' }, games.map(({ id, title }) => h('li', null, patch(id), title))));
  return { el, title: 'The Gauntlet', night: true, leave: () => leave('#/games'), shown() {
    const best = progress.gauntlet;
    last.textContent = best ? `Best ${timed(best)}` : 'Make them last.';
    ribbon.hidden = !best;
    wake();
  } };
}

/** One run through it: the rounds, the pauses between them and the results. */
export function gauntletPage() {
  const el = h('main.page.game', { tabindex: '-1' });
  let run = new Run(), leg = null, map = null, news = [], over = false, away = false;

  const home = () => leave('#/gauntlet'), again = () => { [run, map, news, over] = [new Run(), null, [], false]; play(); };
  function out() {
    if (over) return home();
    const text = 'This run will be lost, and the next one starts from round one.';
    warn({ el, title: 'Leave The Gauntlet?', text, leave: home, stop: () => leg.gone(), again });
  }

  function show(look, ...content) {
    el.className = `page game ${look}`;
    el.replaceChildren(...content);
    el.focus({ preventScroll: true });
  }

  function play() {
    const n = run.next, mine = run, relay = {
      el, time: gauntlet.times[n], left: run.left, of: gauntlet.chances, leave: out,
      // The end of a round comes a moment after its last flag, and there may be a new run by then.
      end: ({ sheet, got, mistakes, isLate }, ...rest) => mine === run && end({ sheet, got, mistakes, isLate }, ...rest),
    };
    show(n === 1 ? 'run route' : 'run');
    leg = n === 0 ? gamePage('hard', relay) : n === 1 ? routePage(run.region.id, relay) : pairsPage(relay);
    leg.shown();
  }

  /** A round is over. One that was won is painted over, with `flag`. One that was lost ends the run, in the jaws of the beast. */
  function end(round, seconds, flag, chart) {
    if (away) return;
    leg.gone();
    el.querySelector('dialog')?.close(); // nothing is left to warn about
    map = chart ?? map;
    run.end(round, seconds);
    const before = progress.gauntlet, fastest = !!run.score && progress.recordGauntlet(run.score) && !!before;
    const swap = () => { if (run.next === null) result(fastest); else pause(); };
    if (!el.isConnected || el.hidden) swap(); else if (run.isLost) bite(swap, 0); else turn({ flag, swap });
  }

  function pause() {
    const n = run.rounds.length, time = clock(gauntlet.times[n]), dots = pips(gauntlet.chances), onward = () => turn({ flag: anyFlag(), swap() { if (!away) play(); } });
    dots.left(run.left);
    show('run', playBar(out, h('span.time', { role: 'timer', 'aria-label': 'Time for the next round' }, time)),
      h('div.scroll', null, h('div.column.breather', null,
        h('h1', null, n === 1 ? 'One down, two to go' : 'Two down, one to go'), h('p', null, `Take a breath. You get ${time} for the next one.`),
        h('p.chances', null, dots, h(`b${run.left <= 2 ? '.near' : ''}`, null, run.left === 1 ? '1 chance left' : `${run.left} left`)), legs(run))),
      h('div.foot', null, h('button.filled', { onclick: onward }, `Start round ${numbers[n]}`)));
  }

  /** `fastest`: it took less than the best run before it. */
  function result(fastest) {
    over = true;
    const { score } = run, picture = map && finishedMap(run.region, map, run.rounds[1].sheet);
    show('run', ...resultsPage({
      title: run.isLate ? 'Out of time' : !score ? 'Out of chances' : fastest ? 'New best time!' : 'You survived!',
      how: score ? made(score, fastest && 'Your fastest run yet.')
        : `Round ${numbers[run.rounds.length - 1]} got you, with ${run.got} of ${gauntlet.flags} flags done. Go again?`,
      sheets: run.rounds.map((r, i) => ({ marks: r.sheet, tried: games[i].tried })),
      news, picture, out,
      again,
    }));
    picture?.lay();
  }

  let begun = false;
  fetched().catch(() => {}); // the fangs, for anyone who did not come by the beast's own page
  return {
    el, title: 'The Gauntlet', leave: out,
    news(ids) { news = ids; },
    shown() { if (!begun) { begun = true; play(); } },
    gone() { away = true; leg?.gone(); },
  };
}
