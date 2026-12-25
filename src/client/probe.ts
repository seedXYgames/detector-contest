// Fisica del pinpointer: la punta poggia sulla terra vera, scivola lungo le pareti dello scavo e il corpo non le attraversa.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** Altezza della prima cosa solida in un punto: terra, zolla o reperto di scena. */
export type Soil = (x: number, z: number) => number;
const TIP = 0.011, STEP = 0.007;
/** Raggio del corpo a una certa distanza dalla punta. */
const girth = (d: number): number => 0.011 + Math.min(1, d / 0.2) * 0.026;

export class Probe {
  readonly tip = new Vector3();
  /** Dalla punta verso la mano. */
  readonly dir = new Vector3(0, 1, 0);
  live = false;
  /** Colpo contro la terra, 0..1. */
  onTouch: ((at: Vector3, hard: number) => void) | null = null;
  private vx = 0; private vz = 0; private fall = 0; private turn = new Vector3(); private quiet = 0;

  rest(): void { this.live = false; this.vx = this.vz = this.fall = 0; this.turn.setAll(0); }

  /** `goal` = dove la mano vuole la punta, `lean` = verso che vorrebbe l'impugnatura. */
  move(dt: number, soil: Soil, goal: Vector3, lean: Vector3, long: number): void {
    dt = Math.min(dt, 0.05); this.quiet -= dt;
    if (!this.live || Math.hypot(goal.x - this.tip.x, goal.z - this.tip.z) > 0.9) { this.rest(); this.live = true; this.tip.set(goal.x, soil(goal.x, goal.z) + TIP + 0.05, goal.z); this.dir.copyFrom(lean); }
    // la mano tira la punta come una molla smorzata
    const k = 520, c = 40, ox = this.vx, oz = this.vz;
    this.vx = (this.vx + (goal.x - this.tip.x) * k * dt) / (1 + c * dt); this.vz = (this.vz + (goal.z - this.tip.z) * k * dt) / (1 + c * dt);
    const n = Math.max(1, Math.min(24, Math.ceil((Math.hypot(this.vx, this.vz) * dt) / STEP))); let knock = 0;
    for (let i = 0; i < n; i++) {
      let sx = (this.vx * dt) / n, sz = (this.vz * dt) / n;
      const s = Math.hypot(sx, sz), climb = soil(this.tip.x + sx, this.tip.z + sz) + TIP - this.tip.y;
      if (climb > Math.max(0.0015, s * 1.3)) {
        // parete: la spinta contro la terra si perde, resta quella di lato e una lenta risalita
        const e = 0.012, gx = soil(this.tip.x + e, this.tip.z) - soil(this.tip.x - e, this.tip.z), gz = soil(this.tip.x, this.tip.z + e) - soil(this.tip.x, this.tip.z - e), l = Math.hypot(gx, gz) || 1, into = (sx * gx + sz * gz) / l;
        if (into > 0) { knock = Math.max(knock, (into / (dt / n)) * 0.9); const lose = into * 0.72; sx -= (gx / l) * lose; sz -= (gz / l) * lose; this.vx -= (gx / l) * (lose / dt) * 0.5; this.vz -= (gz / l) * (lose / dt) * 0.5; }
      }
      this.tip.x += sx; this.tip.z += sz;
      const floor = soil(this.tip.x, this.tip.z) + TIP;
      if (this.tip.y <= floor) { if (this.fall > 0.35) knock = Math.max(knock, this.fall * 0.7); this.tip.y = floor; this.fall = 0; }
      else { this.fall += (9.8 * dt) / n; this.tip.y = Math.max(floor, this.tip.y - (this.fall * dt) / n); }
    }
    // il corpo segue con un po' d'inerzia, poi la terra lo raddrizza
    const pull = lean.subtract(this.dir).scaleInPlace(190).addInPlaceFromFloats(-(this.vx - ox) * 1.6, 0, -(this.vz - oz) * 1.6);
    this.turn.addInPlace(pull.scaleInPlace(dt)).scaleInPlace(1 / (1 + 19 * dt)); if (knock > 0.3) this.turn.y += Math.min(0.9, knock * 0.5);
    this.dir.addInPlace(this.turn.scale(dt)).normalize();
    if (this.clear(soil, this.tip, this.dir, long)) this.turn.scaleInPlace(0.5);
    if (knock > 0.35 && this.quiet <= 0) { this.quiet = 0.16; this.onTouch?.(this.tip, Math.min(1, knock)); }
  }

  /** Raddrizza `dir` (e, se non basta, scosta `tip`) finché nessun punto dello strumento sta sotto la terra. */
  clear(soil: Soil, tip: Vector3, dir: Vector3, long: number): boolean {
    let moved = false;
    for (let i = 0; i < 14; i++) {
      let tight = 0, at = 0;
      const l = Math.hypot(dir.x, dir.z) || 1, px = -dir.z / l, pz = dir.x / l;
      for (const f of [0.14, 0.3, 0.48, 0.68, 0.86, 1]) {
        const d = long * f, r = girth(d), x = tip.x + dir.x * d, z = tip.z + dir.z * d;
        // sotto il fianco conta anche la terra ai due lati
        const under = Math.max(soil(x, z), soil(x + px * r, z + pz * r) - r * 0.6, soil(x - px * r, z - pz * r) - r * 0.6) + r * Math.max(0.35, l) - (tip.y + dir.y * d);
        if (under / d > tight) { tight = under / d; at = under; }
      }
      if (tight < 0.002) break;
      moved = true;
      if (dir.y < 0.975) { dir.y += Math.min(0.3, tight * 0.9); dir.normalize(); }
      else {
        const e = 0.02, gx = soil(tip.x + e, tip.z) - soil(tip.x - e, tip.z), gz = soil(tip.x, tip.z + e) - soil(tip.x, tip.z - e), g = Math.hypot(gx, gz);
        if (g < 1e-4) { tip.y += at; continue; }
        const s = Math.min(0.012, at * 0.4); tip.x -= (gx / g) * s; tip.z -= (gz / g) * s; tip.y = Math.max(tip.y, soil(tip.x, tip.z) + TIP);
      }
    }
    return moved;
  }
}
