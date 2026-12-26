import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { WING, heightAt, type TreeIndex, type World, type Vec2 } from '../shared/world';
import { roman, type Page, type Stone } from '../shared/lore';
import { relief } from './engraving';
import { punch } from './metalwork';
import { Geo } from './geo';
import type { Net } from './net';

export class Antiquity {
  private walls: { m: Mesh; tex: DynamicTexture }[] = [];
  private rocks?: Mesh;
  private version = 0;
  private latest = 0;
  private place = { x: Infinity, z: Infinity };
  private known = '';
  private frost = false;
  constructor(
    private scene: Scene,
    private mat: StandardMaterial,
    private cast: (m: Mesh) => void,
  ) {
    for (const side of [-1, 1]) {
      const m = CreatePlane('copper wall', { width: 5.9, height: 2.16 }, scene);
      const tex = new DynamicTexture('chronicle', { width: 1600, height: 586 }, scene, true);
      const metal = new StandardMaterial('engraved', scene);
      metal.diffuseTexture = tex;
      metal.emissiveTexture = tex;
      metal.emissiveColor.set(0.5, 0.44, 0.37);
      metal.specularColor.set(0.05, 0.04, 0.03);
      m.material = metal;
      // i racconti sulla parete di fondo, di fronte all'ingresso; le figure su quella di destra
      if (side < 0) m.position.set((WING.x0 + WING.x1) / 2, 2.4, WING.z0 + 0.41);
      else m.position.set(WING.x1 - 0.41, 2.4, (WING.z0 + WING.z1) / 2);
      m.rotation.y = side < 0 ? Math.PI : Math.PI / 2;
      m.isPickable = false;
      m.setEnabled(false);
      this.walls.push({ m, tex });
    }
  }
  clear() {
    this.version++;
    this.latest++;
    this.place.x = Infinity;
    this.known = '';
    this.rocks?.dispose();
    this.rocks = undefined;
    this.walls.forEach(({ m }) => m.setEnabled(false));
  }
  async wall(net: Net) {
    const call = ++this.latest,
      r = await net.request('loreWall');
    if (!r.ok || call !== this.latest || !r.data) return;
    const { people, pages } = r.data as { people: number[]; pages: Page[] };
    for (const [side, { tex, m }] of this.walls.entries()) {
      const ctx = tex.getContext() as CanvasRenderingContext2D;
      ctx.fillStyle = '#39291f';
      ctx.fillRect(0, 0, 1600, 586);
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#c39855';
      ctx.lineWidth = 4;
      for (let j = 0; j < 10; j++) {
        const n = side * 10 + j + 1,
          p = pages.find((x) => x.n === n),
          x = (j % 5) * 318 + 9,
          y = Math.floor(j / 5) * 288 + 9;
        ctx.fillStyle = p ? '#cb9160' : '#6b4a33';
        ctx.fillRect(x, y, 310, 280);
        ctx.strokeRect(x, y, 310, 280);
        ctx.fillStyle = p ? '#2b170e' : '#f3d9a4';
        ctx.font = p ? 'bold 40px Georgia' : 'bold 112px Georgia';
        ctx.fillText(p ? roman[n - 1] + ' · ' + p.by : roman[n - 1], x + 155, y + (p ? 256 : 178), 290);
        if (p) {
          const img = new Image();
          img.onload = () => {
            if (call === this.latest) {
              ctx.drawImage(img, x + 5, y + 14, 300, 188);
              tex.update();
            }
          };
          img.src =
            'data:image/svg+xml;charset=utf-8,' +
            encodeURIComponent(relief(p, people).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" '));
        }
      }
      tex.anisotropicFilteringLevel = 16;
      tex.update();
      m.setEnabled(true);
    }
  }
  update(net: Net, w: World, trees: TreeIndex, pos: Vec2, snow: boolean) {
    if (w.arena || (this.frost === snow && Math.hypot(pos.x - this.place.x, pos.z - this.place.z) < 23)) return;
    this.place = { x: pos.x, z: pos.z };
    this.frost = snow;
    const id = ++this.version;
    void net.request('loreStones').then((r) => {
      if (id !== this.version || !r.ok) return;
      const key = JSON.stringify(r.data) + snow;
      if (key === this.known) return;
      this.known = key;
      this.rocks?.dispose();
      this.rocks = undefined;
      const list = r.data as Stone[];
      trees.ruins = list.filter((s) => s.h > 0.09).map(({ x, z, r }) => ({ x0: x - r, x1: x + r, z0: z - r, z1: z + r }));
      if (!list.length) return;
      const g = new Geo(482);
      g.jit = 0.06;
      for (const { x, z, r, h, symbol, a } of list) {
        const y = heightAt(w, x, z),
          c = snow ? 0xb7b6a8 : h > 0.3 ? 0x948971 : 0x777960;
        if (h > 0.09) {
          g.box(x, y + (h - 0.21) / 2, z, 2 * r, h + 0.21, 2 * r, c);
          g.box(x, y + h + 0.006, z, r * 1.85, 0.024, r * 1.86, snow ? 0xe5e7db : 0x918a6c);
          if (symbol >= 0) {
            g.push()
              .tr(x, y + h + 0.022, z)
              .ry(a);
            punch(g, symbol, 0);
            g.pop();
          }
        } else g.sphere(x, y - 0.05, z, r, 0.05 + h, r * 0.72, c, 7, 4);
      }
      this.rocks = g.build('masonry', this.scene, this.mat);
      this.rocks.isPickable = false;
      this.rocks.receiveShadows = true;
      this.cast(this.rocks);
    });
  }
}
