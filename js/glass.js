// The menu, on a piece of glass that floats over the page as in the app. What is behind it is frosted by the style sheet.
// Chromium can also bend it round the edge like a lens. The others can't, and leave that out.
import { h, icon } from './dom.js';
import { still } from './stage.js';

const tabs = [['flags', 'Flags', 'flagged'], ['games', 'Games', 'piece'], ['about', 'About', 'about']];
const BAND = 13, BEND = 34; // how far in from the edge the glass is curved, and how far it throws the light, in pixels
const nav = document.getElementById('tabs'), drop = h('i.drop');
let on = -1;

const links = tabs.map(([id, title, i]) => h('a', { href: `#/${id}`, 'data-tab': id }, icon(i), h('span', null, title)));
nav.append(drop, ...links);

/** Slides the highlight to a tab. It stretches on the way, as a drop of water would. */
export function slide(tab) {
  const to = tabs.findIndex(t => t[0] === tab);
  if (to < 0 || to === on) return;
  const first = on < 0;
  on = to;
  if (first) drop.style.transition = 'none';
  nav.style.setProperty('--on', to);
  links.forEach((a, i) => a.classList.toggle('on', i === to));
  if (first) { drop.getBoundingClientRect(); drop.style.transition = ''; }
  else if (!still()) drop.animate({ scale: ['1 1', '1.200 .880', '.960 1.050', '1 1'], offset: [0, 0.3, 0.68, 1] }, { duration: 520, easing: 'ease-out' });
}
/** Says which tab the page that is showing belongs to. */
export function mark(tab) {
  slide(tab);
  for (const a of links) if (a.dataset.tab === tab) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
}

/** Two pictures of a capsule: which way the light goes at each point, red for across and green for down, and how clear the glass is there. */
function curves(W, H) {
  const r = H / 2;
  return ['way', 'clear'].map(kind => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [W, H];
    const x = c.getContext('2d'), px = x.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const dx = i + 0.5 - Math.min(Math.max(i + 0.5, r), W - r), dy = j + 0.5 - r, away = Math.hypot(dx, dy) || 1;
      const near = Math.min(Math.max(1 - (r - away) / BAND, 0), 1), lean = 1 - Math.sqrt(1 - near * near);
      const way = d => 127.5 - 127.5 * d / away * lean;
      px.data.set(kind === 'way' ? [way(dx), way(dy), 0, 255] : [255, 255, 255, 255 * Math.min(near * 1.8, 1)], (j * W + i) * 4);
    }
    x.putImageData(px, 0, 0);
    return c.toDataURL();
  });
}
if (navigator.userAgentData?.brands.some(b => b.brand === 'Chromium')) {
  const lens = h('div', { 'aria-hidden': 'true', style: { position: 'absolute', width: '0', height: '0', overflow: 'hidden' } });
  let was = '';
  document.body.append(lens);
  new ResizeObserver(() => {
    const W = nav.offsetWidth, H = nav.offsetHeight;
    if (!W || !H || was === `${W} ${H}`) return;
    was = `${W} ${H}`;
    const [way, clear] = curves(W, H), fill = `x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"`;
    // Frosted in the middle, and clear but bent round the edge.
    lens.innerHTML = `<svg width="0" height="0"><filter id="lens" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feImage href="${way}" ${fill} result="way"/>
      <feImage href="${clear}" ${fill} result="rim"/>
      <feGaussianBlur in="SourceGraphic" stdDeviation="9" edgeMode="duplicate" result="frost"/>
      <feGaussianBlur in="SourceGraphic" stdDeviation="1.200" edgeMode="duplicate" result="sharp"/>
      <feDisplacementMap in="sharp" in2="way" scale="${BEND}" xChannelSelector="R" yChannelSelector="G" result="bent"/>
      <feComposite in="bent" in2="rim" operator="in" result="edge"/>
      <feMerge result="glass"><feMergeNode in="frost"/><feMergeNode in="edge"/></feMerge>
      <feColorMatrix in="glass" type="saturate" values="1.600"/>
    </filter></svg>`;
    nav.classList.add('bent');
  }).observe(nav);
}
