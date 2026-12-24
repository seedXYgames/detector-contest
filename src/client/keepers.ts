// Chi manda avanti i luoghi del villaggio: persone adulte con il vestito del mestiere, ben diverse dai cercatori.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { KEEPER_AT, type KeeperId } from '../shared/world';
import { Person } from './people';

const NAMES: Record<KeeperId, string> = { tools: 'Ottone', wear: 'Taffetà', smith: 'Bullone', club: 'Contessa', dungeon: 'Guardiano', warehouse: 'Baule', museum: 'Professor Teca' };

/** I cercatori sono piccoli: a grandezza naturale le persone li sovrasterebbero. */
const SIZE = 0.84;

export class Keeper {
  readonly name: string;
  readonly x: number; readonly z: number;
  /** altezza della targhetta con il nome */
  top = 1.95;
  private root: TransformNode; private person: Person | null = null;
  private yaw: number; private turn = 0; private near = false;
  constructor(scene: Scene, readonly id: KeeperId, onMesh: (m: Mesh) => void) {
    const at = KEEPER_AT[id];
    this.name = NAMES[id]; this.x = at.x; this.z = at.z; this.yaw = at.yaw;
    this.root = new TransformNode(`keeper-${id}`, scene); this.root.scaling.setAll(SIZE);
    void Person.load(scene, id, this.root).then((p) => { this.person = p; this.top = p.top * SIZE + 0.1; for (const m of p.meshes) onMesh(m); }, (e) => console.warn('personaggio non caricato', id, e));
  }
  /** `look` = giocatore vicino da seguire con lo sguardo. */
  update(dt: number, floor: number, look: { x: number; z: number } | null): void {
    this.root.setEnabled(true); this.root.position.set(this.x, floor, this.z);
    this.root.rotation.y = this.yaw;
    let turn = 0;
    if (look) { let a = Math.atan2(look.x - this.x, look.z - this.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.9) turn = Math.max(-0.95, Math.min(0.95, a)); }
    this.turn += (turn - this.turn) * (1 - Math.exp(-dt * 4));
    if (look && !this.near) this.person?.greet();
    this.near = !!look;
    this.person?.update(dt, this.turn);
  }
  hide(): void { this.near = false; if (this.root.isEnabled()) this.root.setEnabled(false); }
}
export const KEEPERS = Object.keys(KEEPER_AT) as KeeperId[];
