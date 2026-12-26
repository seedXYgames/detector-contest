// Terreno a settori con buche vere: solo le celle toccate da uno scavo passano a una griglia fine.
import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { dugAt, extent, heapAt, heapRide } from '../shared/holes';
import type { HoleView } from '../shared/protocol';
import { clamp, lerp, smoothstep, valueNoise2 } from '../shared/rng';
import { heightAt, mineralAt, shoreAt, type World } from '../shared/world';
import type { Quality } from './quality';
import { groundMaterial, mix3, paintAt, type C3 } from './terrain';

const SECTOR = 16;
/** Riquadri di terreno: da vicino si dividono in settori da 1 m, da lontano restano a maglia larga. */
const TILE = 64;
const PER = TILE / SECTOR;
const COARSE = 4;
const FINE = 20;
/** Distanza (m) del giocatore dal riquadro: sotto la prima si passa al dettaglio, oltre la seconda si torna indietro. */
const NEAR = 34, FAR = 60;
const VIEW = { low: 380, medium: 520, high: 640 };
type Paint = ReturnType<typeof paintAt>;
const EARTH: C3 = [0.34, 0.22, 0.14], EARTH_RED: C3 = [0.46, 0.22, 0.13];
/** Vertici di un pezzo di terreno: colore più pesi dei materiali (prato, terra battuta, terra scavata, selciato). */
class Patch {
  pos: number[] = []; nor: number[] = []; col: number[] = []; gp: number[] = []; gw: number[] = []; idx: number[] = [];
  put(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, p: Paint, earth = 0): void {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.gp.push(u, v); this.col.push(p[0], p[1], p[2], 1); this.gw.push(p[3], p[4], earth, p[5]);
  }
}

export class Ground {
  readonly holes = new Map<number, HoleView & { until: number }>();
  readonly material: StandardMaterial;
  private readonly tiles: number;
  private coarse: (Mesh | null)[];
  private sectors = new Map<number, Mesh>();
  private split = new Set<number>();
  private cells = new Map<number, Set<HoleView & { until: number }>>();
  private fadeAt = 0;
  private outer: Mesh | null = null;
  private quality: Quality = 'high';

  constructor(private scene: Scene, readonly world: World) {
    this.material = groundMaterial(scene);
    this.tiles = (world.grid * 2) / TILE;
    this.coarse = new Array(this.tiles ** 2).fill(null);
    this.skirt();
  }

  /** Prato oltre il confine, fino ai piedi delle montagne: dal bordo della mappa non si vede mai il vuoto. */
  private skirt(): void {
    const G = this.world.grid, t = new Patch(), edge: [number, number][] = [];
    for (let i = -G; i < G; i += COARSE) edge.push([i, -G]);
    for (let i = -G; i < G; i += COARSE) edge.push([G, i]);
    for (let i = G; i > -G; i -= COARSE) edge.push([i, G]);
    for (let i = G; i >= -G; i -= COARSE) edge.push([-G, i]);
    const out = [0, 20, 80, 420];
    edge.forEach(([x, z], i) => out.forEach((r, k) => {
      const m = 1 + r / G, y = heightAt(this.world, x, z) * [1, 0.9, 0.5, 0][k] - [0, 0, 2, 14][k], c = this.paint(x, z);
      t.put(x * m, y, z * m, 0, 1, 0, x * m, z * m, c);
      if (i && k) { const a = i * 4 + k, b = a - 4; t.idx.push(b - 1, a - 1, b, a - 1, a, b); }
    }));
    this.outer = this.mesh('skirt', t); this.outer.material = groundMaterial(this.scene); this.outer.material.backFaceCulling = false;
  }

  setQuality(q: Quality): void { this.quality = q; }

  private paint(x: number, z: number): Paint { return paintAt(this.world, x, z); }

  private key(x: number, z: number): number { return (Math.floor((z + this.world.grid) / SECTOR) + 1) * 1000 + Math.floor((x + this.world.grid) / SECTOR) + 1; }
  /** Buche che possono toccare un settore e i suoi dintorni immediati. */
  private near(x: number, z: number): (HoleView & { until: number })[] {
    const k = this.key(x, z), out: (HoleView & { until: number })[] = [];
    for (const d of [-1001, -1000, -999, -1, 0, 1, 999, 1000, 1001]) { const c = this.cells.get(k + d); if (c) out.push(...c); }
    return out;
  }
  /** Terra tolta in un punto dalle buche aperte. */
  dug(x: number, z: number): number {
    let d = 0;
    if (this.holes.size) for (const h of this.near(x, z)) if (h.open && Math.abs(h.x - x) < 1.2 && Math.abs(h.z - z) < 1.2) d = Math.max(d, dugAt(h, x, z));
    return d;
  }
  /** Mucchio di terra accanto alla buca: quanto si alza in un punto. */
  mound(x: number, z: number): number {
    let y = 0;
    if (this.holes.size) for (const h of this.near(x, z)) if (h.open) y = Math.max(y, heapAt(h, x, z));
    return y;
  }
  /** Superficie su cui poggia la piastra: terreno, buche e mucchi, compresi i pezzi appoggiati sopra. */
  ride(x: number, z: number): number {
    let y = 0;
    if (this.holes.size) for (const h of this.near(x, z)) if (h.open) y = Math.max(y, heapRide(h, x, z, h.seen.some((s) => s.depth === null) ? 0.05 : 0));
    return this.height(x, z) + y;
  }
  height(x: number, z: number): number { return heightAt(this.world, x, z) - this.dug(x, z); }

  set(h: HoleView): void {
    this.drop(h.id);
    const v = { ...h, until: h.fade ? performance.now() + h.fade.left : 0 }, k = this.key(h.x, h.z), c = this.cells.get(k);
    this.holes.set(h.id, v);
    if (c) c.add(v); else this.cells.set(k, new Set([v]));
    this.touch(h);
  }
  private drop(id: number): void { const h = this.holes.get(id); if (h) { this.holes.delete(id); this.cells.get(this.key(h.x, h.z))?.delete(h); } }
  remove(id: number): void { const h = this.holes.get(id); this.drop(id); if (h) this.touch(h); }
  /** Ricostruisce solo i settori già in vista toccati da una buca. */
  private touch(h: HoleView): void {
    const e = extent(h) + 0.4, s = new Set<number>(), G = this.world.grid, S = this.tiles * PER;
    for (const x of [h.x - e, h.x + e]) for (const z of [h.z - e, h.z + e]) s.add(Math.floor((z + G) / SECTOR) * S + Math.floor((x + G) / SECTOR));
    for (const k of s) if (this.sectors.has(k)) this.rebuild(k);
  }

  /** Carica e scarica i riquadri attorno al giocatore. Le chiazze scure si schiariscono poco alla volta. */
  update(cx: number, cz: number, all = false): void {
    const T = this.tiles, G = this.world.grid, view = VIEW[this.quality], S = T * PER;
    let budget = all ? Infinity : 2;
    const todo: { k: number; d: number }[] = [];
    for (let j = 0; j < T; j++)
      for (let i = 0; i < T; i++) {
        const k = j * T + i, x0 = i * TILE - G, z0 = j * TILE - G;
        const d = Math.hypot(Math.max(x0 - cx, 0, cx - x0 - TILE), Math.max(z0 - cz, 0, cz - z0 - TILE));
        const fine = d < NEAR || (this.split.has(k) && d < FAR);
        if (!fine && this.split.has(k)) {
          this.split.delete(k);
          for (let b = 0; b < PER; b++) for (let a = 0; a < PER; a++) { const s = (j * PER + b) * S + i * PER + a; this.sectors.get(s)?.dispose(); this.sectors.delete(s); }
        }
        if (d > view + TILE) { this.coarse[k]?.dispose(); this.coarse[k] = null; } else if (d < view && (!this.coarse[k] || (fine && !this.split.has(k)))) todo.push({ k, d });
        const m = this.coarse[k];
        if (m && m.isEnabled() === this.split.has(k)) m.setEnabled(!this.split.has(k));
      }
    todo.sort((a, b) => a.d - b.d);
    for (const { k, d } of todo) {
      if (budget-- <= 0) break;
      const i = k % T, j = Math.floor(k / T);
      if (!this.coarse[k]) this.coarse[k] = this.build(i * TILE - G, j * TILE - G);
      if (d >= NEAR) continue;
      this.split.add(k);
      for (let b = 0; b < PER; b++) for (let a = 0; a < PER; a++) this.rebuild((j * PER + b) * S + i * PER + a);
      this.coarse[k]!.setEnabled(false);
    }
    const t = performance.now();
    if (t < this.fadeAt) return;
    this.fadeAt = t + 4000;
    for (const h of this.holes.values()) if (!h.open) this.touch(h);
  }

  /** Riquadro lontano, con una falda sul bordo che chiude le fessure fra livelli di dettaglio. */
  private build(x0: number, z0: number): Mesh {
    const w = this.world, n = TILE / COARSE, m = n + 1, t = new Patch();
    const put = (x: number, z: number, drop: number) => {
      const e = 2, nx = heightAt(w, x - e, z) - heightAt(w, x + e, z), nz = heightAt(w, x, z - e) - heightAt(w, x, z + e), l = Math.hypot(nx, 2 * e, nz);
      t.put(x, heightAt(w, x, z) - drop, z, nx / l, (2 * e) / l, nz / l, x, z, this.paint(x, z));
    };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(x0 + i * COARSE, z0 + j * COARSE, 0);
    // un ruscello è più stretto di una maglia: dove passa l'acqua la maglia si infittisce, altrimenti da lontano il terreno la copre
    const near = new Uint8Array((n + 2) ** 2), wet = (i: number, j: number): boolean => near[(j + 1) * (n + 2) + i + 1] === 1;
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++)
      for (let k = 0; k < (COARSE + 1) ** 2; k++) if (shoreAt(w, x0 + i * COARSE + (k % (COARSE + 1)), z0 + j * COARSE + Math.floor(k / (COARSE + 1))) < 1.2) { near[(j + 1) * (n + 2) + i + 1] = 1; break; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * m + i;
      if (!wet(i, j)) { t.idx.push(a + 1, a + m + 1, a + m, a, a + 1, a + m); continue; }
      const at = t.pos.length / 3, q = COARSE + 1, X = x0 + i * COARSE, Z = z0 + j * COARSE, corner = (c: number, d: number) => heightAt(w, X + c * COARSE, Z + d * COARSE);
      const west = wet(i - 1, j), east = wet(i + 1, j), north = wet(i, j - 1), south = wet(i, j + 1);
      for (let b = 0; b < q; b++) for (let c = 0; c < q; c++) {
        const x = X + c, z = Z + b, f = c / COARSE, g = b / COARSE;
        // sul lato verso una maglia larga i vertici stanno sulla sua retta: niente fessure
        const y = (c === 0 && !west) || (c === COARSE && !east) ? lerp(corner(f, 0), corner(f, 1), g) : (b === 0 && !north) || (b === COARSE && !south) ? lerp(corner(0, g), corner(1, g), f) : heightAt(w, x, z);
        put(x, z, heightAt(w, x, z) - y);
      }
      for (let b = 0; b < COARSE; b++) for (let c = 0; c < COARSE; c++) { const o = at + b * q + c; t.idx.push(o + 1, o + q + 1, o + q, o, o + 1, o + q); }
    }
    // dove passa l'acqua i due livelli combaciano già, e una falda sbarrerebbe il ruscello
    flap(t, n, m, (i, j) => put(x0 + i * COARSE, z0 + j * COARSE, 1.6), undefined, wet);
    return this.mesh('tile', t);
  }
  private mesh(name: string, t: Patch, old?: Mesh): Mesh {
    const mesh = old ?? new Mesh(name, this.scene), vd = new VertexData();
    vd.positions = t.pos; vd.normals = t.nor; vd.colors = t.col; vd.indices = t.idx;
    vd.applyToMesh(mesh, true);
    mesh.setVerticesData('gp', new Float32Array(t.gp), true, 2); mesh.setVerticesData('gw', new Float32Array(t.gw), true, 4);
    if (!old) { mesh.material = this.material; mesh.isPickable = false; mesh.receiveShadows = true; mesh.hasVertexAlpha = false; mesh.freezeWorldMatrix(); }
    return mesh;
  }

  private rebuild(k: number): void {
    const S = this.tiles * PER, x0 = (k % S) * SECTOR - this.world.grid, z0 = Math.floor(k / S) * SECTOR - this.world.grid, w = this.world;
    const near = this.near(x0 + 1, z0 + 1).map((h) => ({ h, e: extent(h) + 0.12 })).filter(({ h, e }) => h.x + e > x0 && h.x - e < x0 + SECTOR && h.z + e > z0 && h.z - e < z0 + SECTOR);
    const t = new Patch();
    const height = (x: number, z: number, list: typeof near): number => { let d = 0; for (const { h } of list) if (h.open) d = Math.max(d, dugAt(h, x, z)); return heightAt(w, x, z) - d; };
    const now = performance.now();
    const grid = (gx: number, gz: number, size: number, n: number, list: typeof near) => {
      const base = t.pos.length / 3, st = size / n, e = list.length ? 0.03 : 0.8;
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = gx + i * st, z = gz + j * st, y = height(x, z, list);
          const nx = height(x - e, z, list) - height(x + e, z, list), nz = height(x, z - e, list) - height(x, z + e, list), l = Math.hypot(nx, 2 * e, nz);
          const down = heightAt(w, x, z) - y, [p, earth] = this.color(x, z, list, now);
          t.put(x, y, z, nx / l, (2 * e) / l, nz / l, x + down * 0.8, z + down * 0.8, p, earth); // sulle pareti la grana non si stira
        }
      const m = n + 1;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * m + i, b = a + 1, c = a + m, d = c + 1; t.idx.push(b, d, c, a, b, c); }
    };
    if (!near.length) grid(x0, z0, SECTOR, SECTOR, near);
    else
      for (let j = 0; j < SECTOR; j++)
        for (let i = 0; i < SECTOR; i++) {
          const cx = x0 + i, cz = z0 + j;
          const hit = near.filter(({ h, e }) => h.x + e > cx && h.x - e < cx + 1 && h.z + e > cz && h.z - e < cz + 1);
          grid(cx, cz, 1, hit.length ? FINE : 1, hit);
        }
    const side = (x: number, y: number, z: number) => t.put(x, y, z, 0, 1, 0, x, z, this.paint(x, z));
    flap(t, SECTOR, near.length ? 0 : SECTOR + 1, (i, j) => side(x0 + i, heightAt(w, x0 + i, z0 + j) - 0.7, z0 + j), (i, j) => side(x0 + i, height(x0 + i, z0 + j, near), z0 + j));
    this.sectors.set(k, this.mesh('sector', t, this.sectors.get(k)));
  }

  /** Pittura in un punto qualsiasi e quanto è terra appena scavata. */
  private color(x: number, z: number, list: { h: HoleView & { until: number } }[], now: number): [Paint, number] {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    const p = fx || fz ? [this.paint(i, j), this.paint(i + 1, j), this.paint(i, j + 1), this.paint(i + 1, j + 1)].reduce<number[]>((s, q, k) => { const f = (k & 1 ? fx : 1 - fx) * (k & 2 ? fz : 1 - fz); q.forEach((v, n) => { s[n] += v * f; }); return s; }, [0, 0, 0, 0, 0, 0]) : this.paint(i, j);
    let c: C3 = [p[0], p[1], p[2]], dug = 0;
    for (const { h } of list) {
      const d = dugAt(h, x, z);
      if (h.open) {
        // la terra comincia un dito fuori dal bordo: l'erba non deve colare lungo le pareti
        const e = 0.045, side = [dugAt(h, x - e, z), dugAt(h, x + e, z), dugAt(h, x, z - e), dugAt(h, x, z + e)], rim = Math.max(d, ...side);
        // dove la parete incontra il fondo arriva meno luce
        const nook = 1 - Math.min(0.3, Math.max(0, d - (side[0] + side[1] + side[2] + side[3]) / 4) * 14);
        const earth = mineralAt(this.world, x, z) > 0.46 ? EARTH_RED : EARTH, lip = 1.35 - smoothstep(0, 0.05, d) * 0.45 - Math.min(0.45, d * 1.5);
        const k = lip * nook * (0.96 + 0.08 * valueNoise2(x / 0.12, z / 0.12, 7));
        if (rim > 0.004) { const f = smoothstep(0.004, 0.012, rim); c = mix3(c, [earth[0] * k, earth[1] * k, earth[2] * k], f); dug = Math.max(dug, f); }
      } else if (h.fade) {
        const left = clamp((h.until - now) / h.fade.total, 0, 1);
        const f = smoothstep(0, 0.05, d) * Math.sqrt(left);
        c = mix3(c, [c[0] * 0.5, c[1] * 0.45, c[2] * 0.45], f); dug = Math.max(dug, f);
      }
    }
    return [[c[0], c[1], c[2], p[3], p[4], p[5]], dug];
  }
  dispose(): void { for (const m of [...this.coarse, ...this.sectors.values()]) m?.dispose(); this.outer?.material?.dispose(); this.outer?.dispose(); this.material.dispose(); }
}

/** Falda verticale lungo i quattro lati: usa i vertici della griglia (`m` per riga) oppure ne crea di nuovi. */
function flap({ pos, idx }: Patch, n: number, m: number, low: (i: number, j: number) => void, high?: (i: number, j: number) => void, skip?: (i: number, j: number) => boolean): void {
  const sides: [number, number][][] = [[], [], [], []];
  for (let i = 0; i <= n; i++) { sides[0].push([i, 0]); sides[1].push([n, i]); sides[2].push([n - i, n]); sides[3].push([0, n - i]); }
  sides.forEach((side, s) => {
    const top: number[] = side.map(([i, j]) => { if (m) return j * m + i; high!(i, j); return pos.length / 3 - 1; });
    const base = pos.length / 3;
    for (const [i, j] of side) low(i, j);
    for (let i = 0; i < n; i++) { const [p, q] = [[i, 0], [n - 1, i], [n - 1 - i, n - 1], [0, n - 1 - i]][s]; if (skip?.(p, q)) continue; const a = top[i], b = top[i + 1], c = base + i, d = c + 1; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  });
}
