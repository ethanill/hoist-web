// The brush: flags in ink and wash, moving in the wind. The app's Metal brush (Brush.swift) in WebGL 2.
//
// A flag here is a sheet of cloth in (u, v): u runs from the hoist to past the fly, v from top to bottom.
// Up to FRAY it is the flag; just beyond that the paint runs out, and strokes and wash widen, soften and
// break up into the page. Long strokes carry the drawing, and a wash pools under them.
import { Seeded } from './random.js';

const common = `#version 300 es
precision highp float; precision highp int;
const float FRAY = 0.92, REACH = 0.36, TAU = 6.2831853;
const int COLS = 56, ROWS = 24;
uniform vec2 uView, uOrigin, uSize;
uniform float uTime, uHead, uTail, uGust, uDark, uPixel, uMargin, uSeed, uDry;
float sat(float x) { return clamp(x, 0.0, 1.0); }
float hash(int x, int y, int s) {
  uint n = uint(x) * 374761393u + uint(y) * 668265263u + uint(s) * 982451653u;
  n = (n ^ (n >> 13)) * 1274126177u;
  return float((n ^ (n >> 16)) & 0xFFFFu) / 65535.0;
}
float noise(float x, float y, int s) {
  vec2 f = floor(vec2(x, y)), t = vec2(x, y) - f;
  t = t * t * (3.0 - 2.0 * t);
  int i = int(f.x), j = int(f.y);
  return mix(mix(hash(i, j, s), hash(i + 1, j, s), t.x), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), t.x), t.y);
}
float cloud(float x, float y, int s) { return noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.15; }
float phase(float u, float v) { return TAU * (1.15 * u + 0.2 * v - 0.42 * uTime) - 3.715; }
float fold(float u, float v) { return 0.5 + 0.5 * sin(phase(u, v) + 0.9); }
// How far it has dried here: 0 is wet paint in the wind, and 1 the flag as it really is, flat and still. It comes to rest from the hoist out.
float calm(float u) { return smoothstep(0.0, 1.0, uDry * 1.5 - 0.5 * min(u, 1.0)); }
// 1 where there is paint: behind the brush, and not yet carried off by the wind.
float wet(float u, float delay) { return smoothstep(0.0, 0.2, uHead - delay - u) * smoothstep(0.0, 0.28, u - uTail + delay * 0.8); }
// How far the paint has run out, from 0 on the flag to 1 where the page is bare. The edge is an uneven one.
float spent(float u, float v) {
  float reach = 0.07 + 0.24 * smoothstep(0.15, 0.85, noise(v * 3.6 + uSeed, 0.5, 21)) + 0.06 * noise(v * 12.0 + uSeed, 0.5, 22);
  return sat((u - (FRAY - 0.11)) / (reach + 0.11));
}
`;

const vertex = common + `
vec2 cloth(float u, float v) {
  float e = max(0.0, u - FRAY), H = uSize.y, sway = 1.0 - calm(u);
  float w = phase(u, v), lift = 0.11 * uGust * sway * H * pow(min(u, 1.3), 0.7);
  // Folds draw the cloth in, but not the loose paint past the fly, or it would bunch into a hard edge.
  float draw = cos(phase(min(u, FRAY - 0.06), v));
  vec2 p = vec2(u * uSize.x + 0.055 * uSize.x * sway * draw * min(u, 1.0), v * H * (1.0 - 0.08 * sway * min(u, 1.0)) + lift * sin(w) + lift * 0.25 * sin(2.1 * w + 1.0));
  // Past the fly the paint is loose, and spreads a little on the wind.
  p.y += H * e * ((v - 0.5) * 0.3 + 0.5 * uGust * (noise(v * 5.0 + uSeed, uTime * 0.7, 31) - 0.5));
  return uOrigin + p;
}
vec4 place(vec2 p) { return vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0); }
`;

const fragment = common + `
uniform sampler2D uArt;
out vec4 paint;
// The flag's own colour. Pure white would vanish into a white page, and pure black into a dark one.
vec4 pigment(float u, float v, float blur) {
  vec4 c = textureLod(uArt, vec2(clamp(u / FRAY, 0.004, 0.996), clamp(v, 0.004, 0.996)), blur);
  c.rgb /= max(c.a, 0.001);
  float light = dot(c.rgb, vec3(0.3, 0.59, 0.11)), high = max(max(c.r, c.g), c.b), low = min(min(c.r, c.g), c.b);
  float white = smoothstep(0.80, 0.90, light) * (1.0 - smoothstep(0.08, 0.16, high - low));
  c.rgb = mix(c.rgb, mix(vec3(0.796, 0.843, 0.886), vec3(0.91, 0.94, 0.965), uDark), white);
  c.rgb = mix(c.rgb, vec3(0.27, 0.33, 0.40), (1.0 - smoothstep(0.05, 0.2, high)) * uDark);
  return c;
}
vec4 deepen(vec4 c, float by, float d) {
  float light = dot(c.rgb, vec3(0.3, 0.59, 0.11)), pale = smoothstep(0.7, 0.8, light) * (1.0 - smoothstep(0.08, 0.14, abs(c.r - c.b)));
  vec3 ink = mix(c.rgb, vec3(0.047, 0.106, 0.227), (by + 0.16 * d) * mix(1.0, 0.55, pale));
  return vec4(mix(ink, mix(c.rgb, vec3(1.0), 0.16 * d), uDark), c.a);
}
// Loose paint can drift past the edge of a page header. It thins out there and is not cut off.
float inside() {
  if (uMargin <= 0.0) return 1.0;
  vec2 p = gl_FragCoord.xy * uPixel;
  return smoothstep(0.0, uMargin, min(min(p.y, uView.y - p.y), uView.x - p.x));
}
`;

const programs = {
  wash: [vertex + `
out vec2 at;
void main() {
  int cell = gl_VertexID / 6, k = gl_VertexID % 6;
  int x = cell % COLS + (k == 1 || k == 2 || k == 4 ? 1 : 0), y = cell / COLS + (k == 2 || k == 4 || k == 5 ? 1 : 0);
  at = vec2(float(x) / float(COLS) * (FRAY + REACH), clamp(float(y) / float(ROWS), 0.0005, 0.9995));
  gl_Position = place(cloth(at.x, at.y));
}`, fragment + `
in vec2 at;
void main() {
  float u = at.x, v = at.y, d = fold(u, v), n = cloud(u * 5.0, v * 3.2, 3), rough = cloud(u * 26.0, v * 15.0, 11);
  float pool = n * 0.62 + d * 0.5 + (rough - 0.5) * 0.16;
  float g = 0.3 + 0.7 * smoothstep(0.34, 0.64, pool);
  // Wet colour gathers at its edge as it dries.
  float rim = smoothstep(0.36, 0.46, pool) * (1.0 - smoothstep(0.46, 0.60, pool));
  // Past the fly it blooms into the paper: cloudy, further out than the strokes, and with no edge of its own.
  float gone = spent(u, v), beyond = sat((u - FRAY + 0.06) / (REACH + 0.06)), bloom = cloud(u * 8.0 + uSeed, v * 5.0, 41);
  g = mix(g, 0.8, smoothstep(0.0, 0.4, gone)) * (1.0 - mix(0.62, 0.4, uDark) * smoothstep(0.1, 0.8, gone));
  g *= (1.0 - smoothstep(bloom - 0.35, bloom + 0.4, beyond)) * (1.0 - smoothstep(0.45, 1.0, beyond));
  float hem = mix(0.05, 0.24, gone);
  float edge = smoothstep(0.0, hem, v + (rough - 0.5) * 0.05) * smoothstep(0.0, hem, 1.0 - v + (rough - 0.5) * 0.05);
  float hoist = smoothstep(0.0, 0.07, u + (rough - 0.5) * 0.06);
  vec4 c = pigment(u, v, 1.2 + 3.0 * gone);
  c.rgb = mix(c.rgb, c.rgb * 0.82, rim * 0.6 * (1.0 - uDark) * (1.0 - gone));
  float light = dot(c.rgb, vec3(0.3, 0.59, 0.11)), pale = smoothstep(0.72, 0.8, light) * (1.0 - smoothstep(0.08, 0.14, abs(c.r - c.b)));
  float a = g * edge * hoist * c.a * mix(0.88, 0.5, pale) * (0.86 + 0.28 * (rough - 0.5)) * wet(u, 0.1 + 0.16 * n) * inside();
  // Under the strokes the true colours come through as it dries, up to a clean edge.
  float px = 0.5 * uPixel / uSize.x, within = 1.0 - smoothstep(FRAY - px, FRAY + px, u);
  paint = mix(vec4(c.rgb * a, a), texture(uArt, vec2(u / FRAY, v)) * within, calm(u));
}`],
  stroke: [vertex + `
layout(location = 0) in vec4 a;  // v, start, end, half width
layout(location = 1) in vec4 b;  // seed, darken, hem, delay
out vec4 one; out vec3 two;
void main() {
  bool hem = b.z > 0.5;
  float t = float(gl_VertexID / 2) / 110.0, side = gl_VertexID % 2 == 0 ? -1.0 : 1.0, u = mix(a.y, a.z, t);
  float v = clamp(a.x + (hem ? 0.0 : (noise(u * 2.4, b.x, 0) - 0.5) * 0.035), 0.0, 0.9999);
  vec2 p = cloth(u, v), q = cloth(u + 0.004, v), dir = normalize(q - p + vec2(1e-5, 0.0));
  float d = fold(u, v);
  float dry = hem ? 1.0 : mix(0.35, 1.0, smoothstep(0.24, 0.5, noise(u * 13.0, b.x * 0.7, 5) * 0.62 + d * 0.42));
  // As it runs out a stroke gets wider, fainter and softer at its sides, and skips over the paper.
  float gone = spent(u, v), here = wet(u, b.w), soft = max(gone, 1.0 - here);
  float skip = noise(u * 16.0, b.x * 1.3, 8) * 0.65 + noise(b.x * 2.1, 0.5, 9) * 0.35;
  float faint = pow(gone, mix(1.0, 0.7, uDark)); // pale paint on a dark page holds its edge for longer
  float left = (1.0 - smoothstep(skip - 0.05, skip + 0.45, faint)) * (1.0 - smoothstep(0.5, 1.0, faint)) * here;
  float w = a.w * uSize.y * (0.36 + 0.95 * pow(d, 1.7)) * dry * (0.5 + noise(u * 4.2, b.x * 0.23, 6)) * smoothstep(0.0, 0.03, t) * (1.0 + 1.6 * soft);
  float least = uPixel * 0.45, wide = max(w, least);
  gl_Position = place(p + vec2(-dir.y, dir.x) * side * wide);
  one = vec4(u, v + side * wide / uSize.y * 0.6, d, b.y * (1.0 - gone));
  two = vec3(sat(w / least) * left * (1.0 - calm(u)), side, soft);
}`, fragment + `
in vec4 one; in vec3 two;
void main() {
  vec4 c = deepen(pigment(one.x, one.y, 0.0), one.w, one.z);
  float feather = mix(1.0, 1.0 - smoothstep(0.0, 1.0, abs(two.y)), sat(two.z * 1.6));
  float a = 0.95 * two.x * feather * c.a * inside();
  paint = vec4(c.rgb * a, a);
}`],
  drop: [vertex + `
layout(location = 0) in vec4 a;  // v, along, dx, dy
layout(location = 1) in vec4 b;  // radius, phase, speed
out vec4 one;
void main() {
  vec2 q = vec2((gl_VertexID & 1) != 0 ? 1.0 : -1.0, (gl_VertexID & 2) != 0 ? 1.0 : -1.0);
  float u = FRAY + REACH * a.y, life = fract(uTime * b.z + b.y), H = uSize.y;
  vec2 p = cloth(u, a.x) + H * (a.zw + vec2(0.2 * life, a.w * life));
  gl_Position = place(p + q * (b.x * H + uPixel));
  one = vec4(q, a.x, wet(u, 0.15) * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.6, 1.0, life)) * (1.0 - smoothstep(0.0, 0.6, uDry)));
}`, fragment + `
in vec4 one;
void main() {
  vec4 c = deepen(pigment(FRAY, one.z, 0.0), 0.1, 0.0);
  float a = 0.5 * one.w * c.a * inside() * (1.0 - smoothstep(0.1, 1.0, length(one.xy)));
  paint = vec4(c.rgb * a, a);
}`],
};

const DROPS = 34, uniforms = ['uView', 'uOrigin', 'uSize', 'uTime', 'uHead', 'uTail', 'uGust', 'uDark', 'uPixel', 'uMargin', 'uSeed', 'uDry'];
/** The brush has passed everything once `head` gets here, and all has blown away once `tail` does. */
export const FAR = 1.76;

/** Draws every painted flag on one hidden canvas, since browsers allow only a few that can do this. */
export class Painter {
  /** The globe paints in a context of its own, and passes it in. */
  constructor(gl) {
    this.canvas = gl?.canvas ?? document.createElement('canvas');
    gl = this.gl = gl ?? this.canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true, alpha: true });
    if (!gl) throw Error('no WebGL 2');
    this.programs = {};
    for (const [name, [vs, fs]] of Object.entries(programs)) {
      const p = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(p, s);
        p[type] = s;
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const logs = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(type => gl.getShaderInfoLog(p[type]));
        throw Error([name, gl.getProgramInfoLog(p), ...logs].join('\n'));
      }
      this.programs[name] = { program: p, at: Object.fromEntries(uniforms.map(u => [u, gl.getUniformLocation(p, u)])) };
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.bare = gl.createVertexArray();
  }

  get lost() { return this.gl.isContextLost(); }

  /**
   * One flag's colours, and the particular strokes it is painted with. The same flag always gets the same strokes.
   * `fine` is for a flag that is to dry into the real one, and has to be as sharp.
   */
  prepare(image, seed, fine = false) {
    const { gl } = this, c = document.createElement('canvas');
    [c.width, c.height] = fine ? [1024, 640] : [512, 320];
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, c.width, c.height);
    const art = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, art);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const rng = new Seeded(seed), r = () => rng.float(), own = r() * 97, end = 0.92 + 0.36, strokes = [], drops = [], thin = 128;
    for (let i = 0; i < thin; i++) {
      const v = (i + r()) / thin, start = r() < 0.8 ? 0 : r() * 0.55;
      strokes.push(v, start, end, 0.62 / thin * (0.6 + 0.8 * r()), r() * 999, 0.06, 0, r() * 0.24);
    }
    // A few loaded strokes carry the drawing, and the hems close it.
    for (let i = 0; i < 16; i++) strokes.push((i + r()) / 16, r() * 0.7, end, 0.0085, r() * 999, 0.18, 0, r() * 0.24);
    strokes.push(0, 0, end, 0.0085, 3, 0.2, 1, 0, 0.9999, 0, end, 0.0085, 5, 0.2, 1, 0.05);
    for (let i = 0; i < DROPS; i++) {
      drops.push(r(), 0.1 + 0.6 * r(), (r() - 0.35) * 0.1, (r() - 0.5) * 0.12, 0.014 * r() ** 2.4 + 0.004, r(), 0.16 + 0.2 * r(), 0);
    }
    const array = data => {
      const vao = gl.createVertexArray(), buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
        gl.vertexAttribDivisor(i, 1);
      }
      return { vao, buffer, count: data.length / 8 };
    };
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    const paint = { art, seed: own, strokes: array(strokes), drops: array(drops), aspect: Math.min(Math.max(w / h, 1.3), 1.85), painter: this };
    gl.bindVertexArray(null);
    return paint;
  }

  release(paint) {
    const { gl } = this;
    gl.deleteTexture(paint.art);
    for (const a of [paint.strokes, paint.drops]) { gl.deleteVertexArray(a.vao); gl.deleteBuffer(a.buffer); }
  }

  /** Clears room for a picture w × h pixels, in the bottom left corner of the canvas. */
  begin(w, h) {
    const { gl, canvas } = this;
    if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  draw(paint, f) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, paint.art);
    const use = name => {
      const { program, at } = this.programs[name];
      gl.useProgram(program);
      gl.uniform2f(at.uView, f.w, f.h);
      gl.uniform2f(at.uOrigin, f.x, f.y);
      gl.uniform2f(at.uSize, f.width, f.height);
      const now = {
        uTime: f.time, uHead: f.head, uTail: f.tail, uGust: f.gust, uDark: f.dark ? 1 : 0, uPixel: f.pixel, uMargin: f.margin, uSeed: paint.seed,
        uDry: f.dry ?? 0,
      };
      for (const k in now) gl.uniform1f(at[k], now[k]);
    };
    use('wash');
    gl.bindVertexArray(this.bare);
    gl.drawArrays(gl.TRIANGLES, 0, 56 * 24 * 6);
    use('stroke');
    gl.bindVertexArray(paint.strokes.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 222, paint.strokes.count);
    use('drop');
    gl.bindVertexArray(paint.drops.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DROPS);
    gl.bindVertexArray(null);
  }

  /** Copies the finished picture to where it is wanted. */
  copy(ctx, w, h) { ctx.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h); }
}

let shared, broken = false;
/** Null where WebGL 2 is missing. The site then does without its paintings. */
export function painter() {
  if (broken) return null;
  if (shared?.lost) shared = null; // a phone may take it back while the page is in the background
  try { shared ??= new Painter(); } catch (e) { console.warn('No painted flags:', e.message); broken = true; return null; }
  return shared;
}
