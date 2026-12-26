// Ogni tanto, sopra il bosco, passa qualcosa che non dovrebbe esserci. Nessun avviso: chi guarda in su lo vede, e in lontananza si spegne come un vecchio televisore.
import { glow as lamp } from './out';
import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { Geo } from './geo';

/** Ogni quarto d'ora circa: un intervallo su due e mezzo, uguale per tutti i giocatori collegati. */
const SLOT = 360_000, ODDS = 0.4, GONE = 27, LAST = GONE + 1.7;
const chance = (n: number, salt: number): number => { const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = (k: number): number => k * k * (3 - 2 * k);

export class Ufo {
  private root: TransformNode;
  private hull: StandardMaterial; private lights: StandardMaterial[] = [];
  private ring: Mesh;
  private flight: { at: number; x: number; z: number; side: number; dir: number; far: number; high: number } | null = null;
  private seen = 0;
  /** Lampo finale: riga orizzontale, bagliore tondo e raggi, sempre rivolti a chi guarda. */
  private line!: Mesh; private halo!: Mesh; private popped = false;

  constructor(scene: Scene) {
    this.root = new TransformNode('ufo', scene);
    const plain = (name: string): StandardMaterial => { const m = new StandardMaterial(name, scene); m.disableLighting = true; m.fogEnabled = false; m.specularColor.set(0, 0, 0); return lamp(m, /hull/.test(name) ? 1 : 2.8); };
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
    const flare = (name: string, draw: (c: CanvasRenderingContext2D) => void): Mesh => {
      const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true), m = plain(name), p = CreatePlane(name, { size: 1 }, scene);
      draw(tex.getContext() as unknown as CanvasRenderingContext2D); tex.update(); m.emissiveTexture = tex; m.diffuseColor.set(0, 0, 0); m.alphaMode = Constants.ALPHA_ADD; m.alpha = 0.999; m.disableDepthWrite = true; m.backFaceCulling = false;
      p.material = m; p.billboardMode = 7; put(p); p.setEnabled(false); return p;
    };
    const spot = (c: CanvasRenderingContext2D, sy: number, stops: [number, string][]) => { c.save(); c.translate(128, 128); c.scale(1, sy); const g = c.createRadialGradient(0, 0, 0, 0, 0, 126); for (const [k, h] of stops) g.addColorStop(k, h); c.fillStyle = g; c.fillRect(-128, -128 / sy, 256, 256 / sy); c.restore(); };
    const black = (c: CanvasRenderingContext2D) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'lighter'; };
    this.line = flare('ufo.line', (c) => { black(c); spot(c, 0.9, [[0, '#4fae9a'], [0.35, '#1d5a50'], [1, '#000']]); spot(c, 0.28, [[0, '#fff'], [0.7, '#e8fff8'], [1, '#000']]); });
    this.halo = flare('ufo.halo', (c) => { black(c); spot(c, 1, [[0, '#fff'], [0.08, '#f2fffb'], [0.2, '#5fae9c'], [0.5, '#15382f'], [1, '#000']]); spot(c, 0.035, [[0, '#fff'], [0.4, '#7fcab8'], [1, '#000']]); c.translate(128, 128); c.rotate(Math.PI / 2); c.translate(-128, -128); spot(c, 0.022, [[0, '#cfeee5'], [0.45, '#2f6457'], [1, '#000']]); });
  }

  /** Passaggio nella direzione `yaw`, visto da (x, z). */
  call(now: number, x: number, z: number, yaw: number): void {
    const n = Math.floor(now / 1000);
    this.flight = { at: now, x, z, dir: yaw, side: chance(n, 4) < 0.5 ? -1 : 1, far: 230 + 130 * chance(n, 5), high: 75 + 45 * chance(n, 6) };
  }

  /** Restituisce `true` nell'istante in cui si spegne. */
  update(now: number, x: number, z: number, ground: number, day: number, here: boolean): boolean {
    const slot = Math.floor(now / SLOT);
    if (here && slot !== this.seen && chance(slot, 1) < ODDS) {
      const wait = now - slot * SLOT - chance(slot, 2) * (SLOT - LAST * 1000);
      if (wait >= 0) { this.seen = slot; if (wait < 4000) this.call(now, x, z, chance(slot, 3) * Math.PI * 2); }
    }
    const f = this.flight, t = f ? (now - f.at) / 1000 : 0;
    if (!f || !here || t > LAST) { if (f) { this.flight = null; this.dark(); } return false; }
    if (t < GONE) this.popped = false;
    // arriva piano, resta sospeso, poi schizza via
    const glide = ease(Math.min(1, t / 13)), dash = Math.max(0, Math.min(t, GONE) - 24) ** 3 * 5, turn = f.dir + f.side * (0.75 * (1 - glide) - 0.12 * Math.sin(t * 0.5)), far = f.far + dash * 0.5;
    this.root.position.set(f.x + Math.sin(turn) * far + Math.cos(f.dir) * f.side * dash, ground + f.high + Math.sin(t * 1.3) * 2.2 + dash * 0.55, f.z + Math.cos(turn) * far - Math.sin(f.dir) * f.side * dash);
    this.root.rotation.set(0.1 * Math.sin(t * 0.9), t * 0.5, 0.12 * Math.sin(t * 0.7 + 1));
    const k = 0.1 + 0.62 * day; this.hull.emissiveColor.set(k, k * 1.03, k * 1.06);
    this.lights.forEach((m, i) => { const p = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5 + i * Math.PI)); m.emissiveColor.set(0.55 * p, p, 0.72 * p); });
    // un attimo prima si sovraccarica: scafo e luci diventano bianchi
    const over = ease(Math.max(0, Math.min(1, (t - GONE + 0.35) / 0.35))); if (over) { const lift = (m: StandardMaterial) => { const c = m.emissiveColor; c.set(c.r + (1 - c.r) * over, c.g + (1 - c.g) * over, c.b + (1 - c.b) * over); }; lift(this.hull); this.lights.forEach(lift); }
    // l'immagine si schiaccia in una riga, la riga in un punto, il punto lampeggia e si spegne piano
    const q = t - GONE, squash = Math.max(0, Math.min(1, q / 0.12)), shut = ease(Math.max(0, Math.min(1, (q - 0.12) / 0.2))), size = Math.max(1, Math.hypot(this.root.position.x - x, this.root.position.z - z) / 260);
    this.root.scaling.set(1 + squash * 0.9, Math.max(0.02, 1 - squash), 1 + squash * 0.9); this.root.setEnabled(q < 0.12);
    const wide = q < 0 ? 0 : q < 0.12 ? 30 + 70 * squash : 100 * (1 - shut) + 3, tall = q < 0.12 ? 13 - 6 * squash : 7 - 3 * shut;
    this.line.setEnabled(q >= 0 && q < 0.34); this.line.position.copyFrom(this.root.position); this.line.scaling.set(wide * size, tall * size, 1);
    const b = q - 0.28, blast = b < 0 ? 0 : b < 0.07 ? b / 0.07 : Math.max(0, 1 - (b - 0.07) / 0.3), ember = b < 0 ? 0 : 0.5 * Math.max(0, 1 - b / 1.35) ** 2, hot = Math.max(blast, ember);
    this.halo.setEnabled(hot > 0.004); this.halo.position.copyFrom(this.root.position); this.halo.scaling.setAll((14 + 125 * blast ** 1.5) * size); (this.halo.material as StandardMaterial).emissiveColor.set(0, 0, 0); (this.halo.material as StandardMaterial).alpha = Math.min(0.999, hot);
    if (q >= 0 && !this.popped) { this.popped = true; return true; }
    return false;
  }
  private dark(): void { for (const m of [this.root, this.line, this.halo]) m.setEnabled(false); }
}
