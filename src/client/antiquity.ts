import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { MUSEUM, heightAt, type TreeIndex, type World, type Vec2 } from '../shared/world';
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
      const m = CreatePlane('copper wall', { width: 5.6, height: 1.75 }, scene);
      const tex = new DynamicTexture('chronicle', { width: 1280, height: 400 }, scene, true);
      const metal = new StandardMaterial('engraved', scene);
      metal.diffuseTexture = tex;
      metal.emissiveTexture = tex;
      metal.emissiveColor.set(0.35, 0.29, 0.24);
      metal.specularColor.set(0.05, 0.04, 0.03);
      m.material = metal;
      m.position.set(side === 1 ? MUSEUM.x0 + 0.48 : MUSEUM.x1 - 0.48, 2.96, -15.7);
      m.rotation.y = (-side * Math.PI) / 2;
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
      ctx.fillRect(0, 0, 1280, 400);
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#c39855';
      ctx.lineWidth = 4;
      for (let j = 0; j < 10; j++) {
        const n = side * 10 + j + 1,
          p = pages.find((x) => x.n === n),
          x = (j % 5) * 256 + 8,
          y = Math.floor(j / 5) * 200 + 8;
        ctx.fillStyle = p ? '#cb9160' : '#241d19';
        ctx.fillRect(x, y, 240, 184);
        ctx.strokeRect(x, y, 240, 184);
        ctx.fillStyle = p ? '#3c2318' : '#977953';
        ctx.font = p ? 'bold 20px Georgia' : '40px Georgia';
        ctx.fillText(p ? roman[n - 1] + ' · ' + p.by : roman[n - 1], x + 120, y + (p ? 172 : 106), 220);
        if (p) {
          const img = new Image();
          img.onload = () => {
            if (call === this.latest) {
              ctx.drawImage(img, x + 4, y + 2, 232, 145);
              tex.update();
            }
          };
          img.src =
            'data:image/svg+xml;charset=utf-8,' +
            encodeURIComponent(relief(p, people).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" '));
        }
      }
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
