// Distribuzione sotterranea. Parte da un segreto del server: dal seme della mappa non si ricava nulla.
import { randomBytes } from 'node:crypto';
import { ARENA_SHARE, ARENA_STOCK, DETECTORS, FIND, FINDS, isSunk, type FindType } from '../src/shared/catalog';
import { Rng } from '../src/shared/rng';
import { findGoodPass, IRON_MAX, reachOf, type Target } from '../src/shared/signal';
import { arenaStart, BURY_GAP, diggable, fishable, mineralAt, shoreAt, TreeIndex, type ArenaSize, type World } from '../src/shared/world';

export interface Buried extends Target { id: string }
export type Stock = [FindType, number][];

const SPACING = 1.7;
/** Lato (m) delle zone fra cui si ripartisce ogni fascia: niente grandi vuoti né ammassi. */
const ZONE = 28;
/** Quota di pezzi buoni con un chiodo accanto. */
const NAIL_BESIDE = 0.12;
const nail = FIND.get('iron-nail')!;

export const monthStock = (): Stock => FINDS.filter((f) => !isSunk(f)).map((f) => [f, f.count]);
/** Ferro sul fondo di laghi e torrenti: si recupera solo con il magnete. */
export const waterStock = (): Stock => FINDS.filter(isSunk).map((f) => [f, f.count]);
/** Per un'arena, sempre pari fra i due laghetti. */
export const arenaWater = (size: ArenaSize): Stock => {
  const list = FINDS.filter((f) => isSunk(f) && ['junk', 'common', 'uncommon'].includes(f.rarity)), all = list.reduce((a, f) => a + f.count, 0);
  return list.map((f) => [f, 2 * Math.max(1, Math.round((ARENA_STOCK[size].sunk * f.count) / all / 2))]);
};
/** Sparge i pezzi sul fondo, dove da una riva o da un ponte ci si arriva con la corda. */
export function sink(world: World, stock: Stock, prefix: string, secret: string, existing: Target[] = []): Buried[] {
  const r = new Rng(`dc:sink:${secret}`), cells: [number, number][] = [], out: Target[] = [], { n, grid, half } = world, GAP = 0.8;
  const dry = (x: number, z: number, d: number): boolean => { for (let a = 0; a < 16; a++) { const i = Math.round(x + Math.cos(a / 16 * 6.2832) * d) + grid, j = Math.round(z + Math.sin(a / 16 * 6.2832) * d) + grid; if (world.walkable[j * n + i]) return true; } return false; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (world.shore[j * n + i] > -4) continue;
    const x = i - grid, z = j - grid, s = -shoreAt(world, x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) < half - 2 && s < 7.5 && (dry(x, z, s + 1) || dry(x, z, s + 2))) cells.push([x, z]);
  }
  if (!cells.length) return [];
  const taken = new Map<string, Target[]>(), key = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;
  const add = (t: Target) => { const k = key(t.x, t.z), l = taken.get(k); if (l) l.push(t); else taken.set(k, [t]); };
  const crowded = (x: number, z: number): boolean => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const o of taken.get(key(x + a, z + b)) ?? []) if (Math.hypot(o.x - x, o.z - z) < GAP) return true; return false; };
  existing.forEach(add);
  // nelle arene un pezzo per lato, a turno
  const sides = world.arena ? [cells.filter((c) => c[1] < 0), cells.filter((c) => c[1] >= 0)] : [cells];
  let turn = 0;
  for (const [type, count] of stock) for (let c = 0; c < count; c++) {
    const pool = sides[turn++ % sides.length];
    for (let k = 0; k < 60 && pool.length; k++) {
      const [i, j] = r.pick(pool), x = i + r.range(-0.5, 0.5), z = j + r.range(-0.5, 0.5);
      if (!fishable(world, x, z) || (k < 40 && crowded(x, z))) continue;
      const t = { type: type.key, x, z, depth: type.depth[0], angle: r.range(0, Math.PI), salt: r.int(1, 2 ** 30) };
      add(t); out.push(t); break;
    }
  }
  return r.shuffle(out).map((t, i) => ({ ...t, id: `${prefix}-${String(i + 1).padStart(5, '0')}` }));
}
/** Scorta di un'arena, sempre divisibile fra le due metà del campo. */
export function arenaStock(size: ArenaSize): Stock {
  const { good, junk } = ARENA_STOCK[size], pool = (r: FindType['rarity']) => FINDS.filter((f) => f.rarity === r && !isSunk(f)), out: Stock = [];
  const share = (list: FindType[], n: number) => { const all = list.reduce((a, f) => a + f.count, 0); for (const f of list) out.push([f, 2 * Math.max(1, Math.round((n * f.count) / all / 2))]); };
  for (const [r, q] of Object.entries(ARENA_SHARE)) share(pool(r as FindType['rarity']), good * q!);
  share(pool('junk'), junk);
  return out;
}

/** Punto libero più vicino per un pezzo che si trova sotto o contro un oggetto; null se nei dintorni non ce n'è. */
export function resettle(world: World, trees: TreeIndex, it: Target, taken: (x: number, z: number) => boolean): { x: number; z: number; depth: number } | null {
  for (let k = 1; k < 900; k++) {
    // spirale a passo costante attorno al posto di prima
    const d = 0.3 * Math.sqrt(k), x = it.x + Math.cos(k * 2.39996) * d, z = it.z + Math.sin(k * 2.39996) * d;
    if (diggable(world, x, z, trees, BURY_GAP) && !taken(x, z)) return { x, z, depth: Math.min(it.depth, reachOf(it.type, DETECTORS[DETECTORS.length - 1], mineralAt(world, x, z)) * 0.95) };
  }
  return null;
}

/** Sepolti in più entro `r` metri da un punto: i tesori delle mappe. Può metterne meno del richiesto, se non c'è posto. */
export function scatter(world: World, trees: TreeIndex, at: { x: number; z: number }, r: number, stock: Stock, prefix: string, taken: (x: number, z: number) => boolean): Buried[] {
  const rnd = new Rng(`dc:scatter:${randomBytes(16).toString('hex')}`), best = DETECTORS[DETECTORS.length - 1], out: Buried[] = [];
  for (const [type, count] of stock)
    for (let n = 0; n < count; n++)
      for (let k = 0; k < 300; k++) {
        const a = rnd.range(0, Math.PI * 2), d = Math.sqrt(rnd.next()) * r, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
        if (!diggable(world, x, z, trees, BURY_GAP) || taken(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < SPACING)) continue;
        out.push({ id: `${prefix}-${out.length + 1}`, type: type.key, x, z, depth: Math.min(rnd.range(...type.depth), reachOf(type.key, best, mineralAt(world, x, z)) * 0.95), angle: rnd.range(0, Math.PI), salt: rnd.int(1, 2 ** 30) });
        break;
      }
  return out;
}

export function bury(world: World, stock: Stock, prefix: string, secret: string, existing: Target[] = [], prefer?: (key:string,k:number,free:(x:number,z:number)=>boolean)=>{x:number;z:number}|undefined): Buried[] {
  const r = new Rng(`dc:bury:${secret}`), trees = new TreeIndex(world), best = DETECTORS[DETECTORS.length - 1];
  const out: Target[] = [], cells = new Map<number, Target[]>();
  const key = (i: number, j: number) => (j + 1000) * 4000 + i + 1000;
  const crowded = (x: number, z: number): boolean => {
    const i = Math.floor(x / 2), j = Math.floor(z / 2);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const o of cells.get(key(i + a, j + b)) ?? []) if (Math.hypot(o.x - x, o.z - z) < SPACING) return true;
    return false;
  };
  const add = (t: Target): void => {
    out.push(t);
    const k = key(Math.floor(t.x / 2), Math.floor(t.z / 2)), l = cells.get(k);
    if (l) l.push(t); else cells.set(k, [t]);
  };
  existing.forEach(add); out.length = 0;
  const make = (type: FindType, x: number, z: number): Target => {
    const depth = Math.min(r.range(...type.depth), reachOf(type.key, best, mineralAt(world, x, z)) * 0.95);
    return { type: type.key, x, z, depth, angle: r.range(0, Math.PI), salt: r.int(1, 2 ** 30) };
  };
  /**
   * Alla portata di uno strumento deve esistere una passata che lo faccia riconoscere. Per un pezzo isolato
   * lo garantisce la simulazione (tests/signal.test.ts); con un ferro accanto si controlla caso per caso.
   */
  const readable = (t: Target, all: Target[]): boolean => {
    const mineral = mineralAt(world, t.x, t.z);
    // gli altri modelli sentono qualcosa di intermedio fra questi
    return DETECTORS.filter((m) => ['grillo', 'tasso', 'gufo'].includes(m.key)).every((m) => t.depth >= reachOf(t.type, m, mineral) || findGoodPass(t, all, m, mineral, 'snow') !== null);
  };

  const starts = world.arena ? [arenaStart(world, 0), arenaStart(world, 1)] : [];
  const free = (x: number, z: number) => diggable(world, x, z, trees, BURY_GAP) && !starts.some((s) => Math.hypot(s.x - x, s.z - z) < 5);
  const side = Math.floor((world.half * 2) / ZONE), step = (world.half * 2) / side;
  const zones: { x: number; z: number }[] = [];
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const o = { x: i * step - world.half, z: j * step - world.half };
      let good = 0;
      for (let k = 0; k < 16; k++) if (free(o.x + ((k % 4) + 0.5) * (step / 4), o.z + (Math.floor(k / 4) + 0.5) * (step / 4))) good++;
      if (good >= 3) zones.push(o);
    }
  // nelle arene ogni tipo si divide a metà fra i due lati del campo: stesso valore raggiungibile
  const halves = world.arena ? [zones.filter((o) => o.z + step / 2 < 0), zones.filter((o) => o.z + step / 2 > 0)] : [zones];
  const queues = halves.map(() => [] as { x: number; z: number }[]);
  let turn = 0;
  const spot = (): { x: number; z: number } => {
    const h = turn++ % halves.length;
    for (;;) {
      if (!queues[h].length) queues[h] = r.shuffle([...halves[h]]);
      const o = queues[h].pop()!;
      for (let k = 0; k < 12; k++) {
        const x = o.x + r.range(0, step), z = o.z + r.range(0, step);
        if (free(x, z) && !crowded(x, z) && (halves.length === 1 || z < 0 === (h === 0))) return { x, z };
      }
    }
  };

  let nails = stock.find(([f]) => f === nail)?.[1] ?? 0;
  for (const [type, count] of stock) {
    if (type === nail) continue;
    for (let k = 0; k < count; k++) {
      const { x, z } = prefer?.(type.key,k,(x,z)=>free(x,z)&&!crowded(x,z)) ?? spot(), t = make(type, x, z);
      if (type.id > IRON_MAX && nails > 0 && r.chance(NAIL_BESIDE)) {
        const a = r.range(0, Math.PI * 2), d = r.range(0.11, 0.17), n = make(nail, x + Math.cos(a) * d, z + Math.sin(a) * d);
        if (free(n.x, n.z) && readable(t, [t, n])) { add(n); nails--; }
      }
      add(t);
    }
  }
  while (nails-- > 0) { const { x, z } = spot(); add(make(nail, x, z)); }
  // codici mescolati: l'ordine non deve tradire il tipo
  return r.shuffle(out).map((t, i) => ({ ...t, id: `${prefix}-${String(i + 1).padStart(5, '0')}` }));
}
