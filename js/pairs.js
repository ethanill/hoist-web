// False Flag: every pair that is easy to mix up, in any order, against the clock. Two flags, one name, and only one of them is right.
import { country, tell } from './atlas.js';
import { describe } from './art.js';
import { chancesLeft, h, icon, pips } from './dom.js';
import { leave } from './app.js';
import { flagCanvas } from './flags.js';
import { clears } from './passage.js';
import { conclude, penalty, playBar, stopwatch, warn } from './playing.js';
import { progress } from './progress.js';
import { fetchAhead, raise } from './raising.js';
import { results } from './results.js';
import { PairRound, pairs } from './round.js';
import { still } from './stage.js';

/**
 * Two flags and one name. Two figures raise the flags, and either can be picked before they are up. It then says how to tell them apart. `answer` is
 * given the stitches that run out meanwhile.
 */
function suspects(flags, asked, answer) {
  const words = h('p.tell', { role: 'status' }), thread = h('i.thread'), since = Math.max(performance.now(), clears);
  let picked = null;
  const choices = flags.map(code => {
    const label = h('span.label'), flag = h('span.fit', { style: { '--aspect': String(country(code).aspect) } }, flagCanvas(code, { 'aria-hidden': 'true' }));
    const b = h('button.choice', { 'aria-label': describe(code), onclick() {
      if (picked || performance.now() - since < pairs.glimpse * 1000) return;
      picked = code;
      raised();
      for (const c of choices) {
        const yes = c.code === asked;
        c.b.classList.add(yes ? 'yes' : 'no');
        c.b.setAttribute('aria-label', country(c.code).spokenName);
        c.label.append(icon(yes ? 'check' : 'cross'), country(c.code).spokenName);
      }
      words.textContent = (picked === asked ? 'Yes! ' : 'Caught out. ') + tell(...flags);
      answer(code, thread);
    } }, flag, label);
    return { code, b, label, flag };
  });
  const box = h('div.choices', null, choices.map(c => c.b)), raised = raise(box, choices.map(c => ({ code: c.code, cell: c.b, flag: c.flag })));
  return [h('h1', { tabindex: '-1' }, `Which one is ${country(asked).spokenName}?`), box, words, thread];
}

/**
 * One round, with the clock stopped while the reader is told how to tell a pair apart. The next pair then comes up by itself, or sooner with a tap.
 * For `relay`, see `gamePage`. There it has only the closest.
 */
export function pairsPage(relay) {
  const el = relay?.el ?? h('main.page.game.run', { tabindex: '-1' }), home = () => leave('#/games');
  let stop = () => {}, news = [], playing = false;
  /** While a tip is on show: how long it has been, and what counts. */
  let resting = null;
  const out = relay?.leave ?? (() => {
    if (playing) warn({ el, text: resting ? 'This round will be lost.' : undefined, leave: home, stop, again: play }); else home();
  });

  function play() {
    const round = new PairRound(relay && { limit: relay.left, closest: true }), body = h('div.quiz'), dots = pips(relay?.of ?? round.limit);
    const watch = stopwatch(relay && { limit: relay.time, mistakes: () => round.mistakes, late() {
      round.runOut();
      note.textContent = "Time's up.";
      body.inert = true;
      over();
    } });
    const done = h('span.done-count'), note = h('span.note', { role: 'status' }), left = h('b', { 'aria-live': 'polite' });
    /** Shows the results, once there are any to show. */
    let finish = null;
    [news, playing] = [[], true];

    function score() {
      const chances = round.limit - round.mistakes;
      left.textContent = chancesLeft(chances);
      left.classList.toggle('near', chances <= 2);
      dots.left(chances);
    }
    function ask() {
      const i = round.picked.length, { flags, asked } = round.questions[i];
      note.textContent = '';
      done.textContent = `${i + 1} of ${round.size}`;
      done.setAttribute('aria-label', `Pair ${i + 1} of ${round.size}`);
      const focused = body.contains(document.activeElement), old = body.querySelector('.choices');
      body.replaceChildren(...suspects(flags, asked, (code, thread) => {
        watch.pause();
        round.pick(code);
        if (watch.ranOut) round.runOut();
        note.textContent = round.isLate ? "Time's up." : code === asked || round.isLost ? '' : penalty(relay).trim();
        score();
        if (!relay) progress.spotted(round);
        // It is saved at once, whatever becomes of the page, and shown when the reader has seen how to tell the last pair apart.
        if (round.isLost || round.isOver) over(round.isLost ? undefined : asked, new Promise(r => { finish = r; }));
        rest(thread, code === asked ? pairs.rest.right : pairs.rest.wrong);
        // Once the answer has been seen, there is time to get the next pair ready.
        if (i + 1 < round.size && !round.isLost) setTimeout(() => fetchAhead(round.questions[i + 1].flags), 300);
      }));
      if (old && !still()) {
        // The last pair drops out of sight.
        old.classList.add('struck');
        old.inert = true;
        body.querySelector('.choices').append(old);
        setTimeout(() => old.remove(), 200);
      }
      // Whoever plays with the keyboard starts from the question, as the flag they were on has gone.
      if (focused) body.firstChild.focus({ preventScroll: true });
    }
    /** Leaves a tip on show for so many seconds, and goes on. They are not counted while the reader is asked about leaving, or has gone. */
    function rest(thread, seconds) {
      const step = 0.05;
      resting = { gone: 0, ticker: setInterval(() => {
        if (document.hidden || el.inert || el.querySelector('dialog')) return;
        resting.gone += step;
        thread.style.clipPath = `inset(0 ${100 * resting.gone / seconds}% 0 0)`;
        if (resting.gone >= seconds) next();
      }, step * 1000) };
    }
    function rested() {
      clearInterval(resting?.ticker);
      resting = null;
    }
    function next() {
      rested();
      if (finish) finish(); else { watch.resume(); ask(); }
    }
    // Not at once, or tapping twice on a flag would skip what there is to read.
    body.addEventListener('click', () => { if (resting?.gone > 0.4) next(); });
    /** It is over, with this as the last flag, or with none when it was lost. */
    function over(code, seen) {
      conclude({ el, relay, round, watch, stop, seen, record: s => progress.recordPairs(s), show: result }, code);
    }

    el.replaceChildren(playBar(out, h('span.clock', null, watch.el, done), note, h('span.chances', null, left, dots)), body);
    stop = () => {
      playing = false;
      watch.stop();
      rested();
    };
    score();
    ask();
  }

  const words = { done: 'spotted', said: 'You picked', fastest: 'Your fastest round yet.' };
  function result(round, how) {
    el.replaceChildren(...results({ round, ...how, ...words, news, flawless: how.s?.mistakes === 0 && 'False Flag', out, again: play }));
  }

  let begun = false;
  return {
    el, title: 'False Flag', leave: out,
    news(ids) { news.push(...ids); },
    shown() { if (!begun) { begun = true; play(); } },
    gone: () => stop(),
  };
}
