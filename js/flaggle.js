// Flaggle: match the names to the flags, against the clock. In a wide window every flag is on show, with the names below.
// Anywhere smaller the flags would be tiny, so they scroll down one side, with every name on the other.
import { country } from './atlas.js';
import { describe } from './art.js';
import { backButton, bar, chancesLeft, h, icon, pips } from './dom.js';
import { go, leave } from './app.js';
import { flagImage } from './flags.js';
import { below, beside } from './nameboxes.js';
import { anyFlag, clears } from './passage.js';
import { conclude, penalty, playBar, stopwatch, warn } from './playing.js';
import { progress } from './progress.js';
import { results } from './results.js';
import { levels, Round, timed } from './round.js';
import { Stage } from './stage.js';

export function flaggleHome() {
  const stage = new Stage({ className: 'header' }), cards = h('div.levels');
  const el = h('main.page.flaggle', { tabindex: '-1' }, bar(backButton(() => leave('#/games'))),
    h('div.scroll', null, h('div.column', null, stage.el, h('h1', null, 'Flaggle'),
      h('p', null, 'Race the clock to match every name to its flag. Get one wrong and it costs you ten seconds and a chance.'), cards)));

  const sewn = name => h('img', { src: `data/levels/${name}.webp`, alt: '', width: 94, height: 94 });
  function card(l) {
    const best = progress.best(l.id), text = best && `Best ${timed(best)}`, facts = `${l.count} flags, ${l.limit} chances`;
    const flawless = progress.flawless(l.id);
    const says = [`${l.name}, ${facts}. ${l.note}`, text, flawless && 'Flawless run'].filter(Boolean).join('. ');
    return h('button.level', { 'aria-label': says, onclick: () => go(`#/flaggle/${l.id}`) },
      h('span.patch', null, sewn(l.id), flawless && sewn('flawless')),
      // A phone has less room, so it has one short sentence, and the game itself says how many chances there are.
      h('span.brief', null, h('b', null, l.name), h('span.short', null, `${l.count} flags from ${l.pool}`),
        h('span.facts', null, facts), h('span.dealt', null, l.note), text && h('span.best', null, text)));
  }
  return { el, title: 'Flaggle', leave: () => leave('#/games'), shown() {
    cards.replaceChildren(...levels.map(card));
    stage.show(stage.wanted ?? anyFlag());
    stage.wake();
  } };
}

/** Room to have every flag on show at a good size. */
const roomy = matchMedia('(min-width: 900px) and (min-height: 600px)');

/**
 * One round. As one of several, in The Gauntlet, `relay` has the page to play on, how many seconds it lasts, the chances left of how many, a way out,
 * and `end` for when it is over, won or lost.
 */
export function gamePage(id, relay) {
  const el = relay?.el ?? h('main.page.game', { tabindex: '-1' });
  const level = levels.find(l => l.id === id), home = () => leave('#/flaggle');
  let stop = () => {}, news = [], playing = false;
  const out = relay?.leave ?? (() => { if (playing) warn({ el, leave: home, stop, again: play }); else home(); });

  function play() {
    const round = new Round(relay ? { ...level, limit: relay.left } : level);
    const watch = stopwatch(relay && { limit: relay.time, mistakes: () => round.mistakes, late() {
      round.runOut();
      hold(null);
      note.textContent = "Time's up.";
      over();
    } });
    let held = null;
    [news, playing] = [[], true];
    const done = h('span.done-count'), note = h('span.note', { role: 'status' }), left = h('b', { 'aria-live': 'polite' });
    const dots = pips(relay?.of ?? round.limit);
    const wide = () => el.classList.contains('wide');
    const flags = h('div.lane.flags', { role: 'group', 'aria-label': 'Flags' });
    const names = h('div.lane.names', { role: 'group', 'aria-label': 'Names, A to Z' });

    function score() {
      const chances = round.limit - round.mistakes;
      done.replaceChildren(`${round.matched.size} of ${round.flags.length}`, h('span', null, ' matched'));
      left.textContent = chancesLeft(chances);
      left.classList.toggle('near', chances <= 2);
      dots.left(chances);
    }
    function hold(b) {
      held?.setAttribute('aria-pressed', 'false');
      held = b;
      held?.setAttribute('aria-pressed', 'true');
    }
    const live = b => !b.matches('.done, .leaving');
    /** How far above or below a name a flag may be let go and still count: halfway to the next, so that there are no dead spots. */
    let reach = 2.5;

    /** A flag or a name. It can be dragged to the other side, or tapped and then its partner tapped. */
    function piece(isFlag, code) {
      const label = country(code).spokenName;
      const b = isFlag
        ? h('button.spot', { 'aria-label': describe(code), 'aria-pressed': 'false' }, flagImage(code))
        : h('button.tag', { 'aria-pressed': 'false' }, label);
      const other = isFlag ? names : flags;
      let from = null, at = null, way = null, ghost = null, over = null, moved = false, press = 0, edge = 0, last = 0;

      const target = () => {
        const r = other.getBoundingClientRect(), slack = wide() ? 6 : 2.5, tall = !wide() && isFlag ? reach : slack;
        if (!wide() && (at[0] < r.left || at[0] > r.right || at[1] < r.top || at[1] > r.bottom)) return null;
        let best = null, near = Infinity;
        for (const x of other.children) {
          const q = x.getBoundingClientRect(), d = Math.hypot(q.x + q.width / 2 - at[0], q.y + q.height / 2 - at[1]);
          const inside = at[0] >= q.left - slack && at[0] <= q.right + slack && at[1] >= q.top - tall && at[1] <= q.bottom + tall;
          if (inside && d < near && live(x)) [best, near] = [x, d];
        }
        return best;
      };
      const mark = x => { if (x === over) return; over?.classList.remove('over'); over = x; over?.classList.add('over'); };
      // Held near the top or bottom of the flags for a moment, they scroll along.
      const carry = now => {
        if (!ghost || !el.isConnected) return;
        const r = other.getBoundingClientRect(), inside = at[0] >= r.left && at[0] <= r.right;
        const to = !inside ? 0 : at[1] < r.top + 60 ? -1 : at[1] > r.bottom - 60 ? 1 : 0;
        if (!to) edge = 0;
        else if (!edge) edge = now;
        else if (now - edge > 300) other.scrollTop += Math.round(to * 420 * Math.min(now - last, 50) / 1000);
        last = now;
        mark(target());
        requestAnimationFrame(carry);
      };
      // The piece rides above a finger so that it can be seen. The finger itself does the aiming.
      const follow = touch => { ghost.style.transform = `translate(${at[0]}px, ${at[1] - (touch ? 46 : 0)}px) translate(-50%, -50%)`; };
      const lift = touch => {
        way = 'drag';
        hold(null);
        note.textContent = '';
        ghost = h(`span.lifted${isFlag ? '' : '.tag'}`, { 'aria-hidden': 'true' }, isFlag ? flagImage(code) : label);
        el.append(ghost);
        b.classList.add('gone');
        edge = 0;
        follow(touch);
        requestAnimationFrame(carry);
      };
      const end = drop => {
        clearTimeout(press);
        from = null;
        if (!ghost) return;
        const t = drop && target();
        ghost.remove();
        ghost = null;
        b.classList.remove('gone');
        mark(null);
        if (t) match(b, t);
      };
      // On a flag in the column, a finger heading for the names drags, even at a steep slant, and one going up or down scrolls. Nothing else scrolls.
      const steer = (x, y) => {
        const across = x - from[0], along = Math.abs(y - from[1]);
        if (!way && Math.hypot(across, along) > 5) way = !isFlag || wide() || across > along * 0.55 ? 'drag' : 'scroll';
        return way;
      };
      b.addEventListener('pointerdown', e => {
        if (e.button || !e.isPrimary || !live(b)) return;
        from = at = [e.clientX, e.clientY];
        way = null;
        moved = false;
        clearTimeout(press);
        // A short press picks it up whichever way it then goes.
        if (e.pointerType === 'mouse') b.setPointerCapture(e.pointerId);
        else press = setTimeout(() => { if (from && !way && live(b)) lift(true); }, 220);
      });
      b.addEventListener('pointermove', e => {
        if (!from || !e.isPrimary) return;
        const touch = e.pointerType !== 'mouse';
        at = [e.clientX, e.clientY];
        if (Math.hypot(at[0] - from[0], at[1] - from[1]) > 5) {
          if (!ghost && (!touch || steer(...at) === 'drag')) lift(touch);
          if (ghost) moved = true;
        }
        if (ghost) follow(touch);
      });
      b.addEventListener('touchmove', e => {
        const { clientX, clientY } = e.touches[0];
        if (from && e.cancelable && (ghost || steer(clientX, clientY) !== 'scroll')) e.preventDefault();
      }, { passive: false });
      b.addEventListener('pointerup', () => end(moved));
      b.addEventListener('pointercancel', () => end(false));
      b.addEventListener('click', () => {
        if (moved) { moved = false; return; }
        if (!live(b)) return;
        if (held && held.classList.contains('spot') !== isFlag) match(held, b); else hold(held === b ? null : b);
      });
      Object.assign(b, { code, isFlag });
      return b;
    }

    /** Takes a piece away and passes the keyboard on to its neighbour. Flags in the column close up. Nothing else moves, so that no other piece
        slips under a finger. */
    function close(b) {
      if (b.matches(':focus-visible')) {
        const all = [...b.parentNode.children], i = all.indexOf(b);
        (all.slice(i + 1).find(live) ?? all.slice(0, i).findLast(live))?.focus({ preventScroll: !b.isFlag });
      }
      if (!b.isFlag) return b.classList.add('leaving');
      if (wide()) return b.classList.add('left');
      b.style.height = `${b.offsetHeight}px`;
      b.getBoundingClientRect();
      b.classList.add('leaving');
      setTimeout(() => { b.classList.replace('leaving', 'left'); if (!wide()) b.style.height = ''; cue(); }, 240);
    }
    /** Shows that there are more flags below. */
    const cue = () => flags.classList.toggle('more', flags.scrollHeight - flags.scrollTop - flags.clientHeight > 20);
    /** Lays the round out for the size of the window, which may change halfway through. */
    function arrange() {
      const now = roomy.matches;
      if (now !== wide()) {
        el.classList.toggle('wide', now);
        for (const b of flags.children) b.removeAttribute('style');
      }
      if (now) return below(el, flags, names, sides.clientHeight);
      reach = beside(el, names) ?? reach;
      cue();
    }
    function match(a, b) {
      if (!playing) return;
      hold(null);
      const [flag, name] = a.isFlag ? [a, b] : [b, a], label = country(name.code).spokenName;
      if (round.place(name.code, flag.code)) {
        note.textContent = '';
        flag.classList.add('done');
        flag.setAttribute('aria-label', `${label}, matched`);
        flag.append(h('span.tick', null, icon('check'), h('span', null, label)));
        close(name);
        if (round.isOver) over(flag.code); else setTimeout(() => close(flag), 650);
      } else {
        const left = round.limit - round.mistakes;
        note.textContent = left === 1 ? 'Last chance, the next mistake ends the round.' : `Not ${label}.${left ? penalty(relay) : ''}`;
        // The longest names leave no room for the whole word.
        if (note.scrollHeight > note.clientHeight + 1) note.textContent = note.textContent.replace(/\sseconds/, 's');
        flag.classList.remove('shake');
        flag.getBoundingClientRect();
        flag.classList.add('shake');
        if (round.isLost) over();
      }
      score();
    }
    /** It is over, with this as the last flag, or with none when it was lost. */
    function over(code) {
      conclude({ el, relay, round, watch, stop, pause: 0.6, record: s => progress.record(s, id), show: result }, code);
    }

    flags.append(...round.flags.map(c => piece(true, c)));
    names.append(...round.names.map(c => piece(false, c)));
    // The arrow waits until the round can be seen.
    const arrow = h('i', { style: { 'animation-delay': `${Math.round(Math.max(0, clears - performance.now()) + 300)}ms` } });
    const sides = h('div.sides', null, flags, h('span.cue', { 'aria-hidden': 'true' }, arrow), names);
    el.replaceChildren(playBar(out, h('span.clock', null, watch.el, done), note, h('span.chances', null, left, dots)), sides);
    flags.addEventListener('scroll', cue, { passive: true });
    const sizes = new ResizeObserver(arrange);
    sizes.observe(sides);
    stop = () => { playing = false; watch.stop(); sizes.disconnect(); };
    score();
  }

  const called = level.name.toLowerCase(), words = { done: 'matched', said: 'You said', fastest: `Your fastest ${called} round yet.` };
  const result = (round, how) => el.replaceChildren(...results({ round, ...how, ...words, news, out, again: play }));

  let begun = false;
  return {
    el, title: `Flaggle, ${called}`, leave: out,
    news(ids) { news = ids; },
    shown() { if (!begun) { begun = true; play(); } },
    gone: () => stop(),
  };
}
