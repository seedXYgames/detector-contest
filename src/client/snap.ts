// Ritratti piccoli di abiti, visi e bottegai, disegnati senza scheda grafica: servono alle vetrine dei negozi.
import type { Body, Outfit } from '../shared/catalog';
import type { KeeperId } from '../shared/world';
import type { Soft } from './clay';
import { LOOKS, sculptKeeper } from './keeperShapes';
import { hipX, KNEE, RIG, sculpt, shoulderX, wide, type PartName } from './people';

export type View = 'face' | /** occhi e naso */ 'close' | 'hat' | 'top' | 'legs' | 'boots' | 'patch' | 'full';
export type SnapJob = { view: View; body: Body; outfit: Outfit; size: number; tall?: number } | { view: 'keeper'; id: KeeperId; size: number; tall?: number };
export interface Snap { w: number; h: number; data: Uint8ClampedArray<ArrayBuffer> }

type Frame = { x: number; y: number; half: number };
/** Inquadrature fisse; le altre si adattano a ciò che si vede. */
const FRAMES: Partial<Record<SnapJob['view'], Frame>> = { face: { x: 0, y: 1.143, half: 0.244 }, close: { x: -0.056, y: 1.116, half: 0.133 }, patch: { x: 0.047, y: 0.88, half: 0.08 }, keeper: { x: 0, y: 1.58, half: 0.5 } };
const TURN: Record<SnapJob['view'], number> = { face: 0.42, close: 0.5, hat: 0.5, top: 0.38, legs: 0.45, boots: 0.75, patch: 0.1, full: 0.4, keeper: 0.3 };

class Stage {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  /** Aggiunge un pezzo ruotato di `rx` attorno all'asse orizzontale e spostato in `at`. */
  add(g: Soft, at: [number, number, number], rx = 0): this {
    const n = this.pos.length / 3, c = Math.cos(rx), s = Math.sin(rx), p = g.pos, q = g.nor;
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i] + at[0], c * p[i + 1] - s * p[i + 2] + at[1], s * p[i + 1] + c * p[i + 2] + at[2]);
      this.nor.push(q[i], c * q[i + 1] - s * q[i + 2], s * q[i + 1] + c * q[i + 2]);
    }
    for (let i = 0; i < g.col.length; i += 4) this.col.push(g.col[i], g.col[i + 1], g.col[i + 2]);
    for (const i of g.idx) this.idx.push(i + n);
    return this;
  }
}

function pose(j: SnapJob): Stage {
  const st = new Stage();
  if (j.view === 'keeper') {
    const { girth: w, arms: [r, l] } = LOOKS[j.id];
    return st.add(sculptKeeper(j.id, 'body', true), [0, 0, 0]).add(sculptKeeper(j.id, 'head', true), [0, 1.42, 0]).add(sculptKeeper(j.id, 'armL', true), [-0.225 * w - 0.03, 1.31, 0], l).add(sculptKeeper(j.id, 'armR', true), [0.225 * w + 0.03, 1.31, 0], r);
  }
  const { body: b, outfit: o, view } = j, w = wide(b), hip = hipX(w), part = (n: PartName) => sculpt(n, b, o, false, view !== 'full' && view !== 'patch');
  if (view === 'face' || view === 'close' || view === 'hat' || view === 'full') st.add(part('head'), [0, RIG.neck, 0]);
  if (view === 'top' || view === 'patch' || view === 'full') st.add(part('body'), [0, 0, 0]);
  if (view === 'top' || view === 'full') for (const d of [-1, 1]) {
    const x = d * shoulderX(w), a = 1.32, e = 1.02;
    st.add(part(d < 0 ? 'armL' : 'armR'), [x, RIG.shoulder, 0], a).add(part(d < 0 ? 'wristL' : 'wristR'), [x, RIG.shoulder - Math.sin(a) * RIG.arm, Math.cos(a) * RIG.arm], e).add(part(d < 0 ? 'handL' : 'handR'), [x, RIG.shoulder - (Math.sin(a) + Math.sin(e)) * RIG.arm, (Math.cos(a) + Math.cos(e)) * RIG.arm], e);
  }
  if (view === 'legs' || view === 'full') for (const d of [-1, 1]) st.add(part(d < 0 ? 'legL' : 'legR'), [d * hip, RIG.hip, 0]);
  if (view === 'legs' || view === 'boots' || view === 'full') for (const d of [-1, 1]) st.add(part(d < 0 ? 'shinL' : 'shinR'), [d * hip, RIG.hip - KNEE, 0]);
  return st;
}

const L = (() => { const v = [-0.5, 0.75, 0.72], n = Math.hypot(...v); return v.map((x) => x / n); })();

export function snap(j: SnapJob): Snap {
  const m = pose(j), W = j.size, H = j.tall ?? j.size, K = 2, w = W * K, h = H * K, turn = TURN[j.view], ca = Math.cos(turn), sa = Math.sin(turn);
  const n = m.pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  // di fronte: la destra del personaggio cade a sinistra
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
    X[i] = -(ca * x + sa * z); Z[i] = ca * z - sa * x; Y[i] = y - Z[i] * 0.08;
    x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]);
  }
  const f = FRAMES[j.view] ?? { x: (x0 + x1) / 2, y: (y0 + y1) / 2, half: Math.max((y1 - y0) / 2, ((x1 - x0) / 2) * (h / w)) * 1.07 };
  const k = h / 2 / f.half;
  for (let i = 0; i < n; i++) { X[i] = (X[i] - f.x) * k + w / 2; Y[i] = h / 2 - (Y[i] - f.y) * k; }
  const depth = new Float32Array(w * h).fill(-1e9), rgb = new Float32Array(w * h * 3), hit = new Uint8Array(w * h);
  const lit = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = m.nor[i * 3], ny = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2], nx = -(ca * a + sa * c), nz = ca * c - sa * a;
    const sky = 0.5 + 0.5 * ny, sun = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), rim = Math.max(0, 1 - Math.abs(nz)) ** 3 * 0.22 * sky;
    lit[i * 3] = Math.min(1, m.col[i * 3] * (0.34 + 0.2 * sky + 0.78 * sun) + rim); lit[i * 3 + 1] = Math.min(1, m.col[i * 3 + 1] * (0.33 + 0.23 * sky + 0.73 * sun) + rim); lit[i * 3 + 2] = Math.min(1, m.col[i * 3 + 2] * (0.32 + 0.28 * sky + 0.64 * sun) + rim * 0.9);
  }
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2], area = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]);
    if (Math.abs(area) < 1e-6) continue;
    const u0 = Math.max(0, Math.floor(Math.min(X[a], X[b], X[c]))), u1 = Math.min(w - 1, Math.ceil(Math.max(X[a], X[b], X[c]))), v0 = Math.max(0, Math.floor(Math.min(Y[a], Y[b], Y[c]))), v1 = Math.min(h - 1, Math.ceil(Math.max(Y[a], Y[b], Y[c])));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const px = u + 0.5, py = v + 0.5, wb = ((px - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (py - Y[a])) / area, wc = ((X[b] - X[a]) * (py - Y[a]) - (px - X[a]) * (Y[b] - Y[a])) / area, wa = 1 - wb - wc;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const z = wa * Z[a] + wb * Z[b] + wc * Z[c], q = v * w + u;
      if (z <= depth[q]) continue;
      depth[q] = z; hit[q] = 1;
      for (let e = 0; e < 3; e++) rgb[q * 3 + e] = wa * lit[a * 3 + e] + wb * lit[b * 3 + e] + wc * lit[c * 3 + e];
    }
  }
  const data = new Uint8ClampedArray(W * H * 4);
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dv = 0; dv < K; dv++) for (let du = 0; du < K; du++) { const q = (v * K + dv) * w + u * K + du; if (hit[q]) { a++; r += rgb[q * 3]; g += rgb[q * 3 + 1]; b += rgb[q * 3 + 2]; } }
    if (a) { const o = (v * W + u) * 4; data[o] = (r / a) * 255; data[o + 1] = (g / a) * 255; data[o + 2] = (b / a) * 255; data[o + 3] = (a / (K * K)) * 255; }
  }
  return { w: W, h: H, data };
}
