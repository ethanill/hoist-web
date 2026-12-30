// Two small sums that the drawing is full of.
export const clamp = (x, least = 0, most = 1) => Math.min(Math.max(x, least), most);
/** From 0 at `a` to 1 at `b`, slow at either end. */
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
