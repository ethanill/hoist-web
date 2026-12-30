// What the games against the clock have in common: the clock itself, the bar across the top, the way out, and how a round ends.
import { cloth } from './art.js';
import { h, iconButton, wait } from './dom.js';
import { anyFlag, clears, turn } from './passage.js';
import { progress } from './progress.js';
import { clock, total } from './round.js';

/**
 * A clock that starts once the page can be seen. It can stop for a while and go on again. With a `limit` it counts down from there, as in The Gauntlet:
 * each of `mistakes()` takes ten seconds off it, and `late` is called if it runs out.
 */
export function stopwatch({ limit, mistakes, late } = {}) {
  let since = Math.max(performance.now(), clears), gone = 0;
  const now = () => gone + (since === null ? 0 : Math.max(0, performance.now() - since) / 1000);
  const left = () => Math.max(0, limit - total({ seconds: now(), mistakes: mistakes() }));
  const el = h('span.time', { role: 'timer', 'aria-label': limit ? 'Time left' : 'Time' });
  const ticker = setInterval(tick, 200);
  function tick() {
    el.textContent = clock(limit ? Math.ceil(left()) : now());
    if (!limit) return;
    el.classList.toggle('near', left() <= 30);
    if (since !== null && !left()) { clearInterval(ticker); late(); }
  }
  tick();
  return {
    el,
    get seconds() { return now(); },
    get ranOut() { return !!limit && !left(); },
    pause() { gone = now(); since = null; },
    resume() { since ??= performance.now(); },
    stop() { clearInterval(ticker); },
  };
}

/** What a mistake does to the clock, which runs the other way in The Gauntlet. */
export const penalty = relay => ` ${relay ? '\u2212' : '+'}10\u00a0seconds`;

/** The bar of a game that fills the page, with the way out of it. */
export const playBar = (out, ...rest) => h('header.play', null, iconButton('close', 'Leave the game', out), ...rest);

/**
 * Warns before a game is left, as all of it would be lost, and offers to start it again instead. The clock runs on meanwhile, or this would be a way
 * to stop it and think. `stop` puts away what is running, and `again` starts afresh.
 */
export function warn({ el, title = 'Leave this round?', text = 'This round will be lost. The clock is still ticking.', leave, stop, again }) {
  if (el.querySelector('dialog')) return;
  const button = (look, label, does, props) => h(`button.${look}`, { onclick() { box.close(); does?.(); }, ...props }, label);
  const box = h('dialog', { 'aria-labelledby': 'leaving', 'aria-describedby': 'losing', onclose: () => box.remove() },
    h('h2', { id: 'leaving' }, title), h('p', { id: 'losing' }, text),
    h('div', null,
      button('soft', 'Restart', () => {
        stop();
        turn({ flag: anyFlag(), swap() { if (el.isConnected) again(); } });
      }),
      button('soft', 'Leave', leave), button('filled', 'Keep playing', null, { autofocus: true })));
  el.append(box);
  box.showModal();
}

/**
 * Ends a round. `code` is the last flag, or missing when it was lost. That has no score, and no painting either, which is for a round that was won.
 * `stop` puts away whatever is running, `pause` is how long the last flag is on show, `record` saves a score and says whether it is a new best, and
 * `show(round, { s, best, opens })` fills the page with the results. With `seen`, they wait for that instead, until the reader asks for them.
 * For `relay`, see `gamePage`. It is given `map` along with the round.
 */
export async function conclude({ el, relay, round, watch, stop, pause, seen, record, show, map }, code) {
  const { seconds } = watch, won = code !== undefined, flag = won ? cloth.country(code) : null;
  const s = won && !relay ? { seconds, mistakes: round.mistakes } : null, shut = progress.locked, best = !!s && record(s);
  stop();
  await (seen ?? wait(won ? pause : 0.9));
  if (relay) return relay.end(round, seconds, flag, map);
  const swap = () => show(round, { s, best, opens: shut && !progress.locked });
  if (won && el.isConnected && !el.hidden) turn({ flag, swap }); else swap();
}
