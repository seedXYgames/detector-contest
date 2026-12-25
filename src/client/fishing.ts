// Pesca con il magnete: lancio, discesa sul fondo, traino con il mouse e recupero. Che cosa si aggancia lo decide il server.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { DRAG_SPEED, haulSpeed, type MagnetModel } from '../shared/catalog';
import type { ClientMessage } from '../shared/protocol';
import { clamp } from '../shared/rng';
import { fishable, waterAt, type World } from '../shared/world';
import type { Sound } from './audio';
import type { Figure } from './figure';
import { Geo } from './geo';
import type { Key } from './i18n';
import { finish } from '../shared/finish';
import { model } from './metalwork';
import type { Reply } from './net';

export interface Haul { type: string | null; serial?: string }
export interface Angler {
  readonly figure: Figure; readonly sound: Sound; readonly me: { x: number; z: number };
  world(): World; /** quota del fondo o del terreno */ floor(x: number, z: number): number;
  magnet(): MagnetModel; act(op: string, args: Record<string, unknown>): Promise<Reply>; send(m: ClientMessage): void; toast(k: Key): void;
  /** pezzo tirato a riva */ caught(h: Haul): void;
}
/** Metri tirati per ogni pixel di mouse. */
const PULL = 0.0032;
const WINDUP = 0.36, FLIGHT = 0.6, SHOW = 2.1;

export class Fishing {
  private state: 'idle' | 'fly' | 'wet' | 'lift' | 'show' = 'idle';
  private at = new Vector3(); private from = new Vector3(); private to = new Vector3();
  private t = 0; private sent = 0; private ready = false; private turn = 0;
  /** ferro vicino, 0..1 */ private near = 0;
  /** peso agganciato rispetto alla forza; 0 = libero */ private load = 0;
  private strain = 0; private slack = 0; private rate = 0; private pulled = 0; private side = 0; private warned = 0; private ticked = 0;
  private prize: Mesh | null = null; private rings: { m: Mesh; t: number }[] = []; private foam: StandardMaterial;
  constructor(private scene: Scene, private metal: Material, private h: Angler) {
    this.foam = new StandardMaterial('foam', scene); this.foam.disableLighting = true; this.foam.emissiveColor.set(0.9, 0.97, 1); this.foam.alpha = 0.5;
  }
  /** La corda è in acqua o in volo: si resta fermi sulla riva. */
  get out(): boolean { return this.state !== 'idle'; }
  get wet(): boolean { return this.state === 'wet'; }
  get spot(): Vector3 | null { return this.state === 'fly' || this.state === 'wet' ? this.state === 'fly' ? this.to : this.at : null; }
  /** Indicatore: vicinanza del ferro oppure, con un pezzo attaccato, sforzo della corda. */
  get meter(): { v: number; hooked: boolean } { return { v: this.load ? this.strain : this.near, hooked: this.load > 0 }; }

  /** Lancia nel punto indicato; false se lì non c'è acqua. */
  cast(x: number, z: number): boolean {
    const { h } = this;
    if (this.out) return true;
    if (!fishable(h.world(), x, z)) { h.toast('e_noWater'); return false; }
    this.state = 'fly'; this.t = 0; this.ready = false; this.near = this.load = this.strain = this.slack = this.rate = this.pulled = this.side = 0;
    this.to.set(x, waterAt(h.world(), x, z) ?? h.floor(x, z), z);
    h.figure.cast(); h.sound.throwLine();
    void h.act('cast', { x, z }).then((r) => { if (!r.ok) this.end(); else this.ready = true; });
    return true;
  }
  /** Mouse tirato verso di sé (`dy` positivo) o di lato. */
  pull(dx: number, dy: number): void { if (this.state === 'wet') { this.pulled += Math.max(0, dy) * PULL; this.side += dx * PULL * 0.5; } }
  /** Ritira la corda a mani vuote. */
  drop(): void { if (this.state === 'fly' || this.state === 'wet') { this.h.send({ t: 'line', x: 0, z: 0, off: 'in' }); this.h.sound.reel(); } if (this.out) this.end(); }
  private end(): void { this.state = 'idle'; this.h.figure.cord = null; this.h.figure.tension = 0; this.prize?.dispose(false, false); this.prize = null; }

  /** Risposta del server sul ferro che sta sotto il magnete. */
  sense(v: number, load?: number): void {
    if (this.state !== 'wet') return;
    this.near = v;
    if (load === undefined || this.load) return;
    if (load > 1) { if (performance.now() - this.warned > 3500) { this.warned = performance.now(); this.h.sound.clank(0.4); this.h.toast('magHeavy'); } return; }
    this.load = Math.max(0.02, load); this.strain = 0; this.h.sound.clank(1); this.h.toast('magHooked');
  }

  update(dt: number, yaw: number): void {
    const { h } = this, now = performance.now();
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; const k = Math.max(0, r.t); r.m.setEnabled(r.t > 0); r.m.scaling.set(0.12 + k * 0.75, 1, 0.12 + k * 0.75); r.m.visibility = Math.max(0, 1 - k / 1.1); if (k > 1.1) { r.m.dispose(); this.rings.splice(i, 1); } }
    if (this.state === 'idle') return;
    this.t += dt;
    if (this.state === 'fly') {
      if (this.t < WINDUP) { this.from.copyFrom(h.figure.bait); return; }
      const u = Math.min(1, (this.t - WINDUP) / FLIGHT);
      Vector3.LerpToRef(this.from, this.to, u, this.at); this.at.y += Math.sin(u * Math.PI) * 0.9;
      h.figure.cord = this.at;
      if (u === 1) { this.state = 'wet'; this.sent = now; h.sound.splash(); this.ripple(this.at, 3); }
      return;
    }
    if (this.state === 'wet') return this.drag(dt, now);
    // a riva: il magnete sale davanti agli occhi con il suo pezzo
    const u = Math.min(1, this.t / 0.55), k = u * u * (3 - 2 * u), base = h.floor(h.me.x, h.me.z);
    this.to.set(h.me.x + Math.sin(yaw) * 0.86, base + 1.16, h.me.z + Math.cos(yaw) * 0.86);
    Vector3.LerpToRef(this.from, this.to, k, this.at); h.figure.cord = this.at;
    if (this.prize) { this.turn += dt * 1.1; this.prize.position.set(this.at.x, this.at.y - 0.2, this.at.z); this.prize.rotation.y = yaw + Math.PI + Math.sin(this.turn) * 0.7; }
    if (this.state === 'show' && this.t > (this.prize ? SHOW : 0.5)) this.end();
  }

  private drag(dt: number, now: number): void {
    const { h } = this, w = h.world(), limit = this.load ? haulSpeed(this.load, 1) : DRAG_SPEED;
    // prima tocca il fondo
    const deep = h.floor(this.at.x, this.at.z) + 0.13, sinking = this.at.y > deep + 0.04;
    this.at.y += clamp(deep - this.at.y, -1.7 * dt, 1.2 * dt);
    this.rate += (this.pulled / Math.max(dt, 0.001) - this.rate) * (1 - Math.exp(-dt * 7));
    this.slack = Math.min(0.22, this.slack + this.pulled); this.pulled = 0;
    // strappare un pezzo pesante lo stacca
    if (this.load) {
      const over = this.rate / limit; this.strain = clamp(this.strain + (over > 3 ? Math.min(1.8, (over - 3) * 0.6) : -0.9) * dt, 0, 1);
      if (this.strain > 0.55 && now - this.ticked > 190) { this.ticked = now; h.sound.creak(this.strain); }
      if (this.strain >= 1) { h.send({ t: 'line', x: this.at.x, z: this.at.z, off: 'slip' }); this.sent = now; this.load = this.strain = this.near = this.slack = 0; h.sound.slip(); h.toast('magSlip'); }
    }
    h.figure.tension += ((this.load ? 0.25 + this.strain * 0.75 : Math.min(0.2, this.rate)) - h.figure.tension) * (1 - Math.exp(-dt * 8));
    const dx = h.me.x - this.at.x, dz = h.me.z - this.at.z, d = Math.hypot(dx, dz) || 1, step = sinking || !this.ready ? 0 : Math.min(this.slack, limit * dt);
    this.slack -= step;
    if (step > 0) {
      const lat = clamp(this.side, -step * 0.8, step * 0.8), fw = Math.sqrt(Math.max(0, step * step - lat * lat)), nx = this.at.x + (dx * fw + dz * lat) / d, nz = this.at.z + (dz * fw - dx * lat) / d;
      if (fishable(w, nx, nz) || Math.hypot(h.me.x - nx, h.me.z - nz) < 2.5) { this.at.x = nx; this.at.z = nz; }
      h.figure.tug += step;
      if (now - this.ticked > 230) { this.ticked = now; h.sound.reel(); this.ripple(new Vector3(this.at.x, waterAt(w, this.at.x, this.at.z) ?? -99, this.at.z), 1); }
    }
    this.side *= Math.exp(-dt * 6);
    if (this.ready && now - this.sent > 85) { this.sent = now; h.send({ t: 'line', x: +this.at.x.toFixed(3), z: +this.at.z.toFixed(3) }); }
    if (this.ready && (d < 1.05 || (d < 2.4 && !fishable(w, this.at.x, this.at.z)))) void this.land();
  }
  private async land(): Promise<void> {
    const { h } = this;
    h.send({ t: 'line', x: +this.at.x.toFixed(3), z: +this.at.z.toFixed(3) });
    this.state = 'lift'; this.t = 0; this.turn = 0; this.from.copyFrom(this.at); h.figure.tension = 0; h.sound.splash(0.5);
    const r = await h.act('haul', {});
    if (this.state !== 'lift') return;
    if (!r.ok) return this.end();
    const got = r.data as Haul;
    if (got.type) { const f = finish(got.type, got.serial), g = model(got.type, f.rgb, f.grade); const m = (this.prize = g.build('prize', this.scene, this.metal)); m.scaling.setAll(0.4); m.isPickable = false; h.caught(got); } else h.toast('magNothing');
    this.state = 'show'; this.t = Math.min(this.t, 0.3);
  }
  private ripple(p: Vector3, n: number): void {
    if (p.y < -90) return;
    for (let i = 0; i < n; i++) { const g = new Geo(1); g.jit = 0; g.push().rx(Math.PI / 2).ring(0, 0, 0, 1, 0.045, 0xffffff, 26).pop(); const m = g.build('ripple', this.scene, this.foam); m.isPickable = false; m.position.set(p.x, p.y + 0.03, p.z); m.setEnabled(false); this.rings.push({ m, t: -i * 0.17 }); }
  }
}
