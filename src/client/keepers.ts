// Chi manda avanti i luoghi del villaggio: alti appena più dei cercatori, con vestiti e attrezzi del mestiere propri.
import type { Material } from '@babylonjs/core/Materials/material';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { KEEPER_AT, type KeeperId } from '../shared/world';
import type { Errand } from './hearth';
import { KEEPER_PARTS, LOOKS, type KeeperPart, type Look } from './keeperShapes';
import { Doll } from './doll';
import { fits, wearShape } from './models';

/** Un cercatore è alto circa 1,25 m. */
export const SIZE = 0.72;

/** Dove sta ogni pezzo: gambe, testa e braccia ruotano attorno al proprio perno. */
export const spot = (part: KeeperPart, w: number): [number, number, number] =>
  part === 'head' ? [0, 1.42, 0] : part === 'armR' ? [0.225 * w + 0.03, 1.31, 0] : part === 'armL' ? [-0.225 * w - 0.03, 1.31, 0] : part === 'legR' ? [0.105 * w, 0.84, 0] : part === 'legL' ? [-0.105 * w, 0.84, 0] : [0, 0, 0];

export class Keeper {
  readonly name: string;
  x: number; z: number;
  /** altezza della targhetta con il nome */
  readonly top: number;
  private root: TransformNode; private body: Mesh; private head: Mesh; private armR: Mesh; private armL: Mesh; private legs: Mesh[]; private step = 0; private lids: Mesh;
  private look: Look; private yaw: number; private t: number;
  private group: TransformNode; private doll: Doll; private parts: Mesh[];
  /** `onMesh` riceve il solo modello che fa ombra. */
  constructor(scene: Scene, mat: Material, readonly id: KeeperId, onMesh: (m: Mesh) => void) {
    const l = (this.look = LOOKS[id]), at = KEEPER_AT[id];
    this.name = l.name; this.x = at.x; this.z = at.z; this.yaw = at.yaw; this.t = at.x * 1.7 + at.z;
    const size = SIZE * (1 + (l.scale - 1) * 0.5);
    this.top = (2.12 + (id === 'club' || id === 'wear' ? 0.2 : 0)) * size;
    this.root = new TransformNode(`keeper-${id}`, scene); this.root.scaling.setAll(size);
    this.group = new TransformNode('parts', scene); this.group.parent = this.root;
    const p = Object.fromEntries(KEEPER_PARTS.map((part) => {
      const m = new Mesh(part, scene); m.material = mat; m.parent = this.group; m.position.set(...spot(part, l.girth)); m.receiveShadows = true; m.isPickable = false;
      wearShape(m, { kind: 'keeper', id, part, low: false }, 1);
      return [part, m];
    })) as Record<KeeperPart, Mesh>;
    p.lids.parent = p.head; p.lids.position.set(0, 0, 0); this.lids = p.lids;
    const whole = KEEPER_PARTS.filter((k) => k !== 'lids'); this.parts = whole.map((k) => p[k]);
    this.doll = new Doll(scene, mat, this.root, () => this.parts, whole.length); onMesh(this.doll.mesh);
    this.doll.wear({ kind: 'doll', of: whole.map((part) => ({ kind: 'keeper', id, part, low: true })) }, 1);
    this.legs = [p.legL, p.legR]; this.body = p.body; this.head = p.head; this.armR = p.armR; this.armL = p.armL;
  }
  /** `look` = giocatore vicino da seguire con lo sguardo; `errand` = va ad accendere o spegnere il camino. */
  update(dt: number, floor: number, look: { x: number; z: number } | null, errand: Errand | null = null): void {
    this.t += dt;
    this.lids.setEnabled((this.t * 0.37) % 1 < 0.05);
    const breath = Math.sin(this.t * 1.7), l = this.look;
    const home = KEEPER_AT[this.id], at = errand ?? home, walk = !!errand?.walking, act = errand?.act ?? 0;
    this.x = at.x; this.z = at.z;
    const d = at.yaw - this.yaw; this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 8));
    this.step = walk ? this.step + dt * 7.2 : 0; const sw = Math.sin(this.step);
    this.legs[0].rotation.x = sw * 0.5; this.legs[1].rotation.x = -sw * 0.5;
    this.root.setEnabled(true); this.root.position.set(this.x, floor + (walk ? Math.abs(Math.cos(this.step)) * 0.02 : 0), this.z);
    this.root.rotation.y = this.yaw; this.root.rotation.x = Math.sin(Math.min(1, act) * Math.PI) * 0.35;
    if (errand) look = null;
    let turn = Math.sin(this.t * 0.35) * 0.25;
    if (look) { let a = Math.atan2(look.x - this.x, look.z - this.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.7) turn = Math.max(-0.95, Math.min(0.95, a)); }
    this.head.rotation.y += (turn - this.head.rotation.y) * (1 - Math.exp(-dt * 5));
    this.head.position.y = 1.42 + breath * 0.006; this.body.scaling.x = 1 + breath * 0.006;
    // il fabbro batte, gli altri si muovono appena; la cassa del Magazzino resta ferma tra le mani
    const beat = this.id === 'smith' ? -(Math.max(0, Math.sin(this.t * 2.6)) ** 2) * 0.55 : this.id === 'warehouse' ? 0 : breath * 0.03;
    this.armR.rotation.x = l.arms[0] + beat; this.armL.rotation.x = l.arms[1] - (this.id === 'warehouse' ? 0 : breath * 0.03);
    if (walk) this.armL.rotation.x = sw * 0.5; else if (act) this.armL.rotation.x = this.armR.rotation.x = -1.2 + Math.sin(this.t * 9) * 0.25;
  }
  /** Da vicino i pezzi fini, da lontano il modello unico. */
  near(v: boolean): void { const fine = v && this.parts.every(fits); if (this.group.isEnabled(false) !== fine) this.group.setEnabled(fine); this.doll.seen = !fine; }
  hide(): void { this.root.setEnabled(false); }
}
export const KEEPERS = Object.keys(KEEPER_AT) as KeeperId[];
