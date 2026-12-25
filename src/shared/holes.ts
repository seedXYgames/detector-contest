// Forma delle buche: ogni colpo toglie una calotta di terra. Usata da server (raccolta) e browser (terreno).
import { smoothstep } from './rng';

export interface Scoop { x: number; z: number; r: number; d: number }
export interface HoleShape { x: number; z: number; scoops: Scoop[] }

export const MAX_DEPTH = 0.55;
/** Oltre questa distanza dal centro si apre una buca nuova. */
export const HOLE_REACH = 0.6;

/** Terra rimossa in un punto (m). */
export function dugAt(h: HoleShape, x: number, z: number): number {
  let d = 0;
  for (const s of h.scoops) {
    const r = Math.hypot(x - s.x, z - s.z) / s.r;
    if (r < 1) d += s.d * (1 - smoothstep(0.62, 1, r));
  }
  return Math.min(MAX_DEPTH, d);
}
export function deepest(h: HoleShape): number {
  let d = 0;
  for (const s of h.scoops) d = Math.max(d, dugAt(h, s.x, s.z));
  return d;
}
/** Mucchio di terra accanto alla buca. */
export interface Heap { clod: { x: number; z: number }; scoops: Scoop[] }
/** Quanto è grande il mucchio, secondo la terra tolta. */
export const heapSize = (h: Heap): number => Math.min(1, 0.45 + h.scoops.reduce((a, s) => a + s.r * s.r * s.d, 0) * 45);
/** Zolle attorno alla cupola: centro x, y, z di un mucchio pieno. Hanno tutte i raggi `LUMP`. */
export const LUMPS = Array.from({ length: 9 }, (_, i): [number, number, number] => { const a = i * 2.4, r = 0.14 + (i % 4) * 0.045; return [Math.cos(a) * r, 0.03 + (i % 3) * 0.02, Math.sin(a) * r]; });
export const LUMP = [0.06, 0.05, 0.055] as const;
export const DOME = [0.25, 0.15, 0.23] as const;
const bulge = (x: number, z: number, y: number, r: readonly [number, number, number], k = 1): number => { const d = (x / (r[0] * k)) ** 2 + (z / (r[2] * k)) ** 2; return d < 1 ? y + r[1] * k * Math.sqrt(1 - d) : 0; };
/** Altezza del mucchio in un punto (m), la stessa forma che si vede. */
export function heapAt(h: Heap, x: number, z: number): number {
  const dx = x - h.clod.x, dz = z - h.clod.z;
  if (dx * dx + dz * dz > 0.13) return 0;
  const v = heapSize(h);
  let y = bulge(dx, dz, 0.02, DOME, v);
  for (const l of LUMPS) y = Math.max(y, bulge(dx - l[0] * v, dz - l[2] * v, l[1], LUMP));
  return y;
}
/** Altezza a cui passa la piastra sul mucchio: comincia a salire poco prima di toccarlo, così lo scavalca senza urtarlo. */
export function heapRide(h: Heap, x: number, z: number, load = 0): number {
  const d = Math.hypot(x - h.clod.x, z - h.clod.z);
  if (d > 0.52) return 0;
  const v = heapSize(h);
  return Math.max(heapAt(h, x, z), (0.07 + 0.1 * v + load) * (1 - smoothstep(0.16 * v, 0.22 + 0.3 * v, d)));
}
/** Raggio che contiene tutta la buca, per ricostruire solo il terreno toccato. */
export function extent(h: HoleShape): number {
  let e = 0;
  for (const s of h.scoops) e = Math.max(e, Math.hypot(s.x - h.x, s.z - h.z) + s.r);
  return e;
}
