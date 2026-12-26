// Sottobosco minuto modellato qui: funghi di otto specie, mensole dei tronchi morti, pigne, ciclamini e rametti. Modulo puro, deterministico.
// Colori per vertice, normali morbide, niente texture: qualche centinaio di triangoli a colonia.
import { Rng } from '../shared/rng';
import type { TreeArrays } from './treeGen';

type C = [number, number, number];
type V = [number, number, number];
/** Punto del profilo di un solido di rivoluzione: raggio, quota, colore. */
type P = [number, number, C];
const hex = (h: number): C => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const blend = (a: C, b: C, t: number): C => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Sprout {
  a: TreeArrays = { pos: [], nor: [], uv: [], col: [], idx: [] };
  constructor(readonly r: Rng) {}
  private v(p: V, n: V, c: C): number {
    const a = this.a, l = Math.hypot(n[0], n[1], n[2]) || 1;
    a.pos.push(p[0], p[1], p[2]); a.nor.push(n[0] / l, n[1] / l, n[2] / l); a.uv.push(0, 0); a.col.push(c[0], c[1], c[2], 1);
    return a.pos.length / 3 - 1;
  }
  /** Triangolo rivolto verso la sua normale media. */
  private tri(i: number, j: number, k: number): void {
    const { pos: p, nor: n, idx } = this.a, e = (a: number, b: number, q: number) => p[b * 3 + q] - p[a * 3 + q];
    const x = e(i, j, 1) * e(i, k, 2) - e(i, j, 2) * e(i, k, 1), y = e(i, j, 2) * e(i, k, 0) - e(i, j, 0) * e(i, k, 2), z = e(i, j, 0) * e(i, k, 1) - e(i, j, 1) * e(i, k, 0);
    const out = x * (n[i * 3] + n[j * 3] + n[k * 3]) + y * (n[i * 3 + 1] + n[j * 3 + 1] + n[k * 3 + 1]) + z * (n[i * 3 + 2] + n[j * 3 + 2] + n[k * 3 + 2]);
    // Babylon è sinistrorso: il fronte è il giro opposto
    if (out > 0) idx.push(i, k, j); else idx.push(i, j, k);
  }
  /** Solido di rivoluzione sull'asse o + y·up, percorso dal basso verso l'alto all'esterno; `wave` increspa l'orlo. */
  turn(o: V, up: V, prof: P[], sides: number, wave = 0, arc = Math.PI * 2, from = 0): void {
    const u: V = Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], l = Math.hypot(up[0], up[1], up[2]), y: V = [up[0] / l, up[1] / l, up[2] / l];
    let x: V = [u[1] * y[2] - u[2] * y[1], u[2] * y[0] - u[0] * y[2], u[0] * y[1] - u[1] * y[0]];
    const m = Math.hypot(x[0], x[1], x[2]); x = [x[0] / m, x[1] / m, x[2] / m];
    const z: V = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], ph = this.r.next() * 6.28;
    const mix = (a: number, b: number, c: number): V => [x[0] * a + y[0] * b + z[0] * c, x[1] * a + y[1] * b + z[1] * c, x[2] * a + y[2] * b + z[2] * c];
    let prev = -1;
    prof.forEach(([r, h, c], i) => {
      const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dr = b[0] - a[0], dh = b[1] - a[1], base = this.a.pos.length / 3;
      for (let j = 0; j <= sides; j++) {
        const t = from + (j / sides) * arc, k = Math.cos(t), s = Math.sin(t), w = 1 + wave * Math.sin(t * 3 + ph) * Math.min(1, r * 14), q = mix(k * r * w, h + wave * 0.35 * r * Math.sin(t * 4 + ph * 2), s * r * w);
        const n = r < 1e-4 ? mix(0, Math.sign(-dr) || 1, 0) : mix(k * dh, -dr, s * dh);
        this.v([o[0] + q[0], o[1] + q[1], o[2] + q[2]], n, c);
      }
      if (prev >= 0) for (let j = 0; j < sides; j++) {
        if (prof[i - 1][0] > 1e-4) this.tri(prev + j, prev + j + 1, base + j);
        if (r > 1e-4) this.tri(prev + j + 1, base + j + 1, base + j);
      }
      prev = base;
    });
  }
  /** Lamina sottile visibile dai due lati: petalo o foglia. */
  leaf(o: V, dir: V, side: V, len: number, wid: number, curl: number, a: C, b: C, shape: number[]): void {
    const n: V = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
    for (const f of [1, -1]) {
      let prev = -1;
      shape.forEach((w, i) => {
        const t = i / (shape.length - 1), base = this.a.pos.length / 3, bend = curl * t * t * len;
        for (const e of [-1, 1]) this.v([0, 1, 2].map((k) => o[k] + dir[k] * t * len + side[k] * e * w * wid + n[k] * (bend + 0.002 * f)) as V, [n[0] * f, n[1] * f, n[2] * f], blend(a, b, t));
        if (prev >= 0) { this.tri(prev, prev + 1, base); this.tri(prev + 1, base + 1, base); }
        prev = base;
      });
    }
  }
}

/** Una specie: cappello e gambo visti di profilo (misure relative all'altezza), colonia, taglia. */
interface Species { cap: number; rim: number; gill: number; stem: number; foot: number; tall: number; wide: number; dome: number; thick: number; bulb: number; n: [number, number]; size: [number, number]; spread: number; warts?: number; ring?: boolean; funnel?: boolean; ball?: boolean; wave?: number }
const LIST: Species[] = [
  // amanita muscaria: rossa a puntini bianchi
  { cap: 0xc4200f, rim: 0xd8421c, gill: 0xf2ead6, stem: 0xf0ead8, foot: 0xd9cfb4, tall: 1, wide: 0.52, dome: 0.3, thick: 0.085, bulb: 1.7, n: [2, 4], size: [0.13, 0.27], spread: 0.3, warts: 0xf6efdf, ring: true },
  // porcino
  { cap: 0x6b3a1a, rim: 0x9a6432, gill: 0xd9c98a, stem: 0xd8bf94, foot: 0xc6a878, tall: 0.8, wide: 0.6, dome: 0.4, thick: 0.17, bulb: 1.45, n: [2, 3], size: [0.14, 0.26], spread: 0.32 },
  // finferlo: imbuto giallo uovo dall'orlo mosso
  { cap: 0xf0a01c, rim: 0xf7b93a, gill: 0xe59a20, stem: 0xe8a636, foot: 0xd9a758, tall: 0.75, wide: 0.5, dome: 0, thick: 0.07, bulb: 0.75, n: [5, 8], size: [0.09, 0.16], spread: 0.34, funnel: true, wave: 0.16 },
  // cortinario viola
  { cap: 0x5b2f86, rim: 0x7d50a6, gill: 0x8a5a9c, stem: 0x9a7cb8, foot: 0x7a5f98, tall: 1, wide: 0.42, dome: 0.24, thick: 0.075, bulb: 1.6, n: [3, 5], size: [0.12, 0.2], spread: 0.28 },
  // vesce: palle bianche
  { cap: 0xf1ece0, rim: 0xe4dbc6, gill: 0xd2c6a8, stem: 0xe2d8c2, foot: 0xcabd9c, tall: 0.8, wide: 0.46, dome: 0, thick: 0.2, bulb: 1, n: [3, 6], size: [0.09, 0.2], spread: 0.3, ball: true },
  // chiodini: cespo fitto color miele
  { cap: 0xb87322, rim: 0xd9a550, gill: 0xe8d6aa, stem: 0xdcc494, foot: 0x8a6236, tall: 1, wide: 0.3, dome: 0.2, thick: 0.045, bulb: 1, n: [9, 13], size: [0.1, 0.19], spread: 0.17, ring: true },
  // mazza di tamburo: ombrello chiaro a scaglie brune
  { cap: 0xcdb48c, rim: 0xe8dcc2, gill: 0xf3ecdb, stem: 0xc9b08a, foot: 0xa88c62, tall: 1.15, wide: 0.52, dome: 0.17, thick: 0.045, bulb: 1.7, n: [1, 3], size: [0.24, 0.36], spread: 0.4, warts: 0x7d5a34, ring: true },
  // strofaria verderame
  { cap: 0x1f7f7a, rim: 0x58b09c, gill: 0x8a8f86, stem: 0xa9d2c2, foot: 0x86b8ac, tall: 1, wide: 0.36, dome: 0.22, thick: 0.05, bulb: 1.1, n: [3, 6], size: [0.1, 0.18], spread: 0.26, ring: true },
];
export const FUNGI = LIST.length;

/** Colonia di una specie, larga mezzo metro: esemplari di età diverse, un po' inclinati verso fuori. */
export function growFungus(k: number): TreeArrays {
  const S = LIST[k], r = new Rng(`dc.fungo.${k}`), g = new Sprout(r), n = Math.round(r.range(S.n[0], S.n[1])), many = n > 8, sides = many ? 7 : 10;
  const cap = hex(S.cap), rim = hex(S.rim), gill = hex(S.gill), stem = hex(S.stem), foot = hex(S.foot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + r.range(-0.4, 0.4), d = n === 1 ? 0 : S.spread * Math.sqrt((i + 0.3) / n) * r.range(0.8, 1.1), H = r.range(S.size[0], S.size[1]) * S.tall, W = H / S.tall;
    const o: V = [Math.cos(a) * d, 0, Math.sin(a) * d], lean = (many ? 0.35 : 0.13) * (d / S.spread), up: V = [Math.cos(a) * lean, 1, Math.sin(a) * lean], R = S.wide * W * r.range(0.85, 1.1), t = S.thick * W;
    const deep = -0.07;
    if (S.ball) { g.turn(o, up, [[R * 0.35, deep, foot], [R * 0.5, R * 0.1, foot], [R * 0.92, R * 0.6, stem], [R, R * 1.05, rim], [R * 0.82, R * 1.55, cap], [R * 0.42, R * 1.86, cap], [0, R * 1.94, rim]], sides, 0.03); continue; }
    if (S.funnel) { g.turn(o, up, [[t * S.bulb, deep, foot], [t, H * 0.3, stem], [t * 1.6, H * 0.55, gill], [R * 0.72, H * 0.86, gill], [R, H, rim], [R * 0.9, H * 1.03, rim], [R * 0.45, H * 0.9, cap], [0, H * 0.76, cap]], sides, S.wave); continue; }
    g.turn(o, up, [[t * S.bulb, deep, foot], [t * S.bulb, H * 0.06, foot], [t * 1.05, H * 0.35, stem], [t * 0.9, H * 0.9, stem]], many ? 5 : 7);
    if (S.ring && !many) g.turn(o, up, [[t * 0.95, H * 0.62, stem], [t * 2.1, H * 0.54, rim], [t * 0.95, H * 0.66, gill]], 8, 0.05);
    // giovani chiusi a cupola, vecchi aperti
    const D = S.dome * W * r.range(0.85, 1.35), y = H * 0.86, at = (f: number): P => { const q = f * Math.PI * 0.5; return [R * Math.cos(q), y + D * Math.sin(q), blend(rim, cap, Math.min(1, f * 2.6))]; };
    g.turn(o, up, [[t * 0.85, y + D * 0.3, gill], [R * 0.93, y - D * 0.04, gill], at(0), at(0.25), at(0.5), at(0.75), [0, y + D, cap]], sides, S.wave ?? 0.02);
    if (S.warts !== undefined) {
      const c = hex(S.warts), L = Math.hypot(up[0], 1, up[2]), Y: V = [up[0] / L, 1 / L, up[2] / L];
      for (let j = 0; j < 13; j++) {
        const f = j ? 0.16 + 0.72 * ((j * 0.618) % 1) : 1, q = f * Math.PI * 0.5, b = j * 2.4 + r.range(-0.3, 0.3), h = y + D * Math.sin(q), c0 = Math.cos(b) * Math.cos(q), s0 = Math.sin(b) * Math.cos(q), w = R * r.range(0.07, 0.12);
        // fuori di un soffio dalla cupola, piatte lungo la sua superficie
        const p: V = [o[0] + Y[0] * h + R * c0, o[1] + Y[1] * h - R * (c0 * up[0] + s0 * up[2]), o[2] + Y[2] * h + R * s0], m: V = [c0 / R, Math.sin(q) / D, s0 / R];
        g.turn(p, m, [[w, -w * 0.25, c], [w * 0.7, w * 0.35, c], [0, w * 0.5, c]], 5);
      }
    }
  }
  return g.a;
}

/** Mensole dei tronchi morti: ventagli sovrapposti che sporgono verso +z, larghi circa una spanna a scala 1. */
export function growShelves(): TreeArrays {
  const r = new Rng('dc.mensole'), g = new Sprout(r), base = hex(0x5a3a22), mid = hex(0xb4682c), edge = hex(0xf0dcb4), under = hex(0xe6d8bc);
  for (const [x, y, s] of [[-0.12, 0.2, 0.14], [0.1, 0.27, 0.17], [0.0, 0.38, 0.12], [0.24, 0.17, 0.1], [-0.25, 0.3, 0.09]])
    g.turn([x, y, 0], [0, 1, 0.08], [[0, -s * 0.35, under], [s * 0.9, -s * 0.06, under], [s, 0, edge], [s * 0.86, s * 0.12, edge], [s * 0.6, s * 0.2, mid], [s * 0.3, s * 0.27, base], [0, s * 0.3, base]], 10, 0.05);
  return g.a;
}

/** Tre pigne cadute, a squame. */
export function growCone(): TreeArrays {
  const r = new Rng('dc.pigna'), g = new Sprout(r), dark = hex(0x4a2c18), light = hex(0x9a6a3c);
  for (const [x, z, a, s] of [[0, 0, 0.4, 1], [0.2, 0.13, 2.3, 0.85], [-0.14, 0.2, 4.4, 0.75]]) {
    const p: P[] = [[0, -0.075 * s, dark]];
    for (let i = 0; i < 6; i++) { const f = (i + 0.5) / 6, w = 0.043 * s * Math.sin(Math.PI * (0.16 + 0.78 * f)), h = (-0.075 + 0.15 * f) * s; p.push([w * 0.62, h - 0.008 * s, dark], [w * 1.12, h + 0.006 * s, light]); }
    p.push([0, 0.085 * s, dark]);
    g.turn([x, 0.036 * s, z], [Math.cos(a), 0.12, Math.sin(a)], p, 8, 0.05);
  }
  return g.a;
}

/** Ciuffo di ciclamini: foglie a cuore screziate e fiori rosa coi petali all'insù. */
export function growCyclamen(): TreeArrays {
  const r = new Rng('dc.ciclamino'), g = new Sprout(r), green = hex(0x2f5a34), pale = hex(0x86a888), stalk = hex(0x7a3a44), pink = hex(0xd8408c), tip = hex(0xf29ac8);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + r.range(-0.2, 0.2), d = r.range(0.03, 0.12), c = Math.cos(a), s = Math.sin(a); g.leaf([c * d, 0.05 + 0.02 * r.next(), s * d], [c, 0.12, s], [-s, 0, c], r.range(0.09, 0.13), 0.055, 0.1, pale, green, [0.45, 1, 0.8, 0.12]); }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.35 + 0.4, d = 0.04 + 0.02 * i, x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.range(0.13, 0.2);
    g.turn([x, 0, z], [0, 1, 0], [[0.005, -0.03, stalk], [0.004, h, stalk]], 4);
    for (let k = 0; k < 5; k++) { const b = k * 1.2566 + i, c = Math.cos(b), s = Math.sin(b); g.leaf([x + c * 0.008, h - 0.008, z + s * 0.008], [c * 0.42, 0.9, s * 0.42], [-s, 0, c], 0.058, 0.017, 0.12, pink, tip, [0.6, 1, 0.75, 0.1]); }
  }
  return g.a;
}

/** Schegge di corteccia e legnetti caduti. */
export function growBranchlet(): TreeArrays {
  const r = new Rng('dc.scheggia'), g = new Sprout(r), bark = hex(0x4c3826), wood = hex(0xa8804e);
  for (let i = 0; i < 5; i++) {
    const a = r.next() * 6.28, d = r.range(0, 0.22), l = r.range(0.1, 0.26), w = r.range(0.008, 0.017), c = Math.cos(a), s = Math.sin(a);
    g.turn([c * d - s * l * 0.5, w * 0.8, s * d - c * l * 0.5], [s, 0.05 * r.next(), c], [[0, 0, wood], [w, 0, wood], [w, 0.004, bark], [w * 0.85, l, bark], [0, l + 0.01, wood]], 5);
  }
  return g.a;
}
