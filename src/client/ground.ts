// Terreno a settori con buche vere: solo le celle toccate da uno scavo passano a una griglia fine.
import type { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { dugAt, extent } from '../shared/holes';
import type { HoleView } from '../shared/protocol';
import { clamp, hash2, lerp, smoothstep, valueNoise2 } from '../shared/rng';
import { buildPathField, GRID, GRID_N, heightAt, mineralAt, VILLAGE_R, type World } from '../shared/world';

const SECTOR = 16;
const FINE = 20;
const N = (GRID * 2) / SECTOR;
type C3 = [number, number, number];
const GRASS: C3 = [0.36, 0.5, 0.2], GRASS_DRY: C3 = [0.55, 0.52, 0.27], RED: C3 = [0.56, 0.33, 0.2], PATH: C3 = [0.62, 0.52, 0.38], SHORE: C3 = [0.5, 0.45, 0.32];
const EARTH: C3 = [0.34, 0.22, 0.14], EARTH_RED: C3 = [0.46, 0.22, 0.13];
const mix3 = (a: C3, b: C3, k: number): C3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export class Ground {
  readonly holes = new Map<number, HoleView & { until: number }>();
  readonly material: StandardMaterial;
  private meshes: (Mesh | null)[] = new Array(N * N).fill(null);
  private base: C3[] = [];
  private pathF: Float32Array;
  private fadeAt = 0;
  private outer: Mesh | null = null;

  constructor(private scene: Scene, readonly world: World) {
    this.pathF = buildPathField(world);
    const m = (this.material = new StandardMaterial('ground', scene));
    m.specularColor.set(0.02, 0.02, 0.02);
    m.maxSimultaneousLights = 8;
    const T = 128, data = new Uint8Array(T * T * 4);
    for (let i = 0; i < T * T; i++) { const v = 205 + 50 * hash2(i % T, Math.floor(i / T), 5) - 22 * hash2((i % T) >> 2, Math.floor(i / T) >> 2, 9); data.set([v, v, v, 255], i * 4); }
    const tex = RawTexture.CreateRGBATexture(data, T, T, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
    m.diffuseTexture = tex;
    for (let j = 0; j < GRID_N; j++) for (let i = 0; i < GRID_N; i++) this.base.push(this.paint(i - GRID, j - GRID));
    for (let k = 0; k < N * N; k++) this.rebuild(k);
    this.skirt();
  }

  /** Prato oltre il confine, fino ai piedi delle montagne: dal bordo della mappa non si vede mai il vuoto. */
  private skirt(): void {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], edge: [number, number][] = [];
    for (let i = -GRID; i < GRID; i++) edge.push([i, -GRID]);
    for (let i = -GRID; i < GRID; i++) edge.push([GRID, i]);
    for (let i = GRID; i > -GRID; i--) edge.push([i, GRID]);
    for (let i = GRID; i >= -GRID; i--) edge.push([-GRID, i]);
    const rings = [1, 1.15, 1.5, 2.6];
    edge.forEach(([x, z], i) => rings.forEach((r, k) => {
      const y = heightAt(this.world, x, z) * [1, 0.8, 0.3, 0][k] - [0, 0, 1, 6][k], c = this.base[(z + GRID) * GRID_N + x + GRID], g = [0, 0.4, 1, 1][k];
      pos.push(x * r, y, z * r); nor.push(0, 1, 0); uv.push((x * r) / 2.2, (z * r) / 2.2); col.push(...mix3(c, GRASS, g), 1);
      if (i && k) { const a = i * 4 + k, b = a - 4; idx.push(b - 1, a - 1, b, a - 1, a, b); }
    }));
    const m = (this.outer = new Mesh('skirt', this.scene)), vd = new VertexData(), mat = this.material.clone('skirt');
    vd.positions = pos; vd.normals = nor; vd.colors = col; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(m);
    mat.backFaceCulling = false; m.material = mat; m.isPickable = false; m.hasVertexAlpha = false; m.freezeWorldMatrix();
  }

  private paint(x: number, z: number): C3 {
    const w = this.world, n = valueNoise2(x / 7, z / 7, 41), g = hash2(x, z, 3);
    let c = mix3(GRASS, GRASS_DRY, smoothstep(0.4, 0.9, n));
    c = mix3(c, RED, smoothstep(0.2, 0.7, mineralAt(w, x, z)) * (0.55 + 0.3 * n));
    for (const p of w.ponds) c = mix3(c, SHORE, smoothstep(p.r * 1.35, p.r * 0.95, Math.hypot(p.x - x, p.z - z)));
    const d = this.pathF[(z + GRID) * GRID_N + x + GRID];
    c = mix3(c, PATH, smoothstep(2, 0.9, d) * 0.9);
    const v = Math.hypot(x, z);
    c = mix3(c, PATH, smoothstep(15, 9, v + 4 * n) * 0.85);
    if (v < VILLAGE_R) c = mix3(c, GRASS, smoothstep(12, 17, v) * 0.3);
    const k = 0.9 + 0.2 * g;
    return [c[0] * k, c[1] * k, c[2] * k];
  }

  /** Terra tolta in un punto dalle buche aperte. */
  dug(x: number, z: number): number {
    let d = 0;
    for (const h of this.holes.values()) if (h.open && Math.abs(h.x - x) < 1.2 && Math.abs(h.z - z) < 1.2) d = Math.max(d, dugAt(h, x, z));
    return d;
  }
  height(x: number, z: number): number { return heightAt(this.world, x, z) - this.dug(x, z); }

  set(h: HoleView): void {
    this.holes.set(h.id, { ...h, until: h.fade ? performance.now() + h.fade.left : 0 });
    this.touch(h);
  }
  remove(id: number): void { const h = this.holes.get(id); this.holes.delete(id); if (h) this.touch(h); }
  private touch(h: HoleView): void {
    const e = extent(h) + 0.4, s = new Set<number>();
    for (const x of [h.x - e, h.x + e]) for (const z of [h.z - e, h.z + e]) s.add(Math.floor((z + GRID) / SECTOR) * N + Math.floor((x + GRID) / SECTOR));
    for (const k of s) this.rebuild(k);
  }
  /** Le chiazze scure si schiariscono poco alla volta. */
  update(): void {
    const t = performance.now();
    if (t < this.fadeAt) return;
    this.fadeAt = t + 4000;
    for (const h of this.holes.values()) if (!h.open) this.touch(h);
  }

  private rebuild(k: number): void {
    const x0 = (k % N) * SECTOR - GRID, z0 = Math.floor(k / N) * SECTOR - GRID, w = this.world;
    const near = [...this.holes.values()].map((h) => ({ h, e: extent(h) + 0.12 })).filter(({ h, e }) => h.x + e > x0 && h.x - e < x0 + SECTOR && h.z + e > z0 && h.z - e < z0 + SECTOR);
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
    const mesh = this.meshes[k] ?? (this.meshes[k] = new Mesh(`ground${k}`, this.scene));
    const vd = new VertexData();
    vd.positions = pos; vd.normals = nor; vd.colors = col; vd.uvs = uv; vd.indices = idx;
    vd.applyToMesh(mesh, true);
    mesh.material = this.material; mesh.isPickable = false; mesh.receiveShadows = true; mesh.hasVertexAlpha = false;
  }

  private color(x: number, z: number, list: { h: HoleView & { until: number } }[], now: number): C3 {
    const fx = clamp(x + GRID, 0, GRID_N - 1.001), fz = clamp(z + GRID, 0, GRID_N - 1.001), i = Math.floor(fx), j = Math.floor(fz), a = j * GRID_N + i, b = this.base;
    let c = mix3(mix3(b[a], b[a + 1], fx - i), mix3(b[a + GRID_N], b[a + GRID_N + 1], fx - i), fz - j);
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
  dispose(): void { for (const m of this.meshes) m?.dispose(); this.outer?.dispose(false, false); this.outer?.material?.dispose(); this.material.dispose(true, true); }
}
