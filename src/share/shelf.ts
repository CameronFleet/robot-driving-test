// The last few pictures drawn. Drawing is the slowest thing the site does, so there's a limit on how much of it anybody can ask for.

type Png = Uint8Array<ArrayBuffer>;
export class Shelf {
  private kept = new Map<string, Promise<Png>>(); private since = -Infinity; private drawn = 0;
  constructor(readonly most = 40, readonly perMinute = 60) {}
  /** The picture, or null if too many have been drawn this minute. Asking again for the same one costs nothing. */
  async get(key: string, now: number, draw: () => Promise<Png>): Promise<Png | null> {
    const had = this.kept.get(key);
    if (had) { this.kept.delete(key); this.kept.set(key, had); return had; }
    if (now - this.since >= 60_000) { this.since = now; this.drawn = 0; }
    if (this.drawn >= this.perMinute) return null;
    this.drawn++;
    const png = draw(); this.kept.set(key, png); png.catch(() => this.kept.delete(key));
    if (this.kept.size > this.most) this.kept.delete(this.kept.keys().next().value!);
    return png;
  }
  /** Drop every picture with this result in it. */
  forget(id: string) { for (const k of [...this.kept.keys()]) if (k.includes(id)) this.kept.delete(k); }
}
