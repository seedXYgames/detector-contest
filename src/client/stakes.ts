// Picchetti con bandierina attorno all'ultima tappa di una mappa del tesoro: il pezzo è sepolto lì in mezzo.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { TreasureView } from '../shared/protocol';
import { floorAt, shoreAt, type World } from '../shared/world';
import { Geo } from './geo';

const WOOD = 0x8a5f3c, CREAM = 0xf0e2c4, TEAL = 0x2f7f86;
const LAST_STEP = 2, COUNT = 12, TALL = 0.55;

export class Stakes {
  private rings = new Map<number, Mesh>();
  constructor(private scene: Scene, private mat: StandardMaterial) {}
  clear(): void { for (const m of this.rings.values()) m.dispose(); this.rings.clear(); }
  /** Rifà solo ciò che è cambiato. */
  set(w: World, maps: TreasureView[]): void {
    const last = maps.filter((m) => m.step === LAST_STEP);
    for (const [id, m] of this.rings) if (!last.some((t) => t.id === id)) { m.dispose(); this.rings.delete(id); }
    for (const t of last) if (!this.rings.has(t.id)) this.rings.set(t.id, this.ring(w, t));
  }
  private ring(w: World, c: { x: number; z: number; r: number }): Mesh {
    const g = new Geo(7), k = TALL * 0.26;
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * Math.PI * 2, x = Math.cos(a) * c.r, z = Math.sin(a) * c.r;
      // niente picchetti in acqua
      if (shoreAt(w, c.x + x, c.z + z) < 0.2) continue;
      const y = floorAt(w, c.x + x, c.z + z), dx = -Math.sin(a) * k * 1.4, dz = Math.cos(a) * k * 1.4;
      g.beam([x, y - 0.15, z], [x, y + TALL, z], 0.03, WOOD);
      for (const f of [-1, 1]) g.tri([x, y + TALL, z], [x, y + TALL - k, z], [x + dx, y + TALL - k / 2, z + dz], i % 2 ? TEAL : CREAM, [Math.cos(a) * f, 0, Math.sin(a) * f]);
    }
    const m = g.build('stakes', this.scene, this.mat);
    m.position.set(c.x, 0, c.z); m.isPickable = false; m.freezeWorldMatrix();
    return m;
  }
}
