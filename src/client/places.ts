// Luoghi della mappa del mese: ponti, baite, campeggi e aree picnic. Una forma per tipo, ripetuta con istanze.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { BRIDGE_HALF_WIDTH, type SiteKind, type World } from '../shared/world';
import { Geo } from './geo';
import { airy } from './matter';
import { Props, type Prop } from './props';
import { BUILD } from './realAssets';
import { SurfacePlugin } from './surface';

const WOOD = 0x8a5f3c, LOG = 0x9b6b42, DARK = 0x4a3426, STONE = 0x9a948a, ROOF = 0x7a4a34, CREAM = 0xf0e2c4, TEAL = 0x2a6b72, COPPER = 0xb8733a, CANVAS_A = 0xa8703f, CANVAS_B = 0x4a6f5e;

/** Baita di tronchi con portico, camino e legnaia; la facciata guarda −z. */
function cabin(g: Geo, lit: Geo): void {
  g.box(0, 0.05, 0, 5.5, 0.5, 4.5, STONE);
  for (let i = 0; i < 7; i++) { const y = 0.45 + i * 0.34; for (const z of [-1.95, 1.95]) g.cyl(0, y, z, 0.18, 0.18, 5.3, i % 2 ? LOG : WOOD, 'x', 6); for (const x of [-2.45, 2.45]) g.cyl(x, y + 0.02, 0, 0.18, 0.18, 4.3, i % 2 ? WOOD : LOG, 'z', 6); }
  g.box(0, 1.4, 0, 4.8, 2.4, 3.8, DARK);
  for (const s of [-1, 1]) {
    g.quad([-3.1, 2.55, s * 2.7], [3.1, 2.55, s * 2.7], [3.1, 4.3, 0], [-3.1, 4.3, 0], ROOF, [0, 1, s * 0.6]);
    g.quad([-3.1, 2.45, s * 2.7], [3.1, 2.45, s * 2.7], [3.1, 4.2, 0], [-3.1, 4.2, 0], WOOD, [0, -1, -s * 0.6]);
    for (const f of [-1, 1]) g.tri([s * 2.5, 2.6, -2], [s * 2.5, 2.6, 2], [s * 2.5, 4.05, 0], LOG, [f, 0, 0]);
  }
  g.box(0.9, 1.35, -2.12, 1, 1.9, 0.1, TEAL); g.sphere(1.25, 1.3, -2.2, 0.05, 0.05, 0.05, COPPER, 5, 4);
  lit.box(-1.1, 1.6, -2.14, 1, 0.9, 0.06, 0xffe2a8); g.box(-1.1, 1.6, -2.18, 0.07, 0.9, 0.05, WOOD); g.box(-1.1, 1.6, -2.18, 1, 0.07, 0.05, WOOD); g.box(-1.1, 1.08, -2.25, 1.2, 0.1, 0.25, COPPER);
  g.box(-1.6, 4, 0.9, 0.7, 1.7, 0.7, STONE);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6 - j; i++) g.cyl(3.3, 0.16 + j * 0.24, 0.45 + i * 0.28 + j * 0.14, 0.13, 0.13, 0.8, (i + j) % 2 ? LOG : 0xb98d5e, 'x', 6);
}
/** Due tende, un fuoco e un tronco per sedersi. */
function camp(g: Geo, lit: Geo): void {
  for (const [x, z, c] of [[-2.6, 0.6, CANVAS_A], [2.5, 0.9, CANVAS_B]] as const) {
    for (const s of [-1, 1]) for (const f of [-1, 1]) g.quad([x + s * 1.1, 0, z - 1.25], [x + s * 1.1, 0, z + 1.25], [x, 1.65, z + 1.25], [x, 1.65, z - 1.25], c, [s * f, 0.6 * f, 0]);
    for (const f of [-1, 1]) g.tri([x - 1.1, 0, z + 1.25], [x + 1.1, 0, z + 1.25], [x, 1.65, z + 1.25], CREAM, [0, 0, f]);
    for (const s of [-1, 1]) for (const f of [-1, 1]) g.tri([x + s * 1.1, 0, z - 1.25], [x + s * 0.35, 0, z - 1.25], [x, 1.65, z - 1.25], CREAM, [0, 0, f]);
    g.beam([x, 0, z - 1.27], [x, 1.8, z - 1.27], 0.05, DARK);
  }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; g.sphere(Math.cos(a) * 0.45, 0.06, -1.4 + Math.sin(a) * 0.45, 0.15, 0.13, 0.15, STONE, 5, 4); }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; g.beam([Math.cos(a) * 0.32, 0.03, -1.4 + Math.sin(a) * 0.32], [0, 0.36, -1.4], 0.08, DARK); }
  for (let i = 0; i < 3; i++) lit.sphere((i - 1) * 0.1, 0.18 + (i % 2) * 0.12, -1.4, 0.1, 0.2, 0.1, 0xffa23a, 5, 4);
}
/** Due tavoli con panche, un cestino e una lanterna. */
function picnic(g: Geo, lit: Geo): void {
  for (const [x, z] of [[-1.9, 0], [2.1, 0.6]]) {
    for (let i = 0; i < 4; i++) g.box(x, 0.78, z - 0.34 + i * 0.225, 1.7, 0.06, 0.2, i % 2 ? LOG : 0xb98d5e);
    for (const s of [-1, 1]) { g.box(x, 0.45, z + s * 0.72, 1.7, 0.06, 0.26, LOG); g.beam([x + s * 0.6, 0, z - 0.7], [x + s * 0.6, 0.76, z + 0.15], 0.08, WOOD); g.beam([x + s * 0.6, 0, z + 0.7], [x + s * 0.6, 0.76, z - 0.15], 0.08, WOOD); g.box(x + s * 0.6, 0.4, z, 0.08, 0.07, 1.5, WOOD); }
  }
  g.box(-1.9, 0.93, 0, 0.42, 0.24, 0.3, COPPER); g.box(-1.9, 1.06, 0, 0.44, 0.04, 0.32, CREAM);
  lit.box(2.3, 0.93, 0.6, 0.12, 0.2, 0.12, 0xffdf9a); g.box(2.3, 1.06, 0.6, 0.17, 0.05, 0.17, TEAL);
}
function bridge(g: Geo, half: number): void {
  const n = Math.round((half * 2 + 0.8) / 0.3), W = BRIDGE_HALF_WIDTH * 2 + 0.2;
  for (let i = 0; i < n; i++) g.box(0, 0.02, -half - 0.4 + (i + 0.5) * ((half * 2 + 0.8) / n), W, 0.08, 0.26, [LOG, WOOD, 0xb98d5e][i % 3]);
  for (const s of [-1, 1]) {
    g.box((s * W) / 2.4, -0.14, 0, 0.18, 0.24, half * 2 + 0.8, DARK);
    for (const z of [-half, 0, half]) g.box((s * W) / 2, 0.45, z, 0.1, 0.95, 0.1, WOOD);
    g.box((s * W) / 2, 0.92, 0, 0.09, 0.09, half * 2 + 0.3, LOG);
  }
}

export class Places {
  private wood: StandardMaterial;
  private lit: StandardMaterial;
  private kinds = new Map<string, Mesh[]>();
  private copies: AbstractMesh[] = [];
  private props: Props | null = null;

  constructor(private scene: Scene, private cast: (m: Mesh) => void) {
    this.wood = airy('places', scene, 0.35); new SurfacePlugin(this.wood);
    this.lit = new StandardMaterial('places-lit', scene);
    this.lit.diffuseColor.set(0.4, 0.4, 0.4); this.lit.maxSimultaneousLights = 8;
  }
  private shape(key: string, draw: (g: Geo, lit: Geo) => void): Mesh[] {
    let l = this.kinds.get(key);
    if (!l) {
      const g = new Geo(11).paint(BUILD.log, WOOD, LOG, DARK, 0xb98d5e, COPPER).paint(BUILD.stone, STONE).paint(BUILD.slate, ROOF).paint(BUILD.cloth, CANVAS_A, CANVAS_B, CREAM).paint(BUILD.door, TEAL), lit = new Geo(3);
      draw(g, lit);
      l = [g.build(key, this.scene, this.wood)];
      if (!lit.empty) l.push(lit.build(`${key}-lit`, this.scene, this.lit));
      for (const m of l) { m.isVisible = false; m.isPickable = false; m.receiveShadows = true; }
      this.kinds.set(key, l);
    }
    return l;
  }
  load(w: World): void {
    for (const m of this.copies) m.dispose();
    this.copies = [];
    const put = (shape: Mesh[], x: number, y: number, z: number, rot: number) => {
      for (const m of shape) { const c = m.createInstance(m.name); c.position.set(x, y, z); c.rotation.y = rot; c.isPickable = false; c.freezeWorldMatrix(); this.copies.push(c); this.cast(c as unknown as Mesh); }
    };
    const draw: Record<SiteKind, typeof cabin> = { cabin, camp, picnic };
    for (const s of w.sites) put(this.shape(s.kind, draw[s.kind]), s.x, s.y, s.z, (s.turn * Math.PI) / 2);
    // tronco dove sedersi al campeggio, stoviglie e cassetta sui tavoli: dentro ingombri che esistono già
    const list: Prop[] = [];
    for (const s of w.sites) {
      const a = (s.turn * Math.PI) / 2, c = Math.cos(a), q = Math.sin(a), put = (model: string, x: number, y: number, z: number, yaw: number, scale: Prop['scale']) => list.push({ model, x: s.x + x * c + z * q, y: s.y + y, z: s.z - x * q + z * c, yaw: a + yaw, scale });
      if (s.kind === 'camp') put('dead_tree_trunk', 0, 0, 0.2, 0, [0.57, 1.45, 1.45]);
      if (s.kind === 'picnic') { put('tea_set_01', 1.7, 0.81, 0.62, 0.1, 0.62); put('plastic_crate_02', -1.4, 0.81, 0.02, 0.3, 0.7); }
    }
    this.props?.dispose(); this.props = new Props(this.scene, list); for (const m of this.props.meshes) this.cast(m);
    for (const b of w.bridges) { const h = Math.round(b.half * 5) / 5; put(this.shape(`bridge${h}`, (g) => bridge(g, h)), b.x, b.y, b.z, b.rot); }
  }
  /** Finestre e fuochi si accendono al crepuscolo. */
  update(glow: number): void { const k = 0.35 + 0.65 * glow; this.lit.emissiveColor.set(0.95 * k, 0.72 * k, 0.38 * k); }
}
