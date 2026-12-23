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
/** Raggio che contiene tutta la buca, per ricostruire solo il terreno toccato. */
export function extent(h: HoleShape): number {
  let e = 0;
  for (const s of h.scoops) e = Math.max(e, Math.hypot(s.x - h.x, s.z - h.z) + s.r);
  return e;
}
