// Draws this project's own SVG into pixels, and the pixels into a PNG. No outside service, no library.
// It knows only what the drawings use: groups, rects, circles, ellipses and paths, with fills and strokes.

export type Point = [number, number];
type Matrix = [number, number, number, number, number, number];
const UNIT: Matrix = [1, 0, 0, 1, 0, 0];
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apply = (m: Matrix, [x, y]: Point): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export function transform(text: string | undefined): Matrix {
  let m = UNIT;
  for (const [, kind, args] of (text ?? "").matchAll(/(translate|scale|rotate)\(([^)]*)\)/g)) {
    const [a = 0, b, c] = args!.trim().split(/[\s,]+/).map(Number);
    if (kind === "translate") m = times(m, [1, 0, 0, 1, a, b ?? 0]);
    else if (kind === "scale") m = times(m, [a, 0, 0, b ?? a, 0, 0]);
    else {
      const r = (a * Math.PI) / 180, s = Math.sin(r), k = Math.cos(r);
      m = times(times(times(m, [1, 0, 0, 1, b ?? 0, c ?? 0]), [k, s, -s, k, 0, 0]), [1, 0, 0, 1, -(b ?? 0), -(c ?? 0)]);
    }
  }
  return m;
}

// ---------------------------------------------------------------- paths to points

function arc(out: Point[], [x0, y0]: Point, rx: number, ry: number, large: boolean, sweep: boolean, [x, y]: Point) {
  if (!rx || !ry || (x0 === x && y0 === y)) { out.push([x, y]); return; }
  const dx = (x0 - x) / 2, dy = (y0 - y) / 2, over = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (over > 1) { rx *= Math.sqrt(over); ry *= Math.sqrt(over); }
  const q = rx * rx * dy * dy + ry * ry * dx * dx;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - q) / q));
  const cx = (k * rx * dy) / ry, cy = (-k * ry * dx) / rx;
  const a0 = Math.atan2((dy - cy) / ry, (dx - cx) / rx);
  let turn = Math.atan2((-dy - cy) / ry, (-dx - cx) / rx) - a0;
  if (sweep && turn < 0) turn += 2 * Math.PI; if (!sweep && turn > 0) turn -= 2 * Math.PI;
  const steps = Math.max(4, Math.ceil(Math.abs(turn) * 8));
  for (let i = 1; i <= steps; i++) { const a = a0 + (turn * i) / steps; out.push([cx + (x0 + x) / 2 + rx * Math.cos(a), cy + (y0 + y) / 2 + ry * Math.sin(a)]); }
}

export function flatten(d: string): { points: Point[]; closed: boolean }[] {
  const out: { points: Point[]; closed: boolean }[] = [];
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  let i = 0, cmd = "", p: Point = [0, 0], from: Point = [0, 0], ctrl: Point | null = null, was = "";
  let line: Point[] = [];
  const num = () => Number(tokens[i++]);
  const cubic = (a: Point, b: Point, c: Point) => { const s0 = p; for (let s = 1; s <= 24; s++) { const t = s / 24, u = 1 - t; line.push([0, 1].map((k) => u * u * u * s0[k]! + 3 * u * u * t * a[k]! + 3 * u * t * t * b[k]! + t * t * t * c[k]!) as Point); } p = c; };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i]!)) cmd = tokens[i++]!;
    const up = cmd.toUpperCase(), rel = cmd !== up, base: Point = rel ? p : [0, 0];
    const pt = (): Point => { const x = num(), y = num(); return [base[0] + x, base[1] + y]; };
    if (up === "M") { p = pt(); from = p; line = [p]; out.push({ points: line, closed: false }); cmd = rel ? "l" : "L"; }
    else if (up === "Z") { out.at(-1)!.closed = true; p = from; line = [p]; if (i < tokens.length && !/[mM]/.test(tokens[i]!)) out.push({ points: line, closed: false }); }
    else if (up === "L") { p = pt(); line.push(p); }
    else if (up === "H") { p = [base[0] + num(), p[1]]; line.push(p); }
    else if (up === "V") { p = [p[0], base[1] + num()]; line.push(p); }
    else if (up === "C" || up === "S") {
      const a: Point = up === "C" ? pt() : /[CS]/.test(was) && ctrl ? [2 * p[0] - ctrl[0], 2 * p[1] - ctrl[1]] : p;
      const b = pt(), c = pt(); ctrl = b; cubic(a, b, c);
    } else if (up === "Q" || up === "T") {
      const a: Point = up === "Q" ? pt() : /[QT]/.test(was) && ctrl ? [2 * p[0] - ctrl[0], 2 * p[1] - ctrl[1]] : p;
      const c = pt(), s = p; ctrl = a;
      cubic([s[0] + (2 / 3) * (a[0] - s[0]), s[1] + (2 / 3) * (a[1] - s[1])], [c[0] + (2 / 3) * (a[0] - c[0]), c[1] + (2 / 3) * (a[1] - c[1])], c);
    } else if (up === "A") { const rx = num(), ry = num(); num(); const large = num() === 1, sweep = num() === 1, to = pt(); arc(line, p, rx, ry, large, sweep, to); p = to; }
    else throw new Error(`Can't draw path command ${cmd}`);
    was = up;
  }
  return out;
}

const ring = (cx: number, cy: number, rx: number, ry: number, n = 40): Point[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

/** A thick line as shapes to fill: a block for each stretch and a disc at each joint. */
function outline(line: Point[], closed: boolean, w: number, round: boolean): Point[][] {
  const out: Point[][] = [], pts = closed ? [...line, line[0]!] : line, r = w / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i]!, pts[i + 1]!], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (!len) continue;
    const nx = (-dy / len) * r, ny = (dx / len) * r;
    out.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
    if (round || i > 0) out.push(ring(a[0], a[1], r, r, w > 12 ? 28 : 12));
  }
  if (round && pts.length > 1) out.push(ring(...pts.at(-1)!, r, r, w > 12 ? 28 : 12));
  return out;
}

function dashes(line: Point[], pattern: number[]): Point[][] {
  const out: Point[][] = []; let k = 0, left = pattern[0]!, on = true, now: Point[] = [line[0]!];
  for (let i = 0; i + 1 < line.length; i++) {
    let a = line[i]!; const b = line[i + 1]!; let len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (len > left) {
      const t = left / len, c: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (on) out.push([...now, c]);
      now = [c]; on = !on; a = c; len -= left; left = pattern[++k % pattern.length]!;
    }
    left -= len; now.push(b);
  }
  if (on && now.length > 1) out.push(now);
  return out;
}

// ---------------------------------------------------------------- points to pixels

const ROWS = 4; // samples down each pixel; across, coverage is exact

export class Canvas {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) { this.data = new Uint8ClampedArray(w * h * 4).fill(255); }

  fill(shapes: Point[][], colour: string, alpha = 1) {
    const { w, h, data } = this, hex = colour.length === 4 ? [...colour.slice(1)].map((c) => c + c).join("") : colour.slice(1);
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
    const edges: { x: number; top: number; bottom: number; slope: number; way: number }[] = [];
    let first = Infinity, last = -Infinity;
    for (const s of shapes) for (let i = 0; i < s.length; i++) {
      const a = s[i]!, c = s[(i + 1) % s.length]!;
      if (a[1] === c[1]) continue;
      const down = a[1] < c[1], [p, q] = down ? [a, c] : [c, a];
      edges.push({ x: p[0], top: p[1], bottom: q[1], slope: (q[0] - p[0]) / (q[1] - p[1]), way: down ? 1 : -1 });
      first = Math.min(first, p[1]); last = Math.max(last, q[1]);
    }
    edges.sort((p, q) => p.top - q.top);
    const y0 = Math.max(0, Math.floor(first)), y1 = Math.min(h - 1, Math.floor(last));
    let next = 0, live: typeof edges = [];
    const cover = new Float32Array(w + 1);
    for (let y = y0; y <= y1; y++) {
      let lo = w, hi = -1;
      for (let k = 0; k < ROWS; k++) {
        const sy = y + (k + 0.5) / ROWS;
        while (next < edges.length && edges[next]!.top <= sy) live.push(edges[next++]!);
        live = live.filter((e) => e.bottom > sy);
        const hits = live.map((e) => ({ x: e.x + (sy - e.top) * e.slope, way: e.way })).sort((p, q) => p.x - q.x);
        for (let i = 0, wind = 0; i < hits.length; i++) {
          const before = wind; wind += hits[i]!.way;
          if (before !== 0 || wind === 0) continue;
          let j = i + 1, deep = wind;
          while (j < hits.length && (deep += hits[j]!.way) !== 0) j++;
          const a = Math.max(0, hits[i]!.x), c = Math.min(w, hits[Math.min(j, hits.length - 1)]!.x);
          i = j; wind = 0;
          if (c <= a) continue;
          const pa = Math.floor(a), pc = Math.min(w - 1, Math.floor(c));
          lo = Math.min(lo, pa); hi = Math.max(hi, pc);
          if (pa === pc) cover[pa]! += c - a;
          else { cover[pa]! += pa + 1 - a; for (let x = pa + 1; x < pc; x++) cover[x]! += 1; cover[pc]! += c - pc; }
        }
      }
      for (let x = lo; x <= hi; x++) {
        const t = Math.min(1, cover[x]! / ROWS) * alpha; cover[x] = 0;
        if (t <= 0) continue;
        const at = (y * w + x) * 4;
        data[at] = data[at]! + (r - data[at]!) * t; data[at + 1] = data[at + 1]! + (g - data[at + 1]!) * t; data[at + 2] = data[at + 2]! + (b - data[at + 2]!) * t;
      }
    }
  }

  /** Draw a piece of our own SVG. */
  svg(source: string, placed: Matrix = UNIT) {
    const stack: Matrix[] = [placed];
    for (const [, close, tag, rest, self] of source.matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>/g)) {
      if (close) { if (tag === "g") stack.pop(); continue; }
      const a: Record<string, string> = {};
      for (const [, k, val] of rest!.matchAll(/([a-z-]+)="([^"]*)"/g)) a[k!] = val!;
      const m = times(stack.at(-1)!, transform(a["transform"]));
      if (tag === "g") { if (!self) stack.push(m); continue; }
      const n = (k: string) => Number(a[k] ?? 0);
      let lines: { points: Point[]; closed: boolean }[];
      if (tag === "path") lines = flatten(a["d"] ?? "");
      else if (tag === "circle") lines = [{ points: ring(n("cx"), n("cy"), n("r"), n("r")), closed: true }];
      else if (tag === "ellipse") lines = [{ points: ring(n("cx"), n("cy"), n("rx"), n("ry")), closed: true }];
      else if (tag === "rect") {
        const x = n("x"), y = n("y"), w = n("width"), h = n("height"), r = Math.min(n("rx"), w / 2, h / 2);
        lines = flatten(r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`);
      } else continue;
      const alpha = Number(a["opacity"] ?? 1), put = (shapes: Point[][]) => shapes.map((s) => s.map((p) => apply(m, p)));
      if (!alpha) continue;
      if (a["fill"] !== "none") this.fill(put(lines.map((l) => l.points)), a["fill"] ?? "#000000", alpha);
      if (a["stroke"]) {
        const w = Number(a["stroke-width"] ?? 1), round = a["stroke-linecap"] === "round", pattern = a["stroke-dasharray"]?.split(/[\s,]+/).map(Number);
        const shapes = lines.flatMap((l) => pattern ? dashes(l.points, pattern).flatMap((s) => outline(s, false, w, round)) : outline(l.points, l.closed, w, round));
        // Every piece goes the same way round, so where they overlap they add up instead of cancelling out.
        this.fill(put(shapes.map((s) => (area(s) < 0 ? [...s].reverse() : s))), a["stroke"], alpha);
      }
    }
  }

  async png(): Promise<Uint8Array<ArrayBuffer>> {
    const { w, h, data } = this, raw = new Uint8Array(h * (w * 3 + 1));
    for (let y = 0, at = 0; y < h; y++) {
      raw[at++] = 2; // "up" filter: store the difference from the row above
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { const i = (y * w + x) * 4 + c; raw[at++] = data[i]! - (y ? data[i - w * 4]! : 0); }
    }
    const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    const head = new Uint8Array(13), hv = new DataView(head.buffer);
    hv.setUint32(0, w); hv.setUint32(4, h); head.set([8, 2, 0, 0, 0], 8);
    const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", packed), chunk("IEND", new Uint8Array())];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
}
const area = (s: Point[]) => s.reduce((n, p, i) => { const q = s[(i + 1) % s.length]!; return n + p[0] * q[1] - q[0] * p[1]; }, 0);

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(body.length + 12), v = new DataView(out.buffer);
  v.setUint32(0, body.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  let crc = ~0;
  for (let i = 4; i < out.length - 4; i++) { crc ^= out[i]!; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  v.setUint32(out.length - 4, ~crc);
  return out;
}
