// Il monumento al centro della piazza: gradini, piedistallo e la statua del cercatore con il Graal.
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { Coat } from './coat';
import { Geo } from './geo';
import { lathe } from './masonry';
import { wearShape } from './models';
import { BUILD } from './realAssets';
import { torchLit } from './torch';

const PALE = 0xcfc7b4, MARBLE = 0xbfb6a2, ROCK = 0x9a948a, GOLD = 0xd8b04c, TAU = Math.PI * 2;
/** Cima del piedistallo e grandezza della statua rispetto a un giocatore. */
const TOP = 1.86, SIZE = 2.3;
/** Dove stanno le due righe della targa: davanti, verso chi arriva in piazza. */
export const PLAQUE = { z: -1.075, name: 1.22, deed: 0.9 };

export class Monument {
  readonly meshes: Mesh[] = [];
  private gold: StandardMaterial;
  constructor(scene: Scene, stone: Material) {
    const g = new Geo(23); g.jit = 0.02; g.paint(BUILD.ashlar, PALE, MARBLE).paint(BUILD.stone, ROCK);
    // rosa dei venti nel lastricato e tre gradini
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 4 ? (i % 2 ? 3 : 3.35) : 3.9, w = i % 4 ? 0.07 : 0.12, p = (R: number, d: number): [number, number, number] => [Math.cos(a + d) * R, 0.035, Math.sin(a + d) * R]; for (const s of [-1, 1]) g.tri(p(2.3, 0), p(2.3, s * w), p(r, 0), s < 0 ? PALE : ROCK, [0, 1, 0]); }
    lathe(g, 0, 0, [[2.4, 0], [2.4, 0.15], [2.36, 0.18], [2.02, 0.18], [2.02, 0.33], [1.98, 0.36], [1.64, 0.36], [1.64, 0.5], [1.6, 0.53], [0, 0.53]], PALE, 64);
    // dado con cornici, lesene agli spigoli e ghirlande dorate
    const block = (y0: number, y1: number, w0: number, w1: number, hex: number) => g.frustum(0, 0, y0, w0, w0, y1, w1, w1, hex);
    block(0.53, 0.66, 2.36, 2.36, PALE); block(0.66, 0.74, 2.3, 2.12, PALE); block(0.74, 1.56, 2.06, 2.02, MARBLE); block(1.56, 1.66, 2.1, 2.34, PALE); block(1.66, 1.76, 2.38, 2.38, PALE); block(1.76, TOP, 2.2, 2.06, PALE);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { g.box(x * 0.96, 1.15, z * 0.96, 0.2, 0.82, 0.2, PALE); g.sphere(x * 1.02, 1.44, z * 1.02, 0.06, 0.06, 0.06, GOLD, 12, 8); g.sphere(x * 1.02, 0.84, z * 1.02, 0.045, 0.045, 0.045, GOLD, 12, 8); }
    for (let k = 1; k < 4; k++) { g.push().ry((k * Math.PI) / 2); g.box(0, 1.15, -1.025, 1.4, 0.5, 0.03, PALE); for (let i = -7; i <= 7; i++) for (const s of [-1, 1]) { const u = i / 7; g.push().tr(u * 0.55, 1.22 - 0.2 * (1 - u * u) + s * 0.028, -1.06).rz(s * 0.6 + u * 0.8); g.sphere(0, 0, 0, 0.052, 0.022, 0.018, GOLD, 8, 5); g.pop(); } g.pop(); }
    g.box(0, 1.1, -1.03, 1.62, 0.72, 0.05, 0x4a3420); for (const s of [-1, 1]) { g.box(0, 1.1 + s * 0.35, -1.06, 1.66, 0.035, 0.05, GOLD); g.box(s * 0.815, 1.1, -1.06, 0.035, 0.73, 0.05, GOLD); }
    const base = g.build('monument', scene, stone); base.receiveShadows = true; base.freezeWorldMatrix(); this.meshes.push(base);

    const metal = (name: string) => { const m = new StandardMaterial(name, scene); m.specularColor.set(0.06, 0.06, 0.05); m.maxSimultaneousLights = 8; torchLit(m); new Coat(m); return m; };
    const bronze = metal('hero-bronze'); this.gold = metal('hero-gold');
    for (const part of ['bronze', 'gold'] as const) {
      const m = new Mesh(`hero-${part}`, scene); m.material = part === 'gold' ? this.gold : bronze; m.isPickable = false; m.receiveShadows = part === 'bronze';
      m.position.set(0, TOP + 0.1, 0); m.rotation.y = Math.PI; m.scaling.setAll(SIZE);
      wearShape(m, { kind: 'hero', part }, 2, (x) => { x.refreshBoundingInfo(); x.freezeWorldMatrix(); });
      this.meshes.push(m);
    }
  }
  /** Di notte il Graal resta appena luminoso. */
  update(day: number): void { const k = 0.1 + 0.3 * (1 - day); this.gold.emissiveColor.set(k, k * 0.72, k * 0.3); }
}
