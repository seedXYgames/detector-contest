// Corpi con ossa e movimenti registrati (persone e animali). Le ossa sono già risolte per fotogramma: qui si interpola
// e si sfuma fra due movimenti; niente gerarchia da percorrere.
import { Bone } from '@babylonjs/core/Bones/bone';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Node } from '@babylonjs/core/node';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Tools } from '@babylonjs/core/Misc/tools';
import type { Scene } from '@babylonjs/core/scene';
import { airy } from './matter';
import { embossed } from './relief';
import { RimPlugin } from './rim';

interface Prim { m: string; a: number; bump: boolean; v: number; i: number; p: number; n: number; u: number; us: number; b: number; w: number; x: number }
export interface RigInfo { bones: number; top: number; prims: Prim[]; clips: { n: number; q: number; t: number }[] }
/** Portata di vertici e spostamenti (m) nei numeri compressi. */
const REACH = 2.5, SHIFT = 3;

/** Una cartella di corpi: numeri in un file solo, immagini accanto. */
export class RigPack {
  private file: Promise<ArrayBuffer> | null = null;
  private mats = new Map<string, StandardMaterial>();
  constructor(private urls: Record<string, string>, private bin: string, private gain: (skin: string) => number) {}
  data(): Promise<ArrayBuffer> { return (this.file ??= Tools.LoadFileAsync(this.urls[this.bin], true)); }
  material(scene: Scene, s: Prim): StandardMaterial {
    const old = this.mats.get(s.m);
    if (old) return old;
    const m = airy(`rig.${s.m}`, scene, 2), t = new Texture(this.urls[`${s.m}.webp`], scene);
    t.anisotropicFilteringLevel = 8; m.diffuseTexture = t; m.diffuseColor.setAll(this.gain(s.m)); m.specularColor.setAll(0.05);
    if (s.bump) { m.bumpTexture = new Texture(this.urls[`${s.m}_n.webp`], scene); m.bumpTexture.level = 0.9; embossed(m); }
    // capelli e ciglia: ritagliati, visibili dai due lati
    if (s.a) { t.hasAlpha = true; m.alphaCutOff = 0.4; m.backFaceCulling = false; m.twoSidedLighting = false; }
    new RimPlugin(m); this.mats.set(s.m, m);
    return m;
  }
}
/** Nomi dei file di una cartella, senza il percorso. */
export const named = (urls: Record<string, unknown>): Record<string, string> => Object.fromEntries(Object.entries(urls).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1), v as string]));

const TMP = new Float32Array(4), Q = new Quaternion(), P = new Vector3(), M = new Matrix();

export class Rig {
  readonly meshes: Mesh[] = [];
  /** per osso: rotazione (4) e spostamento (3) */
  readonly pose: Float32Array;
  private skeleton: Skeleton; private bones: Bone[] = [];
  private clips: { q: Int16Array; t: Int16Array; n: number }[];

  constructor(scene: Scene, readonly info: RigInfo, pack: RigPack, data: ArrayBuffer, parent: Node) {
    this.pose = new Float32Array(info.bones * 7);
    this.clips = info.clips.map((c) => ({ n: c.n, q: new Int16Array(data, c.q, c.n * info.bones * 4), t: new Int16Array(data, c.t, c.n * info.bones * 3) }));
    this.skeleton = new Skeleton('rig', `rig-${rigs++}`, scene);
    for (let i = 0; i < info.bones; i++) this.bones.push(new Bone(`b${i}`, this.skeleton, null, Matrix.Identity()));
    for (const s of info.prims) {
      const q = new Int16Array(data, s.p, s.v * 3), n = new Int8Array(data, s.n, s.v * 4), u = new Uint16Array(data, s.u, s.v * 2), w = new Uint8Array(data, s.w, s.v * 4);
      const vd = new VertexData(), pos = new Float32Array(s.v * 3), nor = new Float32Array(s.v * 3), weights = new Float32Array(s.v * 4);
      for (let i = 0; i < s.v; i++) {
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = (q[i * 3 + k] / 32767) * REACH; nor[i * 3 + k] = n[i * 4 + k] / 127; }
        const sum = w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3];
        for (let k = 0; k < 4; k++) weights[i * 4 + k] = w[i * 4 + k] / sum;
      }
      vd.positions = pos; vd.normals = nor; vd.uvs = Float32Array.from(u, (v) => (v / 65535) * s.us); vd.indices = new Uint32Array(new Uint16Array(data, s.x, s.i));
      vd.matricesIndices = Float32Array.from(new Uint8Array(data, s.b, s.v * 4)); vd.matricesWeights = weights;
      const mesh = new Mesh(`rig-${s.m}`, scene);
      vd.applyToMesh(mesh); mesh.material = pack.material(scene, s); mesh.skeleton = this.skeleton; mesh.parent = parent; mesh.receiveShadows = true; mesh.isPickable = false;
      this.meshes.push(mesh);
    }
  }
  frames(clip: number): number { return this.clips[clip].n; }

  /** Posa al fotogramma `f` (anche frazionario); con `weight` < 1 si mescola a quella già presente. */
  sample(clip: number, f: number, weight = 1, loop = true): void {
    const c = this.clips[clip], w0 = Math.floor(f), a = loop ? w0 % c.n : Math.min(c.n - 1, w0), b = loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1), k = f - w0, pose = this.pose, N = this.info.bones;
    for (let i = 0; i < N; i++) {
      const qa = (a * N + i) * 4, qb = (b * N + i) * 4, ta = (a * N + i) * 3, tb = (b * N + i) * 3, o = i * 7;
      let dot = 0, base = 0;
      for (let j = 0; j < 4; j++) dot += c.q[qa + j] * c.q[qb + j];
      const s = dot < 0 ? -1 : 1;
      for (let j = 0; j < 4; j++) TMP[j] = (c.q[qa + j] * (1 - k) + s * c.q[qb + j] * k) / 32767;
      if (weight < 1) for (let j = 0; j < 4; j++) base += TMP[j] * pose[o + j];
      const g = base < 0 ? -weight : weight;
      for (let j = 0; j < 4; j++) pose[o + j] = weight < 1 ? pose[o + j] * (1 - weight) + TMP[j] * g : TMP[j];
      for (let j = 0; j < 3; j++) { const v = ((c.t[ta + j] * (1 - k) + c.t[tb + j] * k) / 32767) * SHIFT; pose[o + 4 + j] = weight < 1 ? pose[o + 4 + j] * (1 - weight) + v * weight : v; }
    }
  }
  /** Porta la posa sulle ossa; `bend` può ritoccare la matrice di ognuna. */
  apply(bend?: (bone: number, m: Matrix) => void): void {
    const pose = this.pose;
    for (let i = 0; i < this.info.bones; i++) {
      const o = i * 7;
      Q.set(pose[o], pose[o + 1], pose[o + 2], pose[o + 3]).normalize(); P.set(pose[o + 4], pose[o + 5], pose[o + 6]);
      Matrix.ComposeToRef(Vector3.OneReadOnly, Q, P, M);
      bend?.(i, M);
      this.bones[i].getLocalMatrix().copyFrom(M);
    }
    this.bones[0].markAsDirty();
  }
  get body(): AbstractMesh { return this.meshes[0]; }
}
let rigs = 0;
