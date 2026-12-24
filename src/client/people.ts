// Le persone del villaggio (Microsoft Rocketbox, licenza MIT: vedi CREDITS.md).
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { KeeperId } from '../shared/world';
import index from './assets/people/people.json';
import { named, Rig, RigPack, type RigInfo } from './rig';

const PACK = new RigPack(named(import.meta.glob('./assets/people/*.{webp,bin}', { query: '?url', import: 'default', eager: true })), 'people.bin', () => 1.35);
interface Info extends RigInfo { head: number; neck: number[]; neckB: number }
const PEOPLE = index as unknown as Record<KeeperId, Info>;
/** fotogrammi al secondo dei movimenti */
const FPS = 10;

export class Person {
  readonly top: number;
  private rig: Rig; private time = Math.random() * 8; private gesture = -1; private mix = 0;
  private neck = new Vector3(); private q = new Quaternion(); private turn = new Matrix();

  static async load(scene: Scene, id: KeeperId, parent: TransformNode): Promise<Person> { return new Person(scene, PEOPLE[id], parent, await PACK.data()); }
  private constructor(scene: Scene, private info: Info, parent: TransformNode, data: ArrayBuffer) { this.rig = new Rig(scene, info, PACK, data, parent); this.top = info.top; }
  get meshes(): Mesh[] { return this.rig.meshes; }

  /** Accoglie chi si avvicina: un gesto solo, poi torna a riposo. */
  greet(): void { if (this.gesture < 0) this.gesture = 0; }

  /** `turn` = quanto gira la testa di lato, in radianti. */
  update(dt: number, turn: number): void {
    const { info, rig, neck, q } = this, long = rig.frames(1) / FPS - 0.6;
    this.time += dt;
    if (this.gesture >= 0 && (this.gesture += dt) > long) this.gesture = -1;
    this.mix += ((this.gesture >= 0 ? 1 : 0) - this.mix) * (1 - Math.exp(-dt * 5));
    rig.sample(0, this.time * FPS);
    if (this.mix > 0.004) rig.sample(1, Math.max(0, this.gesture < 0 ? long : this.gesture) * FPS, this.mix, false);
    // la testa gira attorno alla base del collo, che a sua volta segue il busto
    const o = info.neckB * 7, p = rig.pose;
    q.set(p[o], p[o + 1], p[o + 2], p[o + 3]).normalize();
    new Vector3(info.neck[0], info.neck[1], info.neck[2]).rotateByQuaternionToRef(q, neck); neck.addInPlaceFromFloats(p[o + 4], p[o + 5], p[o + 6]);
    rig.apply((bone, m) => {
      if (!turn || (bone !== info.head && bone !== info.neckB)) return;
      Matrix.RotationYToRef(bone === info.head ? turn : turn * 0.45, this.turn);
      const t = m.getTranslation();
      m.setTranslationFromFloats(t.x - neck.x, t.y - neck.y, t.z - neck.z); m.multiplyToRef(this.turn, m); m.addTranslationFromFloats(neck.x, neck.y, neck.z);
    });
  }
}
