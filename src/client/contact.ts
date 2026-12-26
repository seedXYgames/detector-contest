// Ombra di contatto: una macchia scura e sfumata sotto personaggi e animali. Non sotto oggetti, massi e tronchi: lì sembrava finta.
// Non dipende dal sole: c'è anche all'ombra, di notte e in qualità Bassa. Una sola chiamata di disegno.
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { floorAt, type World } from '../shared/world';
import { on } from './effects';

class Spots {
  private m: Float32Array; private c: Float32Array; n = 0; readonly mesh: Mesh;
  constructor(scene: Scene, private many: number, mat: StandardMaterial) {
    this.m = new Float32Array(many * 16); this.c = new Float32Array(many * 4).fill(1);
    const mesh = (this.mesh = new Mesh('contact', scene)), v = new VertexData();
    v.positions = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]; v.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; v.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; v.indices = [0, 1, 2, 0, 2, 3]; v.applyToMesh(mesh);
    mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.hasVertexAlpha = true; mesh.alphaIndex = 0;
    mesh.thinInstanceSetBuffer('matrix', this.m, 16, false); mesh.thinInstanceSetBuffer('color', this.c, 4, false); mesh.thinInstanceCount = 0;
  }
  put(w: World, x: number, z: number, hw: number, hl: number, yaw: number, dark: number): void {
    if (this.n >= this.many || dark < 0.02) return;
    // inclinata come il suolo sotto tutta la macchia
    const e = Math.max(0.2, (hw + hl) / 2), y = floorAt(w, x, z), slope = (a: number, b: number) => { const d = (a - b) / (2 * e); return Math.abs(d) > 1.2 ? 0 : d; };
    const sx = slope(floorAt(w, x + e, z), floorAt(w, x - e, z)), sz = slope(floorAt(w, x, z + e), floorAt(w, x, z - e)), s = Math.sin(yaw), c = Math.cos(yaw), m = this.m, o = this.n * 16;
    m[o] = c * hw; m[o + 1] = (c * sx - s * sz) * hw; m[o + 2] = -s * hw; m[o + 4] = -sx; m[o + 5] = 1; m[o + 6] = -sz; m[o + 8] = s * hl; m[o + 9] = (s * sx + c * sz) * hl; m[o + 10] = c * hl; m[o + 12] = x; m[o + 13] = y + 0.012 + 0.012 * e; m[o + 14] = z; m[o + 15] = 1;
    this.c[this.n++ * 4 + 3] = dark;
  }
  flush(): void {
    this.mesh.thinInstanceCount = this.n; this.mesh.setEnabled(this.n > 0);
    if (this.n) { this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('color'); }
  }
}

export class Contacts {
  private moving: Spots; private at = { x: 1e9, z: 1e9 }; private world: World | null = null;
  constructor(scene: Scene) {
    const N = 64, px = new Uint8Array(N * N * 4), mat = new StandardMaterial('contact', scene);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      // fra un cerchio e un quadrato smussato: va bene per due piedi vicini
      const u = Math.abs((i + 0.5) / N * 2 - 1), v = Math.abs((j + 0.5) / N * 2 - 1), r = Math.min(1, (u ** 2.6 + v ** 2.6) ** (1 / 2.6)), k = Math.min(1, (1 - r) / 0.62);
      px[(j * N + i) * 4 + 3] = 255 * k * k * (3 - 2 * k);
    }
    const t = RawTexture.CreateRGBATexture(px, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.hasAlpha = true;
    mat.diffuseTexture = t; mat.useAlphaFromDiffuseTexture = true; mat.disableLighting = true; mat.specularColor.set(0, 0, 0); mat.backFaceCulling = false; mat.zOffset = -2; mat.disableDepthWrite = true;
    this.moving = new Spots(scene, 160, mat);
  }
  /** Chi si muove, un fotogramma per volta: `lift` = metri da terra, `w` e `l` mezza larghezza e mezza lunghezza. */
  spot(x: number, z: number, w = 0.36, l = w, yaw = 0, lift = 0, dark = 0.5): void {
    const W = this.world; if (!W || !on.contact) return;
    const d = Math.hypot(x - this.at.x, z - this.at.z); if (d > 60) return;
    this.moving.put(W, x, z, w * (1 + lift * 0.4), l * (1 + lift * 0.4), yaw, dark * Math.max(0, 1 - lift * 1.1) * Math.min(1, (60 - d) / 15));
  }
  /** Da chiamare una volta per fotogramma, dopo gli `spot`. */
  update(w: World, x: number, z: number): void { this.moving.flush(); this.moving.n = 0; this.world = w; this.at = { x, z }; }
}
