// La fontana della piazza: vasca grande, cavalli rampanti sugli scogli, due coppe con l'acqua che trabocca e getti ad arco.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { Geo, type V3 } from './geo';
import { lathe } from './masonry';
import { airy, WaterPlugin } from './matter';
import { Props } from './props';
import { BUILD } from './realAssets';

const PALE = 0xcfc7b4, MARBLE = 0xbfb6a2, ROCK = 0x9a948a, GOLD = 0xd8b04c;
/** Livello dell'acqua nella vasca e nelle due coppe, con il raggio dello specchio. */
const POOL = { y: 0.52, r: 2.6 }, LOW = { y: 2.16, r: 1.12 }, HIGH = { y: 3.16, r: 0.6 };

/** Nastri d'acqua: griglia di punti con la trama che scorre verso il basso. */
class Sheet {
  private pos: number[] = []; private uv: number[] = []; private idx: number[] = [];
  /** Striscia fra colonne di punti: `at(i, j)` con i lungo la larghezza e j lungo la caduta. */
  strip(n: number, m: number, at: (i: number, j: number) => V3, u: number, v: number): void {
    const o = this.pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { this.pos.push(...at(i / n, j / m)); this.uv.push((i / n) * u, (j / m) * v); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j, b = a + m + 1; this.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  /** Getto ad arco da un punto a un altro, tondo e più largo in fondo. */
  jet(a: V3, b: V3, rise: number, r0: number, r1: number): void {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l;
    this.strip(6, 14, (i, j) => {
      const t = i * Math.PI * 2, r = r0 + (r1 - r0) * j, y = a[1] + (b[1] - a[1]) * j + 4 * rise * j * (1 - j);
      return [a[0] + dx * j + sx * Math.cos(t) * r, y + Math.sin(t) * r, a[2] + dz * j + sz * Math.cos(t) * r];
    }, 1, 1.5);
  }
  build(name: string, scene: Scene, mat: Material): Mesh {
    const m = new Mesh(name, scene), vd = new VertexData(), nor: number[] = [];
    VertexData.ComputeNormals(this.pos, this.idx, nor);
    vd.positions = this.pos; vd.indices = this.idx; vd.uvs = this.uv; vd.normals = nor; vd.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.freezeWorldMatrix();
    return m;
  }
}

export class Fountain {
  /** Pezzi di pietra e bronzo, che fanno ombra. */
  readonly solid: Mesh[] = [];
  private wet: Mesh[] = []; private flow: StandardMaterial; private foam: StandardMaterial; private streaks: DynamicTexture; private froth: DynamicTexture;
  constructor(scene: Scene, stone: Material) {
    const g = new Geo(23); g.jit = 0.02; g.paint(BUILD.ashlar, PALE, MARBLE).paint(BUILD.stone, ROCK);
    // gradino e vasca con cordolo sagomato
    lathe(g, 0, 0, [[3, 0], [3, 0.1], [2.88, 0.12], [2.84, 0.2], [2.8, 0.44], [2.86, 0.5], [2.98, 0.55], [2.98, 0.66], [2.9, 0.7], [2.64, 0.7], [2.6, 0.64], [2.6, 0.12], [0, 0.12]], PALE, 64);
    for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * Math.PI * 2; g.push().tr(Math.cos(a) * 2.83, 0.33, Math.sin(a) * 2.83).ry(-a); g.box(0, 0, 0, 0.06, 0.22, 0.72, MARBLE); g.sphere(0.03, 0, 0, 0.03, 0.08, 0.08, GOLD, 10, 6); g.pop(); }
    // scogli
    for (let i = 0; i < 26; i++) { const a = i * 2.399, r = 0.55 + ((i * 37) % 20) / 24, h = 0.42 + ((i * 53) % 17) / 40 + (1.4 - r) * 0.28; g.push().tr(Math.cos(a) * r, 0.1, Math.sin(a) * r).ry(a * 1.7).rz(((i * 13) % 7 - 3) * 0.05); g.frustum(0, 0, 0, 0.62, 0.54, h, 0.34, 0.3, ROCK, 0.05, -0.04); g.pop(); }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; g.push().tr(Math.cos(a) * 1.5, 0.1, Math.sin(a) * 1.5).ry(-a); g.frustum(0, 0, 0, 1, 0.86, 0.72, 0.7, 0.6, ROCK); g.pop(); }
    // fusto, coppe con baccellature, pinnacolo
    lathe(g, 0, 0, [[0.62, 0.6], [0.62, 1.02], [0.7, 1.06], [0.7, 1.14], [0.4, 1.22], [0.3, 1.4], [0.27, 1.62], [0.34, 1.7], [0.27, 1.76], [0.36, 1.82], [0.78, 1.93], [1.08, 2.06], [1.24, 2.2], [1.25, 2.25], [1.16, 2.25], [1.1, 2.18], [0.98, 2.1], [0.3, 2.04]], PALE, 48);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); g.beam([c * 0.42, 1.83, s * 0.42], [c * 1.16, 2.1, s * 1.16], 0.085, MARBLE, 0.05); }
    lathe(g, 0, 0, [[0.34, 2.04], [0.3, 2.14], [0.17, 2.24], [0.14, 2.5], [0.17, 2.7], [0.24, 2.76], [0.16, 2.81], [0.4, 2.93], [0.62, 3.08], [0.69, 3.22], [0.64, 3.23], [0.6, 3.15], [0.15, 3.06], [0.12, 3.3], [0.16, 3.42], [0.09, 3.47]], PALE, 40);
    lathe(g, 0, 0, [[0.09, 3.47], [0.17, 3.56], [0.2, 3.68], [0.15, 3.82], [0.05, 3.94], [0.03, 4.02], [0, 4.03]], GOLD, 24);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.sphere(Math.cos(a) * 1.25, 2.12, Math.sin(a) * 1.25, 0.05, 0.06, 0.05, GOLD, 10, 7); }
    this.solid.push(g.build('fountain', scene, stone));
    // cavalli rampanti verso l'esterno
    this.solid.push(...new Props(scene, [0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; return { model: 'horse_statue_01', x: Math.cos(a) * 1.5, y: 0.8, z: Math.sin(a) * 1.5, yaw: HORSE - a, scale: 6.2 }; }), 1.05).meshes);
    for (const m of this.solid) { m.receiveShadows = true; m.freezeWorldMatrix(); }

    // specchi d'acqua
    const water = airy('fountainWater', scene, 5); new WaterPlugin(water);
    water.diffuseColor.set(0.16, 0.36, 0.38); water.specularColor.set(0.9, 0.88, 0.8); water.specularPower = 160; water.alpha = 0.8; water.backFaceCulling = false;
    const disc = new Sheet(), flat = (r: number, y: number) => disc.strip(48, 6, (i, j) => [Math.cos(i * Math.PI * 2) * r * j, y, Math.sin(i * Math.PI * 2) * r * j], 1, 1);
    flat(POOL.r, POOL.y); flat(LOW.r, LOW.y); flat(HIGH.r, HIGH.y);
    this.wet.push(disc.build('fountain.water', scene, water));

    // trama delle colate
    const paint = (name: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): DynamicTexture => { const x = new DynamicTexture(name, { width: w, height: h }, scene, true); draw(x.getContext() as unknown as CanvasRenderingContext2D); x.hasAlpha = true; x.update(); return x; };
    this.streaks = paint('fountainFlow', 256, 256, (c) => { for (let i = 0; i < 210; i++) { const x = (i * 97) % 256, y = (i * 61) % 256, l = 40 + ((i * 29) % 110), k = 0.25 + ((i * 17) % 10) / 14; for (const d of [0, -256]) { const q = c.createLinearGradient(0, y + d, 0, y + d + l); q.addColorStop(0, 'rgba(240,250,255,0)'); q.addColorStop(0.5, `rgba(240,250,255,${k})`); q.addColorStop(1, 'rgba(240,250,255,0)'); c.fillStyle = q; c.fillRect(x, y + d, 1 + (i % 4), l); } } });
    this.froth = paint('fountainFoam', 256, 256, (c) => { for (let i = 0; i < 900; i++) { const x = (i * 71.3) % 256, y = (i * i * 0.37) % 256, r = 1 + (i % 5) * 0.8; c.strokeStyle = `rgba(250,255,255,${0.12 + (i % 6) * 0.07})`; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); } });
    const thin = (name: string, tex: DynamicTexture): StandardMaterial => { const m = airy(name, scene, 5); m.diffuseTexture = tex; m.useAlphaFromDiffuseTexture = true; m.specularColor.set(0.2, 0.2, 0.2); m.backFaceCulling = false; m.zOffset = -1; return m; };
    this.flow = thin('fountainFlow', this.streaks); this.foam = thin('fountainFoam', this.froth);

    const w = new Sheet(), TAU = Math.PI * 2;
    // veli che traboccano dalle coppe: si aprono appena e si increspano
    const veil = (r: number, y0: number, y1: number, out: number, u: number) => w.strip(72, 10, (i, j) => { const a = i * TAU, k = r + out * Math.sqrt(j) + Math.sin(a * 9) * 0.03 * j + Math.sin(a * 23) * 0.015 * j; return [Math.cos(a) * k, y0 + (y1 - y0) * j * (0.35 + 0.65 * j) + 0.02, Math.sin(a) * k]; }, u, (y0 - y1) * 0.9);
    veil(1.24, 2.25, POOL.y, 0.12, 9); veil(0.69, 3.22, LOW.y, 0.1, 5);
    // getti: otto dal cordolo verso il centro, uno in cima
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; w.jet([Math.cos(a) * 2.68, 0.72, Math.sin(a) * 2.68], [Math.cos(a) * 1.62, POOL.y, Math.sin(a) * 1.62], 0.85, 0.03, 0.075); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; w.jet([Math.cos(a) * 0.04, 4, Math.sin(a) * 0.04], [Math.cos(a) * 0.42, HIGH.y, Math.sin(a) * 0.42], 0.42, 0.022, 0.06); }
    this.wet.push(w.build('fountain.flow', scene, this.flow));
    // schiuma dove l'acqua cade
    const f = new Sheet(), ring = (x: number, z: number, r0: number, r1: number, y: number) => f.strip(40, 1, (i, j) => [x + Math.cos(i * TAU) * (r0 + (r1 - r0) * j), y, z + Math.sin(i * TAU) * (r0 + (r1 - r0) * j)], (r1 * TAU) / 0.7, (r1 - r0) / 0.7);
    ring(0, 0, 1.16, 1.6, POOL.y + 0.012); ring(0, 0, 0.6, 0.92, LOW.y + 0.012);
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; ring(Math.cos(a) * 1.62, Math.sin(a) * 1.62, 0.02, 0.2, POOL.y + 0.016); }
    this.wet.push(f.build('fountain.foam', scene, this.foam));
  }
  setVisible(on: boolean): void { for (const m of [...this.solid, ...this.wet]) m.setEnabled(on); }
  update(dt: number, day: number): void {
    this.streaks.vOffset = (this.streaks.vOffset + dt * 1.35) % 1; this.froth.uOffset = (this.froth.uOffset + dt * 0.11) % 1; this.froth.vOffset = (this.froth.vOffset + dt * 0.23) % 1;
    const k = 0.2 + 0.55 * day; this.flow.emissiveColor.set(k * 0.8, k * 0.95, k); this.foam.emissiveColor.set(k, k, k);
  }
}
/** Il modello del cavallo guarda di lato: correzione per farlo guardare fuori dalla vasca. */
const HORSE = 0;
