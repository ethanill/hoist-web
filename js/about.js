// What Hoist is, how its text was checked, and where each flag's history and meanings come from.
import { atlas, read } from './atlas.js';
import { h, icon, unloaded } from './dom.js';
import { hung } from './flags.js';
import { anyFlag } from './passage.js';
import { Stage, still } from './stage.js';

const outside = (s, props) => h('a', { href: s.url, target: '_blank', rel: 'noopener', ...props }, s.title);

/** What was read for each flag. It is a long list, so it stays closed until it is asked for, and can be closed from anywhere in it. */
function byFlag(sources) {
  const head = h('summary', null, h('h3', null, 'Flag by flag'), icon('down'), h('span.quiet', null, 'What was read for each flag, besides the World Factbook.'));
  return h('details.by-flag', { ontoggle(e) {
    // It is at the end of the page, where there is little room to see that it has opened.
    if (e.target.open) head.scrollIntoView({ block: 'center', behavior: still() ? 'instant' : 'smooth' });
  } }, head, h('ul', null, atlas.countries.map(c => h('li', null, hung(c.code, { loading: 'lazy', width: 540, height: 360 }),
    h('div', null, h('b', null, c.name), sources[c.code].map(l => h('div', null, outside(l, { 'aria-label': `${l.title}, ${c.spokenName}` }))))))));
}

export function aboutPage() {
  const stage = new Stage({ className: 'header' }), words = h('div.column');
  stage.changes(anyFlag);
  const el = h('main.page.colophon', { tabindex: '-1' }, h('div.scroll', null, words));

  async function fill() {
    let s;
    try { s = await read('sources'); } catch { return words.replaceChildren(unloaded('This page', fill)); }
    words.replaceChildren(stage.el,
      ...s.about.map((a, i) => h('section', null, h(i ? 'h2' : 'h1', null, a.title), h('p', null, a.text),
        !i && h('p', null, `${s.by.about} `, outside(s.by)), a.link && h('p', null, outside(a.link)))),
      h('section', null, h('h2', null, 'References'),
        h('ul.main-sources', null, s.main.map(m => h('li', null, outside(m), h('p.quiet', null, m.about)))),
        byFlag(s.flags)));
    stage.wake();
  }
  fill();
  return { el, title: 'About', shown() { stage.show(stage.wanted ?? anyFlag()); stage.wake(); } };
}
