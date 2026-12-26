// Stendardi sulle torri del Dungeon: stoffa vera che segue il vento, ferma solo dove è cucita all'asta.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { TOWERS } from '../shared/world';
import { air, airy } from './matter';

/** Attacco in basso, altezza all'asta, lunghezza. */
export const FLAG = { y: 9.98, h: 0.66, w: 1.5 };
const NX = 18, NY = 6;

export class Pennants {
  readonly meshes: Mesh[] = [];
  private pos = new Float32Array((NX + 1) * (NY + 1) * 3); private nor = new Float32Array(this.pos.length); private idx: number[] = [];
  private yaw = 0; private last = -1;

  constructor(scene: Scene) {
    const mat = airy('pennant', scene); mat.diffuseColor.set(1, 1, 1); mat.backFaceCulling = false; mat.twoSidedLighting = true;
    const col: number[] = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      // rosso cupo con una banda d'oro
      const gold = j === 1 || j === NY - 1; col.push(...(gold ? [0.78, 0.56, 0.18] : [0.5, 0.1, 0.13]), 1);
      if (i < NX && j < NY) { const o = j * (NX + 1) + i; this.idx.push(o, o + 1, o + NX + 2, o, o + NX + 2, o + NX + 1); }
    }
    this.shape(0, 0.5);
    for (const [x, z] of TOWERS) {
      const m = new Mesh('pennant', scene), vd = new VertexData();
      vd.positions = this.pos; vd.normals = this.nor; vd.indices = this.idx; vd.colors = col; vd.applyToMesh(m, true);
      m.material = mat; m.hasVertexAlpha = false; m.isPickable = false; m.position.set(x, FLAG.y, z); m.alwaysSelectAsActiveMesh = false; this.meshes.push(m);
    }
  }
  /** Onde che corrono dall'asta alla punta, sempre più ampie. */
  private shape(t: number, wind: number): void {
    const { h, w } = FLAG, slack = 0.34 * (1 - wind);
    for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, k += 3) {
      const u = i / NX, v = j / NY, free = Math.min(1, u * 1.6), taper = 1 - 0.42 * u, notch = u > 0.72 ? ((u - 0.72) / 0.28) * 0.3 * (1 - Math.abs(v - 0.5) * 2) : 0;
      this.pos[k] = 0.03 + (u * w - notch) * (1 - 0.18 * slack);
      this.pos[k + 1] = h / 2 + (v - 0.5) * h * taper - slack * u * u * 0.9 + 0.035 * free * Math.sin(u * 7 - t * 5.2 + 1);
      this.pos[k + 2] = free * (0.05 + 0.13 * u) * Math.sin(u * 9.5 - t * 6.4 + v * 0.9) + 0.03 * free * Math.sin(u * 17 - t * 9.7 - v * 1.7);
    }
    VertexData.ComputeNormals(this.pos, this.idx, this.nor);
  }
  update(): void {
    if (!this.meshes[0].isEnabled()) return;
    const t = air.time, wind = Math.min(1, Math.hypot(air.windX, air.windZ)); if (t === this.last) return; this.last = t;
    // l'asse x della stoffa punta sottovento, con un poco di deriva
    const to = Math.atan2(-air.windZ, air.windX) + 0.12 * Math.sin(t * 0.7); this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * 0.04;
    this.shape(t, 0.35 + 0.65 * wind);
    this.meshes.forEach((m, i) => { m.rotation.y = this.yaw + i * 0.05; m.updateVerticesData(VertexBuffer.PositionKind, this.pos); m.updateVerticesData(VertexBuffer.NormalKind, this.nor); });
  }
}
