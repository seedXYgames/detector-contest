// Terreno a settori con buche vere: solo le celle toccate da uno scavo passano a una griglia fine.
import type { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { torchLit } from './torch';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { dugAt, extent } from '../shared/holes';
import type { HoleView } from '../shared/protocol';
import { clamp, hash2, lerp, smoothstep, valueNoise2 } from '../shared/rng';
import { heightAt, mineralAt, pathAt, shoreAt, VILLAGE_R, type World } from '../shared/world';

const SECTOR = 16;
/** Riquadri di terreno: da vicino si dividono in settori da 1 m, da lontano restano a maglia larga. */
const TILE = 64;
const PER = TILE / SECTOR;
const COARSE = 4;
const FINE = 20;
/** Distanza (m) del giocatore dal riquadro: sotto la prima si passa al dettaglio, oltre la seconda si torna indietro. */
const NEAR = 34, FAR = 60;
const VIEW = { low: 380, high: 640 };
type C3 = [number, number, number];
const GRASS: C3 = [0.36, 0.5, 0.2], GRASS_DRY: C3 = [0.55, 0.52, 0.27], RED: C3 = [0.56, 0.33, 0.2], PATH: C3 = [0.62, 0.52, 0.38], SHORE: C3 = [0.5, 0.45, 0.32];
const EARTH: C3 = [0.34, 0.22, 0.14], EARTH_RED: C3 = [0.46, 0.22, 0.13];
const mix3 = (a: C3, b: C3, k: number): C3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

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
  private quality: 'low' | 'high' = 'high';

  constructor(private scene: Scene, readonly world: World) {
    const m = (this.material = new StandardMaterial('ground', scene));
    m.specularColor.set(0.02, 0.02, 0.02);
    m.maxSimultaneousLights = 8;
    torchLit(m);
    const T = 128, data = new Uint8Array(T * T * 4);
    for (let i = 0; i < T * T; i++) { const v = 205 + 50 * hash2(i % T, Math.floor(i / T), 5) - 22 * hash2((i % T) >> 2, Math.floor(i / T) >> 2, 9); data.set([v, v, v, 255], i * 4); }
    const tex = RawTexture.CreateRGBATexture(data, T, T, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
    m.diffuseTexture = tex;
    this.tiles = (world.grid * 2) / TILE;
    this.coarse = new Array(this.tiles ** 2).fill(null);
    this.skirt();
  }

  /** Prato oltre il confine, fino ai piedi delle montagne: dal bordo della mappa non si vede mai il vuoto. */
  private skirt(): void {
    const G = this.world.grid, pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], edge: [number, number][] = [];
    for (let i = -G; i < G; i += COARSE) edge.push([i, -G]);
    for (let i = -G; i < G; i += COARSE) edge.push([G, i]);
    for (let i = G; i > -G; i -= COARSE) edge.push([i, G]);
    for (let i = G; i >= -G; i -= COARSE) edge.push([-G, i]);
    const out = [0, 20, 80, 420];
    edge.forEach(([x, z], i) => out.forEach((r, k) => {
      const m = 1 + r / G, y = heightAt(this.world, x, z) * [1, 0.9, 0.5, 0][k] - [0, 0, 2, 14][k], c = this.paint(x, z), g = [0, 0.4, 1, 1][k];
      pos.push(x * m, y, z * m); nor.push(0, 1, 0); uv.push((x * m) / 2.2, (z * m) / 2.2); col.push(...mix3(c, GRASS, g), 1);
      if (i && k) { const a = i * 4 + k, b = a - 4; idx.push(b - 1, a - 1, b, a - 1, a, b); }
    }));
    const m = (this.outer = new Mesh('skirt', this.scene)), vd = new VertexData(), mat = this.material.clone('skirt');
    vd.positions = pos; vd.normals = nor; vd.colors = col; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(m);
    mat.backFaceCulling = false; m.material = mat; m.isPickable = false; m.hasVertexAlpha = false; m.freezeWorldMatrix();
  }

  setQuality(q: 'low' | 'high'): void { this.quality = q; }

  /** Colore del suolo in un vertice della griglia da 1 m. */
  private paint(x: number, z: number): C3 {
    const w = this.world, n = valueNoise2(x / 7, z / 7, 41), g = hash2(x, z, 3);
    let c = mix3(GRASS, GRASS_DRY, smoothstep(0.4, 0.9, n));
    c = mix3(c, RED, smoothstep(0.2, 0.7, mineralAt(w, x, z)) * (0.55 + 0.3 * n));
    c = mix3(c, PATH, smoothstep(2, 0.9, pathAt(w, x, z)) * 0.9);
    c = mix3(c, SHORE, smoothstep(1.9, 0.1, shoreAt(w, x, z)));
    for (const o of w.sites) if (Math.abs(o.x - x) < 9 && Math.abs(o.z - z) < 9) c = mix3(c, PATH, smoothstep(7.5, 3.5, Math.hypot(o.x - x, o.z - z) + 2 * n) * 0.75);
    const v = w.arena ? Math.min(Math.hypot(x, z - w.half + 9), Math.hypot(x, z + w.half - 9)) + 7 : Math.hypot(x, z);
    c = mix3(c, PATH, smoothstep(15, 9, v + 4 * n) * 0.85);
    if (!w.arena && v < VILLAGE_R) c = mix3(c, GRASS, smoothstep(12, 17, v) * 0.3);
    const k = 0.9 + 0.2 * g;
    return [c[0] * k, c[1] * k, c[2] * k];
  }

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
    const w = this.world, n = TILE / COARSE, m = n + 1, pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    const put = (x: number, z: number, drop: number) => {
      const e = 2, nx = heightAt(w, x - e, z) - heightAt(w, x + e, z), nz = heightAt(w, x, z - e) - heightAt(w, x, z + e), l = Math.hypot(nx, 2 * e, nz);
      pos.push(x, heightAt(w, x, z) - drop, z); nor.push(nx / l, (2 * e) / l, nz / l); uv.push(x / 2.2, z / 2.2); col.push(...this.paint(x, z), 1);
    };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(x0 + i * COARSE, z0 + j * COARSE, 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i; idx.push(a + 1, a + m + 1, a + m, a, a + 1, a + m); }
    flap(pos, idx, n, m, (i, j) => put(x0 + i * COARSE, z0 + j * COARSE, 1.6));
    return this.mesh('tile', pos, nor, col, uv, idx);
  }
  private mesh(name: string, pos: number[], nor: number[], col: number[], uv: number[], idx: number[], old?: Mesh): Mesh {
    const mesh = old ?? new Mesh(name, this.scene), vd = new VertexData();
    vd.positions = pos; vd.normals = nor; vd.colors = col; vd.uvs = uv; vd.indices = idx;
    vd.applyToMesh(mesh, true);
    if (!old) { mesh.material = this.material; mesh.isPickable = false; mesh.receiveShadows = true; mesh.hasVertexAlpha = false; mesh.freezeWorldMatrix(); }
    return mesh;
  }

  private rebuild(k: number): void {
    const S = this.tiles * PER, x0 = (k % S) * SECTOR - this.world.grid, z0 = Math.floor(k / S) * SECTOR - this.world.grid, w = this.world;
    const near = this.near(x0 + 1, z0 + 1).map((h) => ({ h, e: extent(h) + 0.12 })).filter(({ h, e }) => h.x + e > x0 && h.x - e < x0 + SECTOR && h.z + e > z0 && h.z - e < z0 + SECTOR);
    const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    const height = (x: number, z: number, list: typeof near): number => { let d = 0; for (const { h } of list) if (h.open) d = Math.max(d, dugAt(h, x, z)); return heightAt(w, x, z) - d; };
    const now = performance.now();
    const grid = (gx: number, gz: number, size: number, n: number, list: typeof near) => {
      const base = pos.length / 3, st = size / n, e = list.length ? 0.03 : 0.8;
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = gx + i * st, z = gz + j * st, y = height(x, z, list);
          const nx = height(x - e, z, list) - height(x + e, z, list), nz = height(x, z - e, list) - height(x, z + e, list), l = Math.hypot(nx, 2 * e, nz);
          pos.push(x, y, z); nor.push(nx / l, (2 * e) / l, nz / l); const down = heightAt(w, x, z) - y; uv.push((x + down * 0.8) / 2.2, (z + down * 0.8) / 2.2); // sulle pareti la grana non si stira
          col.push(...this.color(x, z, list, now), 1);
        }
      const m = n + 1;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * m + i, b = a + 1, c = a + m, d = c + 1; idx.push(b, d, c, a, b, c); }
    };
    if (!near.length) grid(x0, z0, SECTOR, SECTOR, near);
    else
      for (let j = 0; j < SECTOR; j++)
        for (let i = 0; i < SECTOR; i++) {
          const cx = x0 + i, cz = z0 + j;
          const hit = near.filter(({ h, e }) => h.x + e > cx && h.x - e < cx + 1 && h.z + e > cz && h.z - e < cz + 1);
          grid(cx, cz, 1, hit.length ? FINE : 1, hit);
        }
    flap(pos, idx, SECTOR, near.length ? 0 : SECTOR + 1, (i, j) => { const x = x0 + i, z = z0 + j; pos.push(x, heightAt(w, x, z) - 0.7, z); nor.push(0, 1, 0); uv.push(x / 2.2, z / 2.2); col.push(...this.paint(x, z), 1); }, (i, j) => { const x = x0 + i, z = z0 + j; pos.push(x, height(x, z, near), z); nor.push(0, 1, 0); uv.push(x / 2.2, z / 2.2); col.push(...this.paint(x, z), 1); });
    this.sectors.set(k, this.mesh('sector', pos, nor, col, uv, idx, this.sectors.get(k)));
  }

  private color(x: number, z: number, list: { h: HoleView & { until: number } }[], now: number): C3 {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    let c = fx || fz ? mix3(mix3(this.paint(i, j), this.paint(i + 1, j), fx), mix3(this.paint(i, j + 1), this.paint(i + 1, j + 1), fx), fz) : this.paint(i, j);
    for (const { h } of list) {
      const d = dugAt(h, x, z);
      if (h.open) {
        // la terra comincia un dito fuori dal bordo: l'erba non deve colare lungo le pareti
        const e = 0.045, rim = Math.max(d, dugAt(h, x - e, z), dugAt(h, x + e, z), dugAt(h, x, z - e), dugAt(h, x, z + e));
        const earth = mineralAt(this.world, x, z) > 0.46 ? EARTH_RED : EARTH, lip = 1.35 - smoothstep(0, 0.05, d) * 0.45 - Math.min(0.45, d * 1.5);
        const k = lip * (0.96 + 0.08 * valueNoise2(x / 0.12, z / 0.12, 7));
        if (rim > 0.004) c = mix3(c, [earth[0] * k, earth[1] * k, earth[2] * k], smoothstep(0.004, 0.012, rim));
      } else if (h.fade) {
        const left = clamp((h.until - now) / h.fade.total, 0, 1);
        c = mix3(c, [c[0] * 0.5, c[1] * 0.45, c[2] * 0.45], smoothstep(0, 0.05, d) * Math.sqrt(left));
      }
    }
    return c;
  }
  dispose(): void { for (const m of [...this.coarse, ...this.sectors.values()]) m?.dispose(); this.outer?.dispose(false, false); this.outer?.material?.dispose(); this.material.dispose(true, true); }
}

/** Falda verticale lungo i quattro lati: usa i vertici della griglia (`m` per riga) oppure ne crea di nuovi. */
function flap(pos: number[], idx: number[], n: number, m: number, low: (i: number, j: number) => void, high?: (i: number, j: number) => void): void {
  const sides: [number, number][][] = [[], [], [], []];
  for (let i = 0; i <= n; i++) { sides[0].push([i, 0]); sides[1].push([n, i]); sides[2].push([n - i, n]); sides[3].push([0, n - i]); }
  for (const side of sides) {
    const top: number[] = side.map(([i, j]) => { if (m) return j * m + i; high!(i, j); return pos.length / 3 - 1; });
    const base = pos.length / 3;
    for (const [i, j] of side) low(i, j);
    for (let i = 0; i < n; i++) { const a = top[i], b = top[i + 1], c = base + i, d = c + 1; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  }
}
