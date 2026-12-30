// Dry brush strokes in WebGL 2, each made of many hairs, and the figure that is drawn with them. The globe and False Flag both use it.
// The app's version is the end of WorldInk.swift. Change one and change the other.
import { posed, strokes } from './figure.js';
import { clamp } from './maths.js';

/** What the shaders have in common. */
export const common = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float TAU = 6.2831853;
float hash(int x, int y) {
  uint n = uint(x) * 374761393u + uint(y) * 668265263u + 982451653u;
  n = (n ^ (n >> 13)) * 1274126177u;
  return float((n ^ (n >> 16)) & 0xFFFFu) / 65535.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; ivec2 k = ivec2(i);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(k.x, k.y), hash(k.x + 1, k.y), f.x), mix(hash(k.x, k.y + 1), hash(k.x + 1, k.y + 1), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 19.0) * 0.15; }
float sat(float x) { return clamp(x, 0.0, 1.0); }
// The long tail of a figure is mostly its first ink, and its hands are its last.
float spread(float x) { return x < 0.55 ? x * 0.6 : x < 0.8 ? 0.33 + (x - 0.55) * 1.32 : 0.66 + (x - 0.8) * 1.7; }
`;

/** A shader's two halves, made ready. `at` keeps where its values go. */
export function compile(gl, name, sources) {
  const p = gl.createProgram();
  const shaders = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type, i) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, sources[i]);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error([
    name, gl.getProgramInfoLog(p), ...shaders.map(s => gl.getShaderInfoLog(s))
  ].join('\n'));
  return { p, at: {} };
}

// One hair of a dry brush. Many of them make a stroke.
const hair = [common + `
layout(location = 0) in vec2 aHair;  // which stroke, and how far across it
uniform mat4 uVP; uniform vec4 uO, uX, uY;  // where the drawing's 0, 0 is, and its two directions
// For each stroke: up to eight points; how many, how wide, how dry, how much is drawn; its own luck, half the width of a hair, 1 for square ends,
// how much has gone
uniform vec4 uStroke[96];
out float vX;
float grain(float x, float s) { return noise(vec2(x, s * 57.3 + 0.5)); }
vec2 through(int s, float t) {
  int n = int(uStroke[s + 4].x), k = min(int(t * float(n - 1)), n - 2); float f = t * float(n - 1) - float(k);
  vec2 q[4];
  for (int i = 0; i < 4; i++) { int j = clamp(k - 1 + i, 0, n - 1); vec4 v = uStroke[s + j / 2]; q[i] = j % 2 == 1 ? v.zw : v.xy; }
  return 0.5 * (2.0 * q[1] + (q[2] - q[0]) * f + (2.0 * q[0] - 5.0 * q[1] + 4.0 * q[2] - q[3]) * f * f + (3.0 * q[1] - q[0] - 3.0 * q[2] + q[3]) * f * f * f);
}
// Each hair lifts off the paper where it runs out of paint.
void main() {
  int s = int(aHair.x) * 6; vec4 a = uStroke[s + 4], b = uStroke[s + 5];
  float t = float(gl_VertexID / 2) / 56.0, side = gl_VertexID % 2 == 0 ? -1.0 : 1.0, j = aHair.y, luck = b.x, id = (j + 1.0) * 23.0;
  vec2 p = through(s, t), d = through(s, min(t + 0.01, 1.0)) - through(s, max(t - 0.01, 0.0)), across = normalize(vec2(-d.y, d.x) + vec2(1e-7, 0.0));
  float wide = a.y / 2.0 * (b.z > 0.5 ? 1.0 : pow(sin(3.14159265 * sat(t * 0.93 + 0.05)), 0.75)) * (0.82 + 0.36 * grain(t * 5.0, luck));
  float lift = grain(t * 7.0 + id * 0.37, luck + 9.0) * 0.62 + grain(id * 0.61, luck + 3.0) * 0.38;
  float need = a.z * (0.12 + 0.75 * t * t + 0.18 * abs(j)) + b.w * 1.1, stop = a.w * (1.0 - 0.10 * grain(id * 3.7, luck + 5.0));
  float on = smoothstep(need - 0.02, need + 0.05, lift) * smoothstep(0.0, 0.02, stop - t + 0.002) * step(0.001, a.w);
  p += across * (j * wide + side * b.y * on);
  gl_Position = uVP * (uO + uX * p.x + uY * p.y);
  vX = p.x;
}`, common + `
uniform vec3 uInks[4]; uniform vec4 uA;  // how strong, where the inks begin, over what width, and 1 for the first ink only
in float vX; out vec4 paint;
void main() {
  float x = sat(spread(sat((vX - uA.y) / uA.z))) * 3.0; int i = min(int(x), 2);
  vec3 c = uA.w > 0.5 ? uInks[0] : mix(uInks[i], uInks[i + 1], x - float(i));
  paint = vec4(c * uA.x, uA.x);
}`];

/** How many hairs a brush of this width has. */
const hairs = width => clamp(Math.round(width * 420), 7, 46);
/** How wide the brush is for a line that is not part of a figure. */
export const LINE = 0.11;

/** A stroke, given its points: how much of it is drawn, and how much has gone. `square` is for one with square ends. */
export const stroke = ({ points, width, dry }, seed, grown, gone = 0, square = 0) => ({
  points, a: [width, dry, grown], b: [seed, width / hairs(width) * 0.75, square, gone],
});
/** The strokes of a figure `x` pulls into raising its flag, `t` seconds into the wind. `ink` says how much there is of one that comes `from` so far
    into the drawing, `gone` how much of it all has gone, and `without` which strokes to leave out. */
export const figure = (x, t, ink, gone, without = []) => posed(x, t).map((points, i) => (
  stroke({ ...strokes[i], points }, i + 2, without.includes(i) ? 0 : ink(strokes[i].from), gone)
));

export class Ink {
  constructor(gl) {
    this.gl = gl;
    this.program = compile(gl, 'hair', hair);
    // Every hair of every stroke: which stroke, and how far across it. The last stroke is for lines.
    const list = [...strokes.map(s => s.width), LINE].flatMap((w, i) => Array.from(
      { length: hairs(w) }, (_, k) => [i, k / (hairs(w) - 1) * 2 - 1]
    ).flat());
    this.count = list.length / 2;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
  }

  /** Draws the strokes of a figure in one go, or one line. `uO`, `uX` and `uY` say where its 0, 0 is and which way it lies, `uInks` holds four
      colours, and `uA` how strong they are, where they begin, over what width, and 1 for the first of them only. */
  draw({ strokes: list, uVP, ...values }, line = false) {
    const { gl, program: { p, at } } = this, data = new Float32Array((strokes.length + 1) * 24), first = line ? strokes.length : 0;
    for (let i = 0; i <= strokes.length; i++) data.set([2, 0, 1, 0], i * 24 + 16);
    list.forEach(({ points, a, b }, i) => {
      for (let j = 0; j < 8; j++) data.set(points[Math.min(j, points.length - 1)], (first + i) * 24 + j * 2);
      data.set([points.length, ...a, ...b], (first + i) * 24 + 16);
    });
    const place = name => at[name] ??= gl.getUniformLocation(p, name);
    gl.useProgram(p);
    gl.uniformMatrix4fv(place('uVP'), false, uVP);
    gl.uniform4fv(place('uStroke'), data);
    gl.uniform3fv(place('uInks'), values.uInks);
    for (const k of ['uO', 'uX', 'uY', 'uA']) gl.uniform4fv(place(k), values[k]);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 57 * 2, this.count);
    gl.bindVertexArray(null);
  }
}
