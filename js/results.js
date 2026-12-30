// The page at the end of a round against the clock: the time, then the flags in groups, with the mistakes first and together.
import { country, tell } from './atlas.js';
import { count, h, icon, patch } from './dom.js';
import { flagImage, hung } from './flags.js';
import { anyFlag, turn } from './passage.js';
import { stampNews } from './passport.js';
import { clock, timed } from './round.js';

/** The badge for how a flag went: a tick, a cross or an empty circle. */
export const mark = kind => h('span.mark', { 'data-mark': kind, 'aria-hidden': 'true' },
  h('i', null, kind !== 'missed' && icon(kind === 'right' ? 'check' : 'cross')));

/** Says what a time is made of, and then `more`. */
export const made = (s, more) => [s.mistakes > 0 && 'Your time: ', h('b', null, timed(s)),
  s.mistakes ? `. That's ${clock(s.seconds)} on the clock, plus ${s.mistakes * 10} seconds for ${count(s.mistakes, 'mistake')}.`
    : ' without a single mistake. Flawless.',
  more && ` ${more}`];

/** The flags that went one way, in the order they were laid out. One that was in several rounds is with its worst, and a mistake in each is worth
    seeing. */
function sorted(sheets, kind) {
  const all = sheets.flatMap(s => s.marks.map(m => ({ ...m, tried: s.tried }))), seen = new Set();
  if (kind === 'mixed') return all.filter(m => m.mark === kind);
  for (const m of all) if (m.mark === 'mixed' || kind === 'right' && m.mark === 'missed') seen.add(m.flag);
  return all.filter(m => m.mark === kind && !seen.has(m.flag) && seen.add(m.flag));
}

/**
 * After a round, or several. Each of `sheets` is { marks, tried }: how the flags of a round went, and what goes before its wrong answers.
 * `opens` is set when The Gauntlet has opened with this round, `flawless` is the name of a map or a game with no mistakes in it, and `picture` is something to
 * show below the mistakes.
 */
export function resultsPage({ title, how, sheets, news = [], flawless, opens, picture, out, again }) {
  const [mixed, missed, right] = ['mixed', 'missed', 'right'].map(kind => sorted(sheets, kind));
  const alone = [mixed, missed, right].filter(l => l.length).length === 1;
  // The heading is only worth having when there is another group to tell this one from.
  const group = (kind, words, list, look) => list.length > 0 && h('section', null,
    !alone && h('h2.kind', null, mark(kind), `${list.length} ${words}`),
    h(look, null, list.map(look === 'div.review' ? mistake : plain)));
  const plain = ({ flag }) => h('a', { href: `#/flags/${flag}` }, hung(flag), h('b', null, country(flag).spokenName));
  // What it was taken for is shown as well, small and named, and how to tell the two apart where that is known.
  const mistake = ({ flag, said, tried }) => h('a', { href: `#/flags/${flag}` }, hung(flag), h('span', null,
    h('b', null, country(flag).spokenName),
    h('span.said', null, tried, said.map(name => h('em', null, flagImage(name), country(name).spokenName))),
    said.map(name => tell(flag, name)).filter(Boolean).map(t => h('span.apart', null, t))));
  return [h('div.scroll', null, h('div.column.result', null,
    h('h1', null, title), h('p', null, how),
    (news.length > 0 || flawless) && stampNews(news, flawless),
    opens && h('a.news.opened', { href: '#/gauntlet' }, patch('gauntlet'),
      h('span', null, h('b', null, 'The Gauntlet is open'), h('span', null, "See if you're ready for it."))),
    group('mixed', 'mixed up', mixed, 'div.review'),
    picture,
    h('div.onward', null, h('p', null, 'Pick any flag to learn more about it and improve your skills.'),
      h('a.soft', { href: '#/flags' }, icon('flag'), 'Browse all flags')),
    group('missed', 'not reached', missed, 'div.marked'),
    group('right', 'right first try', right, 'div.marked'))),
  h('div.foot', null, h('button.soft', { onclick: out }, 'Done'),
    h('button.filled', { onclick: () => turn({ flag: anyFlag(), swap: again }) }, 'Play again'))];
}

/**
 * After a round of one game. `s` is missing when too many mistakes ended it. `done` is what the player did to a flag, `said` goes before the wrong
 * answers and `fastest` is for a best time. A pair in False Flag is only shown once, so not all of them may have been got by the end.
 */
export const results = ({ round, s, best, done, said, fastest, ...rest }) => resultsPage({ ...rest,
  title: !s ? 'Out of chances' : best ? 'New best time!' : round.got === round.size ? `All ${round.size} ${done}!` : `${round.got} of ${round.size} ${done}`,
  how: s ? made(s, best && fastest) : `You ${done} ${round.got} of ${round.size} before your chances ran out. Go again?`,
  sheets: [{ marks: round.sheet, tried: said }] });
