// Modelli fotografici ripetuti con istanze: arredi del villaggio e dei luoghi.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { homely } from './indoor';
import { airy } from './matter';
import { realAssets } from './realAssets';
import { embossed } from './relief';
import { LustrePlugin } from './lustre';
import { rests, type Foot } from './contact';

/** Modello, punto d'appoggio, rotazione e scala (unica o per asse). I modelli di `assets/town` guardano +z. */
export interface Prop { model: string; variant?: number; x: number; y: number; z: number; yaw?: number; scale?: number | [number, number, number]; pitch?: number; /** luminosità del colore, 1 = come gli altri */ tone?: number }

const mats = new Map<string, StandardMaterial>();
/** Materiale di un modello: colore, rilievo e, per le foglie, ritaglio. */
export function modelMaterial(scene: Scene, name: string, sway = 0, threshold = 0.35): StandardMaterial {
  const key = `${name}/${sway}/${threshold}`, old = mats.get(key);
  if (old) return old;
  const A = realAssets(), i = A.mats[name], m = airy(`model.${name}`, scene, threshold, sway), t = A.tex.get(name), n = A.tex.get(`${name}_n`);
  if (t) m.diffuseTexture = t; else m.diffuseColor.set(i.c[0], i.c[1], i.c[2]);
  if (n) { m.bumpTexture = n; embossed(m); }
  if (i.a === 'M' && t) { t.hasAlpha = true; m.backFaceCulling = false; m.twoSidedLighting = false; m.alphaCutOff = 0.36; }
  m.specularColor.set(0.06, 0.06, 0.06);
  mats.set(key, m);
  return m;
}

const done = new WeakSet<StandardMaterial>();
/** Come `modelMaterial`, con la lucentezza propria dell'oggetto. */
function furnished(scene: Scene, name: string): StandardMaterial { const m = modelMaterial(scene, name); if (!done.has(m)) { done.add(m); new LustrePlugin(m, name); homely(m); } return m; }

export class Props {
  readonly meshes: Mesh[] = [];
  private lift: () => void;
  constructor(scene: Scene, list: Prop[], private gain = 1.7) {
    const groups = new Map<string, Prop[]>(), feet: Foot[] = [];
    for (const p of list) { const k = `${p.model}|${p.variant ?? 0}`, l = groups.get(k); if (l) l.push(p); else groups.set(k, [p]); }
    for (const [k, l] of groups) {
      const [name, variant] = k.split('|'), v = realAssets().models.get(name)![Number(variant)], buf = new Float32Array(l.length * 16);
      l.forEach((p, i) => {
        const s = p.scale ?? 1, [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
        Matrix.Compose(new Vector3(sx, sy, sz), Quaternion.RotationYawPitchRoll(p.yaw ?? 0, p.pitch ?? 0, 0), new Vector3(p.x, p.y, p.z)).copyToArray(buf, i * 16);
        // i lampioni sono larghi in alto ma poggiano su un piede stretto; ciò che è piatto non ha contatto da scurire
        const wide = /lamp/.test(name) ? 0.3 : 9, side = (d: number) => Math.min(wide, d) * 0.6 + 0.07;
        if (v.dim[1] * sy > 0.12) feet.push({ x: p.x, y: p.y, z: p.z, w: side(v.dim[0] * sx), l: side(v.dim[2] * sz), yaw: p.yaw ?? 0 });
      });
      for (const q of v.prims) {
        if (realAssets().mats[q.mat].a === 'B') continue; // vetri: non si vedono
        const m = new Mesh(`prop.${name}`, scene);
        q.vd.applyToMesh(m); m.material = furnished(scene, q.mat); m.isPickable = false; m.receiveShadows = true;
        m.thinInstanceSetBuffer('matrix', buf, 16, true);
        const col = new Float32Array(l.length * 4).fill(1); for (let i = 0; i < l.length; i++) col.fill(this.gain * (l[i].tone ?? 1), i * 4, i * 4 + 3);
        m.thinInstanceSetBuffer('color', col, 4, true); m.hasVertexAlpha = false;
        m.thinInstanceRefreshBoundingInfo(false); this.meshes.push(m);
      }
    }
    this.lift = rests(feet, () => !!this.meshes[0]?.isEnabled());
  }
  dispose(): void { this.lift(); for (const m of this.meshes) m.dispose(); this.meshes.length = 0; }
}
