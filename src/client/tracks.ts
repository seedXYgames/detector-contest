// Orme nella neve: scarponi, zampe e ruote. Impronte adagiate sul terreno, che la neve nuova ricopre poco a poco.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { air } from './matter';

/** Durata di un'orma in secondi, larghezza e lunghezza in metri. */
const KINDS = { foot: { many: 1600, life: 300, w: 0.13, l: 0.23 }, paw: { many: 400, life: 200, w: 0.09, l: 0.1 }, tyre: { many: 3200, life: 260, w: 0.19, l: 0.31 }, skid: { many: 900, life: 45, w: 0.16, l: 0.34 } };
type Kind = keyof typeof KINDS;
interface Ground { height(x: number, z: number): number; /** neve posata lì: niente orme sotto un tetto, sui ponti o in acqua */ snowy(x: number, z: number): boolean }

class Prints {
  private m: Float32Array; private c: Float32Array; private born: Float32Array; private next = 0; private mesh: Mesh; private dirty = false; private any = false;
  constructor(scene: Scene, private kind: Kind, draw: (c: CanvasRenderingContext2D) => void) {
    const { many, w, l } = KINDS[kind];
    this.m = new Float32Array(many * 16); this.c = new Float32Array(many * 4).fill(1); this.born = new Float32Array(many).fill(-1e6);
    for (let i = 0; i < many; i++) this.c[i * 4 + 3] = 0;
    const tex = new DynamicTexture(`print.${kind}`, { width: 128, height: 256 }, scene, true); draw(tex.getContext() as unknown as CanvasRenderingContext2D); tex.hasAlpha = true; tex.update();
    const mat = new StandardMaterial(`print.${kind}`, scene); mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.specularColor.set(0, 0, 0); mat.maxSimultaneousLights = 8; mat.zOffset = -3; mat.backFaceCulling = false;
    const mesh = (this.mesh = new Mesh(`prints.${kind}`, scene)), v = new VertexData();
    v.positions = [-w / 2, 0, -l / 2, w / 2, 0, -l / 2, w / 2, 0, l / 2, -w / 2, 0, l / 2]; v.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; v.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; v.indices = [0, 1, 2, 0, 2, 3]; v.applyToMesh(mesh);
    mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.receiveShadows = true;
    mesh.thinInstanceSetBuffer('matrix', this.m, 16, false); mesh.thinInstanceSetBuffer('color', this.c, 4, false); mesh.hasVertexAlpha = true; mesh.setEnabled(false);
  }
  /** Impronta in un punto, girata di `yaw` e inclinata come il suolo. */
  put(g: Ground, x: number, z: number, yaw: number, now: number, flip = 1): void {
    if (this.kind !== 'skid' && !g.snowy(x, z)) return;
    const e = 0.12, y = g.height(x, z), sx = (g.height(x + e, z) - g.height(x - e, z)) / (2 * e), sz = (g.height(x, z + e) - g.height(x, z - e)) / (2 * e);
    const i = this.next, o = i * 16, s = Math.sin(yaw), c = Math.cos(yaw), m = this.m; this.next = (i + 1) % KINDS[this.kind].many;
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

/** Conca bluastra con l'orlo chiaro della neve smossa. */
const PIT = 'rgba(128,146,176,.72)', DEEP = 'rgba(96,114,148,.8)', RIM = 'rgba(236,242,250,.45)';
export class Tracks {
  private t = 0; private wait = 0; private kinds: Record<Kind, Prints>;
  /** ultimo punto calcato da ciascuno e piede che tocca */
  private slide = { x: 0, z: 0 };
  private last = new Map<string, { x: number; z: number; side: number }>();
  constructor(scene: Scene, private g: Ground) {
    const blob = (c: CanvasRenderingContext2D, x: number, y: number, a: number, b: number, style: string) => { c.fillStyle = style; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
    this.kinds = {
      foot: new Prints(scene, 'foot', (c) => {
        c.filter = 'blur(5px)'; blob(c, 64, 88, 50, 82, RIM); blob(c, 64, 206, 42, 44, RIM); c.filter = 'blur(2px)';
        blob(c, 64, 88, 40, 72, PIT); blob(c, 64, 206, 32, 34, PIT); c.fillStyle = PIT; c.fillRect(38, 120, 52, 70);
        c.fillStyle = DEEP; for (let i = 0; i < 7; i++) c.fillRect(34 + Math.abs(i - 3) * 3, 36 + i * 17, 60 - Math.abs(i - 3) * 6, 7); for (let i = 0; i < 3; i++) c.fillRect(42, 190 + i * 14, 44, 6); c.filter = 'none';
      }),
      paw: new Prints(scene, 'paw', (c) => { c.filter = 'blur(3px)'; blob(c, 64, 170, 40, 62, PIT); for (const [x, y] of [[26, 84], [50, 46], [80, 46], [104, 84]]) blob(c, x, y, 13, 26, PIT); c.filter = 'none'; }),
      tyre: new Prints(scene, 'tyre', (c) => {
        c.filter = 'blur(4px)'; c.fillStyle = RIM; c.fillRect(6, -10, 18, 276); c.fillRect(104, -10, 18, 276); c.filter = 'blur(2px)'; c.fillStyle = PIT; c.fillRect(22, -10, 84, 276);
        c.strokeStyle = DEEP; c.lineWidth = 9; for (let i = -1; i < 9; i++) { c.beginPath(); c.moveTo(26, i * 32 + 22); c.lineTo(64, i * 32); c.lineTo(102, i * 32 + 22); c.stroke(); } c.filter = 'none';
      }),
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
    const w = kind === 'paw' ? 0.06 : 0.085; this.kinds[kind].put(this.g, x + Math.cos(s.yaw) * w * s.side, z - Math.sin(s.yaw) * w * s.side, s.yaw + (kind === 'foot' ? s.side * 0.12 : 0), this.t, s.side);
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
