// Scintille attorno ai pezzi d'armatura potenziati: azzurre a +7, viola a +8, dorate a +9. Vanno sempre alla stessa velocità.
import { glows } from './glow';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ArmourSlot, Outfit } from '../shared/catalog';
import { Geo } from './geo';
import type { PartName } from './people';

const SHADE = [0x7bfffd, 0xe58bff, 0xffc64a], COUNT = [2, 4, 6];
/** Dove nascono: pezzo, centro, raggio e quanto salgono. */
const AROUND: Record<ArmourSlot, { on: PartName[]; y: number; z: number; r: number; rise: number }> = {
  hat: { on: ['head'], y: 0.19, z: 0, r: 0.24, rise: 0.24 }, top: { on: ['body'], y: 0.72, z: 0.02, r: 0.26, rise: 0.34 },
  legs: { on: ['legL', 'legR'], y: -0.28, z: 0, r: 0.13, rise: 0.26 }, boots: { on: ['shinL', 'shinR'], y: -0.24, z: 0.03, r: 0.12, rise: 0.2 },
};
/** Una scintilla per grado e per scena, copiata da tutti. */
const moulds = new WeakMap<Scene, (Mesh | undefined)[]>();
function spark(scene: Scene, tier: number): Mesh {
  let list = moulds.get(scene); if (!list) moulds.set(scene, (list = []));
  const old = list[tier]; if (old && !old.isDisposed()) return old;
  const mat = new StandardMaterial('aura', scene), g = new Geo(1), c = SHADE[tier]; mat.disableLighting = true; glows(mat, 0.8); mat.emissiveColor.set(1, 1, 1);
  g.jit = 0;
  for (let ray = 0; ray < 3; ray++) {
    g.push(); if (ray === 1) g.rz(Math.PI / 2); if (ray === 2) g.rx(Math.PI / 2);
    for (const s of [-1, 1]) { const l = ray ? 0.026 : 0.045; g.cyl(0, (s * l) / 2, 0, s > 0 ? 0.0065 : 0.0002, s > 0 ? 0.0002 : 0.0065, l, c, 'y', 4); }
    g.pop();
  }
  g.sphere(0, 0, 0, 0.0085, 0.0085, 0.0085, 0xffffff, 6, 4);
  const m = g.build('aura', scene, mat); m.isPickable = false; m.setEnabled(false);
  return (list[tier] = m);
}

export class Aura {
  private look = ''; private list: { m: Mesh; slot: ArmourSlot; i: number }[] = [];
  constructor(private scene: Scene, private part: (n: PartName) => TransformNode | undefined) {}
  /** `few` = altri giocatori: meno scintille. */
  update(outfit: Outfit, time: number, shown: boolean, few: boolean, eyes: boolean): void {
    const at = (Object.keys(AROUND) as ArmourSlot[]).map((s) => [s, Math.min(3, (outfit[s]?.plus ?? 0) - 6)] as const).filter(([, n]) => n > 0), look = shown ? JSON.stringify([at, few]) : '';
    if (look !== this.look) {
      this.look = look; this.clear();
      if (look) for (const [slot, n] of at) for (let i = 0; i < Math.ceil(COUNT[n - 1] / (few ? 2 : 1)); i++) {
        const on = AROUND[slot].on, m = spark(this.scene, n - 1).clone('spark', this.part(on[i % on.length]) ?? null); m.setEnabled(true); this.list.push({ m, slot, i });
      }
    }
    for (const { m, slot, i } of this.list) {
      const { y, z, r, rise } = AROUND[slot], k = time * 0.42 + i * 0.618 + slot.length * 0.27, u = k % 1, a = i * 2.4 + Math.floor(k) * 1.9 + u * 0.7;
      m.isVisible = !(eyes && slot === 'hat');
      m.position.set(Math.sin(a) * r, y + u * rise, z + Math.cos(a) * r); m.rotation.set(0, time * 1.4 + i, a); m.scaling.setAll(0.1 + 1.15 * Math.sin(u * Math.PI) ** 3);
    }
  }
  clear(): void { for (const s of this.list) s.m.dispose(); this.list = []; }
}
