// I ritrovamenti esposti nella Hall of Fame: pezzi modellati in metallo, su un cuscino, con la targhetta sulla teca.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { findType } from '../shared/catalog';
import { CASES, MUSEUM } from '../shared/world';
import { Geo } from './geo';
import { name } from './i18n';
import { sculpt } from './metalwork';

const DARK = 0x3a2c22;
export class Relics {
  private items: Mesh[] = []; private plates: Mesh; private tex: DynamicTexture;
  constructor(scene: Scene) {
    const metal = new StandardMaterial('relic', scene); metal.specularColor.set(0.85, 0.8, 0.7); metal.specularPower = 42; metal.emissiveColor.set(0.24, 0.22, 0.18); metal.maxSimultaneousLights = 8; metal.backFaceCulling = false;
    const cx = (MUSEUM.x0 + MUSEUM.x1) / 2, n = CASES.length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    CASES.forEach(([x, z, key], i) => {
      const f = findType(key), big = i === n - 1, size = big ? 0.46 : 0.32, top = big ? 1.12 : 0.99, g = new Geo(31 + i); g.jit = 0.01;
      // perno sottile: il pezzo sembra sospeso e gira piano
      g.cyl(0, 0.03, 0, 0.09, 0.08, 0.03, DARK, 'y', 20); g.beam([0, 0.03, 0], [0, 0.1, 0], 0.012, 0xd8b04c);
      g.push().tr(0, 0.09, 0).sc(size, size, size); sculpt(g,key,null,2); g.pop();
      const m = g.build(`relic.${key}`, scene, metal); m.position.set(x, top, z); this.items.push(m);
      // targhetta di ottone sul lato da cui si guarda
      const side = big ? 0 : x < cx ? 1 : -1, s = big ? 0.92 : 0.8, y = big ? 0.82 : 0.72, w = big ? 0.19 : 0.17, h = 0.07, d = s / 2 - 0.002, o = pos.length / 3;
      const p = side ? [[x + side * d, z + side * w], [x + side * d, z - side * w]] : [[x + w, z + d], [x - w, z + d]];
      // scritta leggibile da chi sta di fronte
      const [a, b] = p;
      pos.push(b[0], y - h, b[1], a[0], y - h, a[1], a[0], y + h, a[1], b[0], y + h, b[1]);
      for (let k = 0; k < 4; k++) nor.push(side, 0, side ? 0 : 1);
      const v0 = 1 - (i + 1) / n, v1 = 1 - i / n, flip = side ? 1 : 0; uv.push(flip, v0, 1 - flip, v0, 1 - flip, v1, flip, v1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    this.tex = new DynamicTexture('relicPlates', { width: 512, height: 192 * n }, scene, true);
    const mat = new StandardMaterial('relicPlates', scene); mat.diffuseTexture = this.tex; mat.emissiveTexture = this.tex; mat.emissiveColor.set(0.3, 0.3, 0.3); mat.specularColor.set(0.2, 0.2, 0.15); mat.maxSimultaneousLights = 8; mat.backFaceCulling = false;
    this.plates = new Mesh('relicPlates', scene); const vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(this.plates); this.plates.material = mat; this.plates.isPickable = false;
    this.relabel();
  }
  relabel(): void {
    const c = this.tex.getContext() as unknown as CanvasRenderingContext2D;
    CASES.forEach(([, , key], i) => {
      const y = i * 192; c.fillStyle = '#c9a24a'; c.fillRect(0, y, 512, 192); c.strokeStyle = '#6b4a1a'; c.lineWidth = 6; c.strokeRect(12, y + 12, 488, 168);
      const words = name(findType(key).name).split(' '), lines: string[] = ['']; c.font = '800 50px Cinzel, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2c1d0c';
      for (const w of words) { const k = lines.length - 1, next = lines[k] ? `${lines[k]} ${w}` : w; if (c.measureText(next).width > 460 && lines[k] && lines.length < 3) lines.push(w); else lines[k] = next; }
      lines.forEach((l, k) => c.fillText(l, 256, y + 98 + (k - (lines.length - 1) / 2) * 52, 460));
    });
    this.tex.update();
  }
  setVisible(on: boolean): void { for (const m of [...this.items, this.plates]) m.setEnabled(on); }
  update(dt: number): void { for (const m of this.items) m.rotation.y += dt * 0.5; }
}
