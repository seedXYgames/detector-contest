// Al massimo una volta a settimana qualcosa che non dovrebbe esserci si ferma sopra un oggetto sepolto, lo illumina per qualche secondo e se ne va,
// spegnendosi in lontananza come un vecchio televisore. Nessun avviso; quando e dove lo decide il server.
import { glows } from './glow';
import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { Geo } from './geo';

/** Secondi dall'arrivo: sopra il pezzo, fascio acceso, fascio spento, via, scomparso. */
const OVER = 9, LIT = 9.6, OFF = 16.6, AWAY = 17.6, GONE = 21, LAST = GONE + 1.7;
/** Quota a cui si ferma sul terreno, e larghezza del cerchio illuminato. */
const HIGH = 34, POOL = 2.6;
const chance = (n: number, salt: number): number => { const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = (k: number): number => k * k * (3 - 2 * k);

export class Ufo {
  private root: TransformNode;
  private hull: StandardMaterial; private lights: StandardMaterial[] = [];
  private ring: Mesh;
  private flight: { at: number; x: number; z: number; ground: number; side: number; dir: number; far: number } | null = null;
  /** Fascio verso terra e cerchio di luce sul pezzo. */
  private beam!: Mesh; private pool!: Mesh;
  /** Lampo finale: riga orizzontale, bagliore tondo e raggi, sempre rivolti a chi guarda. */
  private line!: Mesh; private halo!: Mesh; private popped = false;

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
    this.ring = put(glow[0].build('ufo.a', scene, (this.lights[0] = glows(plain('ufo.a'), 1.2)), this.root));
    put(glow[1].build('ufo.b', scene, (this.lights[1] = glows(plain('ufo.b'), 1.2)), this.ring));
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
    // fascio: due coni uno dentro l'altro, alti 1 e allungati fino a terra
    const cone = new Geo(1); cone.jit = 0; cone.cyl(0, 0.5, 0, POOL, 1.5, 1, 0xffffff, 'y', 28, false); cone.cyl(0, 0.5, 0, POOL * 0.6, 0.8, 1, 0xffffff, 'y', 24, false);
    const ray = plain('ufo.beam'); ray.emissiveColor.set(0.5, 1, 0.8); ray.alphaMode = Constants.ALPHA_ADD; ray.alpha = 0; ray.backFaceCulling = false; ray.disableDepthWrite = true;
    this.beam = put(cone.build('ufo.beam', scene, ray)); this.beam.useVertexColors = false; this.beam.setEnabled(false);
    this.pool = flare('ufo.pool', (c) => { black(c); spot(c, 1, [[0, '#d8fff0'], [0.45, '#7fdcb6'], [0.8, '#2f7d62'], [1, '#000']]); });
    this.pool.billboardMode = 0; this.pool.rotation.x = Math.PI / 2; this.pool.scaling.setAll(POOL * 2.3);
  }

  /** Arriva all'ora `at` sopra il pezzo sepolto in (x, z); la rotta dipende solo dall'ora, quindi è la stessa per tutti. */
  call(at: number, x: number, z: number, ground: number): void {
    const n = Math.floor(at / 1000);
    this.flight = { at, x, z, ground, dir: chance(n, 3) * Math.PI * 2, side: chance(n, 4) < 0.5 ? -1 : 1, far: 620 + 120 * chance(n, 5) };
  }

  /** Restituisce `true` nell'istante in cui si spegne. */
  update(now: number, x: number, z: number, day: number, here: boolean): boolean {
    const f = this.flight, t = f ? (now - f.at) / 1000 : 0;
    if (!f || !here || t > LAST) { if (f) { this.flight = null; this.dark(); } return false; }
    if (t < GONE) this.popped = false;
    // scende dall'orizzonte e rallenta sopra il pezzo, resta sospeso, poi schizza via dall'altra parte
    const left = 1 - ease(Math.max(0, Math.min(1, t / OVER))), dash = Math.max(0, Math.min(t, GONE) - AWAY) ** 3 * 9, turn = f.dir + f.side * 0.7 * left, far = f.far * left, still = Math.min(1, dash / 20);
    this.root.position.set(f.x + Math.sin(turn) * far - Math.sin(f.dir) * dash, f.ground + HIGH + 60 * left + Math.sin(t * 1.3) * 0.8 * (1 - still) + dash * 0.45, f.z + Math.cos(turn) * far - Math.cos(f.dir) * dash);
    // il fascio si accende tremolando, tiene e si spegne
    const on = Math.min(ease(Math.max(0, Math.min(1, (t - LIT) / 0.7))), ease(Math.max(0, Math.min(1, (OFF - t) / 0.5)))) * (0.9 + 0.1 * Math.sin(t * 23) * Math.sin(t * 7)), drop = this.root.position.y - 2 - f.ground;
    this.beam.setEnabled(on > 0.004); this.beam.position.set(f.x, f.ground - 0.5, f.z); this.beam.scaling.set(1, drop + 0.5, 1); this.beam.rotation.y = t * 0.4; (this.beam.material as StandardMaterial).alpha = 0.3 * on * (1 - 0.45 * day);
    this.pool.setEnabled(on > 0.004); this.pool.position.set(f.x, f.ground + 0.3, f.z); (this.pool.material as StandardMaterial).alpha = Math.min(0.999, 0.95 * on);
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
  private dark(): void { for (const m of [this.root, this.line, this.halo, this.beam, this.pool]) m.setEnabled(false); }
}
