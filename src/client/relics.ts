// I ritrovamenti esposti nella Hall of Fame: pezzi modellati in metallo, su un cuscino, con la targhetta sulla teca.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { findType, type Art } from '../shared/catalog';
import { CASES, MUSEUM } from '../shared/world';
import { Geo, mixHex } from './geo';
import { name } from './i18n';
import { lathe } from './masonry';

const DARK = 0x3a2c22, WHITE = 0xf4efe2;
/** Ogni forma sta in piedi, guarda +z ed è alta circa 1: la scala la dà la teca. */
const SHAPES: Partial<Record<Art, (g: Geo, c: number) => void>> = {
  coin(g, c) { g.cyl(0, 0.5, 0, 0.5, 0.5, 0.09, c, 'z', 40); for (const s of [-1, 1]) { g.push().tr(0, 0.5, s * 0.05); g.ring(0, 0, 0, 0.46, 0.05, mixHex(c, 0xffffff, 0.2), 40); g.ring(0, 0, 0, 0.35, 0.018, mixHex(c, 0, 0.25), 32); g.pop(); g.box(0, 0.42, s * 0.05, 0.3, 0.2, 0.03, mixHex(c, 0xffffff, 0.15)); g.tri([-0.2, 0.52, s * 0.066], [0.2, 0.52, s * 0.066], [0, 0.7, s * 0.066], mixHex(c, 0xffffff, 0.25), [0, 0, s]); g.beam([-0.22, 0.29, s * 0.06], [0.22, 0.29, s * 0.06], 0.025, mixHex(c, 0, 0.25)); } },
  button(g, c) { g.push().tr(0, 0.5, 0).rx(Math.PI / 2); lathe(g, 0, 0, [[0, -0.05], [0.44, -0.04], [0.5, 0.02], [0.46, 0.08], [0.36, 0.05], [0, 0.03]], c, 36); g.pop(); for (const a of [0.785, 2.356, 3.927, 5.498]) g.cyl(Math.cos(a) * 0.13, 0.5 + Math.sin(a) * 0.13, 0.035, 0.05, 0.05, 0.02, DARK, 'z', 14); g.beam([-0.09, 0.41, 0.06], [0.09, 0.59, 0.06], 0.025, 0x3a6fb5); g.beam([0.09, 0.41, 0.065], [-0.09, 0.59, 0.065], 0.025, 0x3a6fb5); },
  thimble(g, c) { lathe(g, 0, 0, [[0.4, 0], [0.42, 0.05], [0.38, 0.1], [0.36, 0.14], [0.28, 0.72], [0.24, 0.84], [0.12, 0.92], [0, 0.94]], c, 32); for (let j = 0; j < 6; j++) for (let i = 0; i < 18; i++) { const a = ((i + (j % 2) * 0.5) / 18) * Math.PI * 2, y = 0.25 + j * 0.095, r = 0.355 - (y - 0.14) * 0.137; g.sphere(Math.cos(a) * r, y, Math.sin(a) * r, 0.018, 0.018, 0.018, mixHex(c, 0, 0.35), 5, 4); } },
  bell(g, c) { lathe(g, 0, 0, [[0.42, 0.06], [0.44, 0.1], [0.36, 0.2], [0.3, 0.5], [0.22, 0.7], [0.1, 0.78], [0.08, 0.8]], c, 32); lathe(g, 0, 0, [[0.4, 0.07], [0.3, 0.2], [0.24, 0.5], [0, 0.68]], mixHex(c, 0, 0.4), 24); g.push().tr(0, 0.88, 0); g.ring(0, 0, 0, 0.1, 0.045, c, 16); g.pop(); g.sphere(0, 0.06, 0, 0.08, 0.08, 0.08, DARK, 12, 8); g.push().tr(0, 0.32, 0).rx(Math.PI / 2); g.ring(0, 0, 0, 0.345, 0.03, mixHex(c, 0xffffff, 0.25), 30); g.pop(); },
  ring(g, c) { g.push().tr(0, 0.42, 0); for (const [r, w] of [[0.36, 0.1], [0.38, 0.05]]) g.ring(0, 0, 0, r, w, c, 44); g.pop(); g.cyl(0, 0.83, 0, 0.09, 0.15, 0.08, mixHex(c, 0xffffff, 0.2), 'y', 16); lathe(g, 0, 0, [[0.13, 0.86], [0.15, 0.91], [0.09, 0.99], [0, 1]], 0x3f9a7a, 8); },
  buckle(g, c) { for (const [x, y, w, h] of [[0, 0.86, 0.94, 0.14], [0, 0.14, 0.94, 0.14], [-0.41, 0.5, 0.14, 0.72], [0.41, 0.5, 0.14, 0.72], [-0.12, 0.5, 0.07, 0.72]]) g.box(x, y, 0, w, h, 0.1, c); g.beam([-0.12, 0.5, 0.06], [0.46, 0.5, 0.09], 0.055, mixHex(c, 0xffffff, 0.3)); for (const a of [-1, 1]) for (const b of [-1, 1]) g.sphere(a * 0.41, 0.5 + b * 0.36, 0.05, 0.07, 0.07, 0.05, mixHex(c, 0xffffff, 0.2), 10, 7); },
  medal(g, c) { for (const s of [-1, 1]) { g.quad([s * 0.2, 1.05, 0], [s * 0.04, 1.05, 0], [0, 0.6, 0.02], [s * 0.12, 0.6, 0.02], 0x2f6fa5, [0, 0, 1]); g.quad([s * 0.2, 1.05, -0.02], [s * 0.04, 1.05, -0.02], [0, 0.6, 0], [s * 0.12, 0.6, 0], WHITE, [0, 0, -1]); } g.cyl(0, 0.34, 0, 0.34, 0.34, 0.07, c, 'z', 36); g.push().tr(0, 0.34, 0.04); g.ring(0, 0, 0, 0.31, 0.045, mixHex(c, 0xffffff, 0.25), 36); g.pop(); for (let i = 0; i < 3; i++) g.beam([-0.18, 0.24 + i * 0.09, 0.045], [0.18, 0.28 + i * 0.09, 0.045], 0.03, mixHex(c, 0, 0.3)); g.sphere(0.05, 0.47, 0.045, 0.05, 0.05, 0.02, mixHex(c, 0, 0.3), 10, 6); },
  whistle(g, c) { g.cyl(0.18, 0.4, 0, 0.28, 0.28, 0.26, c, 'z', 32); g.box(-0.2, 0.58, 0, 0.66, 0.2, 0.26, c); g.box(-0.02, 0.69, 0, 0.12, 0.03, 0.2, DARK); g.push().tr(0.5, 0.52, 0); g.ring(0, 0, 0, 0.09, 0.03, mixHex(c, 0, 0.2), 16); g.pop(); g.cyl(0.18, 0.4, 0, 0.2, 0.2, 0.28, mixHex(c, 0xffffff, 0.2), 'z', 28); },
  compass(g, c) { g.push().tr(0, 0.46, 0).rx(Math.PI / 2); lathe(g, 0, 0, [[0, -0.1], [0.4, -0.08], [0.46, 0], [0.46, 0.08], [0.4, 0.1], [0.38, 0.05]], c, 40); lathe(g, 0, 0, [[0.38, 0.05], [0, 0.052]], WHITE, 36); g.pop(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.2 : 0.33; g.tri([Math.cos(a) * r, 0.46 + Math.sin(a) * r, 0.062], [Math.cos(a + 0.35) * 0.08, 0.46 + Math.sin(a + 0.35) * 0.08, 0.062], [Math.cos(a - 0.35) * 0.08, 0.46 + Math.sin(a - 0.35) * 0.08, 0.062], i % 2 ? 0x2f7f86 : DARK, [0, 0, 1]); } g.tri([0.18, 0.7, 0.08], [0.03, 0.44, 0.08], [-0.03, 0.48, 0.08], 0xc23a2e, [0, 0, 1]); g.tri([-0.18, 0.22, 0.08], [0.03, 0.44, 0.08], [-0.03, 0.48, 0.08], 0x44545a, [0, 0, 1]); g.cyl(0, 0.94, 0, 0.05, 0.05, 0.08, c, 'y', 12); g.push().tr(0, 1.03, 0); g.ring(0, 0, 0, 0.09, 0.03, c, 16); g.pop(); },
  fibula(g, c) { const light = mixHex(c, 0xffffff, 0.3); g.beam([-0.62, 0.2, 0], [0.62, 0.2, 0], 0.04, c); g.push().tr(-0.62, 0.24, 0); g.ring(0, 0, 0, 0.06, 0.03, c, 14); g.pop(); for (const [x, y, k] of [[-0.42, 0.42, 0.8], [0, 0.62, 1.1], [0.42, 0.42, 0.8]]) { g.push().tr(x, y, 0.02).sc(k, k, k); g.beam([0, -0.36, -0.01], [0, -0.1, 0], 0.025, c); g.sphere(0, 0, 0, 0.06, 0.13, 0.045, c, 12, 8); g.sphere(0, 0.15, 0, 0.045, 0.05, 0.04, light, 10, 7); g.tri([0, 0.24, 0], [-0.02, 0.18, 0], [0.02, 0.18, 0], DARK, [0, 0, 1]); for (const s of [-1, 1]) { for (const f of [1, -1]) { g.tri([s * 0.03, 0.09, f * 0.02], [s * 0.36, 0.16, f * 0.012], [s * 0.04, -0.04, f * 0.02], light, [0, 0, f]); g.tri([s * 0.01, -0.1, f * 0.015], [s * 0.1, -0.34, f * 0.01], [0, -0.16, f * 0.015], c, [0, 0, f]); } } g.sphere(0, 0.02, 0.045, 0.025, 0.035, 0.015, 0x2f6fa5, 8, 6); g.pop(); } },
};

export class Relics {
  private items: Mesh[] = []; private plates: Mesh; private tex: DynamicTexture;
  constructor(scene: Scene) {
    const metal = new StandardMaterial('relic', scene); metal.specularColor.set(0.85, 0.8, 0.7); metal.specularPower = 42; metal.emissiveColor.set(0.24, 0.22, 0.18); metal.maxSimultaneousLights = 8; metal.backFaceCulling = false;
    const cx = (MUSEUM.x0 + MUSEUM.x1) / 2, n = CASES.length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    CASES.forEach(([x, z, key], i) => {
      const f = findType(key), big = i === n - 1, size = big ? 0.46 : 0.32, top = big ? 1.12 : 0.99, g = new Geo(31 + i); g.jit = 0.01;
      // perno sottile: il pezzo sembra sospeso e gira piano
      g.cyl(0, 0.03, 0, 0.09, 0.08, 0.03, DARK, 'y', 20); g.beam([0, 0.03, 0], [0, 0.1, 0], 0.012, 0xd8b04c);
      g.push().tr(0, 0.09, 0).sc(size, size, size); (SHAPES[f.art] ?? SHAPES.coin!)(g, parseInt(f.color.slice(1), 16)); g.pop();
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
