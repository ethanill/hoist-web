// New Nation: the stripes of one flag, the colours of another, the emblem of a third.
import { atlas, country } from './atlas.js';
import { cloth, compose, picture } from './art.js';
import { backButton, bar, h, icon, iconButton, vector } from './dom.js';
import { go, leave } from './app.js';
import { emblemCrop, flagImage } from './flags.js';
import { first, meanings, nameOf, shuffle } from './mixer.js';
import { progress } from './progress.js';
import { Stage, still } from './stage.js';

/** The flag being made. The Games page shows it too. */
let recipe = null;
export const design = () => recipe ??= first();

export function generatorPage() {
  const locked = new Set(), stage = new Stage({ className: 'flying' });
  const flag = h('div.mixed'), title = h('h2', { 'aria-live': 'polite' }), made = h('div.column');
  const save = iconButton('save', 'Save to your inventions', () => { progress.toggleDesign(recipe); render(); });
  const shuffler = h('button.filled', { onclick() { set(shuffle(recipe, locked), true); } }, icon('shuffle'), 'Shuffle');
  const el = h('main.page.generator', { tabindex: '-1' },
    bar(backButton(() => leave('#/games')), 'New Nation', h('span.pair', null, save, iconButton('share', 'Share', share))),
    h('div.showing', null, h('div.frame', null, flag, stage.el), title), h('div.scroll', null, made), h('div.foot', null, shuffler));
  let timer = 0;

  async function set(r, painted) {
    recipe = r;
    render();
    let c;
    try { c = await compose(r); } catch { title.textContent = 'That flag could not be loaded'; return; }
    if (recipe !== r) return;
    const v = vector(c.w, c.h, c.draw, { role: 'img', 'aria-label': `Invented flag of ${nameOf(r)}` });
    flag.style.setProperty('--aspect', String(c.w / c.h));
    clearTimeout(timer);
    if (painted && !still()) {
      // The painting covers the real thing for a moment, then lets it show.
      flag.classList.add('hidden');
      stage.show(cloth.design(r));
      timer = setTimeout(() => { stage.show(null); flag.classList.remove('hidden'); }, 1100);
    }
    flag.replaceChildren(v);
    v.redraw();
  }

  function part(slot, code) {
    const title = { layout: 'Layout', colours: 'Colours', emblem: 'Emblem' }[slot], isLocked = locked.has(slot), kept = slot === 'colours' ? 'these' : 'this', from = code && country(code).spokenName;
    const look = !code ? icon('none') : slot === 'layout' ? flagImage(code) : slot === 'emblem' ? emblemCrop(code)
      : h('span.swatch.wide', null, atlas.kit[code].palette.map(c => h('i', { style: { background: c } })));
    const lock = () => { if (isLocked) locked.delete(slot); else locked.add(slot); render(); };
    return h('div.ingredient', null,
      h('button.from', {
        disabled: !code,
        'aria-label': code ? `${title}, from ${from}. Opens the flag it came from.` : `${title}, none this time`,
        onclick: () => go(`#/flags/${code}`, { flag: null }),
      }, h('span.look', null, look), h('span', null, h('span', null, title), h('b', null, from ?? 'None this time'))),
      iconButton(isLocked ? 'lock' : 'open', isLocked ? `Unlock ${slot}` : `Keep ${kept} ${slot} when shuffling`, lock, isLocked ? '.locked' : ''));
  }

  /** One of the reader's own, to go back to. */
  function invention(d) {
    const spot = h('span.hung');
    compose(d).then(c => {
      const v = vector(c.w, c.h, c.draw, { class: 'flag', style: { '--aspect': String(c.w / c.h) } });
      spot.append(v);
      v.redraw();
    }, () => {});
    return h('button.cell', { onclick() { set(d); el.querySelector('.scroll').scrollTop = 0; } }, spot, h('span.name', null, nameOf(d)));
  }

  function render() {
    const name = nameOf(recipe), saved = progress.hasDesign(recipe), all = meanings(recipe);
    title.textContent = name;
    save.replaceChildren(icon(saved ? 'saved' : 'save'));
    save.setAttribute('aria-label', save.title = saved ? 'Remove from your inventions' : 'Save to your inventions');
    shuffler.disabled = locked.size === 3;
    made.replaceChildren(...[
      h('div.parts', null, h('p.quiet', null, 'Lock the parts you love, then shuffle the rest.'),
        h('div.rows', null, ['layout', 'colours', 'emblem'].map(slot => part(slot, recipe[slot])))),
      all.length > 0 && h('section', null, h('h2', null, 'The real stories behind it'),
        all.map(m => h('p.meaning', null, h('b', null, `${m.title}, from ${country(m.source).spokenName}`), m.text))),
      progress.designs.length > 0 && h('section', null, h('h2', null, 'Your inventions'), h('div.grid', null, progress.designs.map(invention))),
    ].filter(Boolean));
  }

  async function share() {
    const name = nameOf(recipe);
    let drawn;
    try { drawn = await compose(recipe); } catch { return; } // nor can it be on show then
    const blob = await new Promise(done => picture(drawn, 2400).toBlob(done, 'image/png'));
    const file = new File([blob], `${name}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: `Flag of ${name}` }).catch(() => {});
    const url = URL.createObjectURL(file);
    h('a', { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1e4);
  }

  set(design());
  return { el, title: 'New Nation', leave: () => leave('#/games'), shown: () => stage.wake() };
}
