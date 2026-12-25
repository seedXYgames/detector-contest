// La terra è abitata: vermi, scarafaggi, ossa e fossili nelle buche. Solo scena, non si raccolgono e restano finché la buca è aperta.
import type { Material } from '@babylonjs/core/Materials/material';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { dugAt } from '../shared/holes';
import type { HoleView } from '../shared/protocol';
import { Rng } from '../shared/rng';
import { wearShape } from './models';
import type { Soil } from './probe';
import { BONES, BUGS, FOSSILS, SKULLS, type RemainKey } from './remains';

/** Quante buche su cento hanno ciascuna cosa: ogni sorte si tira per conto suo. */
export const ODDS = { bugs: 0.8, skull: 0.1, bone: 0.15, fossil: 0.1 };
const FAR = 26, CLOSE = 11;
/** Ingombro per la punta del pinpointer: raggio e altezza. */
const BULK: Partial<Record<RemainKey, [number, number]>> = { uomo: [0.06, 0.12], cervo: [0.045, 0.055], volpe: [0.035, 0.045], cinghiale: [0.055, 0.065], uccello: [0.022, 0.035], gabbia: [0.075, 0.075], bacino: [0.05, 0.04], ammonite: [0.05, 0.02], trilobite: [0.05, 0.02], pesce: [0.055, 0.016], felce: [0.055, 0.014], conchiglia: [0.04, 0.024], vertebre: [0.03, 0.03], femore: [0.03, 0.025] };

interface Prop { key: RemainKey; x: number; z: number; depth: number; yaw: number; lean: number; size: number; m: Mesh | null; y: number; v: number }
interface Den { x: number; z: number; r: number }
interface Nest { h: HoleView; props: Prop[]; bugs: (Worm | Beetle)[] | null }

const SIDES = 7, RINGS = 13;
class Worm {
  private m: Mesh; private pos = new Float32Array(RINGS * SIDES * 3); private nor = new Float32Array(RINGS * SIDES * 3); private p: Vector3[] = [];
  private a: number; private t: number; private fright = 0; private long: number; private thick: number;
  constructor(scene: Scene, mat: Material, private den: Den, soil: Soil, r: Rng) {
    this.a = r.next() * 6.28; this.t = r.next() * 50; this.long = 0.075 + r.next() * 0.045; this.thick = 0.0036 + r.next() * 0.0014;
    const d = Math.sqrt(r.next()) * den.r * 0.6, b = r.next() * 6.28;
    let x = den.x + Math.cos(b) * d, z = den.z + Math.sin(b) * d;
    for (let i = 0; i < RINGS; i++) { this.p.push(new Vector3(x, soil(x, z), z)); const bend = this.a + 1.15 * Math.sin(i * 0.52 + this.t) - 1.15 * Math.sin(this.t); x -= Math.sin(bend) * 0.007; z -= Math.cos(bend) * 0.007; }
    const idx: number[] = [], col: number[] = [], tone = 0.85 + r.next() * 0.3;
    for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) {
      // la fascia chiara poco dietro la testa
      const band = i === 3 || i === 4, c = band ? [0.62, 0.36, 0.28] : i % 2 ? [0.47, 0.2, 0.17] : [0.54, 0.25, 0.21]; col.push(c[0] * tone, c[1] * tone, c[2] * tone, 7 / 16);
      if (i < RINGS - 1) { const q = i * SIDES + k, n = i * SIDES + ((k + 1) % SIDES); idx.push(q, n, q + SIDES, n, n + SIDES, q + SIDES); }
    }
    const v = new VertexData(); v.positions = this.pos; v.normals = this.nor; v.colors = col; v.indices = idx;
    this.m = new Mesh('worm', scene); v.applyToMesh(this.m, true); this.m.material = mat; this.m.hasVertexAlpha = false; this.m.isPickable = false; this.m.alwaysSelectAsActiveMesh = true; this.m.receiveShadows = true;
  }
  update(dt: number, soil: Soil, near: Vector3[]): void {
    this.t += dt; const head = this.p[0];
    if (near.some((q) => Math.hypot(q.x - head.x, q.z - head.z) < 0.09)) this.fright = 1;
    this.fright *= Math.exp(-dt * 0.8);
    const out = Math.hypot(head.x - this.den.x, head.z - this.den.z) / this.den.r, home = Math.atan2(this.den.x - head.x, this.den.z - head.z), f = this.fright;
    this.a += (Math.sin(this.t * 0.55) * 1.1 + Math.sin(this.t * 1.7) * 0.7 + f * 7 * Math.sin(this.t * 13)) * dt; if (out > 0.75) this.a += Math.sin(home - this.a) * dt * 1.6;
    // si allunga davanti, poi richiama il resto del corpo
    const push = 0.006 * Math.max(0.1, 1 + 1.6 * Math.sin(this.t * 2.4)) + f * 0.03;
    head.x += Math.sin(this.a) * push * dt; head.z += Math.cos(this.a) * push * dt; head.y = soil(head.x, head.z) + this.thick * 0.7 + 0.004 * Math.max(0, Math.sin(this.t * 1.1)) + f * 0.008 * Math.abs(Math.sin(this.t * 9));
    for (let i = 1; i < RINGS; i++) {
      const a = this.p[i - 1], b = this.p[i], gap = (this.long / (RINGS - 1)) * (1 + 0.28 * Math.sin(this.t * 2.4 - i * 0.75)), wig = f * 0.02 * Math.sin(this.t * 17 - i * 1.1) * dt * 9;
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1e-5; dx /= l; dz /= l;
      b.x = a.x + dx * gap - dz * wig; b.z = a.z + dz * gap + dx * wig; b.y = soil(b.x, b.z) + this.thick * 0.7;
      // la coda resta nella terra
      if (i > RINGS - 4) b.y -= (i - RINGS + 4) * 0.0022;
    }
    this.skin();
  }
  private skin(): void {
    for (let i = 0; i < RINGS; i++) {
      const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(RINGS - 1, i + 1)], way = a.subtract(b).normalize(), side = new Vector3(way.z, 0, -way.x).normalize(), up = Vector3.Cross(way, side);
      const r = this.thick * [0.12, 0.72, 0.95, 1.12, 1.12][Math.min(i, 4)] * (i > 9 ? 1 - (i - 9) * 0.24 : 1) * (1 + 0.12 * Math.sin(this.t * 2.4 - i * 0.75 + 3.1));
      for (let k = 0; k < SIDES; k++) {
        const t = (k / SIDES) * 6.2832, c = Math.cos(t), s = Math.sin(t), q = (i * SIDES + k) * 3;
        for (const [n, e] of (['x', 'y', 'z'] as const).entries()) { const w = side[e] * c + up[e] * s; this.nor[q + n] = w; this.pos[q + n] = this.p[i][e] + w * r; }
      }
    }
    this.m.updateVerticesData(VertexBuffer.PositionKind, this.pos); this.m.updateVerticesData(VertexBuffer.NormalKind, this.nor);
  }
  dispose(): void { this.m.dispose(); }
}

class Beetle {
  private node: TransformNode; private legs: Mesh[]; private a: number; private go = 0; private wait: number; private run = 0; private at: Vector3; private v = 0; private up = new Vector3(0, 1, 0); private size: number;
  constructor(scene: Scene, mat: Material, private den: Den, soil: Soil, r: Rng) {
    const kind = r.pick(BUGS), b = r.next() * 6.28, d = Math.sqrt(r.next()) * den.r * 0.7;
    this.a = r.next() * 6.28; this.wait = r.next() * 2; this.size = 1 + r.next() * 0.45;
    this.at = new Vector3(den.x + Math.cos(b) * d, 0, den.z + Math.sin(b) * d); this.at.y = soil(this.at.x, this.at.z);
    this.node = new TransformNode('beetle', scene); this.node.scaling.setAll(this.size); this.node.rotationQuaternion = new Quaternion();
    const part = (key: RemainKey) => { const m = new Mesh('bug', scene); m.parent = this.node; m.material = mat; m.isPickable = false; m.receiveShadows = true; wearShape(m, { kind: 'remain', key }, 5); return m; };
    part(kind); this.legs = [part(`${kind}-a`), part(`${kind}-b`)];
  }
  update(dt: number, soil: Soil, near: Vector3[]): void {
    const p = this.at; let scare: Vector3 | null = null;
    for (const q of near) if (Math.hypot(q.x - p.x, q.z - p.z) < 0.13 && Math.abs(q.y - p.y) < 0.3) scare = q;
    if (scare) { this.a = Math.atan2(p.x - scare.x, p.z - scare.z) + Math.sin(p.x * 900) * 0.5; this.go = 0.5; this.wait = 0; }
    else if ((this.wait -= dt) < 0 && this.go <= 0) { this.go = 0.25 + Math.random() * 0.9; this.a += (Math.random() - 0.5) * 2.4; }
    if (this.go > 0 && (this.go -= dt) <= 0) this.wait = 0.4 + Math.random() * 3.2;
    this.v += ((this.go > 0 ? (scare ? 0.24 : 0.07) : 0) - this.v) * (1 - Math.exp(-dt * 14));
    const away = Math.hypot(p.x - this.den.x, p.z - this.den.z);
    if (away > this.den.r) this.a += Math.sin(Math.atan2(this.den.x - p.x, this.den.z - p.z) - this.a) * Math.min(1, dt * 14);
    const e = 0.009, slope = new Vector3(soil(p.x - e, p.z) - soil(p.x + e, p.z), 2 * e, soil(p.x, p.z - e) - soil(p.x, p.z + e)).normalize();
    // in salita va piano e gira al largo dalle pareti troppo ripide
    if (slope.y < 0.42) this.a += Math.sin(Math.atan2(slope.x, slope.z) - this.a) * dt * 5;
    const s = this.v * dt * Math.max(0.35, slope.y); p.x += Math.sin(this.a) * s; p.z += Math.cos(this.a) * s; p.y = soil(p.x, p.z);
    this.up.addInPlace(slope.subtract(this.up).scale(1 - Math.exp(-dt * 12))).normalize();
    const way = new Vector3(Math.sin(this.a), 0, Math.cos(this.a)); way.subtractInPlace(this.up.scale(Vector3.Dot(way, this.up))).normalize();
    Quaternion.RotationQuaternionFromAxisToRef(Vector3.Cross(this.up, way), this.up, way, this.node.rotationQuaternion!);
    this.node.position.copyFrom(p);
    this.run += (this.v * dt) / 0.0055; this.legs.forEach((m, i) => { m.rotation.y = 0.32 * Math.sin(this.run + i * Math.PI) * Math.min(1, this.v * 30); });
  }
  dispose(): void { this.node.dispose(); }
}

export class Underfoot {
  /** Prova dalla chat: ogni buca ha di tutto. */
  all = false;
  private nests = new Map<number, Nest>(); private look = 0;
  constructor(private scene: Scene, private mat: Material, private base: Soil) { }

  /** Cosa c'è in una buca dipende solo dal suo numero: tutti i giocatori vedono le stesse cose. */
  private nest(h: HoleView): Nest {
    const r = new Rng(`scene:${h.id}`), first = h.scoops[0] ?? { x: h.x, z: h.z, r: 0.13, d: 0.1 }, props: Prop[] = [], turn = r.next() * 6.28;
    const lots: [number, readonly RemainKey[]][] = [[ODDS.skull, SKULLS], [ODDS.bone, BONES], [ODDS.fossil, FOSSILS]];
    const drawn = lots.map(([odds, keys]) => ({ yes: r.next() < odds, key: r.pick(keys) })), found = drawn.filter((d) => d.yes || this.all);
    found.forEach((d, i) => {
      const a = turn + (i * 6.28) / found.length, off = found.length > 1 ? first.r * 0.55 : first.r * 0.2;
      props.push({ key: d.key, x: first.x + Math.cos(a) * off, z: first.z + Math.sin(a) * off, depth: 0.055 + r.next() * 0.09, yaw: r.next() * 6.28, lean: (r.next() - 0.5) * 0.7, size: (d.key === 'uomo' || d.key === 'gabbia' ? 0.86 : 1) * (0.92 + r.next() * 0.16), m: null, y: NaN, v: 0 });
    });
    return { h, props, bugs: null };
  }
  private swarm(n: Nest, soil: Soil): (Worm | Beetle)[] {
    const h = n.h, r = new Rng(`bugs:${h.id}`), first = h.scoops[0] ?? { x: h.x, z: h.z, r: 0.13 }, pit: Den = { x: first.x, z: first.z, r: first.r * 0.72 }, heap: Den = { x: h.clod.x, z: h.clod.z, r: 0.17 };
    if (r.next() >= ODDS.bugs && !this.all) return [];
    const out: (Worm | Beetle)[] = [], worms = r.int(0, 3), roaches = r.int(worms ? 0 : 1, 3);
    for (let i = 0; i < worms; i++) out.push(new Worm(this.scene, this.mat, i % 2 ? heap : pit, soil, r));
    for (let i = 0; i < roaches; i++) out.push(new Beetle(this.scene, this.mat, i % 3 === 1 ? heap : pit, soil, r));
    return out;
  }

  /** La buca è cambiata: le cose di scena restano dove sono e semmai scendono. */
  set(h: HoleView): void {
    const old = this.nests.get(h.id);
    if (!h.open) { this.drop(h.id); return; }
    if (old) old.h = h; else this.nests.set(h.id, this.nest(h));
  }
  drop(id: number): void { const n = this.nests.get(id); if (!n) return; this.sleep(n, true); this.nests.delete(id); }
  clear(): void { for (const id of [...this.nests.keys()]) this.drop(id); }
  /** Accende e spegne la prova dalla chat. */
  everything(): boolean { this.all = !this.all; for (const n of [...this.nests.values()]) { this.drop(n.h.id); this.set(n.h); } return this.all; }
  private sleep(n: Nest, props: boolean): void { for (const b of n.bugs ?? []) b.dispose(); n.bugs = null; if (props) for (const p of n.props) { p.m?.dispose(); p.m = null; } }

  /** Quanto sporge un reperto di scena: il pinpointer ci sbatte contro. */
  top(x: number, z: number): number {
    let y = -Infinity;
    for (const n of this.nests.values()) { if (Math.abs(n.h.x - x) > 0.9 || Math.abs(n.h.z - z) > 0.9) continue; for (const p of n.props) { const b = BULK[p.key]; if (!p.m || !b) continue; const d = Math.hypot(p.x - x, p.z - z) / (b[0] * p.size); if (d < 1) y = Math.max(y, p.y + b[1] * p.size * Math.sqrt(1 - d * d)); } }
    return y;
  }

  /** `near` = strumenti e piedi: gli insetti scappano. */
  update(dt: number, x: number, z: number, soil: Soil, near: Vector3[]): void {
    const again = (this.look -= dt) < 0; if (again) this.look = 0.25;
    for (const n of this.nests.values()) {
      const d = Math.hypot(n.h.x - x, n.h.z - z);
      if (d > FAR) { if (n.props.some((p) => p.m) || n.bugs) this.sleep(n, true); continue; }
      if (d > CLOSE) { if (n.bugs) this.sleep(n, false); } else n.bugs ??= this.swarm(n, soil);
      for (const b of n.bugs ?? []) b.update(dt, soil, near);
      for (const p of n.props) {
        if (!again && !p.v) continue;
        const dug = dugAt(n.h, p.x, p.z); if (dug < p.depth * 0.92) continue;
        const y0 = this.base(p.x, p.z), to = y0 - Math.max(p.depth, dug) - 0.004;
        if (!p.m) { p.m = this.place(p); p.y = to; }
        // si è scavato sotto: cade sul fondo nuovo
        if (p.y > to + 0.0005) { p.v += 9.8 * dt; p.y = Math.max(to, p.y - p.v * dt); if (p.y === to) p.v = 0; } else p.v = 0;
        p.m.position.set(p.x, p.y, p.z);
      }
    }
  }
  private place(p: Prop): Mesh {
    const m = new Mesh('remain', this.scene); m.material = this.mat; m.isPickable = false; m.receiveShadows = true; m.scaling.setAll(p.size); m.rotation.set(p.lean * 0.6, p.yaw, p.lean);
    wearShape(m, { kind: 'remain', key: p.key }, 3); return m;
  }
}
