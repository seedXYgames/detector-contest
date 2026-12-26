// Caddy: forma, ruote che girano e inclinazione sul terreno. Una forma per colore, ripetuta con istanze.
import { airy } from './matter';
import { glows } from './glow';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { CaddyView } from '../shared/protocol';
import { CADDY_COLORS } from '../shared/catalog';
import { CADDY, floorAt, type Pose, type World } from '../shared/world';
import { Geo } from './geo';
import { Rider } from './rider';

/** Colori dei caddy in giro per la valle; quelli comprati hanno il loro. */
const PAINT = 3, CREAM = 0xf0e2c4, DARK = 0x24343a, METAL = 0xb9c0c2, WOOD = 0x8a5f3c;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const WHEEL = 0.25, SEEN = 170;
const WHEELS: [number, number][] = [[-0.5, 0.66], [0.5, 0.66], [-0.5, -0.66], [0.5, -0.66]];
export interface Seat { /** dove stanno le anche, nelle coordinate del caddy */ x: number; y: number; z: number; /** gambe */ thigh: number; shin: number; splay: number }
/** Guida, passeggero accanto e terzo accovacciato sul tetto. */
export const SEATS: readonly Seat[] = [
  { x: -0.25, y: 0.668, z: -0.14, thigh: -1.5, shin: 0.74, splay: 0 },
  { x: 0.25, y: 0.668, z: -0.14, thigh: -1.46, shin: 0.86, splay: 0.03 },
  { x: 0, y: 2.072, z: -0.2, thigh: -1.75, shin: 2.4, splay: 0.24 },
];
/** Quota del piano del tettuccio. */
export const ROOF = 1.9;
/** Volante: centro, raggio e quanto è coricato verso il cruscotto. */
export const HELM = { x: -0.25, y: 0.88, z: 0.15, r: 0.14, tilt: 0.62 };
/** Fondo del cesto dietro il sedile: qui viaggia lo zaino. */
export const RACK = { x: 0, y: 0.49, z: -0.82 };

/** Caddy intero e fermo, per la sua fotografia. */
export function caddyParts(g: Geo, paint: number): Geo {
  body(g, paint); lamps(g);
  for (const [x, z] of WHEELS) { g.push().tr(x, WHEEL, z); wheel(g); g.pop(); }
  g.push().tr(HELM.x, HELM.y, HELM.z).rx(HELM.tilt); helm(g); g.pop();
  return g;
}

function body(g: Geo, paint: number): void {
  g.jit = 0.03;
  g.box(0, 0.34, 0, 0.98, 0.14, 2.02, paint); g.box(0, 0.42, 0.18, 0.9, 0.03, 0.8, DARK);
  // muso, cruscotto, volante
  g.frustum(0, 0.8, 0.38, 0.98, 0.46, 0.8, 0.86, 0.26, paint, 0, -0.06); g.box(0, 0.82, 0.62, 0.9, 0.06, 0.16, DARK); g.box(0, 0.37, 1.04, 0.92, 0.12, 0.08, DARK);
  g.beam([HELM.x, 0.8, 0.56], [HELM.x, HELM.y, HELM.z], 0.032, DARK);
  // sedile e schienale
  g.box(0, 0.48, -0.3, 0.94, 0.2, 0.56, paint); g.box(0, 0.62, -0.28, 0.94, 0.11, 0.5, CREAM); g.box(0, 0.86, -0.56, 0.94, 0.34, 0.09, CREAM);
  // cesto dietro: ci viaggia lo zaino di chi guida
  g.box(0, 0.46, -0.84, 0.86, 0.06, 0.4, WOOD); for (const s of [-1, 1]) g.box(s * 0.42, 0.62, -0.84, 0.04, 0.28, 0.4, WOOD); g.box(0, 0.62, -1.03, 0.88, 0.28, 0.04, WOOD);
  // montanti, parabrezza e tettuccio
  for (const s of [-1, 1]) { g.beam([s * 0.43, 0.78, 0.66], [s * 0.42, 1.8, 0.4], 0.035, METAL); g.beam([s * 0.43, 0.5, -0.62], [s * 0.42, 1.8, -0.62], 0.035, METAL); }
  g.box(0, 0.84, 0.66, 0.86, 0.03, 0.03, METAL);
  g.box(0, 1.84, -0.1, 1.06, 0.06, 1.34, CREAM); g.box(0, 1.88, -0.1, 0.94, 0.04, 1.2, paint); g.box(0, 1.8, 0.56, 1.06, 0.08, 0.03, paint); g.box(0, 1.8, -0.76, 1.06, 0.08, 0.03, paint);
  for (const [x, z] of WHEELS) g.box(x * 0.94, 0.55, z, 0.2, 0.06, 0.54, DARK);
}
function lamps(g: Geo): void { g.jit = 0; for (const s of [-1, 1]) { g.sphere(s * 0.32, 0.62, 0.98, 0.075, 0.075, 0.05, 0xfff0c0, 8, 6); g.box(s * 0.36, 0.42, -1.03, 0.1, 0.05, 0.03, 0xd24a3a); } }
function wheel(g: Geo): void { g.jit = 0.02; g.cyl(0, 0, 0, WHEEL, WHEEL, 0.17, DARK, 'x', 14); g.cyl(0, 0, 0, 0.13, 0.13, 0.19, CREAM, 'x', 10); for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.box(0, Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0.2, 0.03, 0.03, METAL); } }

/** Volante con tre razze: si vede quanto è girato. */
function helm(g: Geo): void { g.jit = 0.01; g.ring(0, 0, 0, HELM.r, 0.026, DARK, 20); for (const a of [0, Math.PI, -Math.PI / 2]) g.beam([0, 0, 0], [Math.cos(a) * HELM.r, Math.sin(a) * HELM.r, 0], 0.022, METAL); g.sphere(0, 0, -0.004, 0.042, 0.042, 0.022, CREAM, 10, 6); }

interface Cart { view: CaddyView; root: TransformNode; /** scocca sulle sospensioni */ shell: TransformNode; was: { x: number; z: number; yaw: number; f: number; steer: number } | null; pitch: number; roll: number; vp: number; vr: number; rear: number; copies: InstancedMesh[]; helm: InstancedMesh; riders: Rider[]; vel: { x: number; z: number; y: number; vy: number } | null; at?: { x: number; z: number }; wheels: InstancedMesh[]; spin: number; /** appena apparso: cresce da 0 a 1 */ grow: number }

export class CaddyFleet {
  readonly carts = new Map<number, Cart>();
  /** Caddy con passeggeri di prova, visti solo qui. */
  extras: number | null = null;
  private shapes = new Map<number, Mesh>(); private paint: (color: number) => Mesh; private lamp: Mesh; private tyre: Mesh; private helm: Mesh;
  private lit: StandardMaterial;
  constructor(private scene: Scene, mat: Material, private cast: (m: Mesh) => void) {
    this.lit = new StandardMaterial('caddy-lamp', scene); this.lit.specularColor.set(0, 0, 0); this.lit.maxSimultaneousLights = 8; glows(this.lit, 1);
    const make = (name: string, draw: (g: Geo) => void, m: Material) => { const g = new Geo(3); draw(g); const q = g.build(name, scene, m); q.isVisible = false; q.isPickable = false; q.receiveShadows = true; return q; };
    const finish = airy('caddy-body', scene, .42, 0, true);
    finish.specularColor.set(.06, .06, .05);
    this.paint = (i) => { let m = this.shapes.get(i); if (!m) this.shapes.set(i, (m = make(`caddy${i}`, (g) => body(g, parseInt(CADDY_COLORS[i].color.slice(1), 16)), finish))); return m; };
    this.lamp = make('caddy-lamps', lamps, this.lit); this.tyre = make('caddy-wheel', wheel, mat); this.helm = make('caddy-helm', helm, mat);
  }

  set(w: World, list: CaddyView[], all: boolean): void {
    if (all) this.clear();
    for (const v of list) {
      let c = this.carts.get(v.id);
      if (!c) {
        const root = new TransformNode('caddy', this.scene), shell = new TransformNode('caddy-shell', this.scene), add = (m: Mesh, on = shell) => { const i = m.createInstance(m.name); i.parent = on; i.isPickable = false; this.cast(i as unknown as Mesh); return i; };
        shell.parent = root;
        const wheels = WHEELS.map(([x, z]) => { const i = add(this.tyre, root); i.rotation.set(0, 0, 0); i.position.set(x, WHEEL, z); return i; });
        const turn = add(this.helm); turn.position.set(HELM.x, HELM.y, HELM.z); turn.rotation.set(HELM.tilt, 0, 0);
        this.carts.set(v.id, (c = { helm: turn, riders: SEATS.map((_, i) => new Rider(i)), vel: null, view: v, root, shell, was: null, pitch: 0, roll: 0, vp: 0, vr: 0, rear: 0, copies: [add(this.paint(v.color ?? v.id % PAINT)), add(this.lamp), turn, ...wheels], wheels, spin: 0, grow: 1 }));
      }
      // chi sale o scende da un caddy in corsa non lo fa sobbalzare
      const rolling = v.by !== null && c.view.by === v.by && c.was; c.view = v;
      if (!rolling) this.place(w, v.id, v, 0);
    }
  }
  /** Appoggia il caddy al terreno inclinandolo come il suolo sotto le ruote. */
  /** `dt` > 0 muove anche le sospensioni; `own` = sterzo e ruote bloccate di chi guida qui, per gli altri si ricavano dal moto. */
  place(w: World, id: number, p: Pose, dt: number, own?: { steer: number; locked: boolean; vx: number; vz: number }): number {
    const c = this.carts.get(id);
    if (!c) return floorAt(w, p.x, p.z);
    const s = Math.sin(p.yaw), k = Math.cos(p.yaw), at = (f: number, r: number) => floorAt(w, p.x + s * f + k * r, p.z + k * f - s * r);
    const front = at(0.66, 0), back = at(-0.66, 0), right = at(0, 0.5), left = at(0, -0.5), y = (front + back) / 2;
    c.root.position.set(p.x, y, p.z);
    c.root.rotation.set(-Math.atan2(front - back, 1.32), p.yaw, Math.atan2(right - left, 1));
    this.ride(c, p, dt, own); this.shake(c, p, y, dt, own);
    return y;
  }
  /** Dove siede chi guida: segue il terreno e le sospensioni. */
  seat(id: number, seat: number): { at: Matrix; rider: Rider } | null { const c = this.carts.get(id); if (!c) return null; c.root.computeWorldMatrix(true); return { at: c.shell.computeWorldMatrix(true), rider: c.riders[seat] }; }
  /** Curve, frenate, urti e dossi arrivano a chi guida e allo zaino; il volante segue le ruote. */
  private shake(c: Cart, p: Pose, y: number, dt: number, own?: { vx: number; vz: number }): void {
    if (dt <= 0 || (c.view.by === null && !c.view.seats)) { c.vel = null; for (const r of c.riders) r.still(); c.helm.rotation.z = 0; return; }
    const w = c.was!, b = c.vel, s = Math.sin(p.yaw), k = Math.cos(p.yaw), smooth = 1 - Math.exp(-dt * 12), at = c.at ?? { x: p.x, z: p.z };
    c.at = { x: p.x, z: p.z };
    // degli altri si conosce solo la posizione: la velocità si ricava e si liscia
    let x = own?.vx ?? (p.x - at.x) / dt, z = own?.vz ?? (p.z - at.z) / dt; if (Math.hypot(x, z) > 20) { x = b?.x ?? 0; z = b?.z ?? 0; }
    if (!own && b) { x = b.x + (x - b.x) * smooth; z = b.z + (z - b.z) * smooth; }
    const rise = b ? b.vy + (clamp((y - b.y) / dt, -5, 5) - b.vy) * (1 - Math.exp(-dt * 22)) : 0, dx = b ? x - b.x : 0, dz = b ? z - b.z : 0;
    for (const r of c.riders) r.step(dt, c.view.seats?.[0] != null || c.view.id === this.extras, dx * k - dz * s, dx * s + dz * k, x * s + z * k, x * k - z * s, rise, w.steer);
    c.helm.rotation.z = -c.riders[0].wheel; c.vel = { x, z, y, vy: rise };
  }
  /** Frenando il muso si abbassa, in curva la scocca si corica verso l'esterno, le ruote davanti sterzano. */
  private ride(c: Cart, p: Pose, dt: number, own?: { steer: number; locked: boolean }): void {
    if (dt <= 0) { c.was = null; c.pitch = c.roll = c.vp = c.vr = 0; c.shell.rotation.setAll(0); for (const q of c.wheels) q.rotation.y = 0; return; }
    const s = Math.sin(p.yaw), k = Math.cos(p.yaw), b = c.was ?? { x: p.x, z: p.z, yaw: p.yaw, f: 0, steer: 0 }, f = ((p.x - b.x) * s + (p.z - b.z) * k) / dt, jump = Math.abs(f) > 20;
    const spin = Math.atan2(Math.sin(p.yaw - b.yaw), Math.cos(p.yaw - b.yaw)) / dt, speed = jump ? 0 : b.f + (f - b.f) * Math.min(1, dt * 14), push = clamp((speed - b.f) / dt, -12, 12), side = clamp(speed * spin, -10, 10);
    // molle smorzate, con un filo di dondolio
    const h = Math.min(dt, 0.04); c.vp += ((-push * 0.0095 - c.pitch) * 120 - c.vp * 11) * h; c.pitch = clamp(c.pitch + c.vp * h, -0.13, 0.13); c.vr += ((side * 0.0115 - c.roll) * 110 - c.vr * 9) * h; c.roll = clamp(c.roll + c.vr * h, -0.14, 0.14);
    c.shell.rotation.set(c.pitch, 0, c.roll);
    const steer = own ? own.steer : b.steer + (clamp(Math.abs(speed) > 0.5 ? Math.atan((1.32 * spin) / speed) : 0, -0.6, 0.6) - b.steer) * Math.min(1, dt * 8), run = jump ? 0 : (f * dt) / WHEEL;
    c.spin += run; if (!own?.locked) c.rear += run;
    c.wheels.forEach((q, i) => { q.rotation.set(i < 2 ? c.spin : c.rear, i < 2 ? steer : 0, 0); });
    c.was = { x: p.x, z: p.z, yaw: p.yaw, f: speed, steer };
  }
  /** Si disegnano solo quelli nei dintorni. */
  update(x: number, z: number, night: number, dt: number): void {
    for (const c of this.carts.values()) {
      // chi appare si gonfia un filo oltre misura e poi si assesta
      if (c.grow < 1) { c.grow = Math.min(1, c.grow + dt / 0.45); const k = c.grow - 1; c.root.scaling.setAll(Math.max(0.01, 1 + 2.7 * k ** 3 + 1.7 * k ** 2)); }
      const on = Math.hypot(c.root.position.x - x, c.root.position.z - z) < SEEN; if (c.root.isEnabled(false) !== on) c.root.setEnabled(on); }
    const g = 0.25 + 0.75 * night; this.lit.emissiveColor.set(g, g * 0.85, g * 0.6);
  }
  /** Caddy più vicino con un posto libero, a portata per salire. Quelli in mostra al posteggio non si prendono. */
  near(x: number, z: number, me: number): CaddyView | null {
    let best: CaddyView | null = null, d = CADDY.reach;
    for (const { view: v, root } of this.carts.values()) {
      if (v.shop) continue;
      // con qualcuno alla guida si sale come passeggeri, finché c'è posto
      const k = Math.hypot(root.position.x - x, root.position.z - z), room = v.by === null ? v.owner === undefined || v.owner === me : v.by !== me && !(v.seats?.[0] != null && v.seats[1] !== null);
      if (room && k < d) { d = k; best = v; }
    }
    return best;
  }
  /** Il proprio caddy comprato, se è in giro. */
  mine(me: number): CaddyView | undefined { return [...this.carts.values()].find((c) => c.view.owner === me && c.view.item)?.view; }
  appear(id: number): void { const c = this.carts.get(id); if (c) { c.grow = 0; c.root.scaling.setAll(0.01); } }
  remove(id: number): void { const c = this.carts.get(id); if (!c) return; for (const m of c.copies) m.dispose(); c.shell.dispose(); c.root.dispose(); this.carts.delete(id); }
  clear(): void { for (const id of [...this.carts.keys()]) this.remove(id); }
}
