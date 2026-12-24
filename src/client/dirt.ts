// Zolle che saltano via quando la pala morde il terreno e quando rovescia la terra.
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Scene } from '@babylonjs/core/scene';
import { Geo } from './geo';

interface Crumb { m: InstancedMesh; v: Vector3; floor: number; t: number }
export class Dirt {
  private pool: Crumb[] = []; private next = 0;
  constructor(scene: Scene, mat: Material) {
    const kinds = [0x5a3a26, 0x6b4730, 0x49301f].map((c, i) => { const g = new Geo(i + 3); g.jit = 0.1; g.sphere(0, 0, 0, 0.024, 0.019, 0.022, c, 6, 4); const m = g.build('crumb', scene, mat); m.isPickable = false; m.setEnabled(false); return m; });
    for (let i = 0; i < 36; i++) { const m = kinds[i % 3].createInstance('crumb'); m.isPickable = false; m.setEnabled(false); this.pool.push({ m, v: new Vector3(), floor: 0, t: 9 }); }
  }
  /** `push` è la spinta comune a tutte le zolle, in m/s. */
  burst(at: Vector3, floor: number, count: number, push: Vector3): void {
    for (let i = 0; i < count; i++) {
      const c = this.pool[this.next++ % this.pool.length], a = Math.random() * 6.3, r = Math.random();
      c.t = 0; c.floor = floor; c.m.setEnabled(true); c.m.scaling.setAll(0.5 + Math.random() * 1.1); c.m.rotation.set(a, a * 2, 0);
      c.m.position.set(at.x + Math.cos(a) * r * 0.06, at.y + 0.02, at.z + Math.sin(a) * r * 0.06);
      c.v.set(push.x + Math.cos(a) * r * 0.8, push.y + 0.5 + Math.random() * 0.9, push.z + Math.sin(a) * r * 0.8);
    }
  }
  update(dt: number): void {
    for (const c of this.pool) if (c.t < 1.6) {
      c.t += dt; c.v.y -= 9.8 * dt;
      const p = c.m.position; p.addInPlaceFromFloats(c.v.x * dt, c.v.y * dt, c.v.z * dt); c.m.rotation.x += dt * 7;
      if (p.y < c.floor) { p.y = c.floor; c.v.set(c.v.x * 0.35, Math.abs(c.v.y) > 0.8 ? -c.v.y * 0.22 : 0, c.v.z * 0.35); }
      if (c.t > 1.2) c.m.scaling.scaleInPlace(Math.exp(-dt * 9));
      if (c.t >= 1.6) c.m.setEnabled(false);
    }
  }
}
