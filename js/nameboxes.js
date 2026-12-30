// Lays out a round of Flaggle, so that every name can be seen at once. The app's version is NameBoxes.swift.
import { boardFrames } from './round.js';

const SNUG = 5, ALONE = 8;
/** The largest text to use: the reader's own size, within reason. */
const largest = () => Math.min(parseFloat(getComputedStyle(document.documentElement).fontSize), 20);

/**
 * For a column of flags with the names beside it. Finds the largest text, and then the tallest boxes, that let every name be seen at once.
 * Before the text gets small, the flags give up some width. Room left over goes between the names.
 * Returns how far above or below a name still counts as on it: halfway to the next, so that there are no dead spots.
 */
export function beside(el, names) {
  if (!names.clientHeight) return null;
  const room = names.getBoundingClientRect().bottom - parseFloat(getComputedStyle(names).paddingBottom);
  const fits = (share, size, tall, gap = SNUG) => {
    const now = { gap: `${gap}px`, share: `${share}%`, size: `${size}px`, tall: `${tall}px` };
    for (const name in now) el.style.setProperty(`--${name}`, now[name]);
    return names.lastChild.getBoundingClientRect().bottom <= room + 0.5;
  };
  const most = largest(), snug = size => Math.round(size * 1.15 + 10);
  let share = 52, size = most, tall = 46;
  names.classList.remove('alone');
  while (!fits(share, size, snug(size)) && size > 9) {
    if (size > 14 || share <= 43) size -= 0.5; else { share -= 3; size = Math.min(most, size + 1); }
  }
  while (!fits(share, size, tall) && tall > snug(size)) tall--;
  // A few names have a line each, spread over the whole height.
  names.classList.add('alone');
  for (let t = 46; t >= Math.max(40, snug(size)); t--) if (fits(share, size, t, ALONE)) {
    const [a, b] = [...names.children].map(x => x.getBoundingClientRect());
    return Math.min((b.top - a.bottom) / 2, 20);
  }
  // More go several to a line.
  names.classList.remove('alone');
  let gap = SNUG;
  if (tall === 46) while (gap < 16 && fits(share, size, tall, gap + 1)) gap++;
  fits(share, size, tall, gap);
  return gap / 2;
}

/** For a wide window: every flag at once, as large as they go, over as many rows of names as it takes. */
export function below(el, flags, names, room) {
  const part = by => el.style.setProperty('--gap', `${by}px`);
  let size = largest(), gap = 7;
  names.classList.remove('alone');
  part(gap);
  do {
    el.style.setProperty('--size', `${size}px`);
    el.style.setProperty('--tall', `${Math.round(size * 2.2)}px`);
  } while (names.offsetHeight > room * 0.4 && (size -= 0.5) > 12);
  // Room left over on the rows goes between the names.
  const deep = names.offsetHeight;
  while (gap < 24 && (part(gap + 1), names.offsetHeight === deep)) gap++;
  part(gap);
  const box = getComputedStyle(flags), x = parseFloat(box.paddingLeft), y = parseFloat(box.paddingTop);
  const frames = boardFrames(flags.children.length, flags.clientWidth - x * 2, flags.clientHeight - y * 2);
  [...flags.children].forEach((b, i) => {
    const f = frames[i];
    Object.assign(b.style, { left: `${x + f.x}px`, top: `${y + f.y}px`, width: `${f.w}px`, height: `${f.h}px` });
  });
}
