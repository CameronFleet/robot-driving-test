// A small seeded random source. The same seed always gives the same town.

export interface Dice {
  /** Whole number from lo to hi, both included. */
  int(lo: number, hi: number): number;
  pick<T>(from: readonly T[]): T;
  shuffle<T>(from: readonly T[]): T[];
  coin(): boolean;
}

export function dice(seed: string): Dice {
  // FNV-1a to turn the text into a number, then mulberry32.
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  return {
    int,
    coin: () => next() < 0.5,
    pick: (from) => from[int(0, from.length - 1)]!,
    shuffle: (from) => {
      const out = [...from];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
  };
}

/** An unguessable id: 128 bits, in letters and numbers that are easy to copy. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n.toString(36).padStart(25, "0");
}

/** A town's name for itself: short enough to read out, and shown on the sheet. */
export const newTown = () => newId().slice(-8);
export const isTown = (s: string) => /^[a-z0-9]{8}$/.test(s);
