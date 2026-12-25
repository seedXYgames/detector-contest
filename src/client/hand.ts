// Una mano vera: palmo, quattro dita di tre falangi e pollice, mossi da ossa. Si apre, si rilassa e si stringe attorno a un manico.
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { Material } from '@babylonjs/core/Materials/material';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Body, Outfit } from '../shared/catalog';
import { HIGH, LOW, Strings } from './doll';
import { wearShape } from './models';
import { PHALANX, RIG, type PartName } from './people';
import type { PartJob } from './shapes';

/** Per dito, dall'indice al mignolo: altezza e sporgenza della nocca, misura. */
const FINGERS = [[0.0275, 0.033, 0.97], [0.0092, 0.0375, 1.06], [-0.0092, 0.035, 1], [-0.0262, 0.0275, 0.84]] as const;
/** Piega delle tre falangi con la mano sciolta e con il pugno chiuso. */
const LOOSE = [[0.2, 0.34, 0.2], [0.27, 0.4, 0.24], [0.34, 0.46, 0.28], [0.42, 0.5, 0.3]] as const, SHUT = [0.72, 1.38, 1.12] as const;
/** Centro del manico impugnato, rispetto al polso. */
const HOLD = [0.027, 0, 0.026] as const;
/** Quanto si può piegare il polso per seguire un manico. */
const BEND = 0.86;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const toward = (x: number, y: number, z: number): Quaternion => { const l = Math.hypot(x, y, z); return new Quaternion(-y / l, x / l, 0, 1 + z / l).normalize(); };

export class Hand {
  readonly mesh: Mesh;
  private palm: TransformNode; private joints: TransformNode[][] = []; private thumb: TransformNode[]; private strings: Strings;
  private shut = 0; private t = Math.random() * 60; private tilt = new Quaternion();
  constructor(scene: Scene, mat: Material, root: TransformNode, group: TransformNode, wrist: TransformNode, private side: number) {
    const node = (parent: TransformNode, z = 0) => { const n = new TransformNode('joint', scene); n.parent = parent; n.position.z = z; n.rotationQuaternion = new Quaternion(); return n; };
    this.palm = node(wrist, RIG.arm);
    for (const [y, z, k] of FINGERS) { const a = node(this.palm); a.position.set(0, y, z); a.scaling.setAll(k); const b = node(a, PHALANX[0]); this.joints.push([a, b, node(b, PHALANX[1])]); }
    const a = node(this.palm); a.position.set(-side * 0.01, 0.026, -0.012); this.thumb = [a, node(a, PHALANX[3])];
    const all = [this.palm, ...this.joints.flat(), ...this.thumb];
    const m = (this.mesh = new Mesh('hand', scene));
    m.material = mat; m.parent = group; m.isPickable = false; m.receiveShadows = true; m.numBoneInfluencers = 1;
    m.skeleton = this.strings = new Strings(scene, root, () => all, all.length);
  }
  wear(body: Body, outfit: Outfit, rank: number): void {
    const n = (k: string): PartJob => ({ kind: 'person', part: (k + (this.side < 0 ? 'L' : 'R')) as PartName, body, outfit, equipped: false, low: false });
    wearShape(this.mesh, { kind: 'doll', whole: true, of: [n('palm'), ...FINGERS.flatMap(() => [n('boneA'), n('boneB'), n('boneC')]), n('pollA'), n('pollB')] }, rank, (m) => m.setBoundingInfo(new BoundingInfo(LOW, HIGH, m.parent!.getWorldMatrix())));
  }
  /** `handle`: verso del manico rispetto al polso, dalla parte del pollice; null = mano libera. `ease`: 1 = del tutto sciolta, 0 = tesa come correndo. */
  move(dt: number, handle: Vector3 | null, ease: number): void {
    this.t += dt; const s = this.side, t = this.t;
    this.shut += ((handle ? 1 : 0) - this.shut) * (1 - Math.exp(-dt * 13)); if (dt === 0) this.shut = handle ? 1 : 0;
    const k = this.shut, want = new Quaternion();
    if (handle) {
      const v = handle.normalizeToNew(), angle = Math.acos(Math.max(-1, Math.min(1, v.y))), axis = Vector3.Cross(Y, v);
      if (axis.lengthSquared() > 1e-6) Quaternion.RotationAxisToRef(axis.normalize(), Math.min(angle, BEND), want);
    } else {
      // il polso libero non è mai del tutto fermo
      Quaternion.RotationAxis(Y, -s * (0.12 + 0.07 * Math.sin(t * 0.9))).multiplyToRef(Quaternion.RotationAxis(X, 0.1 + 0.08 * Math.sin(t * 0.63 + 1)), want);
    }
    if (dt === 0) this.tilt.copyFrom(want); else Quaternion.SlerpToRef(this.tilt, want, 1 - Math.exp(-dt * 14), this.tilt);
    this.palm.rotationQuaternion!.copyFrom(this.tilt);
    new Vector3(s * HOLD[0] * k, 0, -HOLD[2] * k).rotateByQuaternionToRef(this.tilt, this.palm.position); this.palm.position.z += RIG.arm;
    this.joints.forEach((chain, i) => {
      // le dita respirano una dopo l'altra, dal mignolo all'indice
      const wave = 0.13 * Math.sin(t * 1.1 - i * 0.55) + 0.07 * Math.sin(t * 0.47 + i * 1.3), tight = 0.55 * (1 - ease);
      chain.forEach((n, j) => {
        const curl = (LOOSE[i][j] + wave * (j ? 0.8 : 1) + tight) * (1 - k) + (SHUT[j] + (i === 0 ? -0.06 : 0)) * k;
        const q = n.rotationQuaternion!; Quaternion.RotationAxisToRef(Y, -s * curl, q);
        if (!j) Quaternion.RotationAxis(X, (i - 1.4) * 0.055 * (1 - k)).multiplyToRef(q, q);
      });
    });
    const sway = 0.08 * Math.sin(t * 0.8 + 2);
    Quaternion.SlerpToRef(toward(-s * (0.32 + sway), 0.42, 0.85), toward(-s * 0.7, -0.12, 0.62), k, this.thumb[0].rotationQuaternion!);
    Quaternion.SlerpToRef(toward(-s * 0.18, -0.16 + sway, 0.95), toward(s * 0.05, -0.62, 0.78), k, this.thumb[1].rotationQuaternion!);
  }
  dispose(): void { this.strings.dispose(); this.mesh.dispose(); }
}
