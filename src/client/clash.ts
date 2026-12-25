// Ingombri del personaggio e di ciò che porta: testa, braccia, gambe, zaino e attrezzi si urtano invece di attraversarsi.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';

const N = new Vector3(), L = new Vector3();
/** Volume solido: ovale o scatola orientati, oppure una capsula fra due punti. */
export class Bulk {
  private back = new Quaternion();
  private constructor(private kind: 'egg' | 'box' | 'rod', readonly at: Vector3, private size: Vector3, private turn: Quaternion, private to: Vector3, private r: number) {}
  static egg(at: Vector3, half: Vector3, turn: Quaternion): Bulk { return new Bulk('egg', at, half, turn, at, 0).ready(); }
  static box(at: Vector3, half: Vector3, turn: Quaternion): Bulk { return new Bulk('box', at, half, turn, at, 0).ready(); }
  static rod(a: Vector3, b: Vector3, r: number): Bulk { return new Bulk('rod', a, Vector3.Zero(), Quaternion.Identity(), b, r); }
  private ready(): this { Quaternion.InverseToRef(this.turn, this.back); return this; }
  /** Spinge fuori una pallina di raggio `r`; restituisce quanto era dentro. */
  push(p: Vector3, r: number): number {
    if (this.kind === 'rod') {
      const d = this.to.subtract(this.at), l = d.lengthSquared() || 1e-9, t = Math.max(0, Math.min(1, Vector3.Dot(p.subtract(this.at), d) / l));
      p.subtractToRef(this.at.add(d.scaleInPlace(t)), N); const far = N.length() || 1e-6, deep = this.r + r - far;
      if (deep <= 0) return 0; p.addInPlace(N.scaleInPlace(deep / far)); return deep;
    }
    p.subtractToRef(this.at, L); L.applyRotationQuaternionInPlace(this.back);
    const h = this.size, x = L.x, y = L.y, z = L.z;
    if (this.kind === 'egg') {
      const a = h.x + r, b = h.y + r, c = h.z + r, k = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
      if (k >= 1 || k < 1e-4) return 0;
      N.set(x / (a * a), y / (b * b), z / (c * c)); const g = N.length(); N.scaleInPlace(1 / g);
      const deep = Math.min((k * (1 - k)) / g, Math.max(a, b, c));
      p.addInPlace(N.applyRotationQuaternionInPlace(this.turn).scaleInPlace(deep)); return deep;
    }
    const dx = h.x + r - Math.abs(x), dy = h.y + r - Math.abs(y), dz = h.z + r - Math.abs(z);
    if (dx <= 0 || dy <= 0 || dz <= 0) return 0;
    const deep = Math.min(dx, dy, dz); N.set(deep === dx ? Math.sign(x) || 1 : 0, deep === dy && deep !== dx ? Math.sign(y) || 1 : 0, deep === dz && deep !== dx && deep !== dy ? Math.sign(z) || 1 : 0);
    p.addInPlace(N.applyRotationQuaternionInPlace(this.turn).scaleInPlace(deep)); return deep;
  }
}

/** Punto di un attrezzo: distanza dal gancio, scostamento di lato e raggio. */
export type Spot = readonly [along: number, aside: number, r: number];

/** Asta infilata nello zaino: molleggia attorno al punto da cui esce, e chi la urta la spinge via. */
export class Mast {
  /** Inclinazione rispetto al riposo: di lato e in avanti. */
  x = 0; z = 0; private vx = 0; private vz = 0; private at: Vector3 | null = null; private v = new Vector3();
  drop(): void { this.at = null; this.x = this.z = this.vx = this.vz = 0; }
  /** `foot` = base in coordinate mondo; `touch` riceve l'inclinazione e la corregge finché niente si tocca. */
  step(dt: number, foot: Vector3, yaw: number, touch: (m: Mast) => void): void {
    if (!this.at || Vector3.DistanceSquared(this.at, foot) > 1.5) { this.at = foot.clone(); this.v.setAll(0); touch(this); return; }
    if (dt <= 0) { touch(this); return; }
    const v = foot.subtract(this.at).scaleInPlace(1 / dt), a = v.subtract(this.v).scaleInPlace(1 / dt), c = Math.cos(yaw), s = Math.sin(yaw); this.at.copyFrom(foot); this.v.copyFrom(v);
    const lim = (n: number) => Math.max(-14, Math.min(14, n)), ax = lim(a.x * c - a.z * s), az = lim(a.x * s + a.z * c), n = Math.min(6, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.07) / n;
    for (let i = 0; i < n; i++) {
      this.vx += (-150 * this.x - 9 * this.vx - ax * 0.9) * h; this.vz += (-150 * this.z - 9 * this.vz - az * 0.9) * h;
      const px = (this.x += this.vx * h), pz = (this.z += this.vz * h); touch(this);
      // l'urto diventa velocità, smorzata
      const lx = Math.max(-0.12, Math.min(0.12, this.x - px)), lz = Math.max(-0.12, Math.min(0.12, this.z - pz));
      if (lx * this.vx < 0) this.vx *= -0.25; if (lz * this.vz < 0) this.vz *= -0.25; this.vx += lx * 5; this.vz += lz * 5;
    }
    this.x = Math.max(-0.8, Math.min(0.8, this.x)); this.z = Math.max(-0.95, Math.min(0.5, this.z));
  }
}
