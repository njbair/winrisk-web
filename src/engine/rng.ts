export interface Rng {
  /** Uniform integer from 0 to n - 1. */
  int(n: number): number;
}

/** Seedable generator (mulberry32). Save `state` with a game and pass it back as the seed to resume. */
export class SeededRng implements Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  int(n: number): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n);
  }
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  return items[rng.int(items.length)];
}
