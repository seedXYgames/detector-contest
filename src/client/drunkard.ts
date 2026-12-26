// Fiasco, l'ubriacone del villaggio: barcolla, beve, balla, si appisola, cade e si rialza; di notte tiene accesa una torcia.
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { blend, falling, LASTS, posed, STAND, THUD, type Act, type Pose } from './antics';
import { Doll } from './doll';
import { Geo, type V3 } from './geo';
import { glows } from './glow';
import { SIZE, spot } from './keepers';
import { ELBOW, KNEE_AT, LOOKS, WALKER_PARTS, type KeeperPart } from './keeperShapes';
import { fits, wearShape } from './models';
import type { Spree } from './stroll';

const HIP = new Vector3(0, 0.86, 0), Z = new Vector3(0, 0, 1);
/** Punti che possono toccare terra, pezzo per pezzo: il più basso decide a che altezza sta il corpo. */
const TOUCH: Partial<Record<KeeperPart, V3[]>> = {
  body: [[0, 1.2, -0.24], [0, 0.84, -0.21], [0, 1.2, 0.25], [0, 0.9, 0.24], [0.27, 1.25, 0], [-0.27, 1.25, 0]],
  head: [[0, 0.17, 0.3], [0, 0.2, -0.26], [0, 0.38, 0.32], [0, 0.38, -0.32]],
  legL: [[0, -0.36, 0.11], [0, -0.36, -0.11]], legR: [[0, -0.36, 0.11], [0, -0.36, -0.11]],
  shinL: [[0, -0.46, 0.2], [0, -0.46, -0.1]], shinR: [[0, -0.46, 0.2], [0, -0.46, -0.1]],
  foreL: [[0, -0.02, -0.07], [0.02, -0.33, 0.1]], foreR: [[0, -0.02, -0.07], [-0.02, -0.33, 0.1]],
};
/** Parti che ingombrano: standole addosso non si passa. */
const BULK: [KeeperPart, V3][] = [['body', [0, 0.9, 0]], ['body', [0, 1.2, 0]], ['head', [0, 0.2, 0]], ['shinL', [0, 0, 0]], ['shinR', [0, 0, 0]], ['shinL', [0, -0.38, 0]], ['shinR', [0, -0.38, 0]]];
export type Noise = 'thud' | 'hic' | 'snore';

export class Drunkard {
  readonly name = LOOKS.drunk.name; readonly top = 2.2 * SIZE;
  x = 0; z = 0; yaw = 0;
  /** torcia in mano: di notte */ torch = false;
  /** ingombro al suolo di busto, testa e gambe */ readonly solid: { x: number; z: number }[] = BULK.map(() => ({ x: 1e6, z: 1e6 }));
  /** a terra o quasi */ low = false; shown = false;
  /** quanto è rimasto indietro sul suo giro, in secondi */ lag = 0;
  private root: TransformNode; private group: TransformNode; private p: Record<KeeperPart, Mesh>; private lamp: Mesh; private doll: Doll; private fine: Mesh[];
  private t = 0; private step = 0; private pace = 0; private raise = 0; private jolt = 0; private act: Act | null = null; private last = 0; private w = 0; private pose: Pose = STAND;
  private shove: { act: Act; t: number; x: number; z: number; far: number } | null = null; private slip = { x: 0, z: 0 }; private nextHic = 5;
  constructor(scene: Scene, mat: Material, onMesh: (m: Mesh) => void, private noise: (n: Noise) => void) {
    this.root = new TransformNode('drunkard', scene); this.root.scaling.setAll(SIZE);
    this.group = new TransformNode('parts', scene); this.group.parent = this.root;
    const make = (name: string, parent: TransformNode) => { const m = new Mesh(name, scene); m.material = mat; m.parent = parent; m.receiveShadows = true; m.isPickable = false; return m; };
    this.p = Object.fromEntries(WALKER_PARTS.map((part) => {
      const m = make(part, this.group); m.position.set(...spot(part, LOOKS.drunk.girth)); wearShape(m, { kind: 'keeper', id: 'drunk', part, low: false }, 1); return [part, m];
    })) as Record<KeeperPart, Mesh>;
    const { p } = this;
    p.lids.parent = p.head; p.lids.position.setAll(0);
    for (const [s, shin, leg, fore, arm] of [[-1, p.shinL, p.legL, p.foreL, p.armL], [1, p.shinR, p.legR, p.foreR, p.armR]] as const) { shin.parent = leg; shin.position.set(0, KNEE_AT, 0); fore.parent = arm; fore.position.set(s * ELBOW[0], ELBOW[1], 0); }
    this.lamp = make('torch', p.foreL); this.lamp.scaling.setAll(0.6); this.lamp.position.set(0.035, -0.275, 0.09); wearShape(this.lamp, { kind: 'tool', part: 'torch', key: '', low: false }, 2);
    const glass = new StandardMaterial('glass', scene); glass.disableLighting = true; glows(glass, 1.6); glass.emissiveColor.set(1, 0.94, 0.74);
    const g = new Geo(1); g.jit = 0; g.cyl(0, 0, 0.358, 0.14, 0.14, 0.012, 0xffffff, 'z', 20); g.build('lens', scene, glass, this.lamp).isPickable = false;
    const whole = WALKER_PARTS.filter((k) => k !== 'lids'); this.fine = whole.map((k) => p[k]);
    this.doll = new Doll(scene, mat, this.root, () => [...this.fine, this.torch ? this.lamp : null], whole.length + 1); onMesh(this.doll.mesh);
    this.doll.wear({ kind: 'doll', of: [...whole.map((part) => ({ kind: 'keeper' as const, id: 'drunk' as const, part, low: true })), { kind: 'tool', part: 'torch', key: '', low: true }] }, 1);
    this.hide();
  }
  /** Punto da cui esce il fascio e direzione. */
  get lens(): Vector3 { return Vector3.TransformCoordinates(new Vector3(0, 0, 0.36), this.lamp.getWorldMatrix()); }
  get way(): Vector3 { return Vector3.TransformNormal(Z, this.lamp.getWorldMatrix()).normalize(); }

  /** Urto forte in direzione (x, z): va giù, faccia avanti se preso da dietro. Falso se è già a terra. */
  knock(x: number, z: number, far = 0.55): boolean {
    if (!this.shown || this.low || this.shove || falling(this.act)) return false;
    const l = Math.hypot(x, z) || 1, act: Act = (Math.sin(this.yaw) * x + Math.cos(this.yaw) * z) / l > 0.1 ? 'fallF' : 'fallB';
    this.shove = { act, t: 0, x: x / l, z: z / l, far }; return true;
  }
  /** Urto leggero: un sobbalzo. */
  nudge(): void { if (this.jolt < 0.05) { this.jolt = 1; this.noise('hic'); } }

  /** `at` = dove si trova adesso, `floor` = quota del suolo in un punto, `look` = giocatore vicino, `keep` = lo tiene fuori da muri e persone. */
  update(dt: number, at: Spree, floor: (x: number, z: number) => number, look: { x: number; z: number } | null, keep: (x: number, z: number) => { x: number; z: number }): void {
    const { p, shove } = this, ease = (k: number) => 1 - Math.exp(-dt * k), jump = !this.shown || Math.hypot(at.x - this.x, at.z - this.z) > 3.5;
    this.t += dt; this.shown = true;
    // travolto: resta indietro sul suo giro, poi recupera a poco a poco
    if (shove) {
      shove.t += dt; this.lag += dt;
      if (shove.t < 0.9) { const v = (shove.far / 0.9) * dt; this.slip.x += shove.x * v; this.slip.z += shove.z * v; }
      if (shove.t >= LASTS[shove.act]) this.shove = null;
    } else { this.lag = Math.max(0, this.lag - dt * 0.2); if (at.walking) { const k = Math.exp(-dt * 0.8); this.slip.x *= k; this.slip.z *= k; } }
    const act = this.shove ? this.shove.act : at.act, q = this.shove ? this.shove.t : at.q, walking = at.walking && !act;
    const hit = act && THUD[act]; if (act && hit && q >= hit && (this.act !== act || this.last < hit) && q < hit + 0.3) this.noise('thud');
    if (act === 'doze' && q > 3 && q < 9 && (q % 2.4) < (this.last % 2.4)) this.noise('snore');
    this.act = act; this.last = q;

    const k = jump ? 1 : ease(6), turn = at.yaw - this.yaw, to = keep(this.x + (at.x + this.slip.x - this.x) * k, this.z + (at.z + this.slip.z - this.z) * k);
    this.x = to.x; this.z = to.z; if (!this.shove) this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (jump ? 1 : ease(4));
    this.pace += ((walking ? 1 : 0) - this.pace) * ease(6); this.raise += ((this.torch ? 1 : 0) - this.raise) * ease(8); this.jolt *= Math.exp(-dt * 5);
    if (!act && (this.nextHic -= dt) < 0) { this.nextHic = 7 + ((this.t * 7.3) % 9); this.nudge(); }

    const t = this.t, go = this.pace, sway = 0.75 * Math.sin(t * 1.35) + 0.25 * Math.sin(t * 2.9 + 1), breath = Math.sin(t * 1.5);
    // ogni tanto quasi inciampa: due passi svelti, busto avanti e braccia larghe
    const u = (t % 10.3) / 1.1, trip = u < 1 ? Math.sin(u * Math.PI) * go : 0;
    this.step += dt * (4.9 + 0.9 * Math.sin(t * 1.1) + 5 * trip) * go;
    const s = Math.sin(this.step), c = Math.cos(this.step), j = this.jolt * Math.sin(this.jolt * 9), lit = this.raise;
    const roam: Pose = {
      ...STAND, lean: 0.05 + 0.07 * go + 0.03 * Math.sin(t * 0.9) + 0.32 * trip - 0.1 * j, roll: sway * (0.06 + 0.03 * go), hop: 0.03 * Math.abs(j), head: 0.1 + 0.06 * Math.sin(t * 0.8) - 0.25 * trip - 0.2 * j,
      thL: -0.05 - go * (0.42 * s + 0.12), knL: 0.1 + go * (0.08 + 0.8 * Math.max(0, c)), thR: -0.02 + go * (0.42 * s - 0.12), knR: 0.08 + go * (0.08 + 0.8 * Math.max(0, -c)),
      aL: (-0.05 + 0.45 * s * go) * (1 - lit) - 0.5 * lit - 0.5 * trip, eL: -0.25 - 0.4 * lit, outL: 0.13 + 0.05 * sway + 0.75 * trip, aR: -0.1 - 0.2 * s * go - 0.4 * trip, eR: -0.85 - 0.1 * breath, outR: 0.13 - 0.05 * sway + 0.75 * trip,
    };
    this.w = act ? Math.min(1, this.w + dt * 7) : Math.max(0, this.w - dt * 3.5);
    if (act) this.pose = posed(act, q);
    const o = blend(roam, this.pose, this.w);
    // da sveglio la torcia resta puntata avanti; cadendo segue il braccio
    p.legL.rotation.set(o.thL, 0, -0.07); p.legR.rotation.set(o.thR, 0, 0.07); p.shinL.rotation.x = o.knL; p.shinR.rotation.x = o.knR;
    p.armL.rotation.set(o.aL, -o.inL, -o.outL); p.armR.rotation.set(o.aR, o.inR, o.outR); p.foreL.rotation.x = o.eL; p.foreR.rotation.x = o.eR;
    this.lamp.setEnabled(this.torch); this.lamp.rotation.x = (1 - this.w) * (-o.aL - o.eL - o.lean + 0.17 + 0.05 * Math.sin(t * 1.3)) + this.w * 0.6;
    p.body.scaling.x = 1 + breath * 0.006;
    let gaze = Math.sin(t * 0.5) * 0.35;
    if (look && !go) { const a = Math.atan2(look.x - this.x, look.z - this.z) - this.yaw, b = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(b) < 1.7) gaze = Math.max(-0.9, Math.min(0.9, b)); }
    p.head.rotation.set(o.head, p.head.rotation.y + (gaze * (1 - this.w) - p.head.rotation.y) * ease(5), -sway * 0.12 * (1 - this.w));
    p.lids.setEnabled((t * 0.29) % 1 < 0.13 || (act === 'doze' && q > 2.4 && q < 9.1) || (act === 'sip' && q > 0.6 && q < 2.3) || (falling(act) && q > 0.7 && q < 1.9));

    // il corpo si piega attorno al bacino, poi scende finché il punto più basso tocca terra
    const { group, root } = this, nodes = [root, group, p.body, p.head, p.legL, p.legR, p.shinL, p.shinR, p.armL, p.armR, p.foreL, p.foreR, this.lamp];
    group.rotation.set(o.lean, 0, o.roll);
    const hip = Vector3.TransformNormal(HIP, Matrix.RotationYawPitchRoll(0, o.lean, o.roll)); group.position.set(-hip.x, HIP.y - hip.y, o.fwd - hip.z);
    root.position.setAll(0); root.rotation.setAll(0); for (const n of nodes) n.computeWorldMatrix(true);
    let bottom = Infinity; const v = new Vector3();
    for (const [part, points] of Object.entries(TOUCH) as [KeeperPart, V3[]][]) { const m = p[part].getWorldMatrix(); for (const [a, b, d] of points) { Vector3.TransformCoordinatesFromFloatsToRef(a, b, d, m, v); if (v.y < bottom) bottom = v.y; } }
    group.position.y += o.hop - bottom / SIZE;
    const down = Math.max(0, Math.min(1, (0.75 - (HIP.y - bottom / SIZE)) / 0.35)); this.low = down > 0.3;
    // sdraiato segue la pendenza
    const yaw = this.yaw + o.spin, sn = Math.sin(yaw), cs = Math.cos(yaw), e = 0.5, y = floor(this.x, this.z);
    const ahead = down && (floor(this.x + sn * e, this.z + cs * e) - floor(this.x - sn * e, this.z - cs * e)) / (2 * e), right = down && (floor(this.x + cs * e, this.z - sn * e) - floor(this.x - cs * e, this.z + sn * e)) / (2 * e);
    root.position.set(this.x, y, this.z); root.rotation.set(-Math.atan(ahead) * down, yaw, Math.atan(right) * down); root.setEnabled(true);
    for (const n of nodes) n.computeWorldMatrix(true);
    BULK.forEach(([part, [a, b, d]], i) => { Vector3.TransformCoordinatesFromFloatsToRef(a, b, d, p[part].getWorldMatrix(), v); this.solid[i].x = v.x; this.solid[i].z = v.z; });
  }
  near(v: boolean): void { const fine = v && this.fine.every(fits); if (this.group.isEnabled(false) !== fine) this.group.setEnabled(fine); this.doll.seen = !fine; }
  hide(): void { this.shown = this.low = false; this.shove = null; this.lag = this.slip.x = this.slip.z = 0; for (const s of this.solid) s.x = 1e6; this.root.setEnabled(false); }
  /** Dimentica gli urti: ricomincia da un altro punto. */
  reset(): void { this.shove = null; this.lag = this.slip.x = this.slip.z = 0; }
  /** Fino a che altezza arriva, per la targhetta. */
  get tall(): number { return this.low ? 0.9 : this.top; }
}
