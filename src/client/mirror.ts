// Riflesso vero dello specchio d'acqua più vicino: la scena ridisegnata capovolta, a mezza risoluzione, solo quando l'acqua è in vista.
import { Constants } from '@babylonjs/core/Engines/constants';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { on } from './effects';
import type { Look } from './quality';

/** Ciò che lo shader dell'acqua legge: immagine riflessa, un pixel dello schermo, quota dello specchio, 1 = attivo. */
export const pool: { image: BaseTexture | null; px: number; py: number; level: number; on: number } = { image: null, px: 1, py: 1, level: 0, on: 0 };
const NEVER = /^(water|meadow|dc\.|haze|portrait|ring|grass)/, SMALL = /^(fern|shrub|nettle|bush)/;

export interface Basin { mesh: Mesh; x: number; z: number; r: number; level: number }

export class Mirror {
  private map: MirrorTexture | null = null; private look: Look | null = null; private live = false; private wait = 0;
  private engine: AbstractEngine;
  constructor(private scene: Scene) {
    this.engine = scene.getEngine();
    pool.image = RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene, false);
  }
  setLook(l: Look): void { this.look = l; if (!l.mirror) this.drop(); }
  private drop(): void { this.show(false); this.map?.dispose(); this.map = null; }
  private show(yes: boolean): void {
    if (this.live === yes) return;
    this.live = yes; pool.on = yes ? 1 : 0;
    const t = this.scene.customRenderTargets, i = t.indexOf(this.map!);
    if (yes && i < 0) t.push(this.map!); else if (!yes && i >= 0) t.splice(i, 1);
  }

  update(dt: number, basins: Basin[], x: number, z: number): void {
    const L = this.look, planes = this.scene.frustumPlanes;
    if (!L?.mirror || !on.riflessi || !this.engine.getCaps().textureHalfFloatRender) { this.show(false); return; }
    let best: Basin | null = null, near = 70;
    for (const b of basins) { const d = Math.hypot(b.x - x, b.z - z) - b.r; if (d < near && planes?.length && b.mesh.isInFrustum(planes)) { near = d; best = b; } }
    if (!best) { this.show(false); return; }
    const w = Math.max(64, Math.round(this.engine.getRenderWidth() * L.mirror)), h = Math.max(64, Math.round(this.engine.getRenderHeight() * L.mirror));
    const map = (this.map ??= this.make(w, h)), s = map.getSize();
    if (s.width !== w || s.height !== h) map.resize({ width: w, height: h });
    pool.image = map; pool.px = 1 / this.engine.getRenderWidth(); pool.py = 1 / this.engine.getRenderHeight();
    if (pool.level !== best.level || !this.live) this.wait = 0;
    pool.level = best.level; map.mirrorPlane = new Plane(0, -1, 0, best.level);
    // l'elenco di ciò che si specchia cambia piano: si rifà due volte al secondo
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.5; const R = L.mirrorRange, b = best;
      map.renderList = this.scene.meshes.filter((m) => {
        if (!m.isEnabled() || !m.isVisible || !m.material || NEVER.test(m.name) || (R < 100 && SMALL.test(m.name))) return false;
        if (/^(tree|rock|far)/.test(m.name)) return m.name !== 'far' || this.close(m, b, R + 260);
        return this.close(m, b, R);
      });
    }
    this.show(true);
  }
  private close(m: AbstractMesh, b: Basin, R: number): boolean { const s = m.getBoundingInfo().boundingSphere, c = s.centerWorld; return Math.hypot(c.x - b.x, c.z - b.z) - s.radiusWorld < b.r + R; }

  private make(width: number, height: number): MirrorTexture {
    const t = new MirrorTexture('mirror', { width, height }, this.scene, false, Constants.TEXTURETYPE_HALF_FLOAT);
    t.clearColor = new Color4(0, 0, 0, 0); t.activeCamera = this.scene.activeCamera;
    // sotto il pelo dell'acqua non si specchia nulla: a tagliare è il piano vicino, inclinato sull'acqua, così gli shader non cambiano
    const P = new Matrix(), inv = new Matrix(), q = new Vector4(), c = new Vector4();
    t.onBeforeRenderObservable.add(() => {
      const scene = this.scene; scene.clipPlane = null;
      const V = scene.getViewMatrix(), p = scene.getProjectionMatrix(), level = pool.level - 0.03;
      // piano y = quota nello spazio della vista capovolta: per i vettori colonna si usa l'inversa trasposta
      V.invertToRef(inv); const m = inv.m;
      c.set(m[1], m[5], m[9], m[13] - level);
      p.invertToRef(inv); const n = inv.m, ax = Math.sign(c.x), ay = Math.sign(c.y);
      q.set(ax * n[0] + ay * n[4] + n[8] + n[12], ax * n[1] + ay * n[5] + n[9] + n[13], ax * n[2] + ay * n[6] + n[10] + n[14], ax * n[3] + ay * n[7] + n[11] + n[15]);
      const k = 2 / (c.x * q.x + c.y * q.y + c.z * q.z + c.w * q.w), o = p.m;
      Matrix.FromValuesToRef(o[0], o[1], c.x * k - o[3], o[3], o[4], o[5], c.y * k - o[7], o[7], o[8], o[9], c.z * k - o[11], o[11], o[12], o[13], c.w * k - o[15], o[15], P);
      scene.setTransformMatrix(V.clone(), P);
    });
    return t;
  }
}
