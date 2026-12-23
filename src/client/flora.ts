// Alberi, massi e sottobosco low-poly procedurali. Da The Dark Seed.
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Rng } from '../shared/rng';
import { mix } from './envMath';

type C3 = [number, number, number];

/** Costruttore di mesh con orientamento automatico dei triangoli verso l'esterno e normali lisce. */
class Builder {
  pos: number[] = []; col: number[] = []; idx: number[] = []; nor: number[] = [];
  v(x: number, y: number, z: number, c: C3, k = 1): number {
    this.pos.push(x, y, z); this.col.push(c[0] * k, c[1] * k, c[2] * k, 1); this.nor.push(0, 0, 0);
    return this.pos.length / 3 - 1;
  }
  /** Triangolo rivolto in direzione opposta al punto di riferimento (rx, ry, rz). */
  tri(a: number, b: number, c: number, rx: number, ry: number, rz: number): void {
    const p = this.pos;
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az;
    const vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const ox = (ax + p[b * 3] + p[c * 3]) / 3 - rx, oy = (ay + p[b * 3 + 1] + p[c * 3 + 1]) / 3 - ry, oz = (az + p[b * 3 + 2] + p[c * 3 + 2]) / 3 - rz;
    // convenzione Babylon (left-handed): faccia frontale ⇔ (b-a)×(c-a) punta verso l'interno
    if (nx * ox + ny * oy + nz * oz > 0) { this.idx.push(a, c, b); } else { this.idx.push(a, b, c); nx = -nx; ny = -ny; nz = -nz; }
    for (const q of [a, b, c]) { this.nor[q * 3] += nx; this.nor[q * 3 + 1] += ny; this.nor[q * 3 + 2] += nz; }
  }
  data(upBias = 0): VertexData {
    const n = this.nor;
    for (let i = 0; i < n.length; i += 3) {
      n[i + 1] += upBias * Math.hypot(n[i], n[i + 1], n[i + 2]);
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    const vd = new VertexData();
    vd.positions = new Float32Array(this.pos); vd.normals = new Float32Array(n); vd.colors = new Float32Array(this.col); vd.indices = new Uint32Array(this.idx);
    return vd;
  }
  get tris(): number { return this.idx.length / 3; }
}

function trunk(b: Builder, r: Rng, y0: number, y1: number, r0: number, r1: number, c: C3, sides = 5, lean = 0): void {
  const lo: number[] = [], hi: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    lo.push(b.v(Math.cos(a) * r0, y0, Math.sin(a) * r0, c, 0.75 + 0.2 * r.next()));
    hi.push(b.v(Math.cos(a) * r1 + lean, y1, Math.sin(a) * r1, c, 0.9 + 0.25 * r.next()));
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, ym = (y0 + y1) / 2;
    b.tri(lo[i], lo[j], hi[i], lean / 2, ym, 0);
    b.tri(lo[j], hi[j], hi[i], lean / 2, ym, 0);
  }
}

/** Palco di rami: cono irregolare con bordo frastagliato e fondo chiuso. */
function tier(b: Builder, r: Rng, y: number, h: number, rad: number, droop: number, cLow: C3, cHigh: C3, K = 7, ox = 0, oz = 0): void {
  const ring: number[] = [];
  const ph = r.next() * 6.28;
  for (let i = 0; i < K; i++) {
    const a = ph + ((i + (r.next() - 0.5) * 0.5) / K) * Math.PI * 2;
    const rr = rad * (i % 2 === 0 ? 1.08 : 0.8) * (0.86 + 0.28 * r.next());
    ring.push(b.v(ox + Math.cos(a) * rr, y - droop * rad * (0.6 + 0.8 * r.next()), oz + Math.sin(a) * rr, cLow, 0.72 + 0.4 * r.next()));
  }
  const apex = b.v(ox + (r.next() - 0.5) * rad * 0.12, y + h, oz + (r.next() - 0.5) * rad * 0.12, cHigh, 0.95 + 0.25 * r.next());
  const under = b.v(ox, y + h * 0.22, oz, cLow, 0.4);
  for (let i = 0; i < K; i++) {
    const j = (i + 1) % K;
    b.tri(ring[i], ring[j], apex, ox, y + h * 0.3, oz);
    b.tri(ring[i], ring[j], under, ox, y + h * 0.9, oz);
  }
}

function blob(b: Builder, r: Rng, cx: number, cy: number, cz: number, rx: number, ry: number, cLow: C3, cHigh: C3, seg = 6): void {
  const top = b.v(cx, cy + ry, cz, cHigh, 1 + 0.15 * r.next());
  const bot = b.v(cx, cy - ry * 0.8, cz, cLow, 0.5);
  const rings: number[][] = [];
  for (const lat of [0.42, -0.35]) {
    const ring: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a = ((i + (lat > 0 ? 0 : 0.5)) / seg) * Math.PI * 2;
      const k = 0.82 + 0.36 * r.next(), cl = Math.cos(lat);
      ring.push(b.v(cx + Math.cos(a) * rx * cl * k, cy + Math.sin(lat) * ry * (0.85 + 0.3 * r.next()), cz + Math.sin(a) * rx * cl * k, lat > 0 ? cHigh : cLow, 0.7 + 0.4 * r.next()));
    }
    rings.push(ring);
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    b.tri(top, rings[0][i], rings[0][j], cx, cy, cz);
    b.tri(rings[0][i], rings[0][j], rings[1][i], cx, cy, cz);
    b.tri(rings[0][j], rings[1][j], rings[1][i], cx, cy, cz);
    b.tri(bot, rings[1][i], rings[1][j], cx, cy, cz);
  }
}

const BARK: C3 = [0.20, 0.145, 0.10];
/** Altezza e raggio di chioma nominali per variante (scala 1) e colore medio per il LOD lontano. */
export const VARIANTS: { h: number; r: number; col: C3 }[] = [
  { h: 13.5, r: 2.3, col: [0.075, 0.150, 0.110] }, // abete rosso: stretto, rami cadenti
  { h: 11.0, r: 3.0, col: [0.090, 0.185, 0.095] }, // abete bianco: pieno
  { h: 12.5, r: 2.6, col: [0.115, 0.175, 0.085] }, // pino: tronco nudo, chioma alta
  { h: 12.0, r: 2.2, col: [0.200, 0.215, 0.085] }, // larice: rado, giallo-verde
  { h: 9.0, r: 2.6, col: [0.170, 0.250, 0.095] }, // latifoglia/betulla
  { h: 8.0, r: 0.5, col: [0.160, 0.140, 0.120] }, // albero morto
];

export function buildTree(variant: number): VertexData {
  const r = new Rng('dc.tree.' + variant);
  const b = new Builder();
  const V = VARIANTS[variant], c = V.col;
  const lo: C3 = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.75], hi: C3 = [c[0] * 1.3, c[1] * 1.3, c[2] * 1.15];
  if (variant === 0) {
    trunk(b, r, -0.6, V.h * 0.8, 0.24, 0.05, BARK);
    const n = 6;
    for (let i = 0; i < n; i++) { const f = i / n; tier(b, r, mix(2.0, V.h - 2.6, f), mix(3.6, 2.7, f), V.r * Math.pow(1 - f * 0.88, 0.9), 0.42, lo, hi); }
  } else if (variant === 1) {
    trunk(b, r, -0.6, V.h * 0.75, 0.26, 0.06, BARK);
    const n = 5;
    for (let i = 0; i < n; i++) { const f = i / n; tier(b, r, mix(1.3, V.h - 2.8, f), mix(3.8, 2.9, f), V.r * (1 - f * 0.84), 0.16, lo, hi, 8); }
  } else if (variant === 2) {
    const tc: C3 = [0.23, 0.15, 0.10];
    trunk(b, r, -0.6, V.h * 0.86, 0.23, 0.10, tc, 5, 0.5);
    tier(b, r, V.h * 0.60, 2.4, V.r * 0.95, 0.05, lo, hi, 7, 0.4, 0.2);
    tier(b, r, V.h * 0.72, 2.6, V.r * 0.8, 0.02, lo, hi, 7, 0.1, -0.3);
    blob(b, r, 0.5, V.h * 0.93, 0, V.r * 0.62, 1.2, lo, hi);
    // ramo secco basso
    const p = b.v(0.15, V.h * 0.42, 0, tc), q = b.v(0.15, V.h * 0.44, 0.1, tc), s = b.v(1.6, V.h * 0.5, 0.3, tc, 0.8);
    b.tri(p, q, s, 0.8, V.h * 0.3, 0); b.tri(p, q, s, 0.8, V.h * 0.7, 0);
  } else if (variant === 3) {
    trunk(b, r, -0.6, V.h * 0.97, 0.21, 0.04, [0.23, 0.17, 0.12]);
    const n = 5;
    for (let i = 0; i < n; i++) { const f = i / n; tier(b, r, mix(2.6, V.h - 2.0, f), 1.9, V.r * (1 - f * 0.8), 0.3, lo, hi, 6); }
  } else if (variant === 4) {
    const tc: C3 = [0.40, 0.40, 0.36];
    trunk(b, r, -0.6, V.h * 0.5, 0.2, 0.13, tc, 5, 0.25);
    trunk(b, r, V.h * 0.5, V.h * 0.82, 0.13, 0.05, [0.3, 0.3, 0.27], 4, 0.1);
    blob(b, r, 0.2, V.h * 0.62, 0.1, V.r * 0.95, 1.9, lo, hi);
    blob(b, r, -0.7, V.h * 0.8, -0.5, V.r * 0.7, 1.5, lo, hi);
    blob(b, r, 0.8, V.h * 0.88, 0.5, V.r * 0.62, 1.4, lo, hi);
  } else {
    const tc: C3 = [0.26, 0.23, 0.2];
    trunk(b, r, -0.6, V.h * 0.6, 0.24, 0.13, tc, 5, 0.3);
    trunk(b, r, V.h * 0.6, V.h, 0.13, 0.02, tc, 4, 0.15);
    for (let i = 0; i < 6; i++) {
      const a = r.next() * 6.28, y = V.h * (0.35 + 0.1 * i), len = 1.1 + r.next() * 1.6, w = 0.07;
      const bx = 0.2, ca = Math.cos(a), sa = Math.sin(a);
      const p0 = b.v(bx - sa * w, y - w, ca * w, tc, 0.8), p1 = b.v(bx + sa * w, y - w, -ca * w, tc, 0.8), p2 = b.v(bx, y + w * 1.4, 0, tc);
      const tip = b.v(bx + ca * len, y + len * (0.35 + 0.5 * r.next()), sa * len, tc, 1.1);
      const mx = bx + ca * len * 0.4, my = y + len * 0.2, mz = sa * len * 0.4;
      b.tri(p0, p1, tip, mx, my, mz); b.tri(p1, p2, tip, mx, my, mz); b.tri(p2, p0, tip, mx, my, mz);
    }
  }
  return b.data(variant === 5 ? 0 : 0.35);
}

/** Sagoma lontana in misura unitaria (altezza e raggio 1): conifera oppure latifoglia. Il colore arriva dall'istanza. */
export function buildFar(broad: boolean): VertexData {
  const b = new Builder(), r = new Rng('dc.far'), lo: C3 = [0.72, 0.72, 0.76], hi: C3 = [1.3, 1.3, 1.15];
  trunk(b, r, -0.05, 0.4, 0.07, 0.05, [1.2, 0.9, 0.7], 3);
  if (broad) blob(b, r, 0, 0.68, 0, 0.95, 0.3, lo, hi, 5);
  else { tier(b, r, 0.17, 0.5, 1, 0.03, lo, hi, 6); tier(b, r, 0.46, 0.54, 0.62, 0.03, lo, hi, 5); }
  return b.data(0.35);
}

export function buildRock(seed: number): VertexData {
  const b = new Builder(), r = new Rng('dc.rock.' + seed);
  const c: C3 = [0.27, 0.27, 0.26], d: C3 = [0.17, 0.18, 0.16];
  blob(b, r, 0, 0.28, 0, 0.95, 0.62, d, c, 6);
  return b.data(0.1);
}

export function buildCover(kind: number): VertexData {
  const b = new Builder(), r = new Rng('dc.cover.' + kind);
  if (kind === 0) { // ciuffo d'erba: lame triangolari
    const c: C3 = [0.16, 0.26, 0.10];
    for (let i = 0; i < 7; i++) {
      const a = r.next() * 6.28, d = r.next() * 0.22, w = 0.035, h = 0.28 + 0.3 * r.next(), bend = 0.1 + 0.2 * r.next();
      const x = Math.cos(a) * d, z = Math.sin(a) * d, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      const p0 = b.v(x - px, 0, z - pz, c, 0.55), p1 = b.v(x + px, 0, z + pz, c, 0.55), p2 = b.v(x + Math.cos(a) * bend, h, z + Math.sin(a) * bend, c, 1.1 + 0.3 * r.next());
      b.tri(p0, p1, p2, x, -5, z);
    }
  } else if (kind === 1) { // felce: fronde arcuate
    const c: C3 = [0.11, 0.22, 0.09];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + r.next() * 0.5, len = 0.5 + 0.3 * r.next(), w = 0.13;
      const ca = Math.cos(a), sa = Math.sin(a);
      const p0 = b.v(0, 0.02, 0, c, 0.5);
      const p1 = b.v(ca * len * 0.5 - sa * w, 0.3, sa * len * 0.5 + ca * w, c, 0.9), p2 = b.v(ca * len * 0.5 + sa * w, 0.3, sa * len * 0.5 - ca * w, c, 0.9);
      const p3 = b.v(ca * len, 0.2 + 0.1 * r.next(), sa * len, c, 1.25);
      b.tri(p0, p1, p2, 0, -5, 0); b.tri(p1, p2, p3, 0, -5, 0);
    }
  } else { // cespuglio basso
    // foglie larghe e chiare: una massa tonda e scura si scambia per un sasso
    const c: C3 = [0.17, 0.27, 0.09];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + r.next() * 0.5, f = (i + 0.5) / 16, len = 0.14 + 0.28 * f, y = 0.42 - 0.26 * f + 0.06 * r.next(), w = 0.075 + 0.03 * r.next();
      const ca = Math.cos(a), sa = Math.sin(a), k = 0.8 + 0.4 * r.next();
      const p0 = b.v(0, 0.02, 0, c, 0.5), p1 = b.v(ca * len * 0.6 - sa * w, y, sa * len * 0.6 + ca * w, c, 0.85 * k), p2 = b.v(ca * len * 0.6 + sa * w, y, sa * len * 0.6 - ca * w, c, 0.95 * k), p3 = b.v(ca * len * 1.3, y + 0.05, sa * len * 1.3, c, 1.35 * k);
      b.tri(p0, p1, p2, 0, -5, 0); b.tri(p1, p2, p3, 0, -5, 0);
    }
  }
  return b.data(1.5);
}

export function writeMatrix(m: Float32Array, o: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, sz: number): void {
  const c = Math.cos(rot), s = Math.sin(rot);
  m[o] = c * sx; m[o + 1] = 0; m[o + 2] = -s * sx; m[o + 3] = 0;
  m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
  m[o + 8] = s * sz; m[o + 9] = 0; m[o + 10] = c * sz; m[o + 11] = 0;
  m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
}
