// Mappa del mese: funzione pura del seme. Il villaggio al centro è sempre identico.
// Il browser riceve il seme della geografia; la distribuzione dei reperti resta sul server.
import { clamp, fbm2, lerp, Rng, smoothstep, valueNoise2 } from './rng';

export const GENERATOR_VERSION = 1;
/** Metà lato dell'area esplorabile (m). La versione completa del gioco userà 700. */
export const HALF = 120;
export const VILLAGE_R = 25;
const GRID = 160;
export const GRID_N = GRID * 2 + 1;
export { GRID };

export interface Vec2 { x: number; z: number }
export interface Box { x0: number; x1: number; z0: number; z1: number }
export interface Tree { x: number; z: number; s: number; variant: number; rot: number }
export interface Pond { x: number; z: number; r: number; level: number }

// ---------------------------------------------------------------- villaggio (fisso)

export const SPAWN: Vec2 = { x: 0, z: -4 };
export const STATION: Box = { x0: -9, x1: 9, z0: 8, z1: 18 };
export const DUNGEON: Box = { x0: -21, x1: -14, z0: -9, z1: -3 };
export const HOUSES: Box[] = [
  { x0: 13, x1: 19, z0: -12, z1: -7 },
  { x0: 5, x1: 11, z0: -21, z1: -16 },
  { x0: -11, x1: -5, z0: -21, z1: -16 },
];
export const FOUNTAIN = { x: 0, z: 0, r: 1.5 };
export type PlaceId = 'tools' | 'bench' | 'wear' | 'club' | 'ledger' | 'dungeon';
export const PLACES: Record<PlaceId, Vec2> = {
  tools: { x: -5.4, z: 14 },
  bench: { x: -7, z: 10 },
  wear: { x: 5.4, z: 14 },
  club: { x: 7, z: 10 },
  ledger: { x: 0, z: 16 },
  dungeon: { x: -13.2, z: -6 },
};
export const PLACE_REACH = 2.4;
const WALL = 0.3;
export const COLLIDERS: Box[] = [
  { x0: STATION.x0, x1: STATION.x0 + WALL, z0: STATION.z0, z1: STATION.z1 },
  { x0: STATION.x1 - WALL, x1: STATION.x1, z0: STATION.z0, z1: STATION.z1 },
  { x0: STATION.x0, x1: STATION.x1, z0: STATION.z1 - WALL, z1: STATION.z1 },
  { x0: STATION.x0, x1: -2.6, z0: STATION.z0, z1: STATION.z0 + WALL },
  { x0: 2.6, x1: STATION.x1, z0: STATION.z0, z1: STATION.z0 + WALL },
  { x0: -8, x1: -2.8, z0: 15.1, z1: 15.9 }, // bancone strumenti
  { x0: 2.8, x1: 8, z0: 15.1, z1: 15.9 }, // bancone abiti
  { x0: -8.7, x1: -7.7, z0: 9, z1: 11.4 }, // banco di prova
  { x0: 7.8, x1: 8.7, z0: 9, z1: 11.4 }, // angolo Club
  { x0: -1.2, x1: 1.2, z0: 17, z1: 17.7 }, // inventario pubblico
  DUNGEON, ...HOUSES,
];
/** Uscite del villaggio da cui partono i sentieri. */
const GATES: Vec2[] = [{ x: 0, z: -24 }, { x: 24, z: 2 }, { x: -24, z: 4 }, { x: 14, z: 20 }];

// ---------------------------------------------------------------- mappa

export interface World {
  seed: number;
  heights: Float32Array;
  paths: Vec2[][];
  ponds: Pond[];
  trees: Tree[];
  rocks: Tree[];
  /** celle da 1 m raggiungibili a piedi dal villaggio */
  walkable: Uint8Array;
}

const cell = (v: number): number => clamp(Math.round(v) + GRID, 0, GRID_N - 1);

function pathDistance(paths: Vec2[][], x: number, z: number): number {
  let best = Infinity;
  for (const p of paths)
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    }
  return best;
}

/** Sentieri vicini, su griglia da 1 m: 0 = centro del sentiero. */
export function buildPathField(w: Pick<World, 'paths'>): Float32Array {
  const f = new Float32Array(GRID_N * GRID_N);
  for (let j = 0; j < GRID_N; j++) for (let i = 0; i < GRID_N; i++) f[j * GRID_N + i] = pathDistance(w.paths, i - GRID, j - GRID);
  return f;
}

let last: World | undefined;
/** Il mondo è immutabile: chiedere di nuovo lo stesso seme non lo ricalcola. */
export function generateWorld(seed: number): World {
  if (last?.seed !== seed) last = build(seed);
  return last;
}

function build(seed: number): World {
  // sequenze separate per geografia e vegetazione
  const geo = new Rng(`dc:v${GENERATOR_VERSION}:${seed}:geo`);
  const veg = new Rng(`dc:v${GENERATOR_VERSION}:${seed}:veg`);
  const salt = geo.int(1, 1e6);

  const paths: Vec2[][] = GATES.map((g) => {
    const pts: Vec2[] = [{ x: g.x * 0.55, z: g.z * 0.55 }, g];
    let a = Math.atan2(g.z, g.x) + geo.range(-0.25, 0.25), x = g.x, z = g.z;
    while (Math.max(Math.abs(x), Math.abs(z)) < HALF - 14) {
      a += geo.range(-0.45, 0.45);
      // non torna indietro verso il villaggio
      const out = Math.atan2(z, x);
      a = out + clamp(Math.atan2(Math.sin(a - out), Math.cos(a - out)), -1, 1);
      x += Math.cos(a) * 9; z += Math.sin(a) * 9;
      pts.push({ x, z });
    }
    return pts;
  });
  // un raccordo tra due sentieri, diverso ogni mese
  const [p, q] = geo.shuffle([0, 1, 2, 3]);
  const from = paths[p][Math.min(6, paths[p].length - 1)], to = paths[q][Math.min(6, paths[q].length - 1)];
  if (Math.hypot((from.x + to.x) / 2, (from.z + to.z) / 2) > VILLAGE_R + 8) paths.push([from, to]);

  const ponds: Pond[] = [];
  for (let k = 0; k < 40 && ponds.length < 3; k++) {
    const a = geo.range(0, Math.PI * 2), d = geo.range(45, 95), r = geo.range(5, 10);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (pathDistance(paths, x, z) < r + 6 || ponds.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 12)) continue;
    ponds.push({ x, z, r, level: 0 });
  }

  const natural = (x: number, z: number): number => {
    let h = (fbm2(x / 85 + 31.7, z / 85 - 12.3, salt, 4) - 0.5) * 17;
    h += (valueNoise2(x / 11, z / 11, salt + 313) - 0.5) * 0.7;
    // pendii ai margini della mappa
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m > HALF - 12) h += ((m - (HALF - 12)) / 12) ** 1.5 * 3.2 * (0.8 + 0.5 * valueNoise2(x / 25, z / 25, salt + 71));
    return h * smoothstep(VILLAGE_R + 1, VILLAGE_R + 24, Math.hypot(x, z));
  };
  for (const o of ponds) o.level = natural(o.x, o.z) - 0.35;
  const heights = new Float32Array(GRID_N * GRID_N);
  for (let j = 0; j < GRID_N; j++)
    for (let i = 0; i < GRID_N; i++) {
      const x = i - GRID, z = j - GRID;
      let h = natural(x, z);
      for (const o of ponds) {
        const d = Math.hypot(x - o.x, z - o.z) / o.r;
        if (d < 2) h = d < 1 ? o.level + 0.25 - 1.5 * smoothstep(1, 0.5, d) : lerp(h, o.level + 0.25, smoothstep(2, 1, d));
      }
      heights[j * GRID_N + i] = h;
    }

  const pathF = buildPathField({ paths });
  const trees: Tree[] = [], rocks: Tree[] = [];
  const STEP = 4.2, n = Math.floor((GRID - 6) / STEP);
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      const x = (i + veg.range(-0.4, 0.4)) * STEP, z = (j + veg.range(-0.4, 0.4)) * STEP;
      const roll = veg.next(), s = veg.range(0.6, 1.05), rot = veg.range(0, 6.283), v = veg.next();
      if (Math.hypot(x, z) < VILLAGE_R + 5) continue;
      if (pathF[cell(z) * GRID_N + cell(x)] < 2.4 || ponds.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.5)) continue;
      const m = Math.max(Math.abs(x), Math.abs(z));
      const wood = Math.max(smoothstep(0.42, 0.62, fbm2(x / 48 + 7.7, z / 48 - 3.1, salt + 19, 3)) * 0.75, smoothstep(HALF - 8, HALF + 4, m)) + 0.03;
      if (roll < wood) trees.push({ x, z, s, rot, variant: v < 0.36 ? 0 : v < 0.6 ? 1 : v < 0.75 ? 2 : v < 0.84 ? 3 : v < 0.97 ? 4 : 5 });
      else if (roll > 0.975) rocks.push({ x, z, s: 0.4 + v * 0.9, rot, variant: 0 });
    }

  const w: World = { seed, heights, paths, ponds, trees, rocks, walkable: new Uint8Array(GRID_N * GRID_N) };
  floodWalkable(w);
  return w;
}

export function heightAt(w: World, x: number, z: number): number {
  const fx = clamp(x + GRID, 0, GRID_N - 1.001), fz = clamp(z + GRID, 0, GRID_N - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * GRID_N + i, h = w.heights;
  return h[k] + (h[k + 1] - h[k]) * tx + (h[k + GRID_N] - h[k]) * tz + (h[k] - h[k + 1] - h[k + GRID_N] + h[k + GRID_N + 1]) * tx * tz;
}

export const inWater = (w: World, x: number, z: number): boolean => w.ponds.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 0.98);

/** Mineralizzazione del suolo, 0..1. Due terreni: terra bruna di bosco e terra rossa ferrosa. */
export function mineralAt(w: World, x: number, z: number): number {
  return lerp(0.12, 0.8, smoothstep(0.47, 0.53, valueNoise2(x / 34 + 0.5, z / 34 + 0.5, (w.seed ^ 0x51a7) | 0)));
}
export type Soil = 'brown' | 'red';
export const soilAt = (w: World, x: number, z: number): Soil => (mineralAt(w, x, z) > 0.46 ? 'red' : 'brown');

export const inVillage = (x: number, z: number): boolean => Math.hypot(x, z) < VILLAGE_R + 1;

function blocked(w: World, x: number, z: number): boolean {
  return Math.max(Math.abs(x), Math.abs(z)) > HALF || inWater(w, x, z)
    || COLLIDERS.some((b) => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3);
}

function floodWalkable(w: World): void {
  const queue = [cell(SPAWN.z) * GRID_N + cell(SPAWN.x)];
  w.walkable[queue[0]] = 1;
  while (queue.length) {
    const k = queue.pop()!;
    for (const o of [k - 1, k + 1, k - GRID_N, k + GRID_N]) {
      if (o < 0 || o >= w.walkable.length || w.walkable[o]) continue;
      if (blocked(w, (o % GRID_N) - GRID, Math.floor(o / GRID_N) - GRID) || Math.abs(w.heights[o] - w.heights[k]) > 1.1) continue;
      w.walkable[o] = 1;
      queue.push(o);
    }
  }
}

/** Si può scavare qui? Esclude villaggio, acqua, radici, massi e punti irraggiungibili. */
export function diggable(w: World, x: number, z: number, trees: TreeIndex): boolean {
  if (inVillage(x, z) || Math.max(Math.abs(x), Math.abs(z)) > HALF - 1.5 || inWater(w, x, z)) return false;
  if (!w.walkable[cell(z) * GRID_N + cell(x)]) return false;
  return !trees.near(x, z, 1.2).some((t) => Math.hypot(t.x - x, t.z - z) < (t.rock ? t.s * 1.05 : 0.45));
}

/** Tronchi e massi per celle da 4 m: collisioni e divieti di scavo. */
export class TreeIndex {
  private cells = new Map<number, { x: number; z: number; s: number; rock: boolean }[]>();
  constructor(w: World) {
    for (const t of w.trees) this.add({ x: t.x, z: t.z, s: t.s, rock: false });
    for (const t of w.rocks) this.add({ x: t.x, z: t.z, s: t.s, rock: true });
  }
  private key(i: number, j: number): number { return (j + 500) * 1000 + i + 500; }
  private add(t: { x: number; z: number; s: number; rock: boolean }): void {
    const k = this.key(Math.floor(t.x / 4), Math.floor(t.z / 4));
    const l = this.cells.get(k);
    if (l) l.push(t); else this.cells.set(k, [t]);
  }
  near(x: number, z: number, r: number): { x: number; z: number; s: number; rock: boolean }[] {
    const out = [];
    for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++)
      for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) out.push(...(this.cells.get(this.key(i, j)) ?? []));
    return out;
  }
}

/** Sposta un personaggio fuori da muri, tronchi, fontana e acqua. */
export function collide(w: World, trees: TreeIndex, x: number, z: number, r = 0.3): Vec2 {
  x = clamp(x, -HALF + 1, HALF - 1); z = clamp(z, -HALF + 1, HALF - 1);
  const round = (cx: number, cz: number, cr: number) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1e-6;
    if (d < cr + r) { x = cx + (dx / d) * (cr + r); z = cz + (dz / d) * (cr + r); }
  };
  for (const t of trees.near(x, z, 2)) round(t.x, t.z, t.rock ? t.s * 0.75 : 0.25);
  for (const p of w.ponds) round(p.x, p.z, p.r - 0.3);
  round(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r);
  for (const b of COLLIDERS) {
    const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1);
    if (px === x && pz === z) {
      const m = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z);
      if (m === x - b.x0) x = b.x0 - r; else if (m === b.x1 - x) x = b.x1 + r; else if (m === z - b.z0) z = b.z0 - r; else z = b.z1 + r;
    } else {
      const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d < r) { x = px + (dx / d) * r; z = pz + (dz / d) * r; }
    }
  }
  return { x, z };
}
