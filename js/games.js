// The way in to the games. Each has a panel with its embroidered patch, and under them is a passport to fill. Flaggle, Orienteering and False Flag
// lead, as equals. The Gauntlet is made of all three and comes last, as it opens only to those who have come far enough in the first two.
import { atlas, today } from './atlas.js';
import { h, patch } from './dom.js';
import { design } from './generator.js';
import { nameOf } from './mixer.js';
import { anyFlag } from './passage.js';
import { passportPanel } from './passport.js';
import { progress } from './progress.js';
import { levels, pairs, timed } from './round.js';
import { Stage } from './stage.js';

export function gamesPage() {
  const title = h('h1', null, 'Games');
  // The flag flies from the end of the title, with room left for the paint that drifts off it.
  const stage = new Stage({ hang(w, tall, aspect) {
    const x = title.offsetLeft + title.offsetWidth + 42, height = Math.min(tall * 0.62, (w - x) * 0.84 / aspect);
    return { x, y: tall * 0.52 - height / 2, width: height * aspect, height };
  } });
  stage.changes(anyFlag);
  const games = h('div.panels'), pass = h('div.pass');
  const el = h('main.page.arcade', { tabindex: '-1' },
    h('div.scroll', null, h('div.column', null, h('header.masthead', null, stage.el, title), h('div.games', null, games), pass)));

  function entry(hash, title, text, id, now, over) {
    // Still locked, a game is only an outline, like a stamp that has not been earned, and a sign, not a link.
    const locked = over === 'padlock', lead = ['flaggle', 'orienteering', 'pairs', 'gauntlet'].includes(id);
    return h(`${locked ? 'div.locked' : 'a'}.entry${lead ? '.lead' : ''}`, locked ? null : { href: hash },
      h('span.what', null, h('b', null, title), h('span', null, text), h('span.now', null, now)), patch(id, over));
  }
  /** Where the reader has got to in each game. */
  function standings() {
    const done = levels.filter(l => progress.best(l.id)).map(l => `${l.name.toLowerCase()} ${timed(progress.best(l.id))}`);
    const maps = atlas.regions.length, finished = atlas.regions.filter(g => progress.route(g.id)).length, daily = today();
    return {
      flaggle: done.length ? `Best: ${done.join(', ')}` : 'Easy, medium or hard',
      orienteering: finished ? `${finished} of ${maps} maps finished` : `${maps} maps to explore`,
      learn: `Today's flag${progress.painted(daily.code) ? ' is done' : ''}: ${daily.spokenName}`,
      cards: `${progress.known} of ${atlas.countries.length} known`,
      pairs: progress.pairs ? `Best: ${timed(progress.pairs)}` : `${pairs.count} pairs, ${pairs.limit} chances`,
      generator: `Latest: ${nameOf(design())}`,
      gauntlet: progress.locked ?? (progress.gauntlet ? `Best: ${timed(progress.gauntlet)}` : "It's open. Good luck."),
    };
  }

  return { el, title: 'Games', shown() {
    const now = standings();
    games.replaceChildren(
      h('div.leads', null,
        entry('#/flaggle', 'Flaggle', 'Jumbled flags and a ticking clock. Match them all.', 'flaggle', now.flaggle),
        entry('#/orienteering', 'Orienteering', 'Ten flags, one map. Plant each flag where it belongs.', 'orienteering', now.orienteering),
        entry('#/learn/pairs', 'False Flag', "Near twins against the clock. Don't pick the impostor.", 'pairs', now.pairs, progress.flawlessPairs && 'flawless')),
      entry('#/learn', 'True Colours', "Colour a flag from memory. There's a new one every day.", 'learn', now.learn),
      entry('#/learn/cards', 'Name That Flag', 'One flag at a time. Say whose it is, then turn the card.', 'cards', now.cards),
      entry('#/generator', 'New Nation', 'Mash up real flags and invent your own country.', 'generator', now.generator),
      entry('#/gauntlet', 'The Gauntlet', 'Ten chances, no mercy and something that bites.', 'gauntlet', now.gauntlet, progress.badge));
    pass.replaceChildren(passportPanel());
    stage.show(stage.wanted ?? anyFlag());
    stage.wake();
  } };
}
