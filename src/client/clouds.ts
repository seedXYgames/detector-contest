// Nuvolette: il «puff» di quando un caddy appare o svanisce.
import type { Material } from '@babylonjs/core/Materials/material';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Scene } from '@babylonjs/core/scene';
import { Geo } from './geo';

interface Cloud { m: InstancedMesh; x: number; y: number; z: number; out: number; way: number; up: number; size: number; t: number; life: number }
const LUMPS: [number, number, number, number][] = [[0, 0, 0, 0.3], [0.26, -0.04, 0.06, 0.21], [-0.25, -0.03, -0.05, 0.22], [0.05, 0.17, -0.1, 0.2], [-0.06, 0.02, 0.24, 0.19]];

export class Clouds {
  private pool: Cloud[] = []; private next = 0;
  constructor(scene: Scene, mat: Material) {
    const kinds = [0xfffaf0, 0xe9edf0].map((c, i) => { const g = new Geo(i + 5); g.jit = 0; for (const [x, y, z, r] of LUMPS) g.sphere(x, y, z, r, r * 0.86, r, c, 12, 9); const m = g.build('cloud', scene, mat); m.isPickable = false; m.setEnabled(false); return m; });
    for (let i = 0; i < 44; i++) { const m = kinds[i % 2].createInstance('cloud'); m.isPickable = false; m.setEnabled(false); this.pool.push({ m, x: 0, y: 0, z: 0, out: 0, way: 0, up: 0, size: 0, t: 1, life: 0 }); }
  }
  /** Una corona che si allarga da terra e qualche nuvola che sale al centro. */
  puff(x: number, y: number, z: number): void {
    for (let i = 0; i < 20; i++) {
      const c = this.pool[this.next++ % this.pool.length], ring = i < 13;
      c.x = x; c.z = z; c.y = y + (ring ? 0.3 : 0.6 + Math.random() * 0.9); c.way = ring ? (i / 13) * 6.283 + Math.random() * 0.3 : Math.random() * 6.283;
      c.out = ring ? 1.5 + Math.random() * 0.6 : 0.3 + Math.random() * 0.5; c.up = ring ? 0.35 + Math.random() * 0.3 : 0.9 + Math.random() * 0.8; c.size = ring ? 1.25 + Math.random() * 0.6 : 1.7 + Math.random() * 0.8;
      c.t = ring ? 0 : -Math.random() * 0.12; c.life = 0.9 + Math.random() * 0.7; c.m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    }
  }
  update(dt: number): void {
    for (const c of this.pool) {
      if (c.t >= c.life) continue;
      c.t += dt;
      const k = Math.max(0, c.t / c.life), far = 1 - (1 - Math.min(1, k)) ** 3;
      c.m.setEnabled(k > 0 && k < 1);
      // si gonfia di colpo, poi si consuma salendo
      c.m.scaling.setAll(Math.max(0.01, c.size * Math.min(1, k * 7) * (1 - Math.max(0, (k - 0.35) / 0.65) ** 1.6)));
      c.m.position.set(c.x + Math.sin(c.way) * c.out * (0.35 + 0.65 * far), c.y + c.up * far, c.z + Math.cos(c.way) * c.out * (0.35 + 0.65 * far)); c.m.rotation.y += dt * 0.6;
    }
  }
}
