// Distribuzione sotterranea del mese. Parte da un segreto del server: dal seme della mappa non si ricava nulla.
import { DETECTORS, FINDS, type FindType } from '../src/shared/catalog';
import { Rng } from '../src/shared/rng';
import { findGoodPass, IRON_MAX, reachOf, type Target } from '../src/shared/signal';
import { diggable, HALF, mineralAt, TreeIndex, type World } from '../src/shared/world';

export interface Buried extends Target { id: string }

const SPACING = 1.7;
/** Quota di pezzi buoni con un chiodo accanto. */
const NAIL_BESIDE = 0.12;

export function bury(world: World, month: string, secret: string): Buried[] {
  const r = new Rng(`dc:bury:${secret}`);
  const trees = new TreeIndex(world);
  const best = DETECTORS[DETECTORS.length - 1];
  const out: Target[] = [];
  const cells = new Map<string, Target[]>();
  const near = (x: number, z: number): Target[] => {
    const l: Target[] = [], i = Math.floor(x / 2), j = Math.floor(z / 2);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) l.push(...(cells.get(`${i + a},${j + b}`) ?? []));
    return l;
  };
  const add = (t: Target): void => {
    out.push(t);
    const k = `${Math.floor(t.x / 2)},${Math.floor(t.z / 2)}`;
    cells.set(k, [...(cells.get(k) ?? []), t]);
  };
  const make = (type: FindType, x: number, z: number): Target => {
    const mineral = mineralAt(world, x, z);
    const depth = Math.min(r.range(...type.depth), reachOf(type.key, best, mineral) * 0.95);
    return { type: type.key, x, z, depth, angle: r.range(0, Math.PI), salt: r.int(1, 2 ** 30) };
  };
  /** Alla portata di uno strumento deve esistere una passata che lo faccia riconoscere. */
  const readable = (t: Target, all: Target[]): boolean => {
    const mineral = mineralAt(world, t.x, t.z);
    return DETECTORS.every((m) => t.depth >= reachOf(t.type, m, mineral) || findGoodPass(t, all, m, mineral, 'snow') !== null);
  };

  let nails = FINDS.find((f) => f.key === 'iron-nail')!.count;
  const nail = FINDS.find((f) => f.key === 'iron-nail')!;
  const place = (type: FindType): void => {
    for (;;) {
      const x = r.range(-HALF, HALF), z = r.range(-HALF, HALF);
      if (!diggable(world, x, z, trees) || near(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < SPACING)) continue;
      const t = make(type, x, z);
      if (type.id > IRON_MAX && !readable(t, [t])) continue;
      if (type.id > IRON_MAX && nails > 0 && r.chance(NAIL_BESIDE)) {
        const a = r.range(0, Math.PI * 2), d = r.range(0.11, 0.17);
        const n = make(nail, x + Math.cos(a) * d, z + Math.sin(a) * d);
        if (diggable(world, n.x, n.z, trees) && readable(t, [t, n])) { add(n); nails--; }
      }
      add(t);
      return;
    }
  };
  for (const type of FINDS) if (type !== nail) for (let k = 0; k < type.count; k++) place(type);
  while (nails > 0) { nails--; place(nail); }
  // codici mescolati: l'ordine non deve tradire il tipo
  return r.shuffle(out).map((t, i) => ({ ...t, id: `${month}-${String(i + 1).padStart(4, '0')}` }));
}
