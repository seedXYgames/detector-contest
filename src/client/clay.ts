// Scultura procedurale: forme morbide fuse fra loro (campi di distanza) trasformate in una superficie liscia.
import { Geo, type V3 } from './geo';

type Field = (x: number, y: number, z: number) => number;
interface Op { f: Field; k: number; /** 1 = aggiunge, -1 = scava, 0 = deforma */ way: 1 | -1 | 0 }
export interface Surface { pos: number[]; nor: number[]; idx: number[] }

const smin = (a: number, b: number, k: number): number => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const ellipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Field => (x, y, z) => {
  const X = (x - cx) / rx, Y = (y - cy) / ry, Z = (z - cz) / rz, a = Math.sqrt(X * X + Y * Y + Z * Z);
  if (a < 1e-4) return -Math.min(rx, ry, rz);
  return (a * (a - 1)) / Math.sqrt((X / rx) ** 2 + (Y / ry) ** 2 + (Z / rz) ** 2);
};
const capsule = (a: V3, b: V3, ra: number, rb: number): Field => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l = bx * bx + by * by + bz * bz || 1e-9;
  return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / l)), dx = px - bx * h, dy = py - by * h, dz = pz - bz * h; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h); };
};

export class Clay {
  private ops: Op[] = [];
  private lo: V3 = [1e9, 1e9, 1e9]; private hi: V3 = [-1e9, -1e9, -1e9];
  private grow(x: number, y: number, z: number, rx: number, ry = rx, rz = rx): void {
    const c = [x, y, z], r = [rx, ry, rz];
    for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], c[i] - r[i]); this.hi[i] = Math.max(this.hi[i], c[i] + r[i]); }
  }
  ell(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, k = 0): this { this.grow(cx, cy, cz, rx, ry, rz); this.ops.push({ f: ellipsoid(cx, cy, cz, rx, ry, rz), k, way: 1 }); return this; }
  cap(a: V3, b: V3, ra: number, rb = ra, k = 0): this { this.grow(...a, ra); this.grow(...b, rb); this.ops.push({ f: capsule(a, b, ra, rb), k, way: 1 }); return this; }
  /** Serie di capsule lungo una linea. */
  path(pts: V3[], r0: number, r1 = r0, k = 0.02): this { const n = pts.length - 1; for (let i = 0; i < n; i++) this.cap(pts[i], pts[i + 1], r0 + ((r1 - r0) * i) / n, r0 + ((r1 - r0) * (i + 1)) / n, k); return this; }
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, r: number, k = 0): this {
    this.grow(cx, cy, cz, sx / 2, sy / 2, sz / 2);
    const hx = sx / 2 - r, hy = sy / 2 - r, hz = sz / 2 - r;
    this.ops.push({ f: (x, y, z) => { const X = Math.abs(x - cx) - hx, Y = Math.abs(y - cy) - hy, Z = Math.abs(z - cz) - hz; return Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(Math.max(X, Y, Z), 0) - r; }, k, way: 1 });
    return this;
  }
  carve(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, k = 0.01): this { this.ops.push({ f: ellipsoid(cx, cy, cz, rx, ry, rz), k, way: -1 }); return this; }
  /** Toglie tutto ciò che sta dalla parte in cui `f` è negativa. */
  slice(f: Field, k = 0.004): this { this.ops.push({ f, k, way: -1 }); return this; }
  above(y0: number, k = 0.004): this { this.lo[1] = Math.max(this.lo[1], y0 - 0.01); return this.slice((_x, y) => y - y0, k); }
  below(y0: number, k = 0.004): this { this.hi[1] = Math.min(this.hi[1], y0 + 0.01); return this.slice((_x, y) => y0 - y, k); }
  /** Pieghe, ciocche, coste: `f` aggiunge o toglie spessore. */
  warp(f: Field): this { this.ops.push({ f, k: 0, way: 0 }); return this; }

  at(x: number, y: number, z: number): number {
    let d = 1e3;
    for (const o of this.ops) { const v = o.f(x, y, z); d = o.way === 1 ? smin(d, v, o.k) : o.way ? -smin(-d, v, o.k) : d - v; }
    return d;
  }
  /** Profondità della superficie guardando da davanti (+z). */
  front(x: number, y: number, from = this.hi[2] + 0.02): number { let z = from; for (let i = 0; i < 80; i++) { const d = this.at(x, y, z); if (d < 0.0006) break; z -= Math.max(0.0015, d * 0.7); } return z; }
  near(x: number, y: number, z: number, m: number): boolean { return x > this.lo[0] - m && x < this.hi[0] + m && y > this.lo[1] - m && y < this.hi[1] + m && z > this.lo[2] - m && z < this.hi[2] + m; }

  mesh(h: number): Surface {
    const B = 4, o = this.lo.map((v) => v - 2.5 * h), n = this.hi.map((v, i) => Math.ceil((v + 2.5 * h - o[i]) / h / B) * B + 1), [nx, ny, nz] = n, at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const V = new Float32Array(nx * ny * nz).fill(1), S = V.length ? 1 : 0;
    // lontano dalla superficie basta il segno
    for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
      const c = this.at(o[0] + (i + 2) * h, o[1] + (j + 2) * h, o[2] + (k + 2) * h), skip = Math.abs(c) > h * B * 1.55;
      for (let c2 = k; c2 <= k + B; c2++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) {
        const q = at(a, b, c2);
        if (V[q] !== 1) continue;
        V[q] = skip ? (c < 0 ? -0.999 : 1) : this.at(o[0] + a * h, o[1] + b * h, o[2] + c2 * h);
      }
    }
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], cell = new Int32Array(V.length).fill(-1);
    if (!S) return { pos, nor, idx };
    const G = (x: number, y: number, z: number): V3 => { const e = 0.0012, a = this.at(x + e, y - e, z - e), b = this.at(x - e, y - e, z + e), c = this.at(x - e, y + e, z - e), d = this.at(x + e, y + e, z + e), X = a - b - c + d, Y = -a - b + c + d, Z = -a + b - c + d, l = Math.hypot(X, Y, Z) || 1; return [X / l, Y / l, Z / l]; };
    const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2]), edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v8 = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0;
      for (let c = 0; c < 8; c++) { const p = corner[c]; v8[c] = V[at(i + p[0], j + p[1], k + p[2])]; if (v8[c] < 0) m |= 1 << c; }
      if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, w = 0;
      for (const [a, b] of edges) if (((m >> a) & 1) !== ((m >> b) & 1)) { const t = v8[a] / (v8[a] - v8[b]), p = corner[a], q = corner[b]; x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; w++; }
      x = o[0] + (i + x / w) * h; y = o[1] + (j + y / w) * h; z = o[2] + (k + z / w) * h;
      let g = G(x, y, z);
      for (let s = 0; s < 2; s++) { const d = Math.max(-h * 0.45, Math.min(h * 0.45, this.at(x, y, z))); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
      g = G(x, y, z);
      cell[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(...g);
    }
    const step = [1, nx, nx * ny];
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const q = at(i, j, k), s = V[q] < 0;
      for (let a = 0; a < 3; a++) if (s !== V[q + step[a]] < 0) {
        const u = step[(a + 1) % 3], v = step[(a + 2) % 3], A = cell[q], b = cell[q - u], c = cell[q - u - v], d = cell[q - v];
        if (A < 0 || b < 0 || c < 0 || d < 0) continue;
        if (s) idx.push(A, c, b, A, d, c); else idx.push(A, b, c, A, c, d);
      }
    }
    return { pos, nor, idx };
  }
}

/** Finiture dei personaggi, lette da `Coat`. */
export const enum Stuff { Plain = -1, Skin, Cloth, Knit, Denim, Leather, Hair, Gloss, Metal, Fur, /** metallo che brilla, un valore per grado */ Shine, Shine7, Shine8, Shine9, /** cristallo acceso */ Gem, /** ferro degli attrezzi: come `Plain`, ma graffiato */ Iron }

/** Come `Geo`, ma ogni primitiva nasce smussata e con le normali morbide. */
export class Soft extends Geo {
  stuff: Stuff = Stuff.Plain;
  private clays: { c: Clay; inv: number[] }[] = [];
  constructor(seed = 1, readonly low = false) { super(seed); this.jit = 0; this.segs = low ? 12 : 26; }
  /** Grado del luccichio: metalli e cuoi diventano lucenti. */
  glow = 0;
  of(s: Stuff): this { this.stuff = this.glow && (s === Stuff.Metal || s === Stuff.Leather) ? Stuff.Shine + this.glow - 1 : s; return this; }
  protected override c3(hex: number): V3 { const c = super.c3(hex); this.skin = this.stuff < 0 ? (this.irons.has(hex) ? (Stuff.Iron + 1) / 16 : 1) : (this.stuff + 1) / 16; return c; }
  private irons = new Set<number>();
  override iron(...hexes: number[]): this { for (const h of hexes) this.irons.add(h); return this; }

  private emit(s: Surface, hex: number, tint?: (i: number) => number): void {
    const m = this.m, c = this.c3(hex), base = this.pos.length / 3, P = s.pos, N = s.nor;
    const C = [m[4] * m[8] - m[5] * m[7], m[5] * m[6] - m[3] * m[8], m[3] * m[7] - m[4] * m[6], m[2] * m[7] - m[1] * m[8], m[0] * m[8] - m[2] * m[6], m[1] * m[6] - m[0] * m[7], m[1] * m[5] - m[2] * m[4], m[2] * m[3] - m[0] * m[5], m[0] * m[4] - m[1] * m[3]];
    const flip = m[0] * C[0] + m[1] * C[1] + m[2] * C[2] < 0 ? -1 : 1;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], d = N[i + 2];
      this.pos.push(m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]);
      const u = (C[0] * a + C[1] * b + C[2] * d) * flip, v = (C[3] * a + C[4] * b + C[5] * d) * flip, w = (C[6] * a + C[7] * b + C[8] * d) * flip, l = Math.hypot(u, v, w) || 1;
      this.nor.push(u / l, v / l, w / l);
      const k = tint ? tint(i / 3) : 1; this.col.push(c[0] * k, c[1] * k, c[2] * k, this.skin);
    }
    const Q = this.pos, R = this.nor;
    for (let i = 0; i < s.idx.length; i += 3) {
      const a = base + s.idx[i], b = base + s.idx[i + 1], d = base + s.idx[i + 2];
      const ux = Q[d * 3] - Q[a * 3], uy = Q[d * 3 + 1] - Q[a * 3 + 1], uz = Q[d * 3 + 2] - Q[a * 3 + 2], vx = Q[b * 3] - Q[a * 3], vy = Q[b * 3 + 1] - Q[a * 3 + 1], vz = Q[b * 3 + 2] - Q[a * 3 + 2];
      const k = (uy * vz - uz * vy) * (R[a * 3] + R[b * 3] + R[d * 3]) + (uz * vx - ux * vz) * (R[a * 3 + 1] + R[b * 3 + 1] + R[d * 3 + 1]) + (ux * vy - uy * vx) * (R[a * 3 + 2] + R[b * 3 + 2] + R[d * 3 + 2]);
      if (k >= 0) this.idx.push(a, b, d); else this.idx.push(a, d, b);
    }
  }
  /** Aggiunge una superficie già pronta. */
  sheet(s: Surface, hex: number): this { this.emit(s, hex); return this; }
  /** Aggiunge una scultura; `cell` = finezza in metri. */
  clay(c: Clay, hex: number, cell = 0.013): this {
    this.emit(c.mesh(cell * (this.low ? 2.6 : cell > 0.01 ? 1.32 : 1.15)), hex);
    const m = this.m, C = [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]], det = m[0] * C[0] + m[1] * C[3] + m[2] * C[6];
    this.clays.push({ c, inv: [...C.map((v) => v / det), m[9], m[10], m[11]] });
    return this;
  }
  /** Ombra di contatto: dove due forme si toccano il colore scurisce. */
  shade(strength = 0.62): this {
    const P = this.pos, N = this.nor, steps = this.low ? [0.035] : [0.016, 0.05];
    for (let i = 0; i < P.length; i += 3) {
      let o = 0;
      for (const h of steps) {
        const x = P[i] + N[i] * h, y = P[i + 1] + N[i + 1] * h, z = P[i + 2] + N[i + 2] * h; let d = h;
        for (const { c, inv: v } of this.clays) { const a = x - v[9], b = y - v[10], e = z - v[11], X = v[0] * a + v[1] * b + v[2] * e, Y = v[3] * a + v[4] * b + v[5] * e, Z = v[6] * a + v[7] * b + v[8] * e; if (c.near(X, Y, Z, h)) d = Math.min(d, c.at(X, Y, Z)); }
        o += Math.min(1, Math.max(0, (h - d) / h)) / steps.length;
      }
      const k = 1 - strength * o * o * (1.6 - 0.6 * o), q = (i / 3) * 4;
      this.col[q] *= k; this.col[q + 1] *= k * (0.98 + 0.02 * k); this.col[q + 2] *= k;
    }
    return this;
  }

  /** Solido di rotazione attorno a y: profilo [raggio, altezza] dal basso; `bend` sposta i punti. */
  lathe(profile: [number, number][], hex: number, segs = this.segs, bend?: (x: number, y: number, z: number, r: number) => V3): this {
    const s: Surface = { pos: [], nor: [], idx: [] }, n = profile.length;
    const pt = (i: number, a: number): V3 => { const [r, y] = profile[i], p: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]; return bend ? bend(...p, r) : p; };
    for (let i = 0; i < n; i++) for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2, p = pt(i, a), lo = pt(Math.max(0, i - 1), a), hi = pt(Math.min(n - 1, i + 1), a), f = pt(i, a + 0.01), g = pt(i, a - 0.01);
      const ux = hi[0] - lo[0], uy = hi[1] - lo[1], uz = hi[2] - lo[2]; let vx = f[0] - g[0], vy = f[1] - g[1], vz = f[2] - g[2];
      if (Math.hypot(vx, vy, vz) < 1e-7) { vx = -Math.sin(a); vy = 0; vz = Math.cos(a); }
      const l0 = Math.hypot(vx, vy, vz); vx /= l0; vy /= l0; vz /= l0;
      let X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx; const l = -(Math.hypot(X, Y, Z) || 1); X /= l; Y /= l; Z /= l;
      if (profile[i][0] < 1e-6) { X = Z = 0; Y = i ? -1 : 1; } // sotto si salva cambiato di segno
      s.pos.push(...p); s.nor.push(-X, -Y, -Z);
    }
    // verso l'esterno: il profilo sale, quindi basta controllare un punto di mezza altezza
    const m = Math.floor(n / 2) * (segs + 1) * 3, rm = profile[Math.floor(n / 2)][0]; let out = 0;
    for (let i = 0; i < s.pos.length; i += 3) out += (s.pos[i] * s.nor[i] + s.pos[i + 2] * s.nor[i + 2]) * (rm || 1); void m;
    if (out < 0) for (let i = 0; i < s.nor.length; i++) if (profile[Math.floor(i / 3 / (segs + 1))][0] >= 1e-6) s.nor[i] = -s.nor[i];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; if (profile[i][0] > 1e-6) s.idx.push(a, b, a + 1); if (profile[i + 1][0] > 1e-6) s.idx.push(a + 1, b, b + 1); }
    this.emit(s, hex); return this;
  }
  override cyl(cx: number, cy: number, cz: number, r0: number, r1: number, h: number, hex: number, axis: 'x' | 'y' | 'z' = 'y', segs = this.segs): this {
    this.push().tr(cx, cy, cz);
    if (axis === 'x') this.rz(-Math.PI / 2); else if (axis === 'z') this.rx(Math.PI / 2);
    const n = Math.min(segs === 8 ? this.segs : Math.max(segs, 12), Math.max(r0, r1) < 0.045 ? 10 : 99), fine = !this.low && Math.max(r0, r1) > 0.045, y = h / 2, b = Math.min(h * 0.3, Math.max(r0, r1) * 0.22, 0.014), p = (r: number, t: number, s: number): [number, number][] => r < 1e-3 ? [[0, s * y]] : [[0, s * y], [Math.max(0, r - b), s * y], ...(fine ? [[r - b * (1 - Math.sin(t)), s * (y - b * (1 - Math.cos(t)))]] as [number, number][] : []), [r, s * (y - b)]];
    this.lathe([...p(r0, 0.785, -1), ...p(r1, 0.785, 1).reverse()], hex, n);
    return this.pop();
  }
  override sphere(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, hex: number, segs = 7, rings = 5): this {
    const r = Math.max(rx, ry, rz), k = this.low ? 1 : 2, a = Math.max(r < 0.03 ? 10 : 14, segs * k), b = Math.max(r < 0.03 ? 7 : 9, rings * k), s: Surface = { pos: [], nor: [], idx: [] };
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const th = (i / a) * Math.PI * 2, ph = (j / b) * Math.PI, X = Math.cos(th) * Math.sin(ph), Y = Math.cos(ph), Z = Math.sin(th) * Math.sin(ph), l = Math.hypot(X / rx, Y / ry, Z / rz); s.pos.push(cx + X * rx, cy + Y * ry, cz + Z * rz); s.nor.push(X / rx / l, Y / ry / l, Z / rz / l); }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const p = j * (a + 1) + i, q = p + a + 1; if (j) s.idx.push(p, q, p + 1); if (j < b - 1) s.idx.push(p + 1, q, q + 1); }
    this.emit(s, hex); return this;
  }
  override box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, hex: number): this {
    const H = [sx / 2, sy / 2, sz / 2], r = Math.min(0.3 * Math.min(sx, sy, sz), 0.016), s: Surface = { pos: [], nor: [], idx: [] }, C = [cx, cy, cz];
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, base = s.pos.length / 3, stops = (h: number) => [-h + r * 0.3, -h + r, h - r, h - r * 0.3];
      for (const a of stops(H[u])) for (const b of stops(H[v])) {
        const q = [0, 0, 0]; q[ax] = sg * H[ax]; q[u] = a; q[v] = b;
        const c = q.map((t, i) => Math.max(-H[i] + r, Math.min(H[i] - r, t))), d = q.map((t, i) => t - c[i]), l = Math.hypot(d[0], d[1], d[2]) || 1;
        for (let i = 0; i < 3; i++) { s.pos.push(C[i] + c[i] + (d[i] / l) * r); s.nor.push(d[i] / l); }
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const p = base + i * 4 + j; s.idx.push(p, p + 1, p + 4, p + 1, p + 5, p + 4); }
    }
    this.emit(s, hex); return this;
  }
  override beam(a: V3, b: V3, w: number, hex: number, h = w): this {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz); if (l < 1e-6) return this;
    dx /= l; dy /= l; dz /= l;
    const up: V3 = Math.abs(dy) > 0.97 ? [1, 0, 0] : [0, 1, 0]; let sx = up[1] * dz - up[2] * dy, sy = up[2] * dx - up[0] * dz, sz = up[0] * dy - up[1] * dx; const n = Math.hypot(sx, sy, sz); sx /= n; sy /= n; sz /= n;
    const ux = dy * sz - dz * sy, uy = dz * sx - dx * sz, uz = dx * sy - dy * sx, save = this.m;
    this.push().tr((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    const m = this.m, R = [sx, ux, dx, sy, uy, dy, sz, uz, dz], q = m.slice();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) q[i * 3 + j] = m[i * 3] * R[j] + m[i * 3 + 1] * R[3 + j] + m[i * 3 + 2] * R[6 + j];
    this.m = q; this.box(0, 0, 0, w, h, l, hex); void save;
    return this.pop();
  }
  /** Tubo a sezione tonda lungo una linea spezzata. */
  tube(pts: V3[], r: number, hex: number, sides = this.low ? 5 : 8, flat = 1): this {
    const s: Surface = { pos: [], nor: [], idx: [] }, n = pts.length; let ref: V3 = [0.13, 0.98, 0.09];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
      let u: V3 = [ref[1] * d[2] - ref[2] * d[1], ref[2] * d[0] - ref[0] * d[2], ref[0] * d[1] - ref[1] * d[0]]; const k = Math.hypot(...u) || 1; u = [u[0] / k, u[1] / k, u[2] / k];
      const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; ref = v;
      for (let j = 0; j <= sides; j++) { const t = (j / sides) * Math.PI * 2, c = Math.cos(t), e = Math.sin(t) * flat; for (let q = 0; q < 3; q++) s.pos.push(pts[i][q] + (u[q] * c + v[q] * e) * r); for (let q = 0; q < 3; q++) s.nor.push(u[q] * c + v[q] * Math.sin(t)); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; s.idx.push(a, b, a + 1, a + 1, b, b + 1); }
    this.emit(s, hex);
    for (const p of [pts[0], pts[n - 1]]) if (Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1], pts[0][2] - pts[n - 1][2]) > r) this.sphere(p[0], p[1], p[2], r, r * Math.max(flat, 0.6), r, hex, 4, 3);
    return this;
  }
  override ring(cx: number, cy: number, cz: number, r: number, th: number, hex: number, n = 10, from = 0, to = Math.PI * 2): this {
    const k = Math.max(n, 8) * (this.low ? 1 : 2); return this.tube(Array.from({ length: k + 1 }, (_, i) => { const a = from + ((to - from) * i) / k; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz] as V3; }), th / 2, hex);
  }
  override frustum(cx: number, cz: number, y0: number, w0: number, d0: number, y1: number, w1: number, d1: number, hex: number, ox = 0, oz = 0): this {
    const thin = Math.min(d0, d1) < 0.09, e = thin ? 0.35 : 0.62, sq = (v: number) => Math.sign(v) * Math.abs(v) ** e, b = Math.min(0.012, Math.min(d0, d1) * 0.3), s: [number, number][] = [[0, 0], [1 - b * 6, 0], [1, b], [1, 0.5], [1, y1 - y0 - b], [1 - b * 6, y1 - y0], [0, y1 - y0]];
    s[3][1] = (y1 - y0) / 2;
    return this.lathe(s, hex, this.segs + 6, (x, y, z, r) => { const l = Math.hypot(x, z) || 1, t = y / (y1 - y0), f = thin ? 1 : 1 + 0.03 * Math.cos(6 * Math.atan2(z, x)) * (1 - t); return [cx + ox * t + (sq(x / l) * r * f * (w0 + (w1 - w0) * t)) / 2, y0 + y, cz + oz * t + (sq(z / l) * r * f * (d0 + (d1 - d0) * t)) / 2]; });
  }
}
/** La stessa cosa con meno facce, per chi si vede da lontano. */
export class Rough extends Soft { constructor(seed = 1) { super(seed, true); } }
