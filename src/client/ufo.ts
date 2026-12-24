// Ogni tanto, sopra il bosco, passa qualcosa che non dovrebbe esserci. Nessun suono, nessun avviso: chi guarda in su lo vede.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { Geo } from './geo';

/** Ogni quarto d'ora circa: un intervallo su due e mezzo, uguale per tutti i giocatori collegati. */
const SLOT = 360_000, ODDS = 0.4, LAST = 30;
const chance = (n: number, salt: number): number => { const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = (k: number): number => k * k * (3 - 2 * k);

export class Ufo {
  private root: TransformNode;
  private hull: StandardMaterial; private lights: StandardMaterial[] = [];
  private ring: Mesh;
  private flight: { at: number; x: number; z: number; side: number; dir: number; far: number; high: number } | null = null;
  private seen = 0;

  constructor(scene: Scene) {
    this.root = new TransformNode('ufo', scene);
    const plain = (name: string): StandardMaterial => { const m = new StandardMaterial(name, scene); m.disableLighting = true; m.fogEnabled = false; m.specularColor.set(0, 0, 0); return m; };
    this.hull = plain('ufo.hull');
    const body = new Geo(5); body.segs = 28;
    body.sphere(0, 0, 0, 11, 1.7, 11, 0x9aa4a8, 28, 10); body.sphere(0, 1.2, 0, 4.4, 3.1, 4.4, 0xc4d2d6, 20, 10); body.sphere(0, -1, 0, 5.5, 1.5, 5.5, 0x596367, 20, 8);
    const glow = [new Geo(1), new Geo(2)];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; glow[i % 2].sphere(Math.cos(a) * 9.6, -0.75, Math.sin(a) * 9.6, 1.05, 0.8, 1.05, 0xffffff, 8, 6); }
    glow[0].sphere(0, -2.1, 0, 2.5, 0.7, 2.5, 0xffffff, 14, 6);
    const put = (m: Mesh): Mesh => { m.isPickable = false; m.applyFog = false; m.alwaysSelectAsActiveMesh = true; return m; };
    put(body.build('ufo.hull', scene, this.hull, this.root));
    this.ring = put(glow[0].build('ufo.a', scene, (this.lights[0] = plain('ufo.a')), this.root));
    put(glow[1].build('ufo.b', scene, (this.lights[1] = plain('ufo.b')), this.ring));
    this.root.setEnabled(false);
  }

  /** Passaggio nella direzione `yaw`, visto da (x, z). */
  call(now: number, x: number, z: number, yaw: number): void {
    const n = Math.floor(now / 1000);
    this.flight = { at: now, x, z, dir: yaw, side: chance(n, 4) < 0.5 ? -1 : 1, far: 230 + 130 * chance(n, 5), high: 75 + 45 * chance(n, 6) };
  }

  update(now: number, x: number, z: number, ground: number, day: number, here: boolean): void {
    const slot = Math.floor(now / SLOT);
    if (here && slot !== this.seen && chance(slot, 1) < ODDS) {
      const wait = now - slot * SLOT - chance(slot, 2) * (SLOT - LAST * 1000);
      if (wait >= 0) { this.seen = slot; if (wait < 4000) this.call(now, x, z, chance(slot, 3) * Math.PI * 2); }
    }
    const f = this.flight, t = f ? (now - f.at) / 1000 : 0;
    if (!f || !here || t > LAST) { if (f) { this.flight = null; this.root.setEnabled(false); } return; }
    // arriva piano, resta sospeso, poi schizza via
    const glide = ease(Math.min(1, t / 13)), dash = Math.max(0, t - 24) ** 3 * 5, turn = f.dir + f.side * (0.75 * (1 - glide) - 0.12 * Math.sin(t * 0.5)), far = f.far + dash * 0.5;
    this.root.position.set(f.x + Math.sin(turn) * far + Math.cos(f.dir) * f.side * dash, ground + f.high + Math.sin(t * 1.3) * 2.2 + dash * 0.55, f.z + Math.cos(turn) * far - Math.sin(f.dir) * f.side * dash);
    this.root.rotation.set(0.1 * Math.sin(t * 0.9), t * 0.5, 0.12 * Math.sin(t * 0.7 + 1));
    const k = 0.1 + 0.62 * day; this.hull.emissiveColor.set(k, k * 1.03, k * 1.06);
    this.lights.forEach((m, i) => { const p = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5 + i * Math.PI)); m.emissiveColor.set(0.55 * p, p, 0.72 * p); });
    this.root.setEnabled(true);
  }
}
