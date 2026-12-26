// Orme nella neve: piedi, zampe e ruote. Fosse dai bordi franati, con profondità e luce vere, che la neve nuova ricopre poco a poco.
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { valueNoise2 } from '../shared/rng';
import { air } from './matter';
import { torchLit } from './torch';
import { embossed } from './relief';

/** Durata di un'orma in secondi, larghezza e lunghezza in metri. */
const KINDS = { foot: { many: 1600, life: 300, w: 0.34, l: 0.46 }, paw: { many: 400, life: 200, w: 0.19, l: 0.22 }, tyre: { many: 3200, life: 260, w: 0.42, l: 0.5 }, skid: { many: 900, life: 45, w: 0.16, l: 0.34 } };
type Kind = keyof typeof KINDS;
interface Ground { height(x: number, z: number): number; /** neve posata lì: niente orme sotto un tetto, sui ponti o in acqua */ snowy(x: number, z: number): boolean }

const step = (a: number, b: number, x: number): number => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Distanza in metri dal bordo della fossa, negativa dentro. */
type Pit = (x: number, y: number) => number;
/** Profondità della fossa in metri. */
const DEPTH = 0.06;
/** Colore e rilievo di una fossa: pareti franate, fondo irregolare, neve ammucchiata sull'orlo. Nell'alfa del rilievo c'è la quota. */
function pit(scene: Scene, w: number, l: number, soft: number, edge: Pit, ends: boolean): { tex: RawTexture; bump: RawTexture } {
  const W = 96, H = Math.round((W * l) / w), h = new Float32Array(W * H), color = new Uint8Array(W * H * 4), relief = new Uint8Array(W * H * 4), px = w / W;
  const rough = (x: number, y: number, s: number, k: number) => valueNoise2(x / s + 9, y / s + 5, k) - 0.5;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) * px - w / 2, y = (j + 0.5) * px - l / 2, d = edge(x, y) + (rough(x, y, 0.045, 3) * 0.9 + rough(x, y, 0.016, 5) * 0.4) * soft * (ends ? 0.45 : 0.6);
    const deep = step(soft * 0.35, -soft * 1.25, d), rim = Math.exp(-(((d - soft * 0.75) / (soft * 0.6)) ** 2)) * (0.7 + rough(x, y, 0.03, 7)), o = j * W + i, q = o * 4;
    h[o] = 0.74 - deep * (0.62 + rough(x, y, 0.05, 11) * 0.16) + rim * 0.24 + rough(x, y, 0.02, 13) * 0.03;
    // sfuma nella neve intatta; le tracce continue si sovrappongono anche per il lungo
    let a = step(soft * 2.3, soft * 0.2, d) * step(w / 2, w / 2 - 0.03, Math.abs(x)); a *= ends ? step(l / 2, l / 2 - 0.2, Math.abs(y)) : step(l / 2, l / 2 - 0.03, Math.abs(y));
    const shade = 1 - 0.27 * deep + 0.12 * rim;
    color[q] = 196 * shade * (1 - 0.1 * deep); color[q + 1] = 201 * shade * (1 - 0.05 * deep); color[q + 2] = 211 * shade; color[q + 3] = 255 * a * (0.55 + 0.45 * Math.max(deep, rim * 0.6));
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const at = (a: number, b: number) => h[Math.max(0, Math.min(H - 1, b)) * W + Math.max(0, Math.min(W - 1, a))] * DEPTH, q = (j * W + i) * 4;
    const nx = (at(i - 1, j) - at(i + 1, j)) / (2 * px), ny = (at(i, j - 1) - at(i, j + 1)) / (2 * px), n = Math.hypot(nx, ny, 1);
    relief[q] = 127.5 + (127.5 * nx) / n; relief[q + 1] = 127.5 + (127.5 * ny) / n; relief[q + 2] = 127.5 + 127.5 / n; relief[q + 3] = 255 * Math.max(0, Math.min(1, h[j * W + i]));
  }
  const make = (data: Uint8Array) => { const t = RawTexture.CreateRGBATexture(data, W, H, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t; };
  const tex = make(color); tex.hasAlpha = true;
  return { tex, bump: make(relief) };
}

class Prints {
  private m: Float32Array; private c: Float32Array; private born: Float32Array; private next = 0; private mesh: Mesh; private dirty = false; private any = false;
  constructor(scene: Scene, private kind: Kind, draw: ((c: CanvasRenderingContext2D) => void) | { soft: number; edge: Pit; ends?: boolean }) {
    const { many, w, l } = KINDS[kind];
    this.m = new Float32Array(many * 16); this.c = new Float32Array(many * 4).fill(1); this.born = new Float32Array(many).fill(-1e6);
    for (let i = 0; i < many; i++) this.c[i * 4 + 3] = 0;
    const mat = new StandardMaterial(`print.${kind}`, scene);
    if (typeof draw === 'function') { const tex = new DynamicTexture(`print.${kind}`, { width: 128, height: 256 }, scene, true); draw(tex.getContext() as unknown as CanvasRenderingContext2D); tex.hasAlpha = true; tex.update(); mat.diffuseTexture = tex; }
    else { const p = pit(scene, w, l, draw.soft, draw.edge, !!draw.ends); mat.diffuseTexture = p.tex; mat.bumpTexture = p.bump; embossed(mat); mat.useParallax = mat.useParallaxOcclusion = true; mat.parallaxScaleBias = DEPTH / l; torchLit(mat); }
    mat.useAlphaFromDiffuseTexture = true; mat.specularColor.set(0, 0, 0); mat.maxSimultaneousLights = 8; mat.zOffset = -3; mat.backFaceCulling = false;
    const mesh = (this.mesh = new Mesh(`prints.${kind}`, scene)), v = new VertexData();
    v.positions = [-w / 2, 0, -l / 2, w / 2, 0, -l / 2, w / 2, 0, l / 2, -w / 2, 0, l / 2]; v.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; v.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; v.indices = [0, 1, 2, 0, 2, 3]; v.applyToMesh(mesh);
    mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.receiveShadows = true;
    mesh.thinInstanceSetBuffer('matrix', this.m, 16, false); mesh.thinInstanceSetBuffer('color', this.c, 4, false); mesh.hasVertexAlpha = true; mesh.setEnabled(false);
  }
  /** Impronta in un punto, girata di `yaw` e inclinata come il suolo. */
  put(g: Ground, x: number, z: number, yaw: number, now: number, flip = 1): void {
    if (this.kind !== 'skid' && !g.snowy(x, z)) return;
    const e = 0.12, y = g.height(x, z), sx = (g.height(x + e, z) - g.height(x - e, z)) / (2 * e), sz = (g.height(x, z + e) - g.height(x, z - e)) / (2 * e);
    const i = this.next, o = i * 16, k = this.kind === 'foot' || this.kind === 'paw' ? 0.88 + Math.random() * 0.26 : 1, s = Math.sin(yaw) * k, c = Math.cos(yaw) * k, m = this.m; this.next = (i + 1) % KINDS[this.kind].many;
    m[o] = c * flip; m[o + 1] = (c * sx - s * sz) * flip; m[o + 2] = -s * flip; m[o + 4] = -sx; m[o + 5] = 1; m[o + 6] = -sz; m[o + 8] = s; m[o + 9] = s * sx + c * sz; m[o + 10] = c; m[o + 12] = x; m[o + 13] = y + 0.014; m[o + 14] = z; m[o + 15] = 1;
    this.born[i] = now; this.dirty = true;
  }
  /** Sfuma con l'età e con la neve che si scioglie. */
  fade(now: number, snow: number): void {
    const life = KINDS[this.kind].life; let any = false;
    for (let i = 0; i < this.born.length; i++) { const a = 0.85 * snow * Math.min(1, Math.max(0, 1 - (now - this.born[i]) / life) * 1.6); this.c[i * 4 + 3] = a; if (a > 0.01) any = true; }
    if (any || this.any) this.mesh.thinInstanceBufferUpdated('color');
    this.any = any; this.mesh.setEnabled(any);
  }
  flush(): void { if (this.dirty) { this.mesh.thinInstanceBufferUpdated('matrix'); this.dirty = false; } }
  clear(): void { this.born.fill(-1e6); this.fade(0, 0); }
}

export class Tracks {
  private t = 0; private wait = 0; private kinds: Record<Kind, Prints>;
  /** ultimo punto calcato da ciascuno e piede che tocca */
  private slide = { x: 0, z: 0 };
  private last = new Map<string, { x: number; z: number; side: number }>();
  constructor(scene: Scene, private g: Ground) {
    const capsule = (r: number, half: number): Pit => (x, y) => Math.hypot(x, Math.max(0, Math.abs(y) - half)) - r;
    this.kinds = {
      foot: new Prints(scene, 'foot', { soft: 0.044, edge: capsule(0.064, 0.066) }),
      paw: new Prints(scene, 'paw', { soft: 0.022, edge: capsule(0.034, 0.014) }),
      tyre: new Prints(scene, 'tyre', { soft: 0.042, edge: (x) => Math.abs(x) - 0.088, ends: true }),
      skid: new Prints(scene, 'skid', (c) => { c.filter = 'blur(7px)'; c.fillStyle = 'rgba(44,32,22,.5)'; c.fillRect(20, -20, 88, 296); c.filter = 'blur(3px)'; c.fillStyle = 'rgba(30,21,14,.4)'; for (let i = 0; i < 5; i++) c.fillRect(28 + i * 16, -20, 7, 296); c.filter = 'none'; }),
    };
  }
  private far(id: string, x: number, z: number, gap: number): { x: number; z: number; side: number; yaw: number } | null {
    const p = this.last.get(id);
    if (!p) { this.last.set(id, { x, z, side: 1 }); return null; }
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < gap) return null;
    const yaw = Math.atan2(x - p.x, z - p.z), side = -p.side; this.last.set(id, { x, z, side });
    // un salto lungo è un teletrasporto, non un passo
    return d > 3 ? null : { x, z, side, yaw };
  }
  get on(): boolean { return air.snow > 0.12; }
  /** Chi cammina: un piede per volta, più distanziati se corre. */
  walk(id: string, x: number, z: number, speed: number, kind: 'foot' | 'paw' = 'foot'): void {
    if (!this.on) { this.last.delete(id); return; }
    const s = this.far(id, x, z, (kind === 'paw' ? 0.3 : 0.3) + Math.min(0.28, speed * 0.06)); if (!s) return;
    const w = kind === 'paw' ? 0.06 : 0.085; this.kinds[kind].put(this.g, x + Math.cos(s.yaw) * w * s.side, z - Math.sin(s.yaw) * w * s.side, s.yaw + (kind === 'foot' ? s.side * 0.12 : 0) + (Math.random() - 0.5) * 0.3, this.t, s.side);
  }
  /** Le quattro ruote del caddy: due solchi continui. */
  drive(id: string, x: number, z: number, yaw: number): void {
    if (!this.on) { this.last.delete(id); return; }
    const p = this.last.get(id), at = p ? { ...p } : null, s = this.far(id, x, z, 0.27); if (!s || !at) return;
    const n = Math.max(1, Math.ceil(Math.hypot(x - at.x, z - at.z) / 0.3));
    for (let i = 1; i <= n; i++) for (const e of [-0.5, 0.5]) { const u = at.x + ((x - at.x) * i) / n, v = at.z + ((z - at.z) * i) / n, k = -0.66; this.kinds.tyre.put(this.g, u + Math.cos(yaw) * e + Math.sin(yaw) * k, v - Math.sin(yaw) * e + Math.cos(yaw) * k, yaw, this.t); }
  }
  /** Gomme che strisciano: due strisce scure dietro le ruote posteriori. */
  skid(x: number, z: number, yaw: number, way: number): void {
    const p = this.slide; if (Math.hypot(x - p.x, z - p.z) < 0.24) return; this.slide = { x, z };
    for (const e of [-0.5, 0.5]) this.kinds.skid.put(this.g, x + Math.cos(yaw) * e - Math.sin(yaw) * 0.66, z - Math.sin(yaw) * e - Math.cos(yaw) * 0.66, way, this.t);
  }
  update(dt: number): void {
    this.t += dt; this.wait -= dt;
    for (const k of Object.values(this.kinds)) k.flush();
    if (this.wait < 0) { this.wait = 0.4; const snow = Math.min(1, Math.max(0, (air.snow - 0.08) / 0.35)); for (const [name, k] of Object.entries(this.kinds)) k.fade(this.t, name === 'skid' ? 1 : snow); }
  }
  clear(): void { this.last.clear(); for (const k of Object.values(this.kinds)) k.clear(); }
}
