// A figure in ink, hauling up a flag hand over hand. One unit tall, its feet at 0, 0 and the pole at 0.47. Down is positive.
// The app has the same figure in Figure.swift, and the tests hold the two together.
import { clamp, smooth } from './maths.js';

/** The paper a figure is drawn on, in the same units. */
export const LEFT = -1.80, TOP = -1.24, WIDTH = 2.38, HEIGHT = 1.40, POLE = 0.47;
/** One pull takes this many seconds, and a flag goes up in PULLS of them. `x` counts the pulls so far. */
export const BEAT = 0.74, PULLS = 5;
const ROPE = 0.455, HIGH = -1.17, LOW = -0.75;

/** Points, how wide the brush is, when in the drawing it is used, how dry it is, and how loose the end is in the wind. */
export const strokes = [
  // The body
  [[[-0.01, -0.79], [-0.10, -0.64], [-0.13, -0.45], [-0.09, -0.25], [-0.17, -0.07], [-0.42, 0], [-0.62, -0.03]], 0.135, 0, 0.45, 0.3],
  [[[0.055, -0.77], [0.045, -0.60], [-0.005, -0.43], [0.05, -0.22], [0.12, -0.06], [0.20, 0]], 0.105, 0.06, 0.35, 0.1],
  [[[-0.05, -0.70], [-0.04, -0.50], [-0.04, -0.30], [0, -0.12], [0.03, 0]], 0.12, 0.1, 0.6, 0.1],
  // What trails from the hips
  [[[-0.09, -0.40], [-0.22, -0.20], [-0.45, -0.10], [-0.74, -0.16], [-0.98, -0.34], [-1.12, -0.62]], 0.075, 0.16, 0.75, 1],
  [[[-0.08, -0.30], [-0.28, -0.07], [-0.62, 0.015], [-1.0, -0.05], [-1.35, -0.02]], 0.095, 0.2, 0.8, 0.8],
  [[[-0.10, -0.34], [-0.34, -0.20], [-0.60, -0.24], [-0.76, -0.42], [-0.70, -0.56], [-0.58, -0.52], [-0.60, -0.43]], 0.036, 0.3, 0.5, 1],
  [[[-0.12, -0.22], [-0.40, -0.02], [-0.85, 0.06], [-1.2, 0.10], [-1.5, 0.05]], 0.04, 0.32, 0.7, 0.8],
  // The arms, and then their sleeves. Both are placed by where the hands are.
  [[[0.03, -0.745], [0.15, -0.83], [0.27, -0.96], [0.455, -1.13]], 0.062, 0.26, 0.25, 0],
  [[[0.02, -0.71], [0.17, -0.70], [0.30, -0.76], [0.45, -0.86]], 0.058, 0.3, 0.25, 0],
  [[[0, 0], [-0.06, 0.14], [-0.155, 0.275], [-0.19, 0.40]], 0.07, 0.38, 0.7, 0.4],
  [[[0, 0], [-0.06, 0.14], [-0.155, 0.275], [-0.19, 0.40]], 0.065, 0.42, 0.75, 0.5],
  // The head, and the hair
  [[[0.075, -0.875], [0.055, -0.925], [0.012, -0.935], [-0.022, -0.90], [-0.012, -0.85], [0.03, -0.835]], 0.062, 0.2, 0.05, 0],
  [[[0.03, -0.955], [-0.10, -0.985], [-0.24, -0.92], [-0.38, -0.93], [-0.52, -1.02]], 0.05, 0.4, 0.6, 1],
  [[[-0.01, -0.91], [-0.13, -0.90], [-0.27, -0.80], [-0.42, -0.79]], 0.04, 0.44, 0.6, 1],
  [[[0, -0.80], [-0.20, -0.79], [-0.40, -0.67], [-0.64, -0.72], [-0.86, -0.62], [-1.06, -0.68]], 0.044, 0.48, 0.65, 1.2],
].map(([points, width, from, dry, loose]) => ({ points, width, from, dry, loose }));

const { sin, cos, exp, floor, max, min, PI } = Math;

/** How far down the pulling hand has come. Slow to start, as the weight goes on, and then all at once. */
function heave(f) { const u = clamp((f - 0.12) / 0.46); return u ** 1.8 * (2.8 - 1.8 * u); }

/** How far the body is thrown back. It goes just before the hand does, hangs there, and rocks up for the next pull. */
function weight(x) {
  if (x < 0) return -0.22 * sin(clamp((x + 0.5) / 0.5) * PI); // a stretch up before the first
  if (x >= PULLS) return smooth(0, 0.8, x - PULLS) * (0.30 + 0.05 * sin((x - PULLS) * 1.5));
  const f = x - floor(x), over = f > 0.52 ? sin((f - 0.52) * 17) * exp(-(f - 0.52) * 9) * 0.13 : 0;
  return (smooth(0.05, 0.52, f) + over) * (1 - smooth(0.66, 1, f));
}

/** How far up the flag is. It moves only while a hand is pulling, and slips back a little as the grip changes. */
export function raised(x) {
  if (x <= 0) return 0;
  if (x >= PULLS) return 1;
  const k = floor(x), f = x - k;
  return clamp((k + min(heave(f), 1) - (k < PULLS - 1 ? 0.055 * sin(PI * smooth(0.80, 1, f)) : 0)) / PULLS);
}

/** Both hands, and which of them is pulling. */
export function hands(x) {
  if (x >= PULLS) { const k = smooth(0, 0.6, x - PULLS); return [[ROPE, LOW + (-0.86 - LOW) * k], [ROPE, HIGH + (-0.70 - HIGH) * k], 0]; }
  x = max(x, 0);
  const k = floor(x), f = x - k, pulling = [ROPE, HIGH + (LOW - HIGH) * min(heave(f), 1)];
  // The other lets go low down, swings out and up, and takes hold again at the top.
  const u = smooth(0.10, 0.97, f), v = 1 - u, path = [[ROPE, LOW], [0.20, LOW + 0.16], [0.26, HIGH + 0.02], [ROPE, HIGH]];
  const part = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  const free = [0, 1].map(i => path.reduce((s, p, j) => s + p[i] * part[j], 0));
  return k % 2 ? [free, pulling, 1] : [pulling, free, 0];
}

const shoulder = q => [0.055 - 0.235 * q, -0.045 + 0.165 * q], hip = q => [0.02 - 0.145 * q, -0.02 + 0.105 * q];
const crown = q => { const s = shoulder(q); return [s[0] - 0.005 - 0.035 * q, s[1] - 0.012 + 0.04 * q]; };
/** Loose ends drift with the last whole pull, so that they billow and do not buckle. */
function drift(x, k) {
  const m = min(k * 0.85, 0.8);
  return weight(x - 0.06 - 0.22 * k) * (1 - m) + (weight(x - 0.25) + weight(x - 0.5) + weight(x - 0.75) + weight(x - 1)) / 4 * m;
}

function arm(x, i) {
  const hand = hands(x)[i], s = shoulder(weight(x)), S = [s[0] + (i ? 0.02 : 0.03), s[1] - (i ? 0.71 : 0.745)];
  const a = 0.30, b = 0.31, tx = hand[0] - S[0], ty = hand[1] - S[1], d = max(Math.hypot(tx, ty), 1e-6), D = min(d, a + b - 0.004);
  const along = (a * a - b * b + D * D) / (2 * D);
  const nx = tx / d, ny = ty / d, side = Math.sqrt(max(a * a - along * along, 0)), down = nx >= 0 ? [-ny, nx] : [ny, -nx];
  return { shoulder: S, elbow: [S[0] + nx * along + down[0] * side, S[1] + ny * along + down[1] * side], hand };
}

/** The points of every stroke for a figure `x` pulls into raising its flag, `t` seconds into the wind. */
export function posed(x, t) {
  return strokes.map(({ points }, i) => i === 7 || i === 8 ? bare(arm(x, i - 7))
    : points.map((p, j) => i === 9 || i === 10 ? sleeve(p, j, i, x, t) : body(p, j, j / (points.length - 1), i, x, t)));
}

function bare({ shoulder: s, elbow: e, hand: h }) {
  const to = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return [s, to(s, e, 0.55), to(e, to(s, h, 0.5), 0.12), to(e, h, 0.5), h];
}

/** Sleeves hang from the forearm, and each part of them follows a little after the one above. */
function sleeve(p, j, i, x, t) {
  const { elbow: e, hand: h } = arm(x - 0.10 * j, i - 9), sway = 0.05 * j * sin(t * 2.2 + j + i);
  return [e[0] + (h[0] - e[0]) * 0.30 + p[0] + sway * 0.4, e[1] + (h[1] - e[1]) * 0.30 + p[1] * (i === 9 ? 1 : 0.92) + sway * 0.15];
}

function body(p, j, k, i, x, t) {
  const q = weight(x);
  let dx, dy;
  if (i <= 2) {
    const y = -p[1], H = hip(q), S = shoulder(q), a = y < 0.42 ? (max(y, 0) / 0.42) ** 1.15 : 1, b = y < 0.42 ? 0 : clamp((y - 0.42) / 0.34);
    dx = H[0] * a + (S[0] - H[0]) * b;
    dy = H[1] * a + (S[1] - H[1]) * b;
    if (i > 0 && y > 0.02 && y < 0.42) dx += 0.085 * clamp(q) * sin(PI * y / 0.42); // the knees give
  } else if (i <= 6) {
    const h = hip(drift(x, k));
    dx = h[0] * (1 + 0.9 * k);
    dy = h[1] * (1 + 0.2 * k);
  } else if (i === 11) {
    const turn = -0.24 + 0.42 * clamp(q, -0.3, 1.1), c = cos(turn), s = sin(turn), C = crown(q), X = p[0] - 0.02, Y = p[1] + 0.89;
    dx = 0.02 + X * c - Y * s + C[0] - p[0];
    dy = -0.89 + X * s + Y * c + C[1] - p[1];
  } else {
    const v = drift(x, k), whip = (weight(x - 0.05) - v) * k, C = crown(v);
    dx = C[0] * (1 + 0.35 * k) + 0.02 * whip;
    dy = C[1] * (1 + 0.3 * k) - 0.06 * whip;
  }
  const sway = strokes[i].loose * k ** 1.4 * 0.075;
  return [p[0] + dx + sway * sin(t * 2.3 - j * 0.9 + i) * 0.8, p[1] + dy + sway * sin(t * 2.9 - j * 1.1 + i * 1.7)];
}

// Two of them, raising a pair of flags

/** The ribbons that trail along the ground. Where there is no ground to see, they would only draw a line where it was. */
export const TRAILS = [4, 6];
/** There is not the time for a whole flag's worth of hauling, so it is the last two pulls of it, a little quicker than in the opening. The second is home well before its time is out. */
const FROM = PULLS - 2, PACE = 0.50, START = 0.22, UP = START + 1.58 * PACE, LANDED = UP + 0.58;
/** The second of them is this far behind the first. */
const BEHIND = 0.12;
/** When the flag of the first, or the `second`, has dried into the real one. */
export const dried = second => LANDED + 0.48 + (second ? BEHIND : 0);

/**
 * What there is to see of one of them after `t` seconds: a figure at the foot of a pole that is as tall as its `cell`, and a small flag on its way up.
 * At the top the wind takes the flag to where it belongs, and lets it settle there. `cell` and `flag` are { x, y, w, h }.
 * The `second` is no copy of the first. It stands a little further along, a moment behind, and pulls with the other hand.
 */
export function scene(t, cell, flag, second) {
  if (second) t -= BEHIND;
  const unit = Math.min(cell.h * 0.42, cell.w * 0.35), ground = cell.y + cell.h * 0.985, pole = cell.x + cell.w * (second ? 0.45 : 0.37);
  const k = Math.min(0.62, cell.w * 0.56 / flag.w), top = cell.y + cell.h * 0.04, x = FROM + (t - START) / PACE;
  // The flag goes as far as the hands do, where there is room.
  const climb = Math.min(unit, ground - unit * 0.10 - top - flag.h * k);
  // It feels each pull, but there is weight to it, and it never quite stops between two.
  const up = clamp((raised(x) - raised(FROM)) / (1 - raised(FROM))) * 0.35 + smooth(START, UP + 0.10, t) * 0.65, away = smooth(UP - 0.24, LANDED, t);
  const to = (a, b) => a + (b - a) * away;
  return {
    since: t, x: second ? x - 1 : x, unit, foot: [pole - POLE * unit, ground], tall: (ground - cell.y) / unit,
    flag: { x: to(pole, flag.x), y: to(top + climb * (1 - up), flag.y), w: to(flag.w * k, flag.w), h: to(flag.h * k, flag.h) },
    drawn: smooth(0.10, 0.36, t), gone: smooth(UP, LANDED, t), paint: smooth(0.10, 0.50, t), dry: smooth(LANDED - 0.40, LANDED + 0.48, t),
  };
}
