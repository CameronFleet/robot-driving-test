// The hand that draws the town. It takes tidy paths and returns the same thing drawn by somebody on a wobbly table:
// lines that swell, thin out and miss their own corners, and colour that doesn't quite meet the line.
// Everything comes out as filled shapes, so browsers and the share image draw it identically.

import { dice } from "../seed";
import { flatten, type Point } from "../share/raster";

/** Smooth noise along a line, from -1 to 1. */
function waver(seed: string, every: number) {
  const d = dice(seed), at = Array.from({ length: 64 }, () => d.int(-100, 100) / 100);
  return (s: number) => { const x = s / every, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return at[i & 63]! * (1 - k) + at[(i + 1) & 63]! * k; };
}
/** Even steps along the line, keeping its corners. */
function paced(line: Point[], step: number): Point[] {
  const out: Point[] = [line[0]!]; let last = line[0]!;
  for (let i = 1; i < line.length; i++) {
    const p = line[i]!, next = line[i + 1], gap = Math.hypot(p[0] - last[0], p[1] - last[1]);
    const was = line[i - 1]!, corner = !next || Math.abs(Math.atan2((p[0] - was[0]) * (next[1] - p[1]) - (p[1] - was[1]) * (next[0] - p[0]), (p[0] - was[0]) * (next[0] - p[0]) + (p[1] - was[1]) * (next[1] - p[1]))) > 0.5;
    if (gap < step * 0.6 && !corner) continue;
    if (gap < 0.05) continue;
    const n = Math.max(1, Math.round(gap / step)), from = last;
    for (let k = 1; k <= n; k++) out.push([from[0] + ((p[0] - from[0]) * k) / n, from[1] + ((p[1] - from[1]) * k) / n]);
    last = p;
  }
  return out;
}
const r1 = (n: number) => String(Math.round(n * 10) / 10);
const toPath = (p: Point[]) => { let x = 0, y = 0; return p.map(([a, b], i) => { const nx = Math.round(a * 10) / 10, ny = Math.round(b * 10) / 10, s = i ? `${r1(nx - x)} ${r1(ny - y)}` : `M${r1(nx)} ${r1(ny)}l`; x = nx; y = ny; return s; }).join(" ").replace(/ -/g, "-") + "z"; };

export class Pen {
  private n = 0;
  constructor(readonly name: string, readonly shake = 1, readonly step = 9) {}
  private next() { return `${this.name}/${this.n++}`; }

  /** A line, as the outline of the ink it leaves. */
  line(d: string, w = 3): string {
    return flatten(d).filter((l) => l.points.length > 1).map(({ points, closed }) => {
      const seed = this.next(), off = waver(`${seed}o`, 26), fat = waver(`${seed}w`, 34), step = Math.min(this.step, 4 + w * 1.5);
      // A closed shape is drawn as a line that comes back round and overshoots.
      const all = paced(closed ? [...points, points[0]!] : points, step), side: [Point[], Point[]] = [[], []];
      const long = all.reduce((n, p, i) => n + (i ? Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1]) : 0), 0);
      let s = 0;
      all.forEach((p, i) => {
        const a = all[Math.max(0, i - 1)]!, b = all[Math.min(all.length - 1, i + 1)]!, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        if (i) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
        const end = Math.min(1, 0.55 + Math.min(s, long - s) / (w * 3)), half = (w / 2) * (1 + fat(s) * Math.min(0.38, 1.5 / w)) * end, o = off(s) * this.shake * Math.min(1.5, long / 22);
        side[0].push([p[0] + nx * (o + half), p[1] + ny * (o + half)]); side[1].push([p[0] + nx * (o - half), p[1] + ny * (o - half)]);
      });
      return toPath([...side[0], ...side[1].reverse()]);
    }).join("");
  }
  /** A patch of colour with slightly unsure edges. */
  patch(d: string): string {
    return flatten(d).filter((l) => l.points.length > 2).map(({ points }) => {
      const seed = this.next(), off = waver(`${seed}p`, 31), round = points.reduce((n, p, i) => { const q = points[(i + 1) % points.length]!; return n + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0), all = paced([...points, points[0]!], Math.min(this.step * 1.4, round / 14)); let s = 0;
      return toPath(all.slice(0, -1).map((p, i): Point => { const a = all[Math.max(0, i - 1)]!, b = all[i + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1; s += 7; const o = off(s) * this.shake * 0.9; return [p[0] - (dy / len) * o, p[1] + (dx / len) * o]; }));
    }).join("");
  }
}
