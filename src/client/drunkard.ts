// Fiasco, l'ubriacone del villaggio: barcolla in giro con la bottiglia e di notte tiene accesa una torcia.
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { Doll } from './doll';
import { Geo } from './geo';
import { glows } from './glow';
import { SIZE, spot } from './keepers';
import { KEEPER_PARTS, LOOKS, type KeeperPart } from './keeperShapes';
import { fits, wearShape } from './models';
import type { Spree } from './stroll';

const BULB = new Vector3(0, 0, 0.36);
export class Drunkard {
  readonly name = LOOKS.drunk.name; readonly top = 2.2 * SIZE;
  x = 0; z = 0; yaw = 0;
  /** torcia in mano: di notte */ torch = false;
  private root: TransformNode; private group: TransformNode; private p: Record<KeeperPart, Mesh>; private lamp: Mesh; private doll: Doll; private fine: Mesh[];
  private t = 0; private step = 0; private pace = 0; private raise = 0; private sip = 0; private shown = false;
  constructor(scene: Scene, mat: Material, onMesh: (m: Mesh) => void) {
    this.root = new TransformNode('drunkard', scene); this.root.scaling.setAll(SIZE);
    this.group = new TransformNode('parts', scene); this.group.parent = this.root;
    const make = (name: string, parent: TransformNode) => { const m = new Mesh(name, scene); m.material = mat; m.parent = parent; m.receiveShadows = true; m.isPickable = false; return m; };
    this.p = Object.fromEntries(KEEPER_PARTS.map((part) => {
      const m = make(part, this.group); m.position.set(...spot(part, LOOKS.drunk.girth)); wearShape(m, { kind: 'keeper', id: 'drunk', part, low: false }, 1); return [part, m];
    })) as Record<KeeperPart, Mesh>;
    this.p.lids.parent = this.p.head; this.p.lids.position.setAll(0);
    this.lamp = make('torch', this.p.armL); this.lamp.scaling.setAll(0.6); this.lamp.position.set(-0.015, -0.545, 0.09); wearShape(this.lamp, { kind: 'tool', part: 'torch', key: '', low: false }, 2);
    const glass = new StandardMaterial('glass', scene); glass.disableLighting = true; glows(glass, 1.6); glass.emissiveColor.set(1, 0.94, 0.74);
    const g = new Geo(1); g.jit = 0; g.cyl(0, 0, 0.358, 0.14, 0.14, 0.012, 0xffffff, 'z', 20); g.build('lens', scene, glass, this.lamp).isPickable = false;
    const whole = KEEPER_PARTS.filter((k) => k !== 'lids'); this.fine = whole.map((k) => this.p[k]);
    this.doll = new Doll(scene, mat, this.root, () => [...this.fine, this.torch ? this.lamp : null], whole.length + 1); onMesh(this.doll.mesh);
    this.doll.wear({ kind: 'doll', of: [...whole.map((part) => ({ kind: 'keeper' as const, id: 'drunk' as const, part, low: true })), { kind: 'tool', part: 'torch', key: '', low: true }] }, 1);
    this.hide();
  }
  /** Punto da cui esce il fascio. */
  get lens(): Vector3 { return Vector3.TransformCoordinates(BULB, this.lamp.computeWorldMatrix(true)); }
  /** `at` = dove si trova adesso, `floor` = quota del suolo in un punto, `look` = giocatore vicino. */
  update(dt: number, at: Spree, floor: (x: number, z: number) => number, look: { x: number; z: number } | null): void {
    const { p } = this, ease = (k: number) => 1 - Math.exp(-dt * k), jump = !this.shown || Math.hypot(at.x - this.x, at.z - this.z) > 3;
    this.t += dt; this.shown = true;
    const k = jump ? 1 : ease(6), turn = at.yaw - this.yaw;
    this.x += (at.x - this.x) * k; this.z += (at.z - this.z) * k; this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (jump ? 1 : ease(4));
    this.pace += ((at.walking ? 1 : 0) - this.pace) * ease(6); this.raise += ((this.torch ? 1 : 0) - this.raise) * ease(8); this.sip += (at.sip - this.sip) * ease(7);
    const t = this.t, go = this.pace, sway = 0.75 * Math.sin(t * 1.35) + 0.25 * Math.sin(t * 2.9 + 1), breath = Math.sin(t * 1.5);
    this.step += dt * (4.9 + 0.9 * Math.sin(t * 1.1)) * go;
    const sw = Math.sin(this.step) * go;
    // le gambe seguono l'ondeggiare del corpo: i piedi restano a terra, un poco larghi
    p.legL.rotation.set(sw * 0.44, 0, -0.07 - sway * 0.02); p.legR.rotation.set(-sw * 0.44, 0, 0.07 - sway * 0.02);
    this.root.setEnabled(true); this.root.position.set(this.x, floor(this.x, this.z) + Math.abs(sw) * 0.012, this.z);
    this.root.rotation.set(0.05 * go + 0.03 * Math.sin(t * 0.9) - this.sip * 0.1, this.yaw, sway * (0.06 + 0.03 * go));
    p.body.scaling.x = 1 + breath * 0.006;
    let gaze = Math.sin(t * 0.5) * 0.35;
    if (look && !go) { const a = Math.atan2(look.x - this.x, look.z - this.z) - this.yaw, b = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(b) < 1.7) gaze = Math.max(-0.9, Math.min(0.9, b)); }
    gaze *= 1 - this.sip;
    p.head.rotation.y += (gaze - p.head.rotation.y) * ease(4);
    p.head.rotation.x = 0.1 + 0.06 * Math.sin(t * 0.8) - this.sip * 0.38; p.head.rotation.z = -sway * 0.12 * (1 - this.sip);
    // palpebre pesanti: le chiude spesso e a lungo
    p.lids.setEnabled((t * 0.29) % 1 < 0.13 || this.sip > 0.6);
    p.armR.rotation.set((1 - this.sip) * (LOOKS.drunk.arms[0] + sw * 0.22) - this.sip * 1.72, 0, (1 - this.sip) * (0.12 + sway * 0.08) - this.sip * 0.46);
    const low = LOOKS.drunk.arms[1] - sw * 0.4, high = -0.95 + 0.07 * Math.sin(t * 1.7);
    p.armL.rotation.set(low + (high - low) * this.raise, 0, -0.12 + sway * 0.1);
    this.lamp.setEnabled(this.torch); this.lamp.rotation.x = -p.armL.rotation.x + 0.16 + 0.05 * Math.sin(t * 1.3);
  }
  near(v: boolean): void { const fine = v && this.fine.every(fits); if (this.group.isEnabled(false) !== fine) this.group.setEnabled(fine); this.doll.seen = !fine; }
  hide(): void { this.shown = false; this.root.setEnabled(false); }
}
