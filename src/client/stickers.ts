// Adesivi per lo zaino: disegni piatti fatti di campi di distanza, stesi sulla stoffa seguendone la curva.
import { STICKER_SPOTS, WEAR_BY_KEY, WEAR_COLORS, type Outfit, type StickerSpot } from '../shared/catalog';
import { Stuff, type Clay, type Soft, type Surface } from './clay';
import type { V3 } from './geo';

/** Distanza con segno, negativa all'interno; il disegno sta fra -1 e 1, con y verso l'alto. */
type Shape = (x: number, y: number) => number;
/** `null` = il colore scelto dal giocatore. */
type Layer = [number | null, Shape];

const disc = (cx: number, cy: number, r: number): Shape => (x, y) => Math.hypot(x - cx, y - cy) - r;
const line = (ax: number, ay: number, bx: number, by: number, r: number): Shape => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1e-9;
  return (x, y) => { const h = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)); return Math.hypot(x - ax - dx * h, y - ay - dy * h) - r; };
};
const poly = (...p: [number, number][]): Shape => (x, y) => {
  let d = 1e9, s = 1;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], ex = p[j][0] - ax, ey = p[j][1] - ay, wx = x - ax, wy = y - ay, h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(wx - ex * h, wy - ey * h));
    const a = y >= ay, b = y < p[j][1], c = ex * wy > ey * wx;
    if ((a && b && c) || (!a && !b && !c)) s = -s;
  }
  return s * d;
};
const or = (...f: Shape[]): Shape => (x, y) => { let d = 1e9; for (const g of f) d = Math.min(d, g(x, y)); return d; };
const and = (...f: Shape[]): Shape => (x, y) => { let d = -1e9; for (const g of f) d = Math.max(d, g(x, y)); return d; };
const cut = (a: Shape, b: Shape): Shape => (x, y) => Math.max(a(x, y), -b(x, y));
const grow = (a: Shape, r: number): Shape => (x, y) => a(x, y) - r;
const ring = (cx: number, cy: number, r: number, w: number): Shape => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - w;
const oval = (cx: number, cy: number, rx: number, ry: number): Shape => (x, y) => { const k = Math.hypot((x - cx) / rx, (y - cy) / ry), g = Math.hypot((x - cx) / rx ** 2, (y - cy) / ry ** 2); return g < 1e-6 ? -Math.min(rx, ry) : (k * (k - 1)) / g; };
const above = (h: number): Shape => (_x, y) => h - y;
const pair = (f: (s: number) => Shape): Shape => or(f(-1), f(1));
const star = (n: number, r: number, q: number, turn = 0): Shape => poly(...Array.from({ length: n * 2 }, (_, i): [number, number] => { const a = Math.PI / 2 + turn + (i * Math.PI) / n, k = i % 2 ? q : r; return [Math.cos(a) * k, Math.sin(a) * k]; }));

const INK = 0x2a2430, WHITE = 0xfffbf0, badge = disc(0, 0, 0.86);
const heart = or(disc(-0.33, 0.22, 0.4), disc(0.33, 0.22, 0.4), poly([-0.665, 0.005], [0, -0.75], [0.665, 0.005], [0.3, 0.4], [-0.3, 0.4]));
const clover = or(...[0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); return or(disc(c * 0.5 - s * 0.16, s * 0.5 + c * 0.16 + 0.12, 0.25), disc(c * 0.5 + s * 0.16, s * 0.5 - c * 0.16 + 0.12, 0.25), line(0, 0.12, c * 0.42, s * 0.42 + 0.12, 0.17)); }));
const cap = and(disc(0, -0.05, 0.84), above(0.02)), skull = or(disc(0, 0.16, 0.56), poly([-0.33, -0.2], [0.33, -0.2], [0.29, -0.62], [-0.29, -0.62]));
const flame = or(disc(0, -0.3, 0.54), poly([-0.53, -0.25], [-0.44, 0.3], [-0.24, 0.12], [-0.02, 0.86], [0.24, 0.3], [0.37, 0.42], [0.53, -0.25]));
const face = poly([-0.74, 0.78], [-0.24, 0.4], [0.24, 0.4], [0.74, 0.78], [0.72, 0.02], [0, -0.74], [-0.72, 0.02]);
const cup = or(and(oval(0, 0.62, 0.52, 0.84), (_x, y) => y - 0.62), line(0, 0, 0, -0.5, 0.08), oval(0, -0.08, 0.17, 0.1), and(oval(0, -0.72, 0.42, 0.26), above(-0.72)));
const bow = (r: number): Shape => and(ring(0, -0.42, r, 0.085), above(-0.42)), cloud = (s: number): Shape => or(disc(s * 0.62, -0.42, 0.24), disc(s * 0.42, -0.5, 0.19), disc(s * 0.8, -0.52, 0.16));

/** Dal basso verso l'alto; il primo strato è la sagoma, attorno alla quale resta il bordo bianco del ritaglio. */
const ART: Record<string, Layer[]> = {
  smile: [[null, badge], [INK, or(oval(-0.29, 0.22, 0.1, 0.17), oval(0.29, 0.22, 0.1, 0.17), and(ring(0, 0.02, 0.5, 0.06), (_x, y) => y + 0.14))]],
  heart: [[null, heart], [WHITE, line(-0.5, 0.33, -0.38, 0.45, 0.06)]],
  star: [[null, star(5, 0.92, 0.42)], [WHITE, star(5, 0.36, 0.16)]],
  clover: [[null, or(clover, line(0, 0.1, 0.24, -0.78, 0.075))], [0xdff0c0, or(...[0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; return line(Math.cos(a) * 0.12, Math.sin(a) * 0.12 + 0.12, Math.cos(a) * 0.46, Math.sin(a) * 0.46 + 0.12, 0.025); }))]],
  mushroom: [[0xf7e7c9, or(cap, line(0, 0, 0, -0.52, 0.27))], [null, cap], [WHITE, and(or(disc(-0.38, 0.27, 0.15), disc(0.12, 0.5, 0.17), disc(0.5, 0.17, 0.12)), grow(cap, -0.03))], [INK, pair((s) => disc(s * 0.12, -0.27, 0.05))]],
  signal: [[null, badge], [WHITE, and(or(ring(0, -0.42, 0.34, 0.06), ring(0, -0.42, 0.62, 0.06), ring(0, -0.42, 0.9, 0.06)), (x, y) => Math.abs(x) * 0.72 - (y + 0.42) * 0.7, disc(0, 0, 0.76))], [0xffd24a, disc(0, -0.42, 0.17)]],
  fox: [[null, face], [WHITE, pair((s) => poly([s * 0.7, 0], [s * 0.14, 0.06], [0, -0.7]))], [INK, or(pair((s) => disc(s * 0.29, 0.1, 0.085)), oval(0, -0.6, 0.13, 0.1), pair((s) => poly([s * 0.64, 0.6], [s * 0.38, 0.42], [s * 0.62, 0.27])))]],
  ufo: [[0x1d2547, badge], [0xfff2a8, poly([-0.22, -0.06], [0.22, -0.06], [0.44, -0.7], [-0.44, -0.7])], [0xa9ecf2, and(disc(0, 0.12, 0.33), above(0.1))], [null, oval(0, 0.08, 0.66, 0.2)], [WHITE, or(disc(-0.36, 0.06, 0.06), disc(0, 0.02, 0.06), disc(0.36, 0.06, 0.06), disc(-0.45, 0.55, 0.045), disc(0.5, 0.46, 0.035), disc(-0.62, -0.32, 0.035))]],
  skull: [[null, badge], [WHITE, and(or(skull, pair((s) => or(line(s * 0.62, -0.62, -s * 0.62, -0.18, 0.07)))), disc(0, 0, 0.8))], [INK, or(pair((s) => oval(s * 0.22, 0.12, 0.15, 0.17)), poly([0, -0.06], [0.08, -0.22], [-0.08, -0.22]), line(-0.1, -0.44, -0.1, -0.6, 0.02), line(0.1, -0.44, 0.1, -0.6, 0.02))]],
  flame: [[null, flame], [0xffc53a, or(disc(0, -0.42, 0.33), poly([-0.32, -0.36], [-0.04, 0.32], [0.14, -0.02], [0.32, -0.36]))], [WHITE, oval(0, -0.54, 0.16, 0.2)]],
  rainbow: [[0xdd4238, or(and(disc(0, -0.42, 0.96), above(-0.42)), cloud(-1), cloud(1))], [0xf2a63a, bow(0.79)], [0xf4dc55, bow(0.64)], [0x57a95a, bow(0.49)], [0x3f79c4, bow(0.34)], [0x9fd8ee, and(disc(0, -0.42, 0.26), above(-0.42))], [null, or(cloud(-1), cloud(1))]],
  grail: [[null, badge], [0xffe38a, star(12, 0.84, 0.5)], [0xc58a1e, (x, y) => cup(x * 1.3, y * 1.3) / 1.3 - 0.03], [0xffc83d, (x, y) => cup(x * 1.3, y * 1.3) / 1.3], [0xc2263a, pair((s) => or(disc(0, 0.2, 0.08), disc(s * 0.22, 0.27, 0.055)))]],
};
/** Il bordo bianco prende la sagoma di tutto il disegno. */
const layers = (style: string): Layer[] => { const l = ART[style] ?? ART.smile; return [[WHITE, grow(l[0][1], 0.085)], ...l]; };
const SCALE = 1.06;
const tint = (color: number): number => parseInt(WEAR_COLORS[color].slice(1), 16);

/** Anteprima piatta per il negozio. */
export function stickerPicture(style: string, color: number, size = 132): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, image = g.createImageData(size, size), D = image.data, h = size / 2;
  c.width = c.height = size; c.className = 'thumb v-sticker ready'; c.setAttribute('aria-hidden', 'true');
  for (const [hex, f] of layers(style)) {
    const v = hex ?? tint(color), rgb = [v >> 16, (v >> 8) & 255, v & 255];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const a = Math.max(0, Math.min(1, 0.5 - f(((i + 0.5) / h - 1) * SCALE, (1 - (j + 0.5) / h) * SCALE) * (h / SCALE)));
      if (!a) continue;
      const q = (j * size + i) * 4, was = D[q + 3] / 255, all = a + was * (1 - a);
      for (let k = 0; k < 3; k++) D[q + k] = (rgb[k] * a + D[q + k] * was * (1 - a)) / all;
      D[q + 3] = all * 255;
    }
  }
  g.putImageData(image, 0, 0);
  return c;
}

/** Punto della patta, direzione da cui si guarda, verso l'alto del disegno e raggio in metri. */
const PLACES: Record<StickerSpot, { at: V3; from: V3; up: V3; r: number }> = {
  backL: { at: [-0.122, 0.737, -0.37], from: [-0.35, 0.12, -1], up: [0, 1, 0], r: 0.037 },
  backC: { at: [0, 0.738, -0.37], from: [0, 0.12, -1], up: [0, 1, 0], r: 0.045 },
  backR: { at: [0.122, 0.737, -0.37], from: [0.35, 0.12, -1], up: [0, 1, 0], r: 0.037 },
  lid: { at: [-0.05, 0.79, -0.25], from: [0, 1, -0.05], up: [0, 0, 1], r: 0.054 },
  sideL: { at: [-0.17, 0.733, -0.25], from: [-1, 0.08, 0], up: [0, 1, 0], r: 0.047 },
  sideR: { at: [0.17, 0.733, -0.25], from: [1, 0.08, 0], up: [0, 1, 0], r: 0.047 },
};
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function applyStickers(g: Soft, cloth: Clay, o: Outfit): void {
  for (const spot of STICKER_SPOTS) {
    const w = o[spot], style = w && WEAR_BY_KEY.get(w.key)?.style;
    if (!w || !style) continue;
    const { at, from, up, r } = PLACES[spot], n = unit(from), right = unit(cross(up, [-n[0], -n[1], -n[2]])), top = cross([-n[0], -n[1], -n[2]], right);
    const e = 0.002, slope = (p: V3): V3 => unit([cloth.at(p[0] + e, p[1], p[2]) - cloth.at(p[0] - e, p[1], p[2]), cloth.at(p[0], p[1] + e, p[2]) - cloth.at(p[0], p[1] - e, p[2]), cloth.at(p[0], p[1], p[2] + e) - cloth.at(p[0], p[1], p[2] - e)]);
    /** Dal foglio alla stoffa. */
    const lay = (u: number, v: number): { p: V3; n: V3 } => {
      const p = [0, 1, 2].map((i) => at[i] + (right[i] * u + top[i] * v) * r + n[i] * 0.05) as V3;
      for (let i = 0; i < 40; i++) { const d = cloth.at(...p); if (d < 0.0004) break; for (let k = 0; k < 3; k++) p[k] -= n[k] * Math.max(0.0004, d * 0.8); }
      return { p, n: slope(p) };
    };
    const known = new Map<string, { p: V3; n: V3 }>(), N = g.low ? 12 : 34;
    g.of(Stuff.Gloss);
    layers(style).forEach(([hex, f], i) => g.sheet(trace(f, N, (u, v) => {
      const k = `${u.toFixed(3)},${v.toFixed(3)}`; let q = known.get(k); if (!q) known.set(k, (q = lay(u, v)));
      return q;
    }, (g.low ? 0.005 : 0.0022) + i * (g.low ? 0.001 : 0.0006)), hex ?? tint(w.color)));
  }
}

/** Riempie una sagoma con triangoli su una griglia, tagliando le celle lungo il contorno. */
function trace(f: Shape, N: number, lay: (u: number, v: number) => { p: V3; n: V3 }, lift: number): Surface {
  const s: Surface = { pos: [], nor: [], idx: [] }, step = (2 * SCALE) / N, D: number[] = [], seen = new Map<number, number>(), M = N + 1;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) D.push(f(i * step - SCALE, j * step - SCALE));
  const add = (id: number, x: number, y: number): number => {
    let q = seen.get(id);
    if (q === undefined) { const { p, n } = lay(x * step - SCALE, y * step - SCALE); q = s.pos.length / 3; s.pos.push(p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift); s.nor.push(...n); seen.set(id, q); }
    return q;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], d = c.map(([x, y]) => D[y * M + x]), ring: number[] = [];
    if (d.every((v) => v >= 0)) continue;
    for (let k = 0; k < 4; k++) {
      const [x, y] = c[k], [X, Y] = c[(k + 1) % 4], a = d[k], b = d[(k + 1) % 4];
      if (a < 0) ring.push(add((y * M + x) * 3, x, y));
      if (a < 0 !== b < 0) { const t = a / (a - b); ring.push(add((Math.min(y, Y) * M + Math.min(x, X)) * 3 + (y === Y ? 1 : 2), x + (X - x) * t, y + (Y - y) * t)); }
    }
    for (let k = 2; k < ring.length; k++) s.idx.push(ring[0], ring[k - 1], ring[k]);
  }
  return s;
}
