// The painted globe: every flag, raised by a figure in ink. Works out where the camera is and draws what it sees.
// The app's version is World.swift, WorldCamera.swift and WorldInk.swift. Change one and change the other.
import { fetched, read } from './atlas.js';
import { BEAT, hands, HEIGHT, LEFT, POLE, PULLS, raised, TOP, WIDTH } from './figure.js';
import { common, compile, figure, Ink, LINE, stroke } from './ink.js';
import { clamp, smooth } from './maths.js';
import { FAR, Painter } from './painter.js';

const VIEW = 30 * Math.PI / 180, TAU = Math.PI * 2;
// Each painted flag has a tile of its own, with room for the paint to run out past the fly.
const TILE = { w: 256, h: 170 }, ACROSS = 15, DOWN = 14, FLAG = { x: 10, y: 32, w: 172, h: 106 }, POSES = 24, POSES_ACROSS = 6, LEAD = 4;

// Vectors, as arrays of three
const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const less = (a, b) => mad(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], long = a => Math.sqrt(dot(a, a)), unit = a => times(a, 1 / (long(a) || 1));
const mix = (a, b, k) => mad(times(a, 1 - k), b, k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** From o, so far one way and so far another. */
const step = (o, a, x, b, y) => mad(mad(o, a, x), b, y);
/** A point on the ball. Longitude 0 faces z. */
export const point = (latitude, longitude) => {
  const a = latitude * Math.PI / 180, b = longitude * Math.PI / 180;
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
};
export const latitude = p => Math.asin(clamp(p[1], -1, 1)) * 180 / Math.PI, longitude = p => Math.atan2(p[0], p[2]) * 180 / Math.PI;
export const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// The camera

/** How the opening fills a page: the world, and the name on a rule below it, clear of every flag. */
export function layout(W, H) {
  const across = Math.min(W * 0.98, H * 0.64), top = (H - across * 1.32) / 2;
  return { x: (W - across) / 2, y: top, across, word: across * 0.56, base: { x: W / 2, y: top + across * 1.26 } };
}
// When things happen in the opening, in seconds.
const FIRST = 1.0, AWAY = 1.95, SETTLED = 5.0, LATE = 0.16;
export const LETTERS = 4.35, LEAVES = 6.0, LENGTH = 6.95;
/** On the way in to one country: when the whole world is there, and when the country has been reached. */
export const WHOLE = SETTLED, THERE = SETTLED + 1.35;
/** How far the world turns past that country, in degrees, while it comes into view. It stays in sight. */
const PAST = 20;
/** Until here there is only one flag to see, and both its hands are on the rope. */
export const PAUSE = FIRST + BEAT;
/** The latitude that faces you when the whole world is in view, and the longitude once the opening is over. */
export const HOME = { lat: 14, lon: 7.6 };

/** How far above the middle the world stands, so as to be clear of the menu: that is at the foot of a phone, and at the head of a wide screen. */
const aloft = (W, H) => W < H || H < 500 ? 0.05 : -0.03;
/** How far back to stand for the world and its flags to be this wide on the page. */
const reach = (across, H) => 1.32 / Math.sin(Math.atan(Math.tan(VIEW / 2) * across / H));
const nearest = (W, H) => W < H ? 2.2 : 2.05;
function distance(zoom, W, H) {
  const span = Math.min(W * 0.98, H * 0.84), far = reach(span, H);
  return { d: 1 + (far * (nearest(W, H) / far) ** Math.min(zoom, 1) - 1) * small(zoom), span };
}
/** 1 is as close as the figures grow. Past that they keep their size on the page while the countries go on growing. */
export const CLOSEST = 1.4;
/** Past a zoom of 1, how much nearer the ground you are than there, and so how much smaller the figures have to be on the ball. */
export const small = zoom => zoom > 1 ? NEAREST ** ((zoom - 1) / (CLOSEST - 1)) : 1;
const NEAREST = 0.3;
/** How close you can be here: near enough to tell small countries apart, but never so near that only one flag is in reach and the rest is bare. */
export function closest(places, lat, lon) {
  const here = point(lat, lon);
  let first = Infinity, second = Infinity;
  for (const { home } of places) { const d = long(less(home, here)); if (d < first) [first, second] = [d, first]; else if (d < second) second = d; }
  return 1 + (CLOSEST - 1) * Math.log(clamp(second / 0.3, NEAREST, 1)) / Math.log(NEAREST);
}
/** How far the world turns, in degrees, to follow a finger that moves one pixel of the page. */
export const degrees = (zoom, W, H) => (distance(zoom, W, H).d - 1) * 2 * Math.tan(VIEW / 2) / H * 180 / Math.PI;
/** How far a pinch to k times the size zooms. */
export const pinch = (k, W, H) => Math.log(k) / Math.log(distance(0, W, H).d / 2.2) * 1.15;
// There are no flags at the poles.
export const south = zoom => -30 - 14 * Math.min(zoom, 1), north = zoom => 42 + 24 * Math.min(zoom, 1);

// The paint

const programs = {
  // The world itself: paper with a wash of land, and one loaded stroke round its edge.
  ground: [common + `
out vec2 at;
void main() { at = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(at, 0.0, 1.0); }`, common + `
uniform sampler2D uChart, uOne, uTwo; // the coast, and the borders between them
uniform vec3 uEye, uRight, uOver, uAhead, uPaper, uInk, uPale, uDeep, uSea;
uniform vec4 uLens;   // how wide and how tall the view is at distance 1, how far it is shifted up, how small it is drawn
uniform vec2 uDock;   // where the middle of the view is drawn
uniform float uWash, uGrow, uThick, uPixel, uRatio, uBorders;
in vec2 at; out vec4 paint;
// The grain of the brush at a place, coarse to fine, and how much of a dry stroke of sea is there.
vec4 brush(float lat, float lon, float edge) {
  vec2 g = vec2(lon * cos(lat * 0.6), lat);
  float c1 = cloud(g * 5.0 + 3.0), c2 = cloud(g * 17.0), c3 = cloud(g * 60.0 + 11.0);
  float hairs = smoothstep(0.30, 0.52, noise(vec2(g.x * 9.0 + c1 * 3.0, g.y * 260.0 + c2 * 6.0))), wave = noise(vec2(g.x * 2.6 + c1, g.y * 60.0 + c1 * 4.0));
  return vec4(c1, c2, c3, smoothstep(edge - 0.05, edge + 0.05, wave) * mix(0.15, 1.0, hairs));
}
void main() {
  vec2 q = (at - uDock) / uLens.w;
  vec3 w = normalize(uAhead + uRight * (q.x * uLens.x) + uOver * ((q.y - uLens.z) * uLens.y));
  float reach = -dot(uEye, w);
  if (reach <= 0.0) discard;
  vec3 p = uEye + w * reach;
  float off = length(p), beyond = (off - 1.0) / (reach * uPixel);
  if (beyond > 1.0) discard;
  vec3 n = off < 1.0 ? p - w * sqrt(1.0 - off * off) : p / off;
  float px = length(uEye - n) * uPixel, across = at.x * 0.5 + 0.5;

  // Land is an even wash that pools along its coasts, with an inked shore. The sea is paper, with a few dry strokes on it.
  float lat = asin(clamp(n.y, -1.0, 1.0)), lon = atan(n.x, n.z), high = length(uEye) - 1.0;
  float side = smoothstep(-0.25, 0.95, dot(n, normalize(uRight * 0.62 - uOver * 0.72 + normalize(uEye) * 0.12))), edge = 0.80 - 0.30 * side;
  vec4 b = brush(lat, lon, edge);
  // Longitude jumps at the date line, so the strokes of either side run on a little way into the other.
  float fold = TAU * 0.5 - abs(lon);
  if (fold < 0.2) b = mix(b, brush(lat, lon - sign(lon) * TAU, edge), 0.5 - 0.5 * smoothstep(0.0, 0.2, fold));
  float c1 = b.x, c2 = b.y, c3 = b.z;
  // From far off the coast is as loose as the brush. Close to, it is where it should be.
  float loose = 0.030 * smoothstep(1.0, 8.0, high) + 0.0008;
  vec3 m3 = normalize(n + (vec3(c2, c3, c1) - 0.5) * loose);
  vec2 spot = vec2(atan(m3.x, m3.z) / TAU + 0.5, 0.5 - asin(clamp(m3.y, -1.0, 1.0)) / 3.14159265);
  float shore = (textureLod(uChart, spot, 0.0).r * 255.0 - 128.0) / 127.0 * 0.020944, soft = px * (0.7 + 1.6 * c3);
  float m = smoothstep(-soft, soft, shore), thin = px * uRatio;
  float pool = exp(-max(shore, 0.0) / (0.0035 + thin * 5.0)), wash = m * (0.27 + 0.10 * (c1 - 0.5) + 0.07 * (c3 - 0.5) + 0.05 * side + 0.13 * pool);
  float sea = (1.0 - m) * b.w * (0.06 + 0.22 * side) * smoothstep(0.0, 0.02, -shore);
  vec3 c = mix(uPaper, mix(uPale, uDeep, 0.35 + 0.4 * side), sat(wash * uWash));
  c = mix(c, uSea, sea * uWash);
  float line = 1.0 - smoothstep(0.35, 1.1, abs(shore) / thin);
  c = mix(c, uDeep, line * uWash * (0.30 + 0.35 * c3) * smoothstep(9.0, 3.0, high));
  // Borders come up as you get close, in a line too faint to be taken for a coast.
  vec2 sides = abs(vec2(textureLod(uOne, spot, 0.0).r, textureLod(uTwo, spot, 0.0).r) * 255.0 - 128.0) / 127.0 * 0.0061087;
  float brink = min(sides.x, sides.y), near = smoothstep(4.6, 2.0, high) * uBorders;
  c = mix(c, uDeep, (1.0 - smoothstep(0.30, 0.95, brink / thin)) * m * near * uWash * (0.34 + 0.22 * c3));

  // The rule: one loaded stroke along the edge of the world. Its grain keeps its size on the page however far off you are.
  float along = atan(dot(n, uRight), dot(n, uOver)), size = log2(max(px * 260.0, 1e-6)), s0 = exp2(floor(size)), k = size - floor(size);
  // The two ends of the stroke meet at the foot of the world, so one of them is drawn to match the other.
  float join = smoothstep(2.3, 3.0, -along);
  float slow = mix(
    mix(noise(vec2(along / s0 + 40.0, 1.0)), noise(vec2(-along / s0 + 40.0, 1.0)), join),
    mix(noise(vec2(along / s0 / 2.0 + 40.0, 1.0)), noise(vec2(-along / s0 / 2.0 + 40.0, 1.0)), join), k);
  float into = max(1.0 - off, 0.0) / px / (uThick * (0.55 + 0.9 * slow));
  float fine = mix(
    mix(noise(vec2(along / s0 * 2.2, into * 9.0)), noise(vec2(-along / s0 * 2.2, into * 9.0)), join),
    mix(noise(vec2(along / s0 * 1.1, into * 9.0)), noise(vec2(-along / s0 * 1.1, into * 9.0)), join), k);
  float ink = (1.0 - smoothstep(0.86, 1.0, into)) * mix(1.0, smoothstep(0.22, 0.44, fine + 0.30 * (1.0 - into)), 0.35 + 0.65 * smoothstep(0.35, 0.8, slow));
  ink *= smoothstep(0.0, 0.07, uGrow * 1.25 - across - 0.10 * fine);
  paint = vec4(mix(c, uInk, ink), 1.0) * sat(0.5 - beyond);
}`],
  // Whatever is painted already, on a sheet that always faces you: flags, figures, poles.
  sheet: [common + `
layout(location = 0) in vec4 aO;     // its top corner, and what it is: 0 a flag, 1 the flag being painted now, 2 a figure, 3 a pole, 4 a rope
layout(location = 1) in vec4 aX;     // its two edges; how it flutters, and how much
layout(location = 2) in vec4 aY;
layout(location = 3) in vec4 aCell;  // which part of the picture is on it
layout(location = 4) in vec4 aK;     // how much is painted, how strong it is, whose inks
uniform mat4 uVP; uniform float uTime;
out vec2 vQ, vT; flat out vec4 vK; flat out vec2 vP;
void main() {
  const int COLS = 18;
  int cell = gl_VertexID / 6, k = gl_VertexID % 6;
  vec2 q = vec2(float(cell % COLS + (k == 1 || k == 2 || k == 4 ? 1 : 0)) / float(COLS), float(cell / COLS + (k == 2 || k == 4 || k == 5 ? 1 : 0)) / 3.0);
  // The wind stirs the loose end: the fly of a flag, and whatever trails behind a figure.
  bool flag = aO.w < 1.5;
  float loose = flag ? pow(q.x, 1.2) : pow(1.0 - q.x, 1.6), w = TAU * (q.x * 0.9 + q.y * 0.15) * (flag ? -1.0 : 1.0) + uTime * 4.2 + aX.w;
  vec3 p = aO.xyz + aX.xyz * q.x + aY.xyz * (q.y + aY.w * loose * (sin(w) + 0.35 * sin(w * 1.9 + 1.0)));
  gl_Position = uVP * vec4(p, 1.0);
  vQ = q; vT = aCell.xy + q * aCell.zw; vK = aK; vP = vec2(aO.w, aX.w);
}`, common + `
uniform sampler2D uFlags, uNow, uFigures, uPole, uInks; uniform float uLoose; uniform vec3 uInk;
in vec2 vQ, vT; flat in vec4 vK; flat in vec2 vP; out vec4 paint;
vec3 own(int i) { return texelFetch(uInks, ivec2(i, int(vK.z)), 0).rgb; }
vec3 inked(float at) { float x = sat(at) * 3.0; int i = min(int(x), 2); return mix(own(i), own(i + 1), x - float(i)); }
void main() {
  vec2 q = vQ; float kind = vP.x, beat = vP.y, n = noise(vec2(q.y * 11.0 + beat * 7.0, q.x * 2.5)), hair = noise(vec2(q.y * 60.0 + beat * 3.0, q.x * 3.0));
  vec4 f = texture(uFlags, vT), l = texture(uNow, vec2(q.x, 1.0 - q.y)); // what is painted here is upside down to what is loaded
  float drawn = texture(uFigures, vT).r, wood = texture(uPole, q).r;
  if (kind < 1.5) {
    // Seen from far off a flag is a few loose marks, with the paper showing between them.
    float marks = noise(vec2(q.y * 9.0 + beat * 5.0, q.x * 1.5 + beat)) * 0.8 + noise(vec2(q.y * 26.0 + beat * 9.0, q.x * 2.5)) * 0.2;
    float open = mix(1.0, smoothstep(0.27, 0.40, marks + 0.16 * (0.55 - q.x)), uLoose * 0.92);
    paint = (kind < 0.5 ? f * open : l) * smoothstep(0.0, 0.16, vK.x * 1.45 - q.x - 0.16 * n - 0.10 * hair) * vK.y;
    return;
  }
  float a = vK.x; vec3 c;
  if (kind < 2.5) { // and of a figure, only the gesture
    c = inked(spread(q.x));
    a = drawn * smoothstep(0.0, 0.2, vK.x * 1.4 - length((q - vec2(0.8, 0.35)) * vec2(1.0, 0.8)) - 0.15 * n)
      * smoothstep(uLoose * 0.46 - 0.12, uLoose * 0.46 + 0.10, q.x + 0.12 * (n - 0.5));
  } else if (kind < 3.5) {
    c = own(3);
    a = wood * smoothstep(0.0, 0.1, vK.x * 1.12 - (1.0 - q.y)) * (1.0 - 0.55 * uLoose);
  } else c = mix(own(3), uInk, 0.6);
  a *= vK.y;
  paint = vec4(c * a, a);
}`],
};

const PAPERS = {
  day: ['#fdfdfe', '#0d1117', '#7091b3', '#405e85', '#6b94ba'].map(rgb),
  night: ['#0d1218', '#eef2f6', '#7d9ab3', '#46607a', '#4d6a85'].map(rgb),
};
/** Two pulls make a full cycle, one for each hand. The last frames settle to rest. */
const pose = x => x >= PULLS ? 20 + (x - PULLS > 0.75 ? 3 : x - PULLS > 0.45 ? 2 : x - PULLS > 0.2 ? 1 : 0) : Math.round(Math.max(x, 0) % 2 * 10) % 20;
const same = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export class World {
  constructor(places) {
    this.canvas = document.createElement('canvas');
    const gl = this.gl = this.canvas.getContext('webgl2', {
      antialias: true, premultipliedAlpha: true, alpha: true, depth: false, powerPreference: 'high-performance',
    });
    if (!gl) throw Error('no WebGL 2');
    this.places = places;
    this.hero = places.findIndex(p => p.code === 'ki');
    // `room` is how large it can be, standing in its own country, without covering the neighbours.
    this.men = places.map((p, i) => ({ i, code: p.code, home: p.home, near: p.near, far: p.far ?? p.near, shy: !p.far, beat: (i * 2.399) % TAU,
      room: places.reduce((m, o) => o === p ? m : Math.min(m, long(less(o.home, p.home))), 1) * 5.2 }));
    this.hits = [];
    this.programs = {};
    for (const [name, sources] of Object.entries(programs)) this.programs[name] = compile(gl, name, sources);
    const array = (parts, size, data) => {
      const vao = gl.createVertexArray(), buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let i = 0; i < parts; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, parts * size * 4, i * size * 4);
        gl.vertexAttribDivisor(i, 1);
      }
      gl.bindVertexArray(null);
      return { vao, buffer };
    };
    this.sheets = array(5, 4);
    this.ink = new Ink(gl);
    this.bare = gl.createVertexArray();
    // The one flag seen close is painted afresh for every frame, on a sheet of its own.
    const w = TILE.w * LEAD, h = TILE.h * LEAD, now = gl.createTexture(), many = gl.createRenderbuffer();
    const [into, onto] = [gl.createFramebuffer(), gl.createFramebuffer()];
    gl.bindTexture(gl.TEXTURE_2D, now);
    gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(w)), gl.RGBA8, w, h);
    this.filter(true);
    gl.bindRenderbuffer(gl.RENDERBUFFER, many);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, many);
    gl.bindFramebuffer(gl.FRAMEBUFFER, onto);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, now, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.lead = { now, into, onto, w, h };
    this.brush = new Painter(gl);
    this.paints = new Map();
    this.art = {};
  }

  get lost() { return this.gl.isContextLost(); }

  filter(mips, repeat) {
    const { gl } = this, best = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (best && mips) gl.texParameterf(gl.TEXTURE_2D, best.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  /** A picture for the globe. Colour is kept as it was painted, and the rest are only shades of grey. */
  texture(name, image) {
    const { gl } = this, t = gl.createTexture(), colour = name.startsWith('flags');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, colour);
    if (colour) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
    const map = name === 'land' || name.startsWith('border');
    if (!map) gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(!map, map);
    return this.art[name] = t;
  }
  inks(dark) {
    const { gl } = this, name = dark ? 'night' : 'inks';
    if (this.art[name]) return this.art[name];
    const t = this.art[name] = gl.createTexture();
    const data = new Uint8Array(this.places.flatMap(p => p[name].flatMap(h => [...rgb(h).map(v => Math.round(v * 255)), 255])));
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 4, this.places.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    return t;
  }
  /** Has the flag of someone who is about to be seen close ready to paint. */
  meet(i, image) { if (!this.paints.has(i)) this.paints.set(i, this.brush.prepare(image, 40)); }

  use(name, values) {
    const { gl } = this, { p, at } = this.programs[name];
    gl.useProgram(p);
    let unit_ = 0;
    for (const [k, v] of Object.entries(values)) {
      const u = at[k] ??= gl.getUniformLocation(p, k);
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u, unit_++); }
      else if (typeof v === 'number') gl.uniform1f(u, v);
      else if (v.length === 16) gl.uniformMatrix4fv(u, false, v);
      else gl[`uniform${v.length}fv`](u, v);
    }
  }

  // What to show

  /** It turns west with the sun: all the way round to Africa, or only a little when it is to stay with one country. */
  facing(t, man) {
    const s = clamp((t - AWAY) / (SETTLED - AWAY)), from = longitude(this.men[man ?? this.hero].near), turned = 0.35 * s + 0.65 * smooth(0, 1, s);
    return man === undefined ? from - (from - 22 + 360) % 360 * turned - Math.max(0, t - 4.55) * 6 : from - PAST * turned;
  }
  /** Which way it faces once the whole world is there, on the way in to one country. */
  past(man) { return { lat: (HOME.lat + clamp(latitude(this.men[man].near), south(0), north(0))) / 2, lon: wrap(this.facing(WHOLE, man)) }; }

  /** One figure raises a flag on a long brushed line. The line bends into the edge of the world, and everyone else is there.
      Given a `man` it is theirs, and it ends as `held` begins, with no name under it, and not on its way to the corner. */
  opening(t, { W, H, dock, dark, wind = t, man }) {
    const stay = man !== undefined, hero = man ?? this.hero, page = layout(W, H), whole = distance(0, W, H), tall = W < H;
    const s2 = clamp((t - AWAY) / (SETTLED - AWAY)), s = smooth(0, 1, s2 ** 0.84);
    const n = this.men[hero].near, up = unit(mad([0, 1, 0], n, -n[1])), east = cross(up, n), rest = stay ? this.past(man).lat : HOME.lat;
    const focus = stay ? this.chosen(t) : 0;
    const D = stay ? whole.d : reach(page.across, H), d0 = tall ? 0.60 : 0.46, d = d0 * (D / d0) ** s, turn = smooth(0.02, 0.62, s2);
    const v0 = unit(mad(step([0, 0, 0], up, -0.97, east, 0.1), n, 0.015));
    const v1 = point(latitude(n) * (1 - s) + rest * s, this.facing(t, man)), dir = unit(mix(v0, v1, turn));
    const at = times(
      step(times(n, 1 + (tall ? 0.108 : 0.100)), east, tall ? -0.008 : 0.022, n, 0),
      1 - smooth(0.10, 0.80, s2) * (1 - 1 / (1 + d * 0.9)) * (1 + 1 / (D * 0.9))
    );
    let eye = mad(at, dir, d);
    if (long(eye) < 1.03) eye = times(unit(eye), 1.03);
    const leave = stay ? 0 : smooth(LEAVES, LEAVES + 0.85, t), half = page.word * 0.535, y = page.base.y + page.word * 0.06;
    this.draw({
      time: wind, W, H, dark, eye, at, up: unit(mix(n, [0, 1, 0], turn)),
      lift: (stay ? aloft(W, H) : 1 - 2 * (page.y + page.across / 2) / H) * smooth(0.35, 1, s2),
      leave, dock, span: stay ? whole.span / W : page.across / W, star: hero, live: stay ? 1 : 1 - smooth(1.0, 1.9, d),
      big: 1 + 0.72 * focus, home: 0, sink: 0, focus, lean: smooth(0.25, 0.95, s2), upright: stay ? 0.58 * smooth(0.45, 1, s2) : 0,
      stature: 1 + 0.46 * smooth(0.2, 1, s2),
      loose: smooth(0.45, 0.95, s2) * (stay ? 0.35 : 1 - 0.85 * leave), sparse: smooth(0.30, 0.78, s2), wash: smooth(0.12, 0.55, s2),
      grow: smooth(0, 0.55, t), thick: 1 - 0.12 * smooth(0.3, 1, s2), rope: smooth(0.85, 1.1, t),
      act: m => {
        const one = m.i === hero, off = Math.acos(clamp(dot(m.near, n), -1, 1));
        const x = (t - FIRST - (one ? 0 : Math.min(off * 0.07, LATE))) / BEAT, up = raised(x);
        // Neighbours as close as they are in most of the world would hide the flag, so they come once there is some distance.
        const drawn = one ? 1 : smooth(0, 1, (t - 1.7 - off * 0.42 - (stay ? 1.45 * (1 - smooth(0.1, 1.1, off)) : 0)) / 0.45);
        return {
          x, up, drawn, pole: one ? smooth(0.42, 0.9, t) : drawn,
          wet: one ? smooth(0, 0.46, up) * 0.97 + 0.03 * smooth(0.8, 1, t) : smooth(0.02, 0.5, up), strength: one ? 1 : 1 - 0.62 * focus,
        };
      },
      ink: from => smooth(0, 1, (t - 0.22 - from * 1.25) / 0.38),
      rule: stay ? null : {
        x: page.base.x - half, y, long: half * 2, width: Math.max(page.word * 0.0145, 2.4), grown: smooth(LETTERS - 0.15, LETTERS + 0.4, t),
        gone: smooth(LEAVES - 0.25, LEAVES + 0.12, t),
      },
    });
  }

  /** How far the others have faded on the way in to one country, so that it is not lost among them. */
  chosen(t) { return smooth(WHOLE - 1.1, THERE - 0.3, t); }

  /** The way in to one country. Its figure raises its flag as in the opening, the world comes into view, and then it is picked, just as `to` has it. */
  raising(man, t, to, view) {
    if (t < WHOLE) return this.opening(t, { ...view, wind: view.time, man });
    const k = smooth(WHOLE, THERE, t), from = this.past(man);
    this.held({
      lat: from.lat + (to.lat - from.lat) * k, lon: from.lon + wrap(to.lon - from.lon) * k, zoom: to.zoom * k, star: man, since: t - FIRST,
      others: t - FIRST - LATE, focus: this.chosen(t),
    }, view);
  }

  /** The world in someone's hands: which way it faces, and `zoom` from the whole of it, 0, to a few flags, 1. `star` is the country that was picked,
      `since` for how long its figure has been hauling and `others` for how long the rest have, `focus` how far the others have faded, and
      `leave` how far it has gone back to the corner of the index. */
  held({ lat, lon, zoom, star = null, since = 9, others = 9, focus = 0, leave = 0 }, { time, W, H, dock, dark }) {
    const { d, span } = distance(zoom, W, H), near = smooth(0.15, 0.8, zoom);
    this.draw({
      time, W, H, dark, eye: times(point(lat, lon), d), at: [0, 0, 0], up: [0, 1, 0], lift: aloft(W, H) * Math.max(1 - zoom, 0), leave,
      dock, span: span / W, star, live: star === null ? 0 : 1, big: 1 + 0.72 * focus,
      home: smooth(0.62, 0.92, zoom), sink: smooth(0.35, 0.75, zoom) * (1 - leave), focus,
      lean: 1, stature: (1.46 - 0.86 * smooth(0, 0.9, zoom)) * small(zoom) * (1 - 0.2 * smooth(0.7, 1, zoom)),
      upright: (0.58 + 0.20 * smooth(0, 0.4, zoom)) * (1 - leave), loose: (1 - near) * (0.35 - 0.20 * leave),
      sparse: 1 - smooth(0.42, 0.80, zoom),
      wash: 1, grow: 1, thick: 0.88, rope: 1, ink: () => 1,
      act: m => {
        if (m.i !== star) return { x: others / BEAT, up: 1, drawn: 1, pole: 1, wet: 1, strength: 1 - 0.62 * focus };
        const x = since / BEAT, up = raised(x);
        return { x, up, drawn: 1, pole: 1, wet: smooth(0, 0.46, up), strength: 1 };
      },
    });
  }

  // Drawing

  draw(v) {
    const { gl, canvas } = this, { W, H, eye, star, live } = v, aspect = W / H, scale_ = Math.min(devicePixelRatio || 1, 2);
    const wide = Math.round(W * scale_), high = Math.round(H * scale_);
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
    const ahead = unit(less(v.at, eye)), right = unit(cross(ahead, v.up)), over = cross(right, ahead), E = unit(eye), d = long(less(v.at, eye));
    // On its way to the corner the whole picture shrinks about the world.
    const small = v.leave > 0 ? v.dock.width / (W * v.span) : 1, scale = v.leave > 0 ? Math.exp(Math.log(small) * v.leave) : 1;
    const q = v.leave > 0 ? (scale - 1) / (small - 1) : 0;
    const lift = v.lift * (1 - v.leave), cx = q ? ((v.dock.x + v.dock.width / 2) / W * 2 - 1) * q : 0;
    const cy = q ? (1 - (v.dock.y + v.dock.height / 2) / H * 2) * q : 0;
    const k = 1 / Math.tan(VIEW / 2), n = d * 0.06, far = d + 4, VP = this.vp = new Float32Array(16);
    const rows4 = [[...right, -dot(right, eye)], [...over, -dot(over, eye)], [...times(ahead, -1), dot(ahead, eye)], [0, 0, 0, 1]];
    for (let c = 0; c < 4; c++) {
      const [x, y, z, w] = rows4.map(r => r[c]);
      const clip = [k / aspect * x, k * y - lift * z, (far + n) / (n - far) * z + 2 * far * n / (n - far) * w, -z];
      VP.set([clip[0] * scale + clip[3] * cx, clip[1] * scale + clip[3] * cy, clip[2], clip[3]], c * 4);
    }
    const [paper, ink, pale, deep, sea] = PAPERS[v.dark ? 'night' : 'day'], inks = this.inks(v.dark);
    const flags = this.art[v.dark ? 'flags-dark' : 'flags'] ?? this.art.flags ?? this.art['flags-dark'] ?? this.lead.now;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const { lead } = this, paint = star !== null && this.paints.get(star);
    if (live > 0 && paint) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lead.into);
      gl.viewport(0, 0, lead.w, lead.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.brush.draw(paint, {
        w: TILE.w, h: TILE.h, x: FLAG.x, y: FLAG.y, width: Math.min(FLAG.h * 1.62, FLAG.w), height: FLAG.h, time: v.time * 0.85, head: FAR,
        tail: -1, gust: 1, dark: v.dark, pixel: 0.35, margin: 0,
      });
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, lead.into);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, lead.onto);
      gl.blitFramebuffer(0, 0, lead.w, lead.h, 0, 0, lead.w, lead.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, lead.now);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    const rows = [], all = [0, 0, 1, 1];
    let inked = null;
    this.hits = [];
    for (const m of this.men) {
      const one = m.i === star, shown = m.shy && !one ? 1 - v.sparse : 1;
      if (shown <= 0.01) continue;
      // The one that was picked goes all the way home, as the others have faded to let it.
      const p = unit(mix(mix(m.near, m.home, Math.max(v.home, one ? v.focus : 0)), m.far, v.sparse * (one ? 1 - v.focus : 1)));
      const gap = less(eye, p), away = long(gap), to = times(gap, 1 / away), beyond = dot(p, eye) < 1, facing = dot(p, E);
      if (!(one && live > 0) && d > 0.5 && facing < (d > 1.5 ? -0.10 : 0.2)) continue;
      const a = v.act(m);
      if (a.drawn <= 0) continue;
      const face = dot(p, to), size = one ? v.stature * v.big : v.stature + (Math.min(m.room, v.stature) - v.stature) * v.home;
      const here = one && paint ? live : 0;
      const pin = unit(step(p, to, 0.06 - face * 0.82, over, 0.62 * Math.max(face, 0) ** 2));
      let up = mix(p, pin, v.lean);
      if (v.upright > 0) up = mix(unit(up), unit(mad(over, p, 0.25)), v.upright);
      const U = unit(up), F = unit(cross(U, to)), P = 0.19 * size, h = 0.098 * size, base = mad(times(p, 0.9985), U, -h * v.sink);
      const fly = 0.074 * size, w = 0.0052 * size;
      const strong = (one ? 1 : smooth(0.12, 0.30, away)) * (beyond && d > 1 ? 0.30 + 0.55 * smooth(-0.12, 0.22, facing) : 1) * a.strength * shown;
      const sheets = [];
      const put = (kind, o, x, y, wind, cell, drawn, strength) =>
        sheets.push([...o, kind, ...x, m.beat, ...y, wind, ...cell, drawn, strength, m.i, 0]);
      put(3, step(base, U, P, F, -w / 2), times(F, w), times(U, -P), 0, all, a.pole, strong);
      if (here > 0) {
        const [A, B, pulling] = hands(a.x), hand = pulling ? B : A, thin = 0.0007 * size;
        const top = step(base, U, P * 0.97, F, -0.002), grip = step(base, U, -hand[1] * h, F, (hand[0] - 0.472) * h);
        const low = step(base, U, 0.72 * h, F, -0.014 * h), foot = mad(base, F, -0.13 * h);
        const rope = hand[1] < -0.76 ? [top, grip, low, foot] : [top, grip, foot];
        for (let i = 1; i < rope.length; i++) put(4, rope[i - 1], times(F, thin), less(rope[i], rope[i - 1]), 0, all, v.rope * 0.9, strong * here);
        inked = {
          uVP: VP, uO: [...mad(base, F, -POLE * h), 1], uX: [...times(F, h), 0], uY: [...times(U, -h), 0],
          uInks: this.places[m.i][v.dark ? 'night' : 'inks'].flatMap(rgb), uA: [strong * here, LEFT, WIDTH, 0],
          strokes: figure(a.x, v.time, v.ink),
        };
      }
      if (here < 1) {
        const i = pose(a.x);
        const cell = [i % POSES_ACROSS / POSES_ACROSS, Math.floor(i / POSES_ACROSS) * POSES_ACROSS / POSES, 1 / POSES_ACROSS, POSES_ACROSS / POSES];
        put(2, step(base, F, (LEFT - POLE) * h, U, -TOP * h), times(F, WIDTH * h), times(U, -HEIGHT * h), 0.03, cell, a.drawn, strong * (1 - here));
      }
      // A flag is painted out along the wind as it climbs.
      const low = 0.008 * size + fly * 1.04, top = low + (P * 0.965 - low) * a.up, u = fly / FLAG.h;
      const o = step(base, F, w * 0.3 - FLAG.x * u, U, top + FLAG.y * u), x = times(F, TILE.w * u), y = times(U, -TILE.h * u);
      const tile = [m.i % ACROSS / ACROSS, Math.floor(m.i / ACROSS) / DOWN, 1 / ACROSS, 1 / DOWN];
      if (here > 0) put(1, o, x, y, 0, all, a.wet, strong * here);
      if (here < 1) put(0, o, x, y, 0.045, tile, a.wet, strong * (1 - here));
      rows.push({ away: away - (one ? 0.6 * here : 0), beyond: beyond && !one, star: one && here > 0, sheets });
      if (!beyond && shown > 0.4) this.hits.push({
        man: m.i, foot: mad(base, F, -0.2 * h), hoist: mad(base, U, top), fly: step(base, F, FLAG.w * u, U, top - fly),
        body: step(base, F, -0.35 * h, U, 0.5 * h), facing, fits: size / v.stature,
      });
    }
    rows.sort((a, b) => b.away - a.away);

    gl.viewport(0, 0, wide, high);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const paintSheets = list => {
      const data = new Float32Array(list.flat());
      if (!data.length) return;
      this.use('sheet', {
        uVP: VP, uTime: v.time, uLoose: v.loose, uInk: ink, uFlags: flags, uNow: lead.now, uFigures: this.art.figures, uPole: this.art.pole,
        uInks: inks,
      });
      gl.bindVertexArray(this.sheets.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sheets.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 18 * 3 * 6, list.length);
    };
    // Those over the horizon are half hidden by the paper of the world.
    paintSheets(rows.filter(r => r.beyond).flatMap(r => r.sheets));
    this.use('ground', {
      uChart: this.art.land, uOne: this.art['border-a'] ?? this.art.land, uTwo: this.art['border-b'] ?? this.art.land,
      uBorders: this.art['border-a'] && this.art['border-b'] ? 1 : 0, uRatio: scale_, uEye: eye, uRight: right, uOver: over, uAhead: ahead,
      uPaper: paper, uInk: ink, uPale: pale, uDeep: deep, uSea: sea, uLens: [aspect / k, 1 / k, lift, scale], uDock: [cx, cy],
      uWash: v.wash, uGrow: v.grow, uThick: scale_ * Math.max((W < H ? 6.4 : 9) * v.thick * scale ** 0.8, 1.7), uPixel: 2 / k / high / scale,
    });
    gl.bindVertexArray(this.bare);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    paintSheets(rows.filter(r => !r.beyond && !r.star).flatMap(r => r.sheets));
    for (const r of rows) if (r.star) { // the pole, the figure, then its flag
      paintSheets(r.sheets.filter(s => s[3] > 1.5));
      this.ink.draw(inked);
      paintSheets(r.sheets.filter(s => s[3] < 1.5));
    }
    if (v.rule?.grown > 0 && v.rule.gone < 1) {
      // Drawn in units of its own length, so that the brush is as wide as the last stroke in the list.
      const r = v.rule, line = stroke({ points: [[0, 0], [0.5, -0.004], [1, 0]], width: LINE, dry: 0.16 }, 77, r.grown, r.gone, 1);
      this.ink.draw({
        uVP: same, uO: [r.x / W * 2 - 1, 1 - r.y / H * 2, 0, 1], uX: [r.long / W * 2, 0, 0, 0], uY: [0, -r.width / LINE / H * 2, 0, 0],
        uInks: [...ink, ...ink, ...ink, ...ink], uA: [1, 0, 1, 1], strokes: [line],
      }, true);
    }
    gl.bindVertexArray(null);
  }

  // Touch

  /** Where a point of the world falls in the last picture drawn, on a page of that size. */
  place(p, W, H) {
    const m = this.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w + 1) / 2 * W, (1 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) / 2 * H];
  }

  /** The country whose flag or figure is there, or null. `slack` is about the size of a fingertip. */
  find(X, Y, W, H, slack) {
    let best = null, least = 1;
    for (const o of this.hits) {
      const a = this.place(o.hoist, W, H), b = this.place(o.fly, W, H), c = this.place(o.body, W, H);
      const r = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2, slack);
      const d = Math.min(Math.hypot((a[0] + b[0]) / 2 - X, (a[1] + b[1]) / 2 - Y) / r, Math.hypot(c[0] - X, c[1] - Y) / Math.max(r * 0.7, slack));
      if (d < least) { least = d; best = o.man; }
    }
    return best;
  }
}

// Getting ready

let making = null;
const picture = async name => createImageBitmap(await (await fetched(`globe/${name}.webp`)).blob(), { premultiplyAlpha: 'premultiply' });

/** The world, once there is enough to show one figure at work. Null where it cannot be drawn. */
export async function world() {
  if (making && (await making.catch(() => null))?.lost) making = null; // a phone may take it back while the page is in the background
  making ??= (async () => {
    const first = ['figures', 'pole', 'land'], [places, ...images] = await Promise.all([read('globe/places'), ...first.map(picture)]);
    const w = new World(places);
    first.forEach((n, i) => w.texture(n, images[i]));
    return w;
  })();
  try { return await making; } catch (e) { console.warn('No globe:', e.message); making = null; return null; }
}
/** Loads the painted flags, for a light page or a dark one. They are most of the weight, so they come on their own, with the borders, which are
    only seen close to. */
export function dress(w, dark) {
  const wait = w.dressing ??= {};
  const wear = async name => {
    try {
      const i = await picture(name);
      if (!w.lost) w.texture(name, i);
      return true;
    } catch { delete wait[name]; return false; }
  };
  // The globe can do without its borders, but not without its flags.
  return Promise.all([dark ? 'flags-dark' : 'flags', 'border-a', 'border-b'].map(name => wait[name] ??= wear(name))).then(all => all[0]);
}
