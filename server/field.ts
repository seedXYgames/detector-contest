// Un terreno scavabile: reperti, buche e zolle. Lo usano sia la mappa del mese (salvata nell'archivio) sia le arene
// del Dungeon (temporanee, solo in memoria). Le modifiche in memoria avvengono dopo la conferma del salvataggio.
import { findType, isSunk, type DiggerModel } from '../src/shared/catalog';
import { resettle } from './bury';
import { deepest, dugAt, heapRide, HOLE_REACH, MAX_DEPTH, type Scoop } from '../src/shared/holes';
import type { HoleView } from '../src/shared/protocol';
import type { Target } from '../src/shared/signal';
import {coilPlane} from '../src/shared/coil';
import { heightAt, diggable, inVillage, solidGap, TreeIndex, type World } from '../src/shared/world';

/** Rifiuto previsto di una richiesta: il codice viene tradotto dal browser. */
export class Refusal extends Error {}
export const refuse = (code: string): never => { throw new Refusal(code); };

export type ItemState = 'buried' | 'wall' | 'clod' | 'seen' | 'taken';
export interface Item extends Target { id: string; state: ItemState; hole: number | null }
export interface Hole { id: number; x: number; z: number; scoops: Scoop[]; clod: { x: number; z: number }; closedAt: number | null; fadeUntil: number | null }

/** Dove finiscono le modifiche del terreno. */
export interface Store {
  serial?(id:string):string;
  mark?(id:string,type:string):import('../src/shared/lore').Mark|undefined;
  item(it: Item): void;
  /** crea la buca e ne restituisce il numero */
  open(h: Omit<Hole, 'id'>, player: number, at: number): number;
  scoops(h: Hole): void;
  close(h: Hole): void;
  gone(id: number): void;
}
/** Per le arene: nulla sopravvive alla gara. */
export const memoryStore = (): Store => { let n = 0; return { item() {}, open: () => ++n, scoops() {}, close() {}, gone() {} }; };

type Later = (() => void)[];
export interface Show { hole(h: HoleView): void; gone(id: number): void; /** pezzo spostato, o raccolto se `at` manca: serve solo alla modalità god */ item(it: Item, at: { x: number; z: number } | null): void }
const CELL = 4;
const keyOf = (x: number, z: number, size: number): number => (Math.floor(z / size) + 1000) * 4000 + Math.floor(x / size) + 1000;

export class Field {
  readonly trees: TreeIndex;
  readonly items = new Map<string, Item>();
  readonly holes = new Map<number, Hole>();
  private cells = new Map<number, Set<Item>>();
  /** pezzi sul fondo dell'acqua: detector, vanga e pinpointer non li sentono */
  private deep = new Map<number, Set<Item>>();
  private holeCells = new Map<number, Set<Hole>>();

  constructor(readonly world: World, private store: Store, private show: Show, private now: () => number) { this.trees = new TreeIndex(world); }

  addItem(it: Item): void { this.items.set(it.id, it); this.index(it); }
  /** Sposta sotto terra i pezzi finiti sotto un oggetto o contro di esso, dove la piastra non arriva. */
  freeCovered(): number {
    let n = 0;
    for (const it of [...this.items.values()]) {
      if (it.state !== 'buried' || isSunk(findType(it.type)) || diggable(this.world, it.x, it.z, this.trees)) continue;
      const to = resettle(this.world, this.trees, it, (x, z) => this.around(x, z).some((o) => o !== it && Math.hypot(o.x - x, o.z - z) < 1));
      if (!to) continue;
      this.unindex(it);
      const moved: Item = { ...it, ...to };
      this.addItem(moved); this.store.item(moved); n++;
    }
    return n;
  }
  private index(it: Item): void { const at = this.layer(it), k = keyOf(it.x, it.z, 1), c = at.get(k); if (c) c.add(it); else at.set(k, new Set([it])); }
  private layer(it: Item): Map<number, Set<Item>> { return isSunk(findType(it.type)) ? this.deep : this.cells; }
  private unindex(it: Item): void { this.layer(it).get(keyOf(it.x, it.z, 1))?.delete(it); }
  setHole(h: Hole): void {
    this.dropHole(h.id);
    this.holes.set(h.id, h);
    const k = keyOf(h.x, h.z, CELL), c = this.holeCells.get(k);
    if (c) c.add(h); else this.holeCells.set(k, new Set([h]));
  }
  private dropHole(id: number): void { const h = this.holes.get(id); if (h) { this.holes.delete(id); this.holeCells.get(keyOf(h.x, h.z, CELL))?.delete(h); } }

  around(x: number, z: number): Item[] {
    const out: Item[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const it of this.cells.get(keyOf(x + i, z + j, 1)) ?? []) out.push(it);
    return out;
  }
  /** Pezzi sul fondo entro `r` (al massimo 2 m), dal più vicino. */
  sunkNear(x: number, z: number, r: number): { it: Item; d: number }[] {
    const out: { it: Item; d: number }[] = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) for (const it of this.deep.get(keyOf(x + i, z + j, 1)) ?? []) { const d = Math.hypot(it.x - x, it.z - z); if (d <= r) out.push({ it, d }); }
    return out.sort((a, b) => a.d - b.d);
  }
  /** Un pezzo sfuggito al magnete resta dove è caduto. */
  settleSunk(id: string, x: number, z: number): void {
    const it = this.items.get(id);
    if (!it) return;
    const moved: Item = { ...it, x: +x.toFixed(2), z: +z.toFixed(2) };
    this.store.item(moved); this.unindex(it); this.addItem(moved); this.show.item(moved, moved);
  }
  /** Ripescato: esce dal terreno senza buca. */
  lift(it: Item): void { this.unindex(it); this.items.delete(it.id); this.show.item(it, null); }
  private holesNear(x: number, z: number): Hole[] {
    const out: Hole[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const h of this.holeCells.get(keyOf(x + i * CELL, z + j * CELL, CELL)) ?? []) out.push(h);
    return out;
  }
  /** Terra già tolta in un punto. */
  removedAt(x: number, z: number): number {
    let d = 0;
    for (const h of this.holesNear(x, z)) if (h.closedAt === null && Math.hypot(h.x - x, h.z - z) < 1.2) d = Math.max(d, dugAt(h, x, z));
    return d;
  }
  /** Bersagli come li sente lo strumento adesso: terra già tolta e pezzi finiti nella zolla. */
  targetsAround(x: number, z: number): Target[] {
    const nearby=this.holesNear(x,z).filter(h=>h.closedAt===null);
    // dentro una buca la piastra è più vicina ai pezzi, sopra un mucchio più lontana
    const most=(f:(h:Hole)=>number)=>nearby.reduce((d,h)=>Math.max(d,f(h)),0);
    const sink=nearby.length?heightAt(this.world,x,z)-coilPlane(x,z,(a,b)=>heightAt(this.world,a,b)-most(h=>dugAt(h,a,b))+most(h=>heapRide(h,a,b))).y:0;
    return this.around(x, z).map((it) => {
      if (it.hole !== null && it.state !== 'buried' && it.state !== 'wall') {
        const c = this.holes.get(it.hole)!.clod;
        return { ...it, x: c.x, z: c.z, depth: 0.05 };
      }
      return { ...it, depth: Math.max(0.01, it.depth - sink) };
    });
  }
  /** Distanze dei pezzi dalla punta del pinpointer. */
  distances(x: number, y: number, z: number): number[] {
    // la sonda tocca la terra, non la attraversa
    const tip = Math.max(y, -this.removedAt(x, z));
    return this.around(x, z).map((it) => {
      if (it.hole !== null && (it.state === 'clod' || it.state === 'seen')) { const c = this.holes.get(it.hole)!.clod; return Math.hypot(c.x - x, c.z - z) * 0.6; }
      return Math.hypot(it.x - x, it.z - z, -it.depth - tip);
    });
  }

  openHole(id: number): Hole {
    const h = this.holes.get(id);
    return h && h.closedAt === null ? h : refuse('noHole');
  }

  dig(who: { player: number; x: number; z: number }, x: number, z: number, tool: DiggerModel, after: Later): { hole: Hole; scoop: Scoop; moved: Item[] } {
    if (!diggable(this.world, x, z, this.trees)) refuse(inVillage(this.world, x, z) ? 'noDigVillage' : 'noDig');
    const near = this.holesNear(x, z);
    let hole: Hole | undefined;
    for (const h of near) if (h.closedAt === null && Math.hypot(h.x - x, h.z - z) <= HOLE_REACH && (!hole || Math.hypot(h.x - x, h.z - z) < Math.hypot(hole.x - x, hole.z - z))) hole = h;
    if (hole && dugAt(hole, x, z) >= MAX_DEPTH - 0.01) refuse('tooDeep');
    // un nuovo scavo sostituisce le chiazze vecchie: il loro timer non esiste più
    for (const h of near) if (h.closedAt !== null && Math.hypot(h.x - x, h.z - z) < 0.75) { this.store.gone(h.id); after.push(() => this.forget(h.id)); }
    const scoop: Scoop = { x: +x.toFixed(3), z: +z.toFixed(3), r: tool.radius, d: tool.bite };
    if (!hole) {
      // la zolla va di lato, dove non c'è un sasso o un tronco a coprirla
      const side = Math.atan2(z - who.z, x - who.x) + 1.35, room = (a: number) => solidGap(this.world, this.trees, x + Math.cos(a) * 0.72, z + Math.sin(a) * 0.72);
      const a = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI].map((d) => side + d).find((d) => room(d) > 0.25) ?? side;
      const fresh = { x: scoop.x, z: scoop.z, scoops: [], clod: { x: x + Math.cos(a) * 0.72, z: z + Math.sin(a) * 0.72 }, closedAt: null, fadeUntil: null };
      hole = { id: this.store.open(fresh, who.player, this.now()), ...fresh };
    } else hole = { ...hole, scoops: [...hole.scoops] };
    hole.scoops.push(scoop);
    this.store.scoops(hole);
    const h = hole, moved: Item[] = [];
    for (const it of this.around(x, z)) {
      if (it.state !== 'buried' && it.state !== 'wall') continue;
      const d = Math.hypot(it.x - x, it.z - z);
      if (d < tool.radius * 0.85 && it.depth <= dugAt(h, it.x, it.z) + 0.02) moved.push({ ...it, state: 'clod', hole: h.id });
      // il colpo lo ha solo sfiorato: spunta dalla parete
      else if (it.state === 'buried' && d < tool.radius * 1.3 && it.depth <= dugAt(h, x, z)) moved.push({ ...it, state: 'wall', hole: h.id });
    }
    this.save(moved);
    after.unshift(() => { this.setHole(h); this.apply(moved); this.showHole(h); });
    return { hole: h, scoop, moved };
  }

  sift(h: Hole, after: Later): Item[] {
    const seen = this.inHole(h).filter((i) => i.state === 'clod').map((i): Item => ({ ...i, state: 'seen' }));
    this.save(seen);
    after.push(() => { this.apply(seen); this.showHole(h); });
    return seen;
  }

  /** Ciò che era nella zolla torna sottoterra, stesso esemplare. */
  cover(h: Hole, fadeMs: number, after: Later): { closed: Hole; back: Item[] } {
    const t = this.now(), bottom = deepest(h);
    const back = this.inHole(h).map((i): Item => (i.state === 'wall' ? { ...i, state: 'buried', hole: null } : { ...i, state: 'buried', hole: null, x: h.x, z: h.z, depth: Math.max(0.04, bottom * 0.6) }));
    this.save(back);
    const closed: Hole = { ...h, closedAt: t, fadeUntil: t + fadeMs };
    this.store.close(closed);
    after.push(() => { this.setHole(closed); this.apply(back); this.showHole(closed); });
    return { closed, back };
  }

  /** Pezzo esposto e raccoglibile. */
  exposed(id: string): { it: Item; hole: Hole } {
    const it = this.items.get(id);
    if (!it) return refuse('taken');
    if (it.state !== 'seen' && it.state !== 'wall') refuse('notSeen');
    return { it, hole: this.openHole(it.hole!) };
  }
  /** Toglie un pezzo ancora sepolto, senza che nessuno l'abbia trovato. */
  drop(id: string): void { const it = this.items.get(id); if (it) { this.unindex(it); this.items.delete(id); } }
  remove(it: Item, h: Hole): void { this.unindex(it); this.items.delete(it.id); this.show.item(it, null); this.showHole(h); }

  /** Chiazze scadute. */
  expired(t: number): Hole[] { return [...this.holes.values()].filter((h) => h.fadeUntil !== null && t >= h.fadeUntil); }
  settle(h: Hole): void { this.store.gone(h.id); }
  forget(id: number): void { this.dropHole(id); this.show.gone(id); }

  private inHole(h: Hole): Item[] { return this.around(h.x, h.z).filter((i) => i.hole === h.id); }
  private save(list: Item[]): void { for (const it of list) this.store.item(it); }
  private apply(list: Item[]): void { for (const it of list) { const old = this.items.get(it.id); if (old) this.unindex(old); this.addItem(it); this.show.item(it, it.state === 'clod' || it.state === 'seen' ? this.holes.get(it.hole!)!.clod : it); } }
  private showHole(h: Hole): void { this.show.hole(this.view(h)); }
  view(h: Hole): HoleView {
    const t = this.now();
    return {
      id: h.id, x: h.x, z: h.z, scoops: h.scoops, clod: h.clod, open: h.closedAt === null,
      ...(h.fadeUntil !== null ? { fade: { left: Math.max(0, h.fadeUntil - t), total: h.fadeUntil - h.closedAt! } } : {}),
      seen: h.closedAt === null ? this.inHole(h).filter((i) => i.state === 'seen' || i.state === 'wall').map((i) => ({ id: i.id, type:i.type, mark:this.store.mark?.(i.id,i.type), serial:this.store.serial?.(i.id), x: i.x, z: i.z, depth: i.state === 'wall' ? i.depth : null })) : [],
    };
  }
  views(): HoleView[] { return [...this.holes.values()].map((h) => this.view(h)); }
}
