// Finds flags by country, by capital, or by what is on them: "bird", "green star", "red white blue".
// The same rules as FlagSearch.swift. What is on each flag is listed in Tools/search.
import { atlas, plain } from './atlas.js';

const shades = new Set(['light', 'dark', 'pale', 'sky']); // these belong to the word after them
const filler = new Set(['a', 'an', 'the', 'and', 'of', 'any', 'all', 'some', 'is', 'are', 'it', 'its', 'st']);
const breaks = new Set(['flag', 'with', 'has', 'have', 'that', 'on', 'in', 'plus', 'or']); // these end a description

let index;

function build() {
  const cut = new Map(), known = new Map(), describing = new Set(), colours = new Set();
  const words = phrases => phrases.flatMap(p => {
    if (!cut.has(p)) cut.set(p, split(p).filter(w => !filler.has(w)));
    return cut.get(p);
  });
  const entries = atlas.countries.map(country => {
    const all = new Set();
    const items = country.elements.map(e => {
      const d = words(e.describes), whole = !e.names.length;
      for (const w of d) { describing.add(w); if (whole) colours.add(w); }
      const set = new Set([...d, ...words(e.names)]);
      for (const w of set) all.add(w);
      return { caption: whole ? null : e.name, words: set };
    });
    for (const w of all) known.set(w, (known.get(w) ?? 0) + 1);
    return { country, names: letters(`${country.name} ${country.spokenName} ${country.capital}`), items };
  });
  return { entries, known, describing, colours };
}

/** { named: countries called this, showing: [{ country, why }], insteadOf: what was looked for if the spelling was guessed } */
export function find(text) {
  index ??= build();
  const { entries } = index, typed = letters(text), found = { named: [], showing: [], insteadOf: null };
  if (!typed.length) return found;
  found.named = entries.filter(e => typed.every(t => e.names.some(n => n.startsWith(t)))).map(e => e.country);
  found.showing = showing(text, false).hits;
  const empty = () => !found.named.length && !found.showing.length;
  if (!empty()) return found;

  // Nothing starts like this. Look inside names, then for the nearest spelling of a name or a thing.
  const whole = plain(text.trim()).toLowerCase();
  found.named = entries.map(e => e.country).filter(c => [c.name, c.spokenName, c.capital].some(n => plain(n).toLowerCase().includes(whole)));
  if (!empty()) return found;
  const near = nearNames(typed), thing = showing(text, true);
  if (near.slips <= thing.slips) found.named = near.countries;
  if (thing.slips <= near.slips && thing.hits.length) { found.showing = thing.hits; found.insteadOf = thing.read; }
  return found;
}

// What is on a flag

function showing(text, guess) {
  const nothing = { hits: [], read: '', slips: Infinity };
  let asks = [], waiting = [], slips = 0;
  const read = [];
  // Colours with nothing to describe are the flag's own, one by one.
  const flush = () => {
    let shade = [];
    for (const t of waiting) {
      shade.push(t);
      if (!shades.has(t.typed)) { asks.push(shade); shade = []; }
    }
    if (shade.length) asks.push(shade);
    waiting = [];
  };
  const pieces = text.split(/[,;+&/]/).filter(Boolean).map(p => split(p).filter(w => !filler.has(w)));
  for (const [p, piece] of pieces.entries()) {
    for (const [i, w] of piece.entries()) {
      if (breaks.has(w)) { flush(); continue; }
      // The start of a word still being typed: "green s".
      if (w.length < 3 && !index.known.has(w) && p === pieces.length - 1 && i === piece.length - 1 && read.length) continue;
      const hit = look(w, guess);
      if (!hit) return nothing;
      slips += hit.slips;
      read.push(hit.term.typed);
      waiting.push(hit.term);
      if (!hit.term.describes) { asks.push(waiting); waiting = []; }
    }
    flush();
  }
  if (!asks.length) return nothing;
  let hits = answers(asks, false);
  if (!hits.length) hits = answers(asks, true);
  if (!hits.length) {
    // No flag has, say, a purple star. Offer the flags with a star and purple anywhere.
    waiting = asks.flat();
    asks = [];
    flush();
    hits = answers(asks, true);
  }
  return { hits, read: read.join(' '), slips: hits.length ? slips : Infinity };
}

const meet = (a, b) => { for (const w of a) if (b.has(w)) return true; return false; };

/** Flags where every ask is met, each by a single thing on the flag. A colour alone means a main
    colour of the flag, unless details are wanted: only small things are purple. */
function answers(asks, details) {
  const out = [];
  next: for (const e of index.entries) {
    const why = [];
    for (const ask of asks) {
      const met = e.items.filter(i => ask.every(t => meet(t.words, i.words)));
      if (met.some(i => i.caption === null)) continue;
      if (!met.length || (!details && ask.every(t => t.describes) && ask.some(t => meet(t.words, index.colours)))) continue next;
      for (const { caption } of met.slice(0, 2)) if (!why.includes(caption)) why.push(caption);
    }
    out.push({ country: e.country, why });
  }
  return out;
}

function look(w, guess) {
  const { known, describing } = index;
  const term = (words, typed) => ({ typed, words: new Set(words), describes: words.every(x => describing.has(x)) });
  if (known.has(w)) return { term: term([w], w), slips: 0 };
  if (w.length >= 3) {
    const begun = [...known.keys()].filter(k => k.startsWith(w));
    if (begun.length) return { term: term(begun, w), slips: 0 };
  }
  if (!guess) return null;
  // The commonest of the nearest words, preferring those that begin alike.
  const nearer = (a, b) => a.slips !== b.slips ? a.slips < b.slips : a.alike !== b.alike ? a.alike
    : a.flags !== b.flags ? a.flags > b.flags : a.word < b.word;
  let best = null;
  for (const [word, flags] of known) {
    const n = slipsBetween(w, word);
    if (n === null) continue;
    const c = { word, slips: n, alike: word[0] === w[0], flags };
    if (!best || nearer(c, best)) best = c;
  }
  return best && { term: term([best.word], best.word), slips: best.slips };
}

function nearNames(typed) {
  let best = Infinity, countries = [];
  for (const e of index.entries) {
    let total = 0;
    for (const t of typed) {
      let least = Infinity;
      for (const n of e.names) least = Math.min(least, n.startsWith(t) ? 0 : slipsBetween(t, n) ?? Infinity);
      total += least;
    }
    if (total < best) { best = total; countries = []; }
    if (total === best && best < Infinity) countries.push(e.country);
  }
  return { countries, slips: best };
}

// Words

const fold = s => plain(s.normalize('NFKC')).toLowerCase().replaceAll('’', "'").replace(/'s\b/g, '');
const letters = s => fold(s).match(/[\p{L}\p{N}]+/gu) ?? [];

/** Lower case, no accents, singular. "Six-pointed" stays one word, so that its six is not a count. */
function split(s) {
  return (fold(s).replace(/[- ]point(ed|s)?\b/g, 'pointed').match(/[\p{L}\p{N}]+/gu) ?? []).map(singular);
}

function singular(w) {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.endsWith('eaves')) return w.slice(0, -3) + 'f';
  if (/(sses|ches|shes|xes|oes)$/.test(w)) return w.slice(0, -2);
  if (/(ss|us|is)$/.test(w)) return w;
  return w.endsWith('s') ? w.slice(0, -1) : w;
}

/** How many letters are missing, extra, wrong or swapped, or null if that is too many to be a slip. */
function slipsBetween(a, b) {
  const most = a.length < 4 ? 0 : a.length < 6 ? 1 : 2;
  if (!most || Math.abs(a.length - b.length) > most) return null;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    [before, last] = [last, row];
  }
  const n = last[b.length];
  // Two slips only if it at least begins the same way.
  return n <= most && (n < 2 || a[0] === b[0]) ? n : null;
}
