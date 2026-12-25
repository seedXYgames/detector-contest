// Un personaggio intero in un solo modello leggero: si vede da lontano e fa sempre l'ombra al posto dei pezzi fini.
import { Bone } from '@babylonjs/core/Bones/bone';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { Material } from '@babylonjs/core/Materials/material';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { fits, wearShape } from './models';
import type { DollJob } from './shapes';

const Q = new Quaternion(), A = new Matrix(), B = new Matrix(), INV = new Matrix();
const local = (n: TransformNode, out: Matrix): void => {
  if (n.rotationQuaternion) Q.copyFrom(n.rotationQuaternion); else Quaternion.RotationYawPitchRollToRef(n.rotation.y, n.rotation.x, n.rotation.z, Q);
  Matrix.ComposeToRef(n.scaling, Q, n.position, out);
};

/** Ossa senza gerarchia: ognuna copia la posa del pezzo corrispondente, una volta per fotogramma. */
export class Strings extends Skeleton {
  private data: Float32Array; private frame = -1;
  constructor(scene: Scene, private root: TransformNode, private nodes: () => (TransformNode | null)[], count: number) {
    super('doll', 'doll', scene);
    for (let i = 0; i < count; i++) new Bone(`b${i}`, this, null, Matrix.Identity());
    this.useTextureToStoreBoneMatrices = false;
    this.data = new Float32Array(16 * (count + 1));
  }
  override prepare(): void { /* le matrici si calcolano quando servono */ }
  override getTransformMatrices(): Float32Array {
    const now = this.getScene().getFrameId();
    if (now === this.frame) return this.data;
    this.frame = now;
    let inverse = false;
    this.nodes().forEach((n, i) => {
      if (!n) { this.data.fill(0, i * 16, i * 16 + 16); return; }
      local(n, A);
      let p = n.parent as TransformNode | null;
      for (; p && p !== this.root; p = p.parent as TransformNode | null) { local(p, B); A.multiplyToRef(B, A); }
      // gli attrezzi in mano hanno coordinate del mondo
      if (!p) { if (!inverse) { this.root.computeWorldMatrix(true).invertToRef(INV); inverse = true; } A.multiplyToRef(INV, A); }
      A.copyToArray(this.data, i * 16);
    });
    return this.data;
  }
}
export const LOW = new Vector3(-1.5, -0.5, -1.9), HIGH = new Vector3(1.5, 2.6, 1.9);

const FAINT = 20;

export class Doll {
  readonly mesh: Mesh;
  /** La versione per chi è a più di venti metri: entra in uso appena è pronta. */
  private faint: Mesh; private paired = false;
  private strings: Strings;
  /** `nodes` in ordine come i pezzi dell'ordine di scultura; null = pezzo che ora non si vede. */
  constructor(scene: Scene, mat: Material, private root: TransformNode, nodes: () => (TransformNode | null)[], count: number) {
    const m = (this.mesh = new Mesh('doll', scene));
    m.material = mat; m.parent = root; m.isPickable = false; m.receiveShadows = true; m.numBoneInfluencers = 1;
    m.skeleton = this.strings = new Strings(scene, root, nodes, count);
    const f = (this.faint = new Mesh('doll-faint', scene));
    f.material = mat; f.isPickable = false; f.receiveShadows = true; f.numBoneInfluencers = 1; f.skeleton = this.strings; f.setEnabled(false);
  }
  wear(job: DollJob, rank: number): void {
    wearShape(this.mesh, job, rank, (m) => {
      m.setBoundingInfo(new BoundingInfo(LOW, HIGH, this.root.getWorldMatrix()));
      this.faint.useVertexColors = m.useVertexColors;
      wearShape(this.faint, { ...job, faint: true }, rank + 1, () => { if (!this.paired) { this.paired = true; this.faint.setEnabled(true); this.mesh.addLODLevel(FAINT, this.faint); } });
    });
  }
  get ready(): boolean { return fits(this.mesh); }
  /** Fuori dalla vista resta comunque nelle ombre. */
  set seen(v: boolean) { this.mesh.layerMask = v ? 0x0fffffff : 0; }
  dispose(): void { this.strings.dispose(); this.mesh.dispose(); this.faint.dispose(); }
}
