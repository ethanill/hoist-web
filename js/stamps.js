// What earns a stamp in the passport. The stamps themselves come from the iPhone app (Hoist/Model/Stamps.swift), and so do
// these rules, which the tests compare with the app's.
import { atlas } from './atlas.js';
import { levels, pairs, total } from './round.js';

const continents = d => new Set(d.painted.map(c => atlas.byCode.get(c)?.continent).filter(Boolean)).size;

const games = d => [d.pairs, d.finished].filter(Boolean);

const rules = {
  prize: d => !!d.gauntlet,
  easy: (d, rounds) => rounds.some(r => r.level === 'easy'),
  medium: (d, rounds) => rounds.some(r => r.level === 'medium'),
  hard: (d, rounds) => rounds.some(r => r.level === 'hard'),
  clean: (d, rounds) => rounds.some(r => r.score.mistakes === 0),
  minute: (d, rounds) => rounds.some(r => r.level === 'easy' && total(r.score) < 60),
  close: (d, rounds) => rounds.some(r => r.score.mistakes === levels.find(l => l.id === r.level).limit - 1),
  spotter: d => !!d.pairs,
  pairs: d => d.spotting?.run >= 10,
  chad: d => d.spotting?.run > 0 && ['td', 'ro'].every(c => d.spotting.pair.includes(c)),
  fool: d => d.cleanPairs,
  eagle: d => games(d).some(s => total(s) < 180),
  dove: d => games(d).some(s => s.mistakes === pairs.limit - 1),
  plank: d => d.spotting?.mistakes === pairs.limit,
  first: d => d.painted.length > 0,
  continents: d => continents(d) === 6,
  fifty: d => d.painted.length >= 50,
  cards: d => d.known >= 25,
  maker: d => d.designs > 0,
  straight: d => d.cleanRoutes.length > 0,
  world: d => atlas.regions.every(g => d.routes.includes(g.id)),
};

/**
 * The stamps that have been earned, in the order of the passport. Only the best rounds are kept, so the one that is being played is passed in
 * as well: `round` when it is one of Flaggle that has just been finished, `finished` when it is a game of False Flag, and `spotting` after an
 * answer in that, with how many pairs were told apart since the last mistake, which one was last, and all the mistakes so far.
 * d = { painted: [code], known, designs, best: { easy: score }, routes: [map], cleanRoutes: [map], pairs: score, cleanPairs: bool, gauntlet: bool,
 *   round?: { level, score }, finished?: score, spotting?: { run, pair: [code, code], mistakes } }
 */
export function due(d) {
  const rounds = levels.filter(l => d.best[l.id]).map(l => ({ level: l.id, score: d.best[l.id] }));
  if (d.round) rounds.push(d.round);
  // The stamp of a map has its name.
  return atlas.stamps.filter(s => rules[s.id]?.(d, rounds) ?? d.routes.includes(s.id)).map(s => s.id);
}

/** How far along the reader is with a stamp that takes a while. */
export function soFar(id, d) {
  if (['prize', 'spotter'].includes(id) || [...levels, ...atlas.regions].some(l => l.id === id)) return 'Your best time gets stamped here.';
  const n = {
    continents: [continents(d), 6], fifty: [d.painted.length, 50], cards: [d.known, 25], world: [d.routes.length, atlas.regions.length],
  }[id];
  return n ? `${Math.min(...n)} of ${n[1]} so far.` : null;
}
