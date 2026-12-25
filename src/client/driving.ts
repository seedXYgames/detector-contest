// Guida del caddy: la massa va dove va, le gomme la tengono finché possono. Frenata, derapata, rinculo e pendenze.
import { CADDY, heightAt, rollCaddy, type TreeIndex, type World } from '../shared/world';

const BASE = 1.32, G = 9.8, STEP = 1 / 120;
export interface Pedals { gas: number; steer: number; hand: boolean; /** presa del terreno: 1 asciutto, meno con pioggia e neve */ grip: number }

export class Driving {
  /** Velocità nel mondo, m/s. */
  vx = 0; vz = 0;
  /** Velocità di rotazione e angolo delle ruote davanti. */
  spin = 0; wheel = 0;
  /** Quanto le gomme strisciano, m/s, e quanto si sta frenando, 0..1. */
  skid = 0; braking = 0;
  /** Urto dell'ultimo passo, m/s. */
  hit = 0;
  reset(): void { this.vx = this.vz = this.spin = this.wheel = this.skid = this.braking = this.hit = 0; }
  /** Velocità lungo il muso: negativa in retromarcia. */
  along(yaw: number): number { return this.vx * Math.sin(yaw) + this.vz * Math.cos(yaw); }
  get speed(): number { return Math.hypot(this.vx, this.vz); }

  step(w: World, trees: TreeIndex, p: { x: number; z: number; body: number }, dt: number, q: Pedals): void {
    const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n, x0 = p.x, z0 = p.z; this.hit = 0;
    for (let i = 0; i < n; i++) this.tick(w, p, h, q);
    if (!dt) return;
    const free = { x: p.x, z: p.z }, at = rollCaddy(w, trees, free.x, free.z, p.body), nx = at.x - free.x, nz = at.z - free.z, push = Math.hypot(nx, nz);
    p.x = at.x; p.z = at.z;
    if (push < 1e-4) return;
    // contro un ostacolo: si perde la spinta verso di lui e si rimbalza un poco; di striscio si scivola via
    const ux = nx / push, uz = nz / push, into = -(this.vx * ux + this.vz * uz);
    if (into > 0) {
      const back = into * (into > 2 ? 1.28 : 1); this.vx += ux * back; this.vz += uz * back; this.hit = into;
      const side = ux * Math.cos(p.body) - uz * Math.sin(p.body), nose = Math.sign(this.along(p.body) || 1);
      this.spin += side * nose * Math.min(1.6, into * 0.22); this.vx *= 0.94; this.vz *= 0.94;
    }
    // un incastro non deve lanciare lontano
    if (Math.hypot(p.x - x0, p.z - z0) > (CADDY.top + 1) * dt + 0.3) { this.vx *= 0.3; this.vz *= 0.3; }
  }

  private tick(w: World, p: { x: number; z: number; body: number }, h: number, q: Pedals): void {
    const s = Math.sin(p.body), c = Math.cos(p.body); let f = this.vx * s + this.vz * c, l = this.vx * c - this.vz * s;
    const a = Math.abs(f), brake = q.gas * f < -0.15 ? Math.abs(q.gas) : 0, slip = Math.atan2(Math.abs(l), a + 0.6);
    this.braking = Math.max(brake, q.hand && this.speed > 0.4 ? 0.7 : 0);
    // spinta che cala verso la velocità massima, freni, attrito, freno a mano
    const top = q.gas < 0 ? CADDY.back : CADDY.top;
    if (brake) f -= Math.sign(f) * Math.min(a, 9.2 * brake * q.grip * h);
    else if (q.gas && !(q.hand && a > 1)) { const room = 1 - (Math.min(a, top) / top) ** 2; f += q.gas * 5.6 * (0.35 + 0.65 * q.grip) * room * h; }
    f -= Math.sign(f) * Math.min(Math.abs(f), ((q.gas ? 0.12 : 0.75 + 0.16 * a) + (q.hand ? 2.9 * q.grip : 0)) * h);
    // in discesa si prende velocità, in salita si fatica; da fermo il freno tiene
    const e = 0.7, hill = (heightAt(w, p.x + s * e, p.z + c * e) - heightAt(w, p.x - s * e, p.z - c * e)) / (2 * e);
    if (a > 0.35 || q.gas) f -= Math.max(-0.5, Math.min(0.5, hill)) * G * 0.42 * h;
    if (!q.gas && Math.abs(f) < 0.25) f *= Math.exp(-h * 9);
    f = Math.max(-CADDY.back, Math.min(CADDY.top, f));

    // sterzo: si gira in fretta da piano, con mano leggera in velocità
    const lock = 0.62 / (1 + a * 0.13), want = q.steer * lock;
    this.wheel += (want - this.wheel) * (1 - Math.exp(-h * (q.steer ? 7 : 10)));
    // gomme che strisciano tengono meno di quelle che rotolano
    const hold = 9.4 * q.grip * (q.hand ? 0.36 : 1) * (1 - 0.34 * Math.min(1, Math.max(0, slip - 0.12) / 0.4));
    let turn = (f / BASE) * Math.tan(this.wheel) * (q.hand && a > 2 ? 1.75 : 1);
    const most = (9.4 * q.grip * (q.hand ? 1.5 : 1.12)) / Math.max(2.4, a); turn = Math.max(-most, Math.min(most, turn));
    this.spin += (turn - this.spin) * (1 - Math.exp(-h * (q.hand || slip > 0.25 ? 4.2 : 9)));
    if (a < 0.2 && Math.abs(l) < 0.4) this.spin *= Math.exp(-h * 12);
    // la presa laterale riporta la massa in linea con il muso, ma ha un limite: oltre, si derapa
    l -= Math.sign(l) * Math.min(Math.abs(l) * (1 - Math.exp(-h * 12)), hold * h);
    this.skid = Math.max(Math.abs(l) > 0.7 ? Math.abs(l) : 0, brake > 0.6 && a > 4 ? (a - 3) * 0.35 : 0, q.hand && a > 1.5 ? a * 0.45 : 0);
    this.vx = f * s + l * c; this.vz = f * c - l * s;
    p.body += this.spin * h; p.x += this.vx * h; p.z += this.vz * h;
  }
}
