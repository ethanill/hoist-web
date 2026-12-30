// The passport: a small book with a stamp for each thing achieved in the games. What the stamps look like and
// where they go comes from the iPhone app (Hoist/Model/Stamps.swift).
import { atlas } from './atlas.js';
import { leave } from './app.js';
import { backButton, bar, h, vector } from './dom.js';
import { clamp } from './maths.js';
import { progress } from './progress.js';
import { Seeded } from './random.js';
import { timed } from './round.js';
import { soFar } from './stamps.js';
import { still } from './stage.js';

const FONT = '"Avenir Next Condensed", sans-serif-condensed, "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
/** Lines thinner than this are engraving, which an outline does without. The same as `Stamp.fine`. */
const FINE = 0.8;
/** The cover shows this far past the pages, in the units they are measured in. */
const RIM = 5;
/** On a phone: the space beside the passport, and how much shows from the fold on. */
const EDGE = 12, PEEK = 26;
/** How far a page may rise past the space the book is given, above and below. The same as --lift. */
const LIFT = 60;
const find = id => atlas.stamps.find(s => s.id === id);
const day = (text, month) => {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month, year: 'numeric' });
};

/** The small gaps in the ink of a rubber stamp. */
function wear(ctx, s) {
  const rng = new Seeded(atlas.stamps.indexOf(s) + 1);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.25 + rng.float() * 0.6;
    ctx.beginPath();
    ctx.arc(rng.float() * s.w, rng.float() * s.h, 0.25 + rng.float() ** 3 * 1.5, 0, 7);
    ctx.fill();
  }
}

/** The top prize is foil, which does not wear like ink. It catches the light. */
function shine(ctx, s) {
  const light = ctx.createLinearGradient(0, 0, s.w, s.h * 0.8);
  const gleam = [[0, 0.02], [0.22, 0.34], [0.36, 0.04], [0.55, 0], [0.7, 0.4], [0.82, 0.06], [1, 0.16]];
  for (const [at, a] of gleam) light.addColorStop(at, `rgb(255 255 255 / ${a})`);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, s.w, s.h);
}

/** Draws a stamp in the colour of its canvas. One that has not been earned is only an outline of where it will go. */
function drawStamp(ctx, s, colour, earned) {
  const best = progress.stamped(s.id), date = progress.stamps[s.id];
  const fill = t => t.replace('{time}', earned && best ? timed(best) : '').replace('{date}', earned && date ? day(date, 'short').toUpperCase() : '');
  ctx.fillStyle = ctx.strokeStyle = colour;
  ctx.textAlign = 'center';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const m of s.marks) {
    ctx.globalCompositeOperation = 'source-over';
    if (m.d) {
      const path = new Path2D(m.d);
      // In an outline, something solid hides what is behind it.
      if (m.out || !earned && !m.w) ctx.globalCompositeOperation = 'destination-out';
      if (!m.w) ctx.fill(path);
      if (earned ? !m.w : m.out || m.w < FINE) continue;
      if (!earned) ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = earned ? m.w : 1;
      ctx.setLineDash(earned ? [] : [2.5, 3]);
      ctx.stroke(path);
      continue;
    }
    const text = fill(m.t);
    if (!text) continue;
    ctx.font = `600 ${m.size}px ${FONT}`;
    if (m.out && earned) ctx.globalCompositeOperation = 'destination-out';
    if (m.r) {
      // Letters one at a time, each turned to stand on the curve.
      const wide = [...text].map(c => ctx.measureText(c).width + m.size * 0.1), all = wide.reduce((a, b) => a + b, 0);
      const k = Math.min(1, m.wide * 1.06 / all);
      let along = 0;
      [...text].forEach((c, i) => {
        const a = (along + wide[i] / 2 - all / 2) * k / m.r;
        along += wide[i];
        ctx.save();
        ctx.translate(s.w / 2, s.w / 2);
        ctx.rotate(m.top ? a : -a);
        ctx.scale(k, 1);
        ctx.fillText(c, 0, m.top ? -m.r : m.r);
        ctx.restore();
      });
    } else ctx.fillText(text, m.x, m.y, m.wide * 1.06);
  }
  if (earned) (s.ink === 'gold' ? shine : wear)(ctx, s);
}

/** A picture of a stamp. */
export function stampPicture(s, earned = s.id in progress.stamps) {
  const props = { class: `stamp ${earned ? s.ink : 'todo'}`, 'aria-hidden': 'true' };
  const el = vector(s.w, s.h, ctx => drawStamp(ctx, s, getComputedStyle(el).color, earned), props);
  return el;
}
const redraw = () => document.querySelectorAll('canvas.stamp, canvas.print').forEach(c => c.redraw());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => requestAnimationFrame(redraw));

/** The emblem on the cover. */
function crest() {
  const el = h('span.crest', { 'aria-hidden': 'true' });
  const paths = atlas.passport.crest.map(({ d, w }) => `<path d="${d}" ${w ? `stroke-width="${w}"` : 'fill="currentColor" stroke="none"'}/>`);
  el.innerHTML = '<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'
    + `${paths.join('')}</svg>`;
  return el;
}

/** The front of the passport, closed. */
const cover = () => h('span.cover', { 'aria-hidden': 'true' }, h('b', null, 'Passport'), crest(), h('span', null, 'Hoist'));

/** What to call stamps that have just been earned. */
const heading = ids => ids.includes('prize') ? 'Top prize' : ids.length > 1 ? `${ids.length} new stamps` : 'New stamp';

/** Tells the reader about new stamps, and leads to them. `flawless` is the name of a map or a game that was finished without a mistake: its ribbon goes across
    the stamps, or is there by itself when there are none. */
export function stampNews(ids, flawless) {
  const title = [ids.length > 0 && heading(ids), flawless && (ids.length ? 'flawless run' : 'Flawless run')].filter(Boolean).join(', ');
  return h(ids.length ? 'a.news' : 'div.news', ids.length ? { href: '#/passport' } : null,
    h(`span.seals${flawless ? '.ribboned' : ''}`, null, ids.slice(0, 3).map(id => stampPicture(find(id)))),
    h('span', null, h('b', null, title), h('span', null, ids.length ? ids.map(id => find(id).title).join(', ') : flawless)));
}

/** The way in from the Games page. It is the passport itself, so as not to be taken for another game: the cover, and past
    its edge a page with the top prize once it is won, the latest stamps, and outlines of those to come. */
export function passportPanel() {
  const all = atlas.stamps, dates = progress.stamps, got = all.filter(s => s.id in dates), fresh = progress.fresh.length;
  const when = s => s.id === 'prize' ? '9' : dates[s.id];
  const shown = [...got.sort((a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0)), ...all.filter(s => !(s.id in dates))].slice(0, 4);
  const seal = s => {
    const el = stampPicture(s);
    el.style.setProperty('--r', String(s.w / s.h));
    return el;
  };
  return h('a.booklet', { href: '#/passport' },
    h('span.front', null, crest(), h('span.what', null,
      h('b', null, 'Passport'),
      h('span', null, 'Earn stamps for maps you finish, fast times and flags you know by heart.'),
      h('span.now', null, `${got.length} of ${all.length} stamps${fresh ? `, ${fresh} new` : ''}`))),
    h('span.peek', { 'aria-hidden': 'true' }, print(180, 560), h('span.seals', null, shown.map(seal))));
}

/** The fine lines printed across a page, there to make it hard to copy. */
function print(H, W = atlas.passport.width) {
  const el = vector(W, H, ctx => {
    ctx.strokeStyle = getComputedStyle(el).color;
    ctx.lineWidth = 0.6;
    for (let y = -8; y < H + 8; y += 9) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 5) ctx.lineTo(x, y + Math.sin(x / 26 + y / 40) * 5);
      ctx.stroke();
    }
    for (let k = 0; k < 9; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const a = i / 120 * Math.PI, r = Math.min(W, H) * 0.4 * (0.74 + 0.26 * Math.cos(a * 8 + k / 9 * Math.PI * 2));
        ctx.lineTo(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a));
      }
      ctx.stroke();
    }
  }, { class: 'print', 'aria-hidden': 'true' });
  return el;
}

export function passportPage() {
  const out = () => leave('#/games');
  const slip = h('div.slip', { role: 'status' }), spread = h('div.spread');
  const back = h('button.turn.back', { onclick: () => go(at - step()) }), next = h('button.turn', { onclick: () => go(at + step()) });
  const book = h('div.book', null, spread, back, next), scroll = h('div.scroll', null, book);
  const el = h('main.page.passport', { tabindex: '-1' }, bar(backButton(out), 'Passport'), scroll, slip);
  /** The page in view. Where there is room for two, the one on the left. */
  let at = 0;
  /** Where the book is open, in pages: 1.5 is halfway through turning over from the second page to the third. */
  let place = 0;
  let one = false, sides = [], job = 0, shape = '', seen = '', room = 0, opening = false, fresh = [];
  const last = () => atlas.passport.pages.length - 1, step = () => (one ? 1 : 2);

  /** Says below the book how a stamp is earned, and when it was. With none picked, it is about the new ones, or how full the passport is. */
  function say(s) {
    for (const b of book.querySelectorAll('.place')) b.setAttribute('aria-pressed', String(b.dataset.id === s?.id));
    const write = (title, text) => slip.replaceChildren(h('b', null, title), h('p', null, text));
    const got = Object.keys(progress.stamps).length, all = atlas.stamps.length;
    if (s) {
      const date = progress.stamps[s.id], best = date !== undefined && progress.stamped(s.id);
      const when = date === undefined ? soFar(s.id, progress.done)
        : date ? `Stamped on ${day(date, 'long')}.` : 'You earned this before the stamp existed.';
      write(s.title, [s.task, best && `Your best time is ${timed(best)}.`, when].filter(Boolean).join(' '));
    } else if (fresh.length) write(heading(fresh), `${fresh.map(id => find(id).title).join(', ')}.`);
    else write(`${got} of ${all} stamps`, got === all ? "Passport full. You've earned every stamp."
      : 'Every outline is a stamp waiting to be earned. Tap one to see how.');
  }

  /** Both pages as large as they go, with an arrow on either side. A phone has room for one at a time, and the edge of the other past the fold. */
  function fit() {
    const W = scroll.clientWidth, H = scroll.clientHeight - 2 * LIFT, { width, low, tall, scale } = atlas.passport;
    if (!W || H <= 0) return;
    one = W < 640 && innerHeight > innerWidth;
    const size = high => Math.min((W - 48) / (2 * width + 2 * RIM), (H - 20) / (high + 2 * RIM), 1.9);
    const way = !one && size(low) > size(tall) * scale * 1.25 ? 'low' : 'tall';
    // A longer text below must not make the page smaller.
    if (seen !== `${W} ${innerHeight}`) { seen = `${W} ${innerHeight}`; room = H; }
    const across = Math.min(W - EDGE - PEEK, 460) / (width + RIM);
    const u = one ? Math.max(across * 0.7, Math.min(across, (room - 20) / (tall + 2 * RIM))) : size(atlas.passport[way]);
    book.style.setProperty('--u', `${u}px`);
    // The arrows are beside the pages, or on their edges where there is no room for that. On a phone they are at the fold and at the edge of the screen.
    book.style.setProperty('--out', `${one ? -22 : Math.min(28, W / 2 - (width + RIM) * u - 22)}px`);
    book.style.setProperty('--fold', `${Math.max(22, W - EDGE - (width + RIM) * u)}px`);
    if (shape !== `${way}${one}`) { shape = `${way}${one}`; lay(way); }
    go(at, true);
  }
  function lay(way) {
    const { width, pages, scale } = atlas.passport, H = atlas.passport[way], k = way === 'tall' ? scale : 1;
    const pressed = book.querySelector('[aria-pressed=true]')?.dataset.id;
    book.className = `book ${way}`;
    scroll.classList.toggle('one', one);
    // On a phone the book stays where it is while this scrolls past behind it, a page at a time, to say how far it has been turned.
    scroll.replaceChildren(book, ...(one ? pages.map(() => h('i')) : []));
    book.style.setProperty('--w', width);
    book.style.setProperty('--h', H);
    sides = pages.map((title, p) => h('section.side', { 'aria-label': title }, print(H), h('h2', null, title),
      atlas.stamps.filter(s => s.page === p).map(s => {
        const [x, y, turn] = s[way], got = s.id in progress.stamps;
        return h('button.place', {
          'data-id': s.id, 'aria-pressed': String(s.id === pressed), 'aria-label': `${s.title}, ${got ? 'stamped' : 'not stamped yet'}`,
          style: { '--x': String(x), '--y': String(y), '--wide': String(s.w * s.fit * k), '--high': String(s.h * s.fit * k), rotate: `${turn}deg` },
          onclick(e) {
            // A page that is being turned away from can still be touched until it is covered.
            if (p >> 1 !== at >> 1) return;
            say(e.currentTarget.getAttribute('aria-pressed') === 'true' ? null : s);
            if (one) go(p);
          },
        }, stampPicture(s));
      })));
    spread.replaceChildren(...[0, 1].map(side => h('div.leaf', null, h('div.stack', null, sides.filter((_, p) => p % 2 === side)))));
  }

  /** Shows the book as it is at `place`. A page turns about the fold: first its front lifts, and then its back comes down on the other side. */
  function show() {
    const s = Math.floor(place / 2), r = place - 2 * s;
    // On a phone, the first half of the way from one pair of pages to the next goes across to the other page, and only the second half turns it.
    const turned = one ? Math.max(0, r - 1) : r / 2, across = one ? (r > 1 ? 2 - r : r) : 0;
    sides.forEach((el, p) => {
      const pair = p >> 1, left = p % 2 === 0;
      let angle = null; // out of sight, unless it is one of the open pages or on the leaf that is turning
      if (pair === s) angle = left ? 0 : turned < 0.5 ? -180 * turned : null;
      else if (pair === s + 1 && turned > 0) angle = !left ? 0 : turned > 0.5 ? 180 * (1 - turned) : null;
      el.style.visibility = angle === null ? 'hidden' : '';
      el.style.transform = angle ? `perspective(${one ? 1400 : 2400}px) rotateY(${angle}deg)` : '';
      el.classList.toggle('turning', !!angle);
    });
    spread.style.transform = one ? `translateX(${EDGE + across * (scroll.clientWidth - 2 * EDGE - spread.offsetWidth)}px)` : '';
  }

  /** Turns to a page. */
  function go(page, now) {
    page = clamp(one ? page : page - page % 2, 0, last());
    const quick = now || still();
    cancelAnimationFrame(job);
    if (one) scroll.scrollTo({ left: page * scroll.clientWidth, behavior: quick ? 'instant' : 'smooth' });
    if (one && !quick) return;
    arrived(page);
    if (quick) { place = page; return show(); }
    const from = place, start = performance.now(), long = 680;
    const turn = t => {
      const k = clamp((t - start) / long);
      place = from + (page - from) * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
      show();
      if (k < 1) job = requestAnimationFrame(turn);
    };
    job = requestAnimationFrame(turn);
  }
  function arrived(page) {
    // What is said below is about a stamp that is in view.
    if (page >> 1 !== at >> 1 && book.querySelector('[aria-pressed=true]')) say(null);
    at = page;
    back.hidden = at === 0;
    next.hidden = at + step() > last();
    (at % 2 ? back : next).classList.add('fold');
    (at % 2 ? next : back).classList.remove('fold');
    back.setAttribute('aria-label', `Turn back to ${atlas.passport.pages[Math.max(0, at - step())]}`);
    next.setAttribute('aria-label', `Turn to ${atlas.passport.pages[Math.min(last(), at + step())]}`);
  }
  scroll.addEventListener('scroll', () => {
    if (!one) return;
    place = clamp(scroll.scrollLeft / scroll.clientWidth, 0, last());
    show();
    if (Math.round(place) !== at) arrived(Math.round(place));
  }, { passive: true });
  // Where both pages fit, a swipe turns over, and so do the arrow keys.
  let from = null;
  scroll.addEventListener('pointerdown', e => { from = !one && e.isPrimary && e.pointerType !== 'mouse' ? [e.clientX, e.clientY] : null; });
  scroll.addEventListener('pointerup', e => {
    const [dx, dy] = from ? [e.clientX - from[0], e.clientY - from[1]] : [0, 0];
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(at - Math.sign(dx) * 2);
  });
  el.addEventListener('keydown', e => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (way) { e.preventDefault(); go(at + way * step()); }
  });

  /** The cover swings open like that of a book, and new stamps come down one after another. */
  function open() {
    const [first, second] = spread.children, front = cover(), wide = second.offsetWidth, view = scroll.getBoundingClientRect();
    const swing = (a, b) => [a, b].map(d => ({ transform: `perspective(${one ? 1400 : 2400}px) rotateY(${d}deg)` }));
    // Shut, it lies in the middle. Its cover is on the page to the right of the fold.
    const shut = (view.width - wide) / 2 - (second.getBoundingClientRect().left - view.left);
    second.append(front);
    const lift = front.animate(swing(0, -90), { duration: 420, delay: 180, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
    lift.finished.catch(() => {}).then(() => front.remove());
    first.animate(swing(90, 0), { duration: 460, delay: 600, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'backwards' });
    // The view follows once the cover is well on its way.
    const across = { translate: [`${shut}px 0`, '0 0'] };
    spread.animate(across, { duration: 660, delay: 420, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards' });
    for (const b of [back, next]) b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 1050, fill: 'backwards' });
    // The top prize comes down last.
    const landing = [{ scale: '1.9', opacity: 0 }, { opacity: 1, offset: 0.6 }, { scale: '.96', offset: 0.8 }, { scale: '1' }];
    const inView = fresh.filter(id => find(id).page >> 1 === at >> 1).sort((a, b) => (a === 'prize') - (b === 'prize'));
    inView.forEach((id, i) => spread.querySelector(`[data-id=${id}]`)?.animate(landing,
      { duration: 280, delay: 1150 + i * 170, easing: 'ease-in', fill: 'backwards' }));
  }

  new ResizeObserver(fit).observe(scroll);
  return { el, title: 'Passport', arriving() { opening = true; }, leave: out, shown() {
    fresh = [...progress.fresh];
    progress.sawPassport();
    shape = seen = '';
    // It opens at the first page with a new stamp.
    if (opening) at = fresh.length ? Math.min(...fresh.map(id => find(id).page)) : 0;
    fit();
    say(null);
    if (opening && !still()) open();
    opening = false;
  } };
}
