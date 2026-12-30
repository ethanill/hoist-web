// Colour a flag from memory: pick a colour, tap an area, check your work.
import { atlas, country } from './atlas.js';
import { cloth, drawing, PaintSheet } from './art.js';
import { names } from './color.js';
import { bar, count, h, named, unloaded, vector, wait } from './dom.js';
import { leave, rename } from './app.js';
import { flagCanvas } from './flags.js';
import { turn } from './passage.js';
import { progress } from './progress.js';
import { pick } from './random.js';
import { Stage, still } from './stage.js';

/** Something this reader has not coloured yet, if there is anything left. */
export function uncoloured(besides) {
  const left = atlas.countries.filter(c => !progress.painted(c.code) && c.code !== besides);
  return pick(left.length ? left : atlas.countries).code;
}

export function colourPage(code) {
  const body = h('div.board'), tally = h('span.quiet');
  const el = h('main.page.colour', { tabindex: '-1' }, bar(h('button.text', { onclick: () => leave('#/learn') }, 'Done'), named('True Colours', tally)), body);
  const page = { el, title: `Colour ${country(code).spokenName}`, leave: () => leave('#/learn') };

  async function deal() {
    const c = country(code);
    tally.textContent = `${progress.paintedCount} of ${atlas.countries.length} coloured`;
    body.replaceChildren(h('h1', null, c.spokenName));
    let d;
    try { d = await drawing(code); } catch { return body.append(unloaded('This flag', deal)); }
    if (code !== c.code) return;

    const sheet = new PaintSheet(d), paint = new Map(), n = sheet.regions.length;
    const colours = sheet.palette(Math.floor(Math.random() * 1e6)), called = names(colours);
    let brush = null, wrong = new Set(), peeked = false, solved = false;
    const canvas = vector(sheet.w, sheet.h, ctx => { sheet.draw(ctx, paint); crosses(ctx); });
    const answer = flagCanvas(code, { class: 'canvas answer', 'aria-hidden': 'true' }), stage = new Stage({ className: 'flying' });
    const flag = h('div.sheet', { role: 'img', style: { '--aspect': String(c.aspect) } }, canvas, answer, stage.el);
    const message = h('p.message', { role: 'status' });

    function crosses(ctx) {
      const k = sheet.w / (canvas.clientWidth || 300), arm = 8 * k;
      ctx.lineCap = 'round';
      for (const r of wrong) {
        const [x, y] = sheet.spots.anchors[r];
        for (const [colour, w] of [['#fff', 7], ['#b81a1a', 3.5]]) {
          ctx.strokeStyle = colour;
          ctx.lineWidth = w * k;
          ctx.beginPath();
          ctx.moveTo(x - arm, y - arm);
          ctx.lineTo(x + arm, y + arm);
          ctx.moveTo(x + arm, y - arm);
          ctx.lineTo(x - arm, y + arm);
          ctx.stroke();
        }
      }
    }
    function say() {
      message.className = `message ${solved ? 'right' : wrong.size ? 'wrong' : ''}`;
      message.textContent = progressMade();
      flag.setAttribute('aria-label', solved ? `Finished flag of ${c.spokenName}`
        : `Uncoloured flag of ${c.spokenName}, ${paint.size} of ${n} areas coloured`);
      check.disabled = paint.size < n;
      // For anyone who cannot see where to tap.
      const area = (_, i) => h('button', { onclick: () => put(i) }, `Colour area ${i + 1} ${called.get(brush)}`);
      areas.replaceChildren(...(brush ? sheet.regions.map(area) : []));
    }
    function progressMade() {
      if (solved && peeked) return `Right, but you peeked. Do it from memory to add ${c.spokenName} to your collection.`;
      if (solved) return `Spot on! ${c.spokenName} joins your collection.`;
      if (wrong.size === 1) return 'Not quite. One area is wrong, marked with a cross.';
      if (wrong.size) return `Not quite. ${wrong.size} areas are wrong, marked with crosses.`;
      if (!brush) return 'Pick a colour, then tap where it goes.';
      const left = n - paint.size;
      return left ? `${count(left, 'area')} left` : "All filled in. Think you've got it?";
    }
    function put(r) { paint.set(r, brush); wrong.delete(r); canvas.redraw(); say(); }
    flag.addEventListener('click', e => {
      if (solved || !brush) return;
      const b = canvas.getBoundingClientRect(), k = sheet.w / b.width;
      const r = sheet.regionAt((e.clientX - b.left) * k, (e.clientY - b.top) * k, 9 * k);
      if (r !== null) put(r);
    });

    const swatch = c => h('button', { 'aria-label': called.get(c), 'aria-pressed': 'false', style: { '--c': c }, onclick(e) {
      brush = c;
      for (const b of swatches.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      say();
    } });
    const swatches = h('div.swatches', { role: 'group', 'aria-label': 'Colours' }, colours.map(swatch));
    const peek = on => { if (on) peeked = true; flag.classList.toggle('peeking', on); hold.classList.toggle('down', on); }, stop = () => peek(false);
    const hold = h('button.soft', {
      onpointerdown(e) { hold.setPointerCapture(e.pointerId); peek(true); },
      onkeydown(e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) peek(true); },
      onpointerup: stop, onpointercancel: stop, onkeyup: stop, onblur: stop, oncontextmenu: e => e.preventDefault(),
    }, 'Hold to peek');
    const check = h('button.filled', { async onclick() {
      wrong = new Set(sheet.regions.flatMap((r, i) => paint.get(i) === r.color ? [] : [i]));
      solved = !wrong.size;
      canvas.redraw();
      if (!solved) return say();
      if (!peeked) progress.markPainted(code);
      tally.textContent = `${progress.paintedCount} of ${atlas.countries.length} coloured`;
      say();
      flag.classList.add('solved');
      foot.replaceChildren(h('button.filled', { onclick: next }, 'Next flag'));
      swatches.remove();
      // The finished flag takes to the wind for a moment before it settles.
      if (still()) return;
      flag.classList.add('in-wind');
      stage.show(cloth.country(code));
      await wait(2.2);
      flag.classList.remove('in-wind');
      stage.show(null);
    } }, 'Check');
    const foot = h('div.foot', null, hold, check), areas = h('div.unseen');
    body.append(h('div.room', null, flag), message, swatches, foot, areas);
    say();
  }

  function next() {
    const done = code;
    turn({ flag: cloth.country(done), swap() {
      code = uncoloured(done);
      rename(`#/learn/colour/${code}`, `Colour ${country(code).spokenName}`);
      deal();
    } });
  }
  deal();
  return page;
}
