// Ciò che è appeso allo zaino: una catenella di punti con il peso, tirata dal gancio che si muove con il corpo.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';

const STEP = 1 / 90, GRAVITY = 9.8;
const DOWN = new Vector3(0, -1, 0), HANG = Quaternion.RotationAxis(new Vector3(1, 0, 0), Math.PI / 2);

/** Lunghezza di ogni tratto (m) e quanto in fretta si calma (1/s). */
export class Dangle {
  private at: Vector3[] = []; private speed: Vector3[] = []; private hook: Vector3 | null = null;
  constructor(private links: readonly number[], private calm: number, /** quanto si può alzare al massimo, in radianti dalla verticale */ private open: number) {}
  /** Staccato: al prossimo aggancio riparte da fermo. */
  drop(): void { this.hook = null; }
  /** Capo di un tratto, in coordinate mondo: 0 = subito dopo il gancio. */
  end(i: number): Vector3 { return this.at[i]; }
  /** `keep` sposta un punto fuori dal corpo e da terra. */
  step(dt: number, hook: Vector3, keep: (p: Vector3) => void): void {
    if (!this.hook || Vector3.DistanceSquared(this.hook, hook) > 1.5) {
      this.hook = hook.clone(); let y = hook.y;
      this.at = this.links.map((l) => new Vector3(hook.x, (y -= l), hook.z)); this.speed = this.links.map(() => new Vector3());
      return;
    }
    const n = Math.min(8, Math.ceil(dt / STEP)); if (!n) return;
    const h = Math.min(dt, 0.1) / n, from = this.hook.clone(), pull = hook.subtract(from).scale(1 / (n * h)), top = from.clone(), was = new Vector3(), d = new Vector3();
    for (let s = 1; s <= n; s++) {
      Vector3.LerpToRef(from, hook, s / n, top);
      let above = top;
      this.at.forEach((p, i) => {
        const v = this.speed[i], c = Math.min(1, this.calm * h);
        was.copyFrom(p);
        // si calma rispetto a chi lo porta; l'aria lo tiene un po' indietro
        v.x += (pull.x - v.x) * c - v.x * 0.55 * h; v.y += (pull.y - v.y) * c - GRAVITY * h; v.z += (pull.z - v.z) * c - v.z * 0.55 * h;
        p.addInPlace(v.scaleToRef(h, d)); keep(p);
        p.subtractToRef(above, d); let l = d.length() || 1e-4;
        const side = Math.hypot(d.x, d.z), low = -Math.cos(this.open) * l;
        if (d.y > low && side > 1e-5) { const k = (Math.sin(this.open) * l) / side; d.x *= k; d.z *= k; d.y = low; l = d.length(); }
        p.copyFrom(above).addInPlace(d.scaleInPlace(this.links[i] / l));
        p.subtractToRef(was, v).scaleInPlace(1 / h); above = p;
      });
    }
    this.hook.copyFrom(hook);
  }
}

/** Rotazione di un attrezzo che pende: il suo +z va da `from` a `to`, il dorso resta girato di `yaw`. */
export function hung(from: Vector3, to: Vector3, yaw: number, out: Quaternion): void {
  const d = to.subtract(from).normalize();
  const swing = Quaternion.FromUnitVectorsToRef(DOWN, d, new Quaternion());
  swing.multiplyToRef(Quaternion.RotationAxis(Vector3.UpReadOnly, yaw), out); out.multiplyInPlace(HANG);
}
