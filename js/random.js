// The same repeatable random numbers as the app, so a design comes out the same in both.
const M = (1n << 64n) - 1n;

export class Seeded {
  constructor(seed) { this.state = (BigInt(seed) + 0x9E3779B97F4A7C15n) & M; }
  next() {
    this.state = (this.state + 0x9E3779B97F4A7C15n) & M;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M;
    return z ^ (z >> 31n);
  }
  below(n) {
    const top = BigInt(n);
    let m = this.next() * top;
    if ((m & M) < top) {
      const t = ((1n << 64n) - top) % top;
      while ((m & M) < t) m = this.next() * top;
    }
    return Number(m >> 64n);
  }
  float() { return Number(this.next() >> 40n) / 2 ** 24; }
}

export const chance = { below: n => Math.floor(Math.random() * n), float: Math.random };

export function shuffled(list, rng = chance) {
  const a = [...list];
  for (let i = 0; i < a.length - 1; i++) {
    const j = i + rng.below(a.length - i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pick = (list, rng = chance) => list[rng.below(list.length)];
