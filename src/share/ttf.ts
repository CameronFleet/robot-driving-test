// Reads letter shapes out of a TrueType font, which is all the share image needs from one.

import type { Point } from "./raster";

export class Font {
  private v: DataView;
  private tables = new Map<string, number>();
  private unitsPerEm: number; private longLoca: boolean; private metrics: number;
  private glyphs = new Map<number, number>();

  constructor(bytes: Uint8Array) {
    const v = (this.v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    for (let i = 0, n = v.getUint16(4); i < n; i++) {
      const at = 12 + i * 16;
      this.tables.set(String.fromCharCode(...[0, 1, 2, 3].map((k) => v.getUint8(at + k))), v.getUint32(at + 8));
    }
    this.unitsPerEm = v.getUint16(this.table("head") + 18);
    this.longLoca = v.getInt16(this.table("head") + 50) === 1;
    this.metrics = v.getUint16(this.table("hhea") + 34);
    this.readCmap();
  }
  private table(name: string) { const t = this.tables.get(name); if (t === undefined) throw new Error(`Font has no ${name} table`); return t; }

  private readCmap() {
    const v = this.v, cmap = this.table("cmap");
    for (let i = 0, n = v.getUint16(cmap + 2); i < n; i++) {
      const sub = cmap + v.getUint32(cmap + 4 + i * 8 + 4);
      if (v.getUint16(sub) !== 4) continue;
      const segs = v.getUint16(sub + 6) / 2, ends = sub + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, offsets = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = v.getUint16(ends + s * 2), start = v.getUint16(starts + s * 2), delta = v.getInt16(deltas + s * 2), off = v.getUint16(offsets + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const g = off === 0 ? c + delta : (() => { const raw = v.getUint16(offsets + s * 2 + off + (c - start) * 2); return raw && raw + delta; })();
          if (g & 0xffff) this.glyphs.set(c, g & 0xffff);
        }
      }
      return;
    }
  }

  has(ch: string) { return ch === " " || this.glyphs.has(ch.codePointAt(0)!); }
  private advance(g: number) { return this.v.getUint16(this.table("hmtx") + Math.min(g, this.metrics - 1) * 4); }
  width(text: string, size: number) { let w = 0; for (const ch of text) w += this.advance(this.glyphs.get(ch.codePointAt(0)!) ?? 0); return (w * size) / this.unitsPerEm; }

  /** Outlines of a line of text, with its baseline starting at x, y. */
  outlines(text: string, x: number, y: number, size: number): Point[][] {
    const out: Point[][] = [], k = size / this.unitsPerEm;
    for (const ch of text) {
      const g = this.glyphs.get(ch.codePointAt(0)!);
      if (g === undefined) { x += size * 0.3; continue; }
      for (const c of this.glyph(g)) out.push(c.map(([px, py]) => [x + px * k, y - py * k]));
      x += this.advance(g) * k;
    }
    return out;
  }

  private glyph(g: number, depth = 0): Point[][] {
    const v = this.v, loca = this.table("loca"), glyf = this.table("glyf");
    const [from, to] = this.longLoca ? [v.getUint32(loca + g * 4), v.getUint32(loca + g * 4 + 4)] : [v.getUint16(loca + g * 2) * 2, v.getUint16(loca + g * 2 + 2) * 2];
    if (from === to || depth > 4) return [];
    let at = glyf + from;
    const contours = v.getInt16(at); at += 10;
    if (contours < 0) {
      const out: Point[][] = [];
      for (let more = true; more; ) {
        const flags = v.getUint16(at), child = v.getUint16(at + 2); at += 4;
        let dx: number, dy: number, a = 1, b = 0, c = 0, e = 1;
        if (flags & 1) { dx = v.getInt16(at); dy = v.getInt16(at + 2); at += 4; } else { dx = v.getInt8(at); dy = v.getInt8(at + 1); at += 2; }
        const f = () => { const n = v.getInt16(at) / 16384; at += 2; return n; };
        if (flags & 8) a = e = f(); else if (flags & 0x40) { a = f(); e = f(); } else if (flags & 0x80) { a = f(); b = f(); c = f(); e = f(); }
        for (const pts of this.glyph(child, depth + 1)) out.push(pts.map(([px, py]) => [a * px + c * py + dx, b * px + e * py + dy]));
        more = !!(flags & 0x20);
      }
      return out;
    }
    const ends = Array.from({ length: contours }, (_, i) => v.getUint16(at + i * 2)); at += contours * 2;
    at += 2 + v.getUint16(at);
    const n = (ends.at(-1) ?? -1) + 1, flags: number[] = [];
    while (flags.length < n) { const f = v.getUint8(at++); flags.push(f); if (f & 8) for (let r = v.getUint8(at++); r > 0; r--) flags.push(f); }
    const axis = (short: number, same: number) => { let p = 0; return flags.map((f) => { if (f & short) p += f & same ? v.getUint8(at++) : -v.getUint8(at++); else if (!(f & same)) { p += v.getInt16(at); at += 2; } return p; }); };
    const xs = axis(2, 16), ys = axis(4, 32);
    let s = 0;
    return ends.map((end) => { const idx = Array.from({ length: end - s + 1 }, (_, i) => s + i); s = end + 1; return curve(idx.map((i) => ({ x: xs[i]!, y: ys[i]!, on: !!(flags[i]! & 1) }))); });
  }
}

/** TrueType curves leave out the points halfway between two control points. Put them back, then flatten. */
function curve(pts: { x: number; y: number; on: boolean }[]): Point[] {
  const full: typeof pts = [];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; full.push(p); if (!p.on && !q.on) full.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, on: true }); });
  const first = full.findIndex((p) => p.on);
  if (first < 0) return [];
  const ring = [...full.slice(first), ...full.slice(0, first), full[first]!], out: Point[] = [[ring[0]!.x, ring[0]!.y]];
  for (let i = 1; i < ring.length; i++) {
    const p = ring[i]!;
    if (p.on) { out.push([p.x, p.y]); continue; }
    const a = ring[i - 1]!, b = ring[i + 1]!;
    for (let s = 1; s <= 8; s++) { const t = s / 8, u = 1 - t; out.push([u * u * a.x + 2 * u * t * p.x + t * t * b.x, u * u * a.y + 2 * u * t * p.y + t * t * b.y]); }
    i++;
  }
  return out;
}
