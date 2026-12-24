// Il villaggio permanente: stazione con emporio, officina e Club, magazzino, Hall of Fame, Dungeon, monumento e piazza.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BEDS, BENCHES, CASES, COLUMNS, doorOf, DUNGEON, FURNITURE, HEARTH, KEEPER_AT, LAMPS, MUSEUM, PODIUM, PEDESTALS, PLANTERS, PARKING, PORCH, STALL, STATION, STORE_DESK, TOWERS, WAREHOUSE, WELL, type KeeperId } from '../shared/world';
import { detectorParts } from './detectors';
import { probeParts } from './tools';
import { DETECTORS, PINPOINTERS } from '../shared/catalog';
import { Monument, PLAQUE } from './monument';
import { Geo, type V3 } from './geo';
import { t, type Key } from './i18n';
import { column, gable, gableWall, lathe, sash, slab, wall, type Hole, type RoofLook, type Sash } from './masonry';
import { airy } from './matter';
import { Props, type Prop } from './props';
import { BUILD } from './realAssets';
import { Relics } from './relics';
import { SurfacePlugin } from './surface';
import lettering from './assets/fonts/cinzel.woff2?url';

const CREAM = 0xe9dcc0, TEAL = 0x2a6b72, COPPER = 0xb8733a, WOOD = 0x8a5f3c, DARK = 0x4a3426, HONEY = 0xe0a93f, STONE = 0x9a948a, ROOF = 0x94604e, PLASTER = 0xe6d6b8;
const KEEP = 0x99917f, SLATE = 0x5f6b70, SLATE_PLUM = 0x5c5566, OAK = 0x5a4030, BRICK = 0xa8674c, SOIL = 0x3d2a1c, BEAM = 0x553522, PARQUET = 0xb98a5a, MARBLE = 0xe2dccb, PALE = 0xf0ebdd, BARN = 0x5d7a70, PLANK = 0xb98d5e, COUNTER_RED = 0x9a4a3a, PLUM = 0x5a3d6b, WHITE = 0xf2ecdc, GOLD = 0xd8b04c, VELVET = 0x6d1f2c, GREEN = 0x2f4a3c;

export class Village {
  private signs: { mesh: Mesh; tex: DynamicTexture; key: Key; look: SignLook }[] = [];
  private lit: StandardMaterial; private glass: StandardMaterial;
  private monument: Monument; private relics: Relics;
  readonly meshes: Mesh[] = [];

  constructor(private scene: Scene) {
    const mat = airy('village', scene, 0.35); mat.specularColor.set(0.05, 0.05, 0.05); new SurfacePlugin(mat);
    const g = new Geo(11), lit = new Geo(3), glass = new Geo(4); g.jit = 0.035;
    g.paint(BUILD.plank, TEAL, PLUM, COUNTER_RED, BARN, WHITE).paint(BUILD.log, WOOD, DARK, 0xd9b27a, 0xc79a62, COPPER).paint(BUILD.stone, STONE, KEEP, 0x7d7880).paint(BUILD.tile, ROOF).paint(BUILD.slate, SLATE, SLATE_PLUM)
      .paint(BUILD.plaster, CREAM, PLASTER).paint(BUILD.floor, PLANK).paint(BUILD.cloth, 0x8c3b3b, HONEY, VELVET, GREEN).paint(BUILD.door, OAK).paint(BUILD.brick, BRICK).paint(BUILD.ashlar, MARBLE, PALE).paint(BUILD.parquet, PARQUET).paint(BUILD.trim, BEAM);
    const props: Prop[] = this.goods();
    this.station(g, lit, glass); this.warehouse(g, lit, glass); this.museum(g, lit, glass, props); this.dungeon(g, lit, props); this.square(g, lit, props);
    this.add(g.build('village', scene, mat));
    this.meshes.push(...new Props(scene, props).meshes);
    this.lit = new StandardMaterial('lit', scene);
    this.lit.emissiveColor.set(0.95, 0.72, 0.38); this.lit.diffuseColor.set(0.3, 0.3, 0.3); this.lit.maxSimultaneousLights = 8;
    this.add(lit.build('windows', scene, this.lit));
    // vetri: di giorno riflettono appena, la sera si scaldano della luce di dentro
    this.glass = new StandardMaterial('glass', scene);
    this.glass.alpha = 0.3; this.glass.specularColor.set(0.9, 0.9, 0.85); this.glass.specularPower = 90; this.glass.maxSimultaneousLights = 8; this.glass.backFaceCulling = false;
    const panes = glass.build('glass', scene, this.glass); panes.freezeWorldMatrix(); this.panes = panes;
    this.monument = new Monument(scene, mat); this.meshes.push(...this.monument.meshes);
    this.relics = new Relics(scene);

    const wood: SignLook = { board: '#3a2418', edge: '#c8963f', ink: '#f3d58a' }, stone: SignLook = { board: '', edge: '', ink: '#7a5a1e' };
    this.sign('station', 0, 3.72, 6.28, 3.3, 0.6, 0, wood);
    this.sign('warehouse', -8, 2.94, WAREHOUSE.z1 + 0.13, 3.5, 0.52, Math.PI, wood);
    this.sign('museum', 11.25, 4.5, -8.42, 7.4, 0.56, Math.PI, stone);
    this.sign('dungeon', DUNGEON.x1 + 0.34, 3.86, -6, 2.9, 0.56, -Math.PI / 2, { board: '#241d1b', edge: '#8c6a3a', ink: '#e8c06a' });
    this.sign('tools', -5.4, 2.82, 17.6, 3.7, 0.5, 0, wood); this.sign('wear', 5.4, 2.82, 17.6, 3.7, 0.5, 0, wood);
    this.sign('ledger', 0, 2.6, 17.6, 3, 0.44, 0, wood);
    this.sign('smith', -8.62, 2.6, 10.2, 2.4, 0.44, -Math.PI / 2, wood); this.sign('club', 8.62, 2.62, 10.2, 2.4, 0.44, Math.PI / 2, wood);
    const engraved: SignLook = { board: '', edge: '', ink: '#e8c06a' };
    this.sign('heroName', 0, PLAQUE.name, PLAQUE.z, 1.46, 0.24, 0, engraved); this.sign('heroDeed', 0, PLAQUE.deed, PLAQUE.z, 1.4, 0.13, 0, engraved);
    this.sign('caddyPark', STATION.x1 + 0.16, 2.72, 12.4, 2.3, 0.46, -Math.PI / 2, wood);
    this.paintings();
    this.relabel();
    const face = new FontFace('Cinzel', `url(${lettering})`, { weight: '800' });
    face.load().then((f) => { document.fonts.add(f); this.relabel(); }, () => undefined);
  }
  private panes!: Mesh;
  private add(m: Mesh): void { m.receiveShadows = true; m.freezeWorldMatrix(); this.meshes.push(m); }

  /** Stazione: zoccolo di mattoni, intonaco e travi a vista, portico d'ingresso con frontone, camino in facciata laterale. */
  private station(g: Geo, lit: Geo, glass: Geo): void {
    const { x0, x1, z0, z1 } = STATION, cx = 0, cz = (z0 + z1) / 2, H = 3.4, T = 0.3, PLINTH = 0.92;
    const roof: RoofLook = { top: ROOF, under: PLANK, edge: BEAM, ridge: ROOF };
    g.box(cx, 0.02, cz, x1 - x0, 0.07, z1 - z0, PARQUET);
    const door: Hole = { c: 0, w: 5.2, y0: 0, y1: 2.78 }, front: Hole[] = [-7.2, -4.45, 4.45, 7.2].map((c) => ({ c, w: 1.55, y0: 1.05, y1: 2.55 })), side: Hole = { c: 15.75, w: 1.2, y0: 1.35, y1: 2.6 };
    for (const [a, b, hex] of [[0, PLINTH, BRICK], [PLINTH, H + 0.36, PLASTER]] as const) {
      wall(g, 'x', z0 + T / 2, x0, x1, a, b, T, hex, [door, ...front]); wall(g, 'x', z1 - T / 2, x0, x1, a, b, T, hex);
      for (const x of [x0 + T / 2, x1 - T / 2]) wall(g, 'z', x, z0 + T, z1 - T, a, Math.min(b, H), T, hex, [side]);
    }
    for (const s of [-1, 1]) gableWall(g, s * (x1 - T / 2), cz, Math.PI / 2, 5, H, H + 0.36, 5.98, T, PLASTER);
    // zoccolo: cordolo di pietra
    for (const s of [-1, 1]) { g.box(s * 5.8, PLINTH, z0 - 0.03, 6.46, 0.1, 0.14, MARBLE); g.box(s * (x1 + 0.03), PLINTH, cz, 0.14, 0.1, z1 - z0 + 0.1, MARBLE); } g.box(0, PLINTH, z1 + 0.03, x1 - x0 + 0.1, 0.1, 0.14, MARBLE);
    // graticcio
    const post = (x: number, z: number) => g.box(x, (PLINTH + H + 0.3) / 2, z, 0.2, H + 0.3 - PLINTH, 0.2, BEAM);
    for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0 + 0.04, z1 - 0.04]) post(x, z);
    for (const x of [-5.83, 5.83, -3.3, 3.3]) post(x, z0 + 0.04);
    for (const x of [-6, -3, 0, 3, 6]) post(x, z1 - 0.04);
    for (const s of [-1, 1]) {
      g.box(s * 6, 2.9, z0 - 0.03, 6, 0.16, 0.12, BEAM);
      for (const z of [11, 14.7]) if (s > 0 || z < 12) post(s * (x1 - 0.04), z);
      g.box(s * (x1 + 0.02), H + 0.06, cz, 0.12, 0.2, z1 - z0, BEAM);
      for (const [a, b] of [[z0 + 0.4, 10.8], [z1 - 0.4, 16.6]]) g.beam([s * (x1 + 0.02), PLINTH + 0.1, a], [s * (x1 + 0.02), H - 0.05, b], 0.08, BEAM, 0.15);
      for (const z of [11, 13, 15]) g.beam([s * (x1 + 0.02), H + 0.1, z], [s * (x1 + 0.02), 5.9 - Math.abs(z - cz) * 0.5, z], 0.08, BEAM, 0.15);
      g.beam([s * (x1 + 0.03), 4.5, cz - 2.4], [s * (x1 + 0.03), 4.5, cz + 2.4], 0.08, BEAM, 0.15);
      for (let i = 0; i < 4; i++) g.beam([-7.5 + i * 3 + (s < 0 ? 0 : 3), PLINTH + 0.1, z1 + 0.02], [-7.5 + i * 3 + (s < 0 ? 1.3 : 1.7), H - 0.1, z1 + 0.02], 0.08, BEAM, 0.14);
    }
    g.box(0, H + 0.12, z1 + 0.02, x1 - x0, 0.2, 0.12, BEAM);
    // portale
    for (const s of [-1, 1]) g.box(s * 2.66, 1.39, z0 + 0.13, 0.2, 2.78, 0.44, BEAM); g.box(0, 2.88, z0 + 0.13, 5.7, 0.24, 0.44, BEAM); g.box(0, 0.05, z0 - 0.1, 5.4, 0.08, 0.5, MARBLE);
    const look: Sash = { frame: WHITE, sill: MARBLE, shutter: undefined, curtain: HONEY };
    for (const h of front) { sash(g, glass, h.c, z0, Math.PI, { ...h, c: 0 }, T, look, 4, 3); this.box(g, h.c, z0 - 0.2, 1.4); }
    for (const s of [-1, 1]) sash(g, glass, s * x1, side.c, (s * Math.PI) / 2, { ...side, c: 0 }, T, look, 2, 2);
    // tetto grande e controsoffitto
    gable(g, x0, x1, z0, z1, H + 0.55, 6.15, 0.75, 0.75, 'x', roof);
    g.box(cx, H + 0.03, cz, x1 - x0 - 0.4, 0.06, z1 - z0 - 0.4, PLANK);
    for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) g.box(x, H - 0.09, cz, 0.18, 0.22, z1 - z0 - 0.5, BEAM); g.box(cx, H - 0.14, cz, x1 - x0 - 0.5, 0.26, 0.22, BEAM);
    // portico con frontone
    const top = 5.15, low = 3.1, half = 3.85;
    for (const s of [-1, 1]) {
      const [x, z] = PORCH[s < 0 ? 0 : 1];
      g.box(x, 0.3, z, 0.46, 0.6, 0.46, BRICK); g.box(x, 0.63, z, 0.52, 0.08, 0.52, MARBLE); g.box(x, 1.85, z, 0.24, 2.4, 0.24, BEAM);
      g.box(x, 3.08, (z + z0) / 2, 0.22, 0.24, z0 - z + 0.3, BEAM); g.beam([x, 2.35, z], [x - s * 0.75, 3, z], 0.12, BEAM, 0.14); g.beam([x, 2.35, z], [x, 3, z + 0.7], 0.12, BEAM, 0.14);
      slab(g, [[s * half, low, 5.85], [0, top, 5.85], [0, top, 11.1], [s * half, low, 8]], 0.15, ROOF, PLANK, BEAM);
      g.beam([s * (half + 0.03), low - 0.03, 5.84], [0, top + 0.02, 5.84], 0.07, BEAM, 0.26);
    }
    for (let i = 0; i < 15; i++) g.cyl(0, top + 0.02, 5.98 + i * 0.34, 0.13, 0.15, 0.37, ROOF, 'z', 8);
    g.box(0, 3.08, 6.5, 6.6, 0.26, 0.26, BEAM); gableWall(g, 0, 6.5, 0, 3.35, 3.2, 3.2, top - 0.2, 0.12, PLASTER);
    g.beam([0, 4.1, 6.4], [0, top - 0.25, 6.4], 0.12, BEAM, 0.1); g.box(0, 3.21, 7.3, 6, 0.05, 1.5, PLANK);
    this.lantern(g, lit, 0, 2.52, 7.1);
    // canna fumaria esterna
    const h = HEARTH.z;
    g.box(-9.38, 1.5, h, 0.76, 3, 1.5, BRICK); g.frustum(-9.38, h, 3, 0.76, 1.5, 3.5, 0.74, 0.95, BRICK); g.box(-9.38, 5.2, h, 0.72, 3.5, 0.92, BRICK); g.box(-9.38, 6.98, h, 0.9, 0.14, 1.1, MARBLE);
    for (const s of [-1, 1]) lathe(g, -9.38, h + s * 0.24, [[0.15, 7.04], [0.12, 7.3], [0.15, 7.36], [0.1, 7.38]], COPPER, 12);

    // interno: boiserie, cornice
    for (const s of [-1, 1]) { g.box(s * (x1 - T - 0.02), 0.47, 11.4 - 0.0, 0.04, 0.86, 6, BEAM); g.box(s * 5.8, 0.47, z0 + T + 0.02, 6, 0.86, 0.04, BEAM); g.box(s * 5.8, 0.93, z0 + T + 0.04, 6, 0.06, 0.08, BEAM); g.box(s * (x1 - T - 0.04), 0.93, 13, 0.08, 0.06, 9.3, BEAM); }
    this.hearth(g, lit);
    // banconi: bassi, così chi serve si vede dalla vita in su stando sul pavimento
    const counter = (x: number, c: number) => { g.box(x, 0.39, 15.5, 5.2, 0.78, 0.8, c); g.box(x, 0.81, 15.5, 5.4, 0.08, 0.95, 0xd9b27a); g.box(x, 1.75, 17.45, 5.4, 0.08, 0.5, WOOD); g.box(x, 1.05, 17.45, 5.4, 0.08, 0.5, WOOD); g.box(x, 2.35, 17.45, 5.4, 0.08, 0.5, WOOD); };
    counter(-5.4, TEAL); counter(5.4, COUNTER_RED);

    g.box(-8.2, 0.42, 10.2, 0.86, 0.84, 2.4, WOOD);
    g.box(-8.2, 0.86, 10.2, 0.98, 0.09, 2.46, DARK);
    // angolo Club: bacheca, tavolo, sgabelli
    g.box(8.62, 1.75, 10.2, 0.08, 1, 2.4, 0xc79a62); for (let i = 0; i < 7; i++) g.box(8.56, 1.5 + (i % 3) * 0.26, 9.25 + i * 0.3, 0.02, 0.2, 0.2, [CREAM, HONEY, 0xc9584a][i % 3]);
    g.box(8.25, 0.42, 10.2, 0.85, 0.84, 2.3, PLUM); g.box(8.25, 0.87, 10.2, 0.95, 0.07, 2.4, 0xd9b27a);
    // leggio dell'inventario pubblico
    g.box(0, 0.5, 17.35, 0.7, 1, 0.5, WOOD); g.push().tr(0, 1.1, 17.3).rx(-0.45); g.box(0, 0, 0, 2.2, 0.08, 0.75, 0xd9b27a); g.box(-0.45, 0.06, 0, 0.8, 0.05, 0.6, CREAM); g.box(0.45, 0.06, 0, 0.8, 0.05, 0.6, CREAM); g.pop();
    // tappeto e lampade
    g.box(0, 0.07, 12, 3, 0.02, 5.4, VELVET); g.box(0, 0.078, 12, 2.6, 0.02, 5, HONEY); g.box(0, 0.086, 12, 2.4, 0.02, 4.8, VELVET);
    g.box(-6.55, 0.07, 13.1, 1.9, 0.02, 2.4, GREEN); g.box(-6.55, 0.076, 13.1, 1.6, 0.02, 2.1, HONEY); g.box(-6.55, 0.082, 13.1, 1.5, 0.02, 2, GREEN);
    for (const x of [-5, 5]) this.lantern(g, lit, x, 2.55, 12.5);
  }
  /** Lanterna appesa con catena. `y` = fondo. */
  private lantern(g: Geo, lit: Geo, x: number, y: number, z: number): void {
    g.beam([x, y + 0.5, z], [x, y + 0.82, z], 0.02, DARK); g.frustum(x, z, y + 0.36, 0.3, 0.3, y + 0.52, 0.07, 0.07, OAK); g.box(x, y + 0.02, z, 0.27, 0.04, 0.27, OAK);
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + a * 0.115, y + 0.2, z + b * 0.115, 0.025, 0.34, 0.025, OAK);
    lit.box(x, y + 0.19, z, 0.16, 0.26, 0.16, 0xffdf9a);
  }
  /** Fioriera di legno sotto una finestra. */
  private box(g: Geo, x: number, z: number, w: number): void { g.box(x, 0.84, z, w, 0.24, 0.24, BEAM); g.box(x, 0.955, z, w - 0.06, 0.02, 0.18, SOIL); }

  /** Focolare con spalle di pietra, mensola di quercia e cappa di mattoni. */
  private hearth(g: Geo, lit: Geo): void {
    const { x, z, half } = HEARTH, back = -8.7, d = x - back + 0.1, mx = back + d / 2;
    for (const s of [-1, 1]) { g.box(mx, 0.62, z + s * (half - 0.16), d, 1.24, 0.32, STONE); g.box(mx + 0.04, 1.2, z + s * (half - 0.16), d + 0.1, 0.12, 0.38, MARBLE); }
    g.box(mx, 1.14, z, d, 0.24, half * 2 - 0.6, STONE); g.box(back + 0.04, 0.55, z, 0.08, 1.1, half * 2 - 0.6, 0x1d1714);
    g.box(mx + 0.07, 1.32, z, d + 0.26, 0.12, half * 2 + 0.3, BEAM); g.frustum(back + 0.24, z, 1.38, 0.48, half * 2 - 0.25, H_CEIL, 0.44, 1.05, BRICK);
    g.box(x + 0.2, 0.075, z, 0.5, 0.05, half * 2, STONE); g.box(mx, 0.09, z, d, 0.06, half * 2 - 0.6, 0x2a211c);
    // alari, legna e cesta
    for (const s of [-1, 1]) { g.beam([back + 0.12, 0.2, z + s * 0.26], [x + 0.06, 0.2, z + s * 0.26], 0.03, 0x2b2b2e); g.beam([x + 0.06, 0.1, z + s * 0.26], [x + 0.06, 0.4, z + s * 0.26], 0.03, 0x2b2b2e); }
    for (const [dx, y, dz, r] of [[0.2, 0.27, 0, 0.07], [0.36, 0.27, 0.02, 0.065], [0.28, 0.38, -0.02, 0.06]]) g.cyl(back + dx, y, z + dz, r, r, 0.78, WOOD, 'z', 8);
    void lit;
  }

  /** Magazzino: granaio di assi con zoccolo di pietra, portale largo e paranco sotto il colmo. */
  private warehouse(g: Geo, lit: Geo, glass: Geo): void {
    const { x0, x1, z0, z1 } = WAREHOUSE, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 3.3, T = 0.3, d = doorOf(WAREHOUSE), peak = 5.9;
    g.box(cx, 0.015, cz, x1 - x0, 0.06, z1 - z0, PLANK);
    const door: Hole = { c: cx, w: d * 2, y0: 0, y1: 2.55 }, front: Hole[] = [-1, 1].map((s) => ({ c: cx + s * 2.42, w: 1, y0: 1.15, y1: 2.25 })), side: Hole = { c: cz, w: 1.2, y0: 1.5, y1: 2.5 };
    for (const [a, b, hex, t] of [[0, 0.7, STONE, T], [0.7, H, BARN, T - 0.06]] as const) {
      wall(g, 'x', z1 - T / 2, x0, x1, a, b, t, hex, [door, ...front]); wall(g, 'x', z0 + T / 2, x0, x1, a, b, t, hex);
      for (const x of [x0 + T / 2, x1 - T / 2]) wall(g, 'z', x, z0 + T, z1 - T, a, b + (a ? 0.3 : 0), t, hex, [side]);
    }
    for (const z of [z0 + T / 2, z1 - T / 2]) gableWall(g, cx, z, 0, (x1 - x0) / 2, H, H + 0.25, peak - 0.17, T - 0.06, BARN);
    gable(g, x0, x1, z0, z1, H + 0.42, peak, 0.6, 0.7, 'z', { top: SLATE, under: PLANK, edge: BEAM, ridge: SLATE });
    // coprifili, spigoli, architrave
    for (const z of [z0, z1]) { const s = z === z1 ? 1 : -1; for (let i = 0; i <= 14; i++) { const x = x0 + 0.1 + ((x1 - x0 - 0.2) * i) / 14, y1 = H + 0.2 + (peak - H - 0.6) * (1 - Math.abs(x - cx) / 3.5); if (s < 0 || Math.abs(x - cx) > d + 0.1 && Math.abs(Math.abs(x - cx) - 2.42) > 0.55) g.box(x, (0.7 + y1) / 2, z - s * 0.02, 0.05, y1 - 0.7, 0.05, BARN); else g.box(x, (2.75 + y1) / 2, z - s * 0.02, 0.05, y1 - 2.75, 0.05, BARN); } }
    for (const x of [x0, x1]) { for (const z of [z0, z1]) g.box(x + (x < cx ? 0.09 : -0.09), 2.05, z + (z < cz ? 0.09 : -0.09), 0.24, 2.7, 0.24, BEAM); g.box(x, 0.72, cz, 0.12, 0.09, z1 - z0 + 0.1, MARBLE); }
    for (const s of [-1, 1]) { g.box(cx + s * (d + 0.08), 1.28, z1 - 0.1, 0.2, 2.56, 0.46, BEAM); g.box(cx + s * 2.42, 0.72, z1, 2.3, 0.09, 0.12, MARBLE); }
    g.box(cx, 2.62, z1 - 0.1, d * 2 + 0.5, 0.2, 0.46, BEAM); g.box(cx, 0.045, z1 + 0.05, d * 2 + 0.2, 0.06, 0.5, STONE);
    const look: Sash = { frame: WHITE, sill: STONE };
    for (const h of front) sash(g, glass, h.c, z1 - 0.03, 0, { ...h, c: 0 }, T, look, 2, 2);
    for (const s of [-1, 1]) sash(g, glass, s < 0 ? x0 + 0.03 : x1 - 0.03, cz, (s * Math.PI) / 2, { ...side, c: 0 }, T, look, 2, 2);
    // sportello del fienile e paranco
    g.box(cx, 4.12, z1 + 0.0, 1.3, 1.2, 0.1, BEAM); g.box(cx, 4.12, z1 + 0.05, 1.1, 1, 0.05, WHITE); g.beam([cx - 0.5, 3.66, z1 + 0.09], [cx + 0.5, 4.58, z1 + 0.09], 0.04, BEAM, 0.12); g.beam([cx + 0.5, 3.66, z1 + 0.09], [cx - 0.5, 4.58, z1 + 0.09], 0.04, BEAM, 0.12);
    g.box(cx, 5.12, z1 + 0.35, 0.16, 0.18, 1.3, BEAM); g.cyl(cx, 4.94, z1 + 0.62, 0.1, 0.1, 0.06, 0x3a3a3c, 'x', 12);
    for (const s of [-1, 1]) this.lantern(g, lit, cx + s * 1.95, 2.42, z1 + 0.32);
    for (const s of [-1, 1]) g.box(cx + s * 1.95, 3.24, z1 + 0.17, 0.06, 0.05, 0.36, OAK);
    // dentro: banco, travi
    const b = STORE_DESK, bx = (b.x0 + b.x1) / 2, bz = (b.z0 + b.z1) / 2, bw = b.x1 - b.x0;
    g.box(bx, 0.42, bz, bw, 0.84, b.z1 - b.z0, BARN); g.box(bx, 0.87, bz, bw + 0.2, 0.08, b.z1 - b.z0 + 0.14, 0xd9b27a); for (let i = 0; i < 6; i++) g.box(b.x0 + 0.1 + ((bw - 0.2) * i) / 5, 0.42, b.z1 + 0.02, 0.1, 0.84, 0.05, BEAM);
    for (const z of [z0 + 1.6, cz, z1 - 1.6]) { g.box(cx, H + 0.1, z, x1 - x0 - 0.3, 0.2, 0.2, BEAM); g.box(cx, (H + peak) / 2, z, 0.16, peak - H - 0.3, 0.16, BEAM); for (const s of [-1, 1]) g.beam([cx + s * 2.2, H + 0.2, z], [cx, peak - 0.7, z], 0.12, BEAM, 0.14); }
    this.lantern(g, lit, cx, 2.5, cz + 0.2);
  }

  /** Hall of Fame: pronao con quattro colonne, sala di marmo e parquet, teche illuminate lungo le pareti. */
  private museum(g: Geo, lit: Geo, glass: Geo, props: Prop[]): void {
    const { x0, x1, z0, z1 } = MUSEUM, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 4.2, T = 0.3, d = doorOf(MUSEUM), porch = -8.5;
    g.box(cx, 0.015, cz, x1 - x0, 0.06, z1 - z0, PARQUET); g.box(cx, 0.03, (z1 + porch) / 2 - 0.1, x1 - x0 + 0.3, 0.06, porch - z1 + 0.5, MARBLE); g.box(cx, 0.015, porch + 0.35, x1 - x0 + 0.9, 0.03, 0.7, MARBLE);
    const door: Hole = { c: cx, w: d * 2, y0: 0, y1: 3.15 }, front: Hole[] = [-1, 1].map((s) => ({ c: cx + s * 3.85, w: 1.45, y0: 1.2, y1: 3.1 })), side: Hole[] = [-12.8, -15.5, -18.2].map((c) => ({ c, w: 1.5, y0: 2.75, y1: 3.75 }));
    wall(g, 'x', z1 - T / 2, x0, x1, 0, H + 0.6, T, MARBLE, [door, ...front]); wall(g, 'x', z0 + T / 2, x0, x1, 0, H + 0.6, T, MARBLE);
    for (const x of [x0 + T / 2, x1 - T / 2]) wall(g, 'z', x, z0 + T, z1 - T, 0, H + 0.6, T, MARBLE, side);
    const look: Sash = { frame: WHITE, sill: PALE };
    for (const h of front) sash(g, glass, h.c, z1, 0, { ...h, c: 0 }, T, look, 2, 4);
    for (const s of [-1, 1]) for (const h of side) sash(g, glass, s < 0 ? x0 : x1, h.c, (s * Math.PI) / 2, { ...h, c: 0 }, T, look, 3, 1);
    // zoccolo, lesene, cornicione
    for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1; g.box(x, 0.3, cz, 0.16, 0.6, z1 - z0 + 0.16, PALE); g.box(cx + s * 3.9, 0.3, z1, 4.7, 0.6, 0.16, PALE); for (const z of [z1 - 0.3, -14.15, -16.85, z0 + 0.3]) { g.box(x, 2.3, z, 0.18, 3.7, 0.55, PALE); g.box(x, 4.08, z, 0.26, 0.16, 0.66, PALE); } }
    g.box(cx, 0.3, z0, x1 - x0 + 0.16, 0.6, 0.16, PALE);
    // portale
    for (const s of [-1, 1]) { g.box(cx + s * (d + 0.14), 1.58, z1 + 0.04, 0.3, 3.16, 0.24, PALE); g.box(cx + s * (d - 0.06), 1.55, z1 - 0.62, 0.07, 3.05, 0.95, BEAM); for (const y of [0.55, 1.55, 2.5]) g.box(cx + s * (d - 0.1), y, z1 - 0.62, 0.05, 0.72, 0.7, OAK); g.sphere(cx + s * (d - 0.17), 1.2, z1 - 0.98, 0.05, 0.05, 0.05, GOLD, 8, 6); }
    g.box(cx, 3.28, z1 + 0.04, d * 2 + 0.62, 0.26, 0.24, PALE); g.box(cx, 3.46, z1 + 0.09, d * 2 + 0.9, 0.1, 0.36, PALE);
    // colonne, trabeazione e timpano
    for (const [x, z] of COLUMNS) column(g, x, z, 0.06, 4.05, 0.31, PALE);
    const w = x1 - x0 + 0.5, zc = (z1 + porch) / 2, zd = porch - z1;
    g.box(cx, 4.5, zc, w, 0.9, zd, PALE); g.box(cx, 4.12, porch + 0.02, w + 0.08, 0.1, 0.12, PALE); g.box(cx, 4.97, zc + 0.08, w + 0.4, 0.12, zd + 0.4, PALE);
    for (let i = 0; i < 40; i++) g.box(x0 - 0.1 + ((w - 0.3) * i) / 39, 4.86, porch + 0.07, 0.15, 0.1, 0.14, PALE);
    const peak = 7.05, half = w / 2 + 0.2;
    gableWall(g, cx, porch - 0.3, 0, half - 0.25, 5.02, 5.02, peak - 0.3, 0.2, MARBLE);
    gableWall(g, cx, z0 + T / 2, 0, half - 0.25, H + 0.6, 5.02, peak - 0.3, T, MARBLE);
    for (const s of [-1, 1]) {
      slab(g, [[cx + s * half, 5.03, porch + 0.25], [cx, peak, porch + 0.25], [cx, peak, z0 - 0.45], [cx + s * half, 5.03, z0 - 0.45]], 0.16, SLATE_PLUM, PALE, PALE);
      g.beam([cx + s * (half + 0.05), 5.05, porch + 0.24], [cx, peak + 0.03, porch + 0.24], 0.14, PALE, 0.24); g.box(cx + s * (half - 0.1), 4.98, (porch + z0) / 2, 0.3, 0.14, porch - z0 + 0.7, PALE);
      lathe(g, cx + s * (half - 0.15), porch, [[0.14, 5.1], [0.09, 5.25], [0.24, 5.5], [0.2, 5.62], [0.06, 5.68], [0.08, 5.76], [0, 5.86]], PALE, 14);
    }
    for (let i = 0; i < 34; i++) g.cyl(cx, peak + 0.02, porch + 0.1 - i * 0.37, 0.1, 0.12, 0.4, SLATE_PLUM, 'z', 8);
    // stemma nel timpano: medaglione d'oro fra due metal detector
    g.cyl(cx, 5.85, porch - 0.17, 0.5, 0.5, 0.1, PALE, 'z', 28); g.cyl(cx, 5.85, porch - 0.13, 0.4, 0.4, 0.1, GOLD, 'z', 28); g.cyl(cx, 5.85, porch - 0.09, 0.27, 0.27, 0.08, PALE, 'z', 24); g.cyl(cx, 5.85, porch - 0.06, 0.18, 0.18, 0.08, GOLD, 'z', 6);
    for (const s of [-1, 1]) props.push({ model: 'metal_detector', x: cx + s * 1.5, y: 5.12, z: porch - 0.12, yaw: s * 1.5708, scale: [0.6, 1, 1] });

    // sala: pareti rivestite, cornice, soffitto a cassettoni con lucernario
    const panel = (x: number, z: number, sx: number, sz: number) => { const X = sx < 0.1, a = X ? 0.05 : sx, b = X ? sz : 0.05; g.box(x, 0.5, z, a, 0.92, b, BEAM); g.box(x, 1.8, z, X ? 0.03 : sx, 1.66, X ? sz : 0.03, GREEN); g.box(x, 0.98, z, X ? 0.09 : sx, 0.07, X ? sz : 0.09, BEAM); g.box(x, 2.66, z, X ? 0.08 : sx, 0.07, X ? sz : 0.08, GOLD); };
    for (const x of [x0 + T + 0.02, x1 - T - 0.02]) panel(x, cz, 0, z1 - z0 - 0.62);
    panel(cx, z0 + T + 0.02, x1 - x0 - 0.62, 0);
    g.box(cx, H + 0.06, cz, x1 - x0 - 0.5, 0.1, z1 - z0 - 0.5, PALE);
    for (let i = 0; i <= 5; i++) g.box(x0 + 0.4 + ((x1 - x0 - 0.8) * i) / 5, H - 0.06, cz, 0.22, 0.18, z1 - z0 - 0.6, BEAM); for (let i = 0; i <= 4; i++) g.box(cx, H - 0.055, z0 + 0.4 + ((z1 - z0 - 0.8) * i) / 4, x1 - x0 - 0.6, 0.16, 0.22, BEAM);
    lit.box(cx, H, cz, 1.9, 0.03, 4.2, 0xfff0cc);
    // tappeto con cordoni: finisce prima della soglia di marmo e le sta sopra, altrimenti i due piani sfarfallano
    g.box(cx, 0.06, -13.32, 2.2, 0.03, 4.76, VELVET); for (const s of [-1, 1]) g.box(cx + s * 1.0, 0.068, -13.32, 0.07, 0.03, 4.76, GOLD);
    for (const s of [-1, 1]) { const p = [-16.2, -18.6].map((z) => [cx + s * 1.15, z] as const); for (const [x, z] of p) lathe(g, x, z, [[0.13, 0.05], [0.13, 0.08], [0.025, 0.12], [0.025, 0.86], [0.05, 0.9], [0, 0.96]], GOLD, 12); for (let i = 0; i < 8; i++) { const a = i / 8, b = (i + 1) / 8, y = (k: number) => 0.84 - 0.28 * Math.sin(k * Math.PI), z = (k: number) => p[0][1] + (p[1][1] - p[0][1]) * k; g.beam([p[0][0], y(a), z(a)], [p[0][0], y(b), z(b)], 0.045, VELVET); } }
    // teche
    for (const [x, z, key] of CASES) {
      const big = key === 'three-swallows', s = big ? 0.92 : 0.8, h = big ? 1.05 : 0.92, tall = big ? 0.85 : 0.66;
      g.box(x, 0.09, z, s + 0.08, 0.1, s + 0.08, PALE); g.box(x, h / 2 + 0.05, z, s - 0.06, h - 0.1, s - 0.06, BEAM); g.box(x, h, z, s + 0.04, 0.07, s + 0.04, PALE); g.box(x, h + 0.05, z, s - 0.08, 0.05, s - 0.08, big ? VELVET : GREEN);
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + (a * (s - 0.03)) / 2, h + tall / 2, z + (b * (s - 0.03)) / 2, 0.022, tall, 0.022, GOLD);
      for (const a of [-1, 1]) { g.box(x, h + tall, z + (a * (s - 0.03)) / 2, s, 0.03, 0.03, GOLD); g.box(x + (a * (s - 0.03)) / 2, h + tall, z, 0.03, 0.03, s, GOLD); }
      glass.box(x, h + tall / 2 + 0.03, z, s - 0.05, tall - 0.04, s - 0.05, 0xd8ecee); for (const a of [-1, 1]) lit.box(x, h + tall - 0.03, z + a * (s / 2 - 0.05), s - 0.12, 0.018, 0.018, 0xfff0cc);
      const side = big ? 0 : x < cx ? 1 : -1; if (side) g.box(x + side * (s / 2 - 0.02), 0.72, z, 0.03, 0.16, 0.36, GOLD); else g.box(x, 0.82, z + s / 2 - 0.02, 0.4, 0.16, 0.03, GOLD);
    }
    for(const [i,{x,z,h}] of PODIUM.entries()) {
      g.box(x,h/2,z,0.94,h,0.88,MARBLE);
      g.box(x,h,z,1,0.08,0.94,[GOLD,WHITE,0xb8733a][i]);
      for(let j=0;j<=i;j++) g.box(x+(j-i/2)*0.085,h/2,z+0.45,0.04,0.2,0.03,BEAM);
    }
    for (const [x, z, model, scale] of PEDESTALS) { g.box(x, 0.1, z, 0.66, 0.12, 0.66, PALE); g.box(x, 0.5, z, 0.52, 0.8, 0.52, MARBLE); g.box(x, 0.94, z, 0.62, 0.08, 0.62, PALE); props.push({ model, x, y: 0.98, z, yaw: 0, scale }); }
    const hang = (model: string, x: number, y: number, z: number, yaw: number, scale: number) => props.push({ model, x, y, z, yaw, scale });
    const wz = z0 + T + 0.05; hang('fancy_picture_frame_02', 7.3, 1.35, wz, 0, 1.35); hang('hanging_picture_frame_01', cx, 1.25, wz, 0, 1.5); hang('fancy_picture_frame_02', 15.2, 1.35, wz, 0, 1.35);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) hang(i % 2 ? 'hanging_picture_frame_02' : 'hanging_picture_frame_03', s < 0 ? x0 + T + 0.05 : x1 - T - 0.05, i % 2 ? 1.78 : 1.72, -13.22 - i * 1.65, (-s * Math.PI) / 2, i % 2 ? 1.2 : 1.35);
    for (const z of [-13, -17.4]) { hang('lantern_chandelier_01', cx, 3.05, z, 0.3, 1.15); lit.sphere(cx, 3.35, z, 0.07, 0.1, 0.07, 0xffe2a0); }
  }

  /** Dungeon: corpo di guardia fra due torri merlate, portone di quercia, trofei di metal detector. */
  private dungeon(g: Geo, lit: Geo, props: Prop[]): void {
    const { x0, x1, z0, z1 } = DUNGEON, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 4.9;
    g.box(cx, H / 2, cz, x1 - x0, H, z1 - z0, KEEP); g.frustum(cx, cz, 0, x1 - x0 + 0.4, z1 - z0 + 0.4, 0.8, x1 - x0, z1 - z0, 0x7d7880);
    const merlons = (n: number, at: (k: number) => V3) => { for (let i = 0; i < n; i++) { const [x, y, z] = at(n === 1 ? 0.5 : i / (n - 1)); g.box(x, y + 0.3, z, 0.55, 0.6, 0.55, KEEP); g.box(x, y + 0.63, z, 0.65, 0.09, 0.65, STONE); } };
    g.box(cx, H + 0.05, cz, x1 - x0 + 0.34, 0.2, z1 - z0 + 0.34, STONE);
    merlons(4, (k) => [x1 - 0.18, H + 0.15, cz - 1.45 + k * 2.9]); merlons(6, (k) => [x0 + 0.3 + k * 5.2, H + 0.15, z0 + 0.22]); merlons(6, (k) => [x0 + 0.3 + k * 5.2, H + 0.15, z1 - 0.22]); merlons(5, (k) => [x0 + 0.2, H + 0.15, z0 + 0.8 + k * 4.4]);
    for (const [x, z, r] of TOWERS) {
      lathe(g, x, z, [[r + 0.2, 0], [r + 0.02, 0.75], [r - 0.05, 0.85], [r - 0.12, 5.2], [r + 0.16, 5.6], [r + 0.16, 6.35], [r - 0.14, 6.35], [r - 0.14, 6]], KEEP, 28);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.push().tr(x + Math.cos(a) * r, 6.62, z + Math.sin(a) * r).ry(-a); g.box(0, 0, 0, 0.32, 0.56, 0.52, KEEP); g.pop(); g.push().tr(x + Math.cos(a + 0.35) * (r + 0.02), 5.42, z + Math.sin(a + 0.35) * (r + 0.02)).ry(-a - 0.35); g.box(0, 0, 0, 0.3, 0.3, 0.22, STONE); g.pop(); }
      lathe(g, x, z, [[r + 0.05, 6.75], [0.06, 9.1], [0.05, 9.5], [0, 9.55]], SLATE, 24); lathe(g, x, z, [[r - 0.3, 6.2], [r - 0.3, 6.8]], OAK, 20);
      g.box(x + 0.02, 9.62, z + 0.38, 0.02, 0.34, 0.7, VELVET);
      // feritoie
      for (const [a, y] of [[0.5, 4.3], [-0.5, 4.3], [0, 1.9]]) if (y > 3) { g.push().tr(x + Math.cos(a) * (r - 0.1), y, z + Math.sin(a) * (r - 0.1)).ry(-a); g.box(0, 0, 0, 0.1, 0.75, 0.3, STONE); g.box(0.03, 0, 0, 0.08, 0.6, 0.1, 0x14110f); g.pop(); }
      // trofeo: due metal detector incrociati su uno scudo di quercia
      const f = x + r - 0.03; g.cyl(f, 2.65, z, 0.62, 0.62, 0.14, VELVET, 'x', 36); g.cyl(f + 0.03, 2.65, z, 0.7, 0.7, 0.05, GOLD, 'x', 36);
      for (const s of [0, Math.PI]) props.push({ model: 'metal_detector', x: f + 0.2, y: 1.92, z, yaw: s, scale: 1.5, tone: 1.7 });
    }
    // portone
    g.box(x1 + 0.04, 1.6, cz, 0.12, 3.2, 2.3, 0x14110f); props.push({ model: 'large_castle_door', x: x1 + 0.2, y: 0.02, z: cz, yaw: Math.PI / 2, scale: [1.04, 1.04, 0.8] });
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) g.box(x1 + 0.16, 0.26 + i * 0.52, cz + s * (1.2 + (i % 2) * 0.05), 0.4, 0.5, 0.42 + (i % 2) * 0.1, STONE); g.cyl(x1 + 0.42, 1.75, cz + s * 1.68, 0.04, 0.07, 0.75, OAK); g.cyl(x1 + 0.42, 2.14, cz + s * 1.68, 0.09, 0.12, 0.12, 0x2f2c2c); lit.sphere(x1 + 0.42, 2.3, cz + s * 1.68, 0.09, 0.17, 0.09, 0xffb050); }
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI, y = 2.05 + Math.sin(a) * 1.24, z = cz + Math.cos(a) * 1.24; g.push().tr(x1 + 0.16, y, z).rx(-a); g.box(0, 0, 0, i === 5 ? 0.5 : 0.4, 0.36, 0.38, STONE); g.pop(); }
    for (const s of [-1, 1]) g.beam([x1 + 0.2, 4.55, cz + s * 1.2], [x1 + 0.32, 4.1, cz + s * 1.2], 0.03, 0x2f2c2c);
  }

  /** Piazza: lampioni con filari di luci, aiuole ad arco, panchine, fioriere, pozzo, bancarella e posteggio dei caddy. */
  private square(g: Geo, lit: Geo, props: Prop[]): void {
    for (const [x, z] of LAMPS) { props.push({ model: 'street_lamp_01', x, y: 0, z, yaw: Math.atan2(-x, -z), scale: 0.9 }); lit.box(x, 3.02, z, 0.19, 0.24, 0.19, 0xffdf9a); }
    const festoon = (a: V3, b: V3) => {
      const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.55), p = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - 0.55 * Math.sin(k * Math.PI), a[2] + (b[2] - a[2]) * k];
      for (let i = 0; i < n; i++) { g.beam(p(i / n), p((i + 1) / n), 0.018, 0x26201c); if (i) { const [x, y, z] = p(i / n); g.box(x, y - 0.05, z, 0.035, 0.06, 0.035, 0x26201c); lit.sphere(x, y - 0.12, z, 0.045, 0.055, 0.045, 0xffdf9a, 6, 5); } }
    };
    const top = (i: number): V3 => [LAMPS[i][0], 3.3, LAMPS[i][1]];
    festoon(top(0), top(2)); festoon(top(1), top(3)); festoon(top(0), top(7)); festoon(top(1), top(8)); festoon(top(0), [-3, 3.3, 6.4]); festoon(top(1), [3, 3.3, 6.4]);
    for (const [x, z, a] of BENCHES) props.push({ model: 'painted_wooden_bench', x, y: z < -10 ? 0.05 : 0, z, yaw: a, scale: [1.32, 1.02, 1.05] });
    for (const [x, z] of PLANTERS) {
      props.push({ model: 'planter_box_02', x, y: 0, z, scale: [0.82, 0.95, 1.1] });
      for (let i = 0; i < 5; i++) { const s = i % 2 ? 'fern_02' : 'periwinkle_plant'; props.push({ model: s, variant: i % 2 ? i % 4 : 0, x: x - 0.34 + i * 0.17, y: 0.36, z: z + ((i * 7) % 3 - 1) * 0.06, yaw: i * 1.9 + x, scale: i % 2 ? 0.42 : 1 }); }
    }
    this.well(g); this.stall(g, props); this.parking(g); this.junk(g);
    // aiuole attorno al monumento
    const rad = Math.PI / 180, { r, half } = BEDS;
    for (const [a, b] of BEDS.arcs) {
      const n = 12, p = (R: number, t: number, y: number): V3 => [Math.cos(t) * R, y, Math.sin(t) * R];
      for (let i = 0; i < n; i++) {
        const u = (a + ((b - a) * i) / n) * rad, v = (a + ((b - a) * (i + 1)) / n) * rad, m = (u + v) / 2, out: V3 = [Math.cos(m), 0, Math.sin(m)], inn: V3 = [-out[0], 0, -out[2]];
        for (const [R, w] of [[r - half, 0.14], [r + half - 0.14, 0.14]]) { g.quad(p(R, u, 0.34), p(R, v, 0.34), p(R + w, v, 0.34), p(R + w, u, 0.34), MARBLE, [0, 1, 0]); g.quad(p(R, u, 0), p(R, v, 0), p(R, v, 0.34), p(R, u, 0.34), MARBLE, inn); g.quad(p(R + w, u, 0), p(R + w, v, 0), p(R + w, v, 0.34), p(R + w, u, 0.34), MARBLE, out); }
        g.quad(p(r - half + 0.13, u, 0.28), p(r - half + 0.13, v, 0.28), p(r + half - 0.13, v, 0.28), p(r + half - 0.13, u, 0.28), SOIL, [0, 1, 0]);
        for (let k = 0; k < 3; k++) { const q = p(r - 0.2 + k * 0.2, u + (v - u) * (0.2 + 0.3 * k), 0.27); props.push({ model: k === 1 ? 'periwinkle_plant' : (i + k) % 2 ? 'flower_gazania' : 'flower_ursinia', x: q[0], y: q[1], z: q[2], yaw: i * 2.3 + k, scale: k === 1 ? 0.9 : 1.25 }); }
      }
      for (const e of [a, b]) { const t = e * rad; g.push().tr(Math.cos(t) * r, 0.18, Math.sin(t) * r).ry(-t); g.box(0, 0, 0, half * 2 + 0.06, 0.38, 0.16, MARBLE); g.pop(); }
    }
    for (const [model, x, z, yaw, , scale] of FURNITURE) props.push({ model, x, y: (Math.abs(x) < 9 && z > 8) || (z < -15.5) || (x > 5 && z < -10.5) ? 0.05 : 0, z, yaw, scale });
    props.push({ model: 'water_manhole_cover', x: 4.9, y: -0.02, z: -8.4, scale: 1.1 });
  }

  /** Pozzo di pietra con tettoia, argano e secchio. */
  private well(g: Geo): void {
    const { x, z, r } = WELL;
    g.push().tr(x, 0, z).ry(0.25);
    lathe(g, 0, 0, [[r + 0.1, 0], [r + 0.1, 0.1], [r - 0.06, 0.12], [r - 0.08, 0.74], [r, 0.78], [r, 0.9], [r - 0.3, 0.9], [r - 0.32, 0.2], [0, 0.2]], STONE, 28);
    lathe(g, 0, 0, [[r - 0.31, 0.5], [0, 0.505]], 0x14302f, 28);
    for (const s of [-1, 1]) { g.box(s * (r - 0.16), 1.5, 0, 0.13, 1.4, 0.13, DARK); for (const d of [-1, 1]) g.beam([s * (r - 0.16), 1.75, 0], [s * (r - 0.16), 2.12, d * 0.5], 0.07, DARK); }
    g.cyl(0, 1.5, 0, 0.09, 0.09, r * 2 - 0.4, WOOD, 'x', 14); for (let i = 0; i < 7; i++) g.cyl(-0.1 + i * 0.036, 1.5, 0, 0.112, 0.112, 0.03, 0xc8a870, 'x', 14);
    g.beam([r - 0.1, 1.5, 0], [r + 0.08, 1.5, 0], 0.04, DARK); g.beam([r + 0.08, 1.5, 0], [r + 0.08, 1.26, 0.1], 0.04, DARK); g.beam([r + 0.08, 1.26, 0.1], [r + 0.24, 1.26, 0.1], 0.045, WOOD);
    g.beam([0, 1.42, 0.1], [0, 1.16, 0.1], 0.022, 0xc8a870); g.cyl(0, 0.98, 0.1, 0.12, 0.155, 0.28, WOOD, 'y', 14); for (const y of [0.9, 1.07]) g.cyl(0, y, 0.1, 0.14 + (y - 0.9) * 0.12, 0.146 + (y - 0.9) * 0.12, 0.025, 0x3a3a3c, 'y', 14); g.ring(0, 1.1, 0.1, 0.13, 0.014, 0x3a3a3c, 12, 0, Math.PI);
    // tetto a due falde
    for (const s of [-1, 1]) { g.push().tr(0, 2.36, s * 0.42).rx(s * 0.62); g.box(0, 0, 0, r * 2 + 0.3, 0.07, 1.08, ROOF); g.box(0, -0.05, 0, r * 2 + 0.2, 0.04, 1, WOOD); g.pop(); }
    g.beam([-r - 0.17, 2.66, 0], [r + 0.17, 2.66, 0], 0.12, DARK);
    g.pop();
  }
  /** Bancarella dell'antiquario: tenda a righe e curiosità sul banco, aperta verso il monumento. */
  private stall(g: Geo, props: Prop[]): void {
    const { x0, x1, z0, z1 } = STALL, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = z1 - z0, D = 0.92;
    g.box(x0 + 0.42, D - 0.03, cz, 0.84, 0.06, L, WOOD); g.box(x0 + 0.1, D / 2 - 0.03, cz, 0.06, D - 0.06, L - 0.1, TEAL); for (const z of [z0 + 0.05, z1 - 0.05]) g.box(x0 + 0.42, D / 2 - 0.03, z, 0.7, D - 0.06, 0.06, TEAL);
    for (let i = 0; i < 6; i++) g.box(x0 + 0.06, 0.47, z0 + 0.25 + (i * (L - 0.5)) / 5, 0.03, 0.8, 0.07, WHITE);
    for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [z0 + 0.08, z1 - 0.08]) g.box(x, x < cx ? 1.16 : 1.31, z, 0.09, x < cx ? 2.32 : 2.62, 0.09, DARK);
    g.box(x1 - 0.18, 1.32, cz, 0.3, 0.05, L - 0.2, WOOD); g.box(x1 - 0.06, 0.8, cz, 0.04, 1.6, L - 0.16, PLANK);
    // tenda: teli alternati con la mantovana smerlata
    const n = 10, w = (L + 0.5) / n, edge = x0 - 0.42, back = x1 + 0.12, y = (x: number) => 2.26 + ((x - edge) / (back - edge)) * 0.46;
    for (let i = 0; i < n; i++) {
      const a = z0 - 0.25 + i * w, b = a + w, hex = i % 2 ? 0xf0e4c8 : 0x8c3b3b, u = 0.03;
      g.quad([edge, y(edge) + u, a], [edge, y(edge) + u, b], [back, y(back) + u, b], [back, y(back) + u, a], hex, [0, 1, 0]); g.quad([edge, y(edge), a], [edge, y(edge), b], [back, y(back), b], [back, y(back), a], hex, [0, -1, 0]);
      for (const s of [-1, 1]) { const x = edge + s * 0.008; g.quad([x, y(edge) + u, a], [x, y(edge) + u, b], [x, 2.08, b], [x, 2.08, a], hex, [s, 0, 0]); for (let k = 0; k < 6; k++) { const p = (t: number): V3 => [x, 2.08 - 0.09 * Math.sin(t * Math.PI), a + t * w]; g.tri([x, 2.08, (a + b) / 2], p(k / 6), p((k + 1) / 6), hex, [s, 0, 0]); } }
    }
    const put = (model: string, x: number, h: number, z: number, yaw = 0, scale = 1) => props.push({ model, x, y: h, z, yaw, scale });
    put('treasure_chest', x0 + 0.44, D, cz - 0.95, -Math.PI / 2, 0.62); put('brass_vase_01', x0 + 0.4, D, cz - 0.4, 0.4, 0.62); put('brass_vase_01', x0 + 0.62, D, cz - 0.18, 1.4, 0.45); put('vintage_binocular', x0 + 0.3, D, cz + 0.05, -1.2, 1.3);
    put('seadogs_compass', x0 + 0.3, D, cz + 0.38, -1.4, 1.7); put('wicker_basket_01', x0 + 0.48, D, cz + 0.72, 1.3, 1); put('vintage_oil_lamp', x0 + 0.42, D, cz + 1.2, 0.5, 0.75); put('magnifying_glass_01', x0 + 0.2, D, cz - 0.55, 0.4, 1.2);
    put('mantel_clock_01', x1 - 0.2, 1.345, cz - 0.9, -Math.PI / 2, 0.8); put('book_encyclopedia_set_01', x1 - 0.2, 1.345, cz, -Math.PI / 2, 0.9); put('bronze_whale_statue', x1 - 0.2, 1.345, cz + 0.85, -Math.PI / 2, 0.5);
    put('wooden_crate_01', x1 - 0.32, 0, cz - 0.8, 0.2, 0.8); put('vintage_suitcase', x1 - 0.35, 0, cz + 0.6, Math.PI / 2, 0.6);
  }
  /** Banco di Bullone: metal detector e pinpointer smontati o spezzati, ingranaggi, molle, schede e viti. */
  private junk(g: Geo): void {
    const Y = 0.905, STEEL = 0xaab4b8, IRON = 0x4a4d50, RUST = 0x8a4a2c;
    // un pezzo di strumento posato sul banco; `keep` dice quale parte è rimasta, lungo la sua lunghezza
    const lay = (src: Geo, x: number, y: number, z: number, yaw: number, long = 1, keep: (z: number) => boolean = () => true, tilt = 0) => {
      const o = g.pos.length / 3, c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), at: number[] = [];
      for (let i = 0; i < src.pos.length; i += 3) {
        const [px, py, pz, nx, ny, nz] = [src.pos[i], src.pos[i + 1], src.pos[i + 2] * long, src.nor[i], src.nor[i + 1], src.nor[i + 2]], h = py * ct - pz * st, d = py * st + pz * ct, m = ny * ct - nz * st, k = ny * st + nz * ct;
        g.pos.push(x + px * c + d * s, y + h, z - px * s + d * c); g.nor.push(nx * c + k * s, m, -nx * s + k * c); at.push(src.pos[i + 2]);
      }
      g.col.push(...src.col);
      for (let i = 0; i < src.idx.length; i += 3) if ([0, 1, 2].every((k) => keep(at[src.idx[i + k]]))) g.idx.push(src.idx[i] + o, src.idx[i + 1] + o, src.idx[i + 2] + o);
    };
    const [a, b] = [detectorParts(DETECTORS[0].key), detectorParts(DETECTORS[1].key)], [p, q] = [probeParts(PINPOINTERS[0]), probeParts(PINPOINTERS[1])];
    lay(a.shaft, -8.56, Y + 0.09, 9.12, 0.12, 0.85, (z) => z < 0.62); lay(a.shaft, -8.86, Y + 0.03, 11.12, 1.9, 0.8, (z) => z > 0.66);
    lay(a.coil, -8.3, Y + 0.035, 9.3, 0.5); lay(b.coil, -8.62, Y + 0.17, 10.55, 0.3, 1, (z) => z > -0.06, 1.25); lay(b.shaft, -7.86, Y + 0.09, 10.02, 0.08, 0.6, (z) => z < 0.5);
    lay(p.geo, -8.3, Y + 0.036, 11.18, 1.3, 1, (z) => z < 0.15); lay(p.geo, -8.02, Y + 0.036, 11.26, 0.7, 1, (z) => z > 0.12); lay(q.geo, -8.18, Y + 0.036, 10.42, 2.2); lay(q.geo, -7.86, Y + 0.036, 11.08, -0.5, 1, (z) => z < 0.2);
    // scheda strappata dalla scatola di controllo, con i fili
    g.push().tr(-8.5, Y + 0.012, 11.12).ry(0.35); g.box(0, 0, 0, 0.17, 0.012, 0.12, 0x2c6b46); for (const [x, z, c] of [[-0.05, 0.02, 0x1d1f22], [0.03, -0.025, 0x1d1f22], [0.05, 0.035, 0xd8b04c]]) g.box(x, 0.012, z, 0.035, 0.014, 0.028, c);
    for (const [i, c] of [0xb5333a, 0xe0b23c, 0x2f6f9a].entries()) { g.beam([0.08, 0.008, -0.03 + i * 0.03], [0.14, 0.035, -0.05 + i * 0.05], 0.007, c); g.beam([0.14, 0.035, -0.05 + i * 0.05], [0.21, 0.004, -0.06 + i * 0.07], 0.007, c); } g.pop();
    // ingranaggi, molle, barattolo di viti, viti sparse
    for (const [x, z, r, c, y] of [[-8.28, 9.72, 0.062, RUST, 0], [-8.22, 9.79, 0.04, 0xc79a3c, 0.022], [-8.42, 10.02, 0.048, STEEL, 0]]) { g.cyl(x, Y + 0.011 + y, z, r, r, 0.02, c, 'y', 18); g.cyl(x, Y + 0.023 + y, z, r * 0.35, r * 0.35, 0.012, IRON, 'y', 12); for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; g.push().tr(x + Math.cos(t) * r * 1.08, Y + 0.011 + y, z + Math.sin(t) * r * 1.08).ry(-t); g.box(0, 0, 0, r * 0.3, 0.018, r * 0.28, c); g.pop(); } }
    for (const [x, z, t] of [[-8.02, 10.55, 0.6], [-8.36, 10.88, -0.4]]) { g.push().tr(x, Y + 0.024, z).ry(t); for (let i = 0; i < 8; i++) g.push().tr(0, 0, i * 0.014).rx(0.14).ring(0, 0, 0, 0.022, 0.005, STEEL, 10).pop(); g.pop(); }
    g.cyl(-8.6, Y + 0.06, 10.16, 0.05, 0.05, 0.12, 0x9a4a3a, 'y', 16); for (let i = 0; i < 6; i++) g.beam([-8.6 + Math.cos(i * 1.9) * 0.02, Y + 0.08, 10.16 + Math.sin(i * 1.9) * 0.02], [-8.6 + Math.cos(i * 1.9) * 0.045, Y + 0.17, 10.16 + Math.sin(i * 1.9) * 0.045], 0.009, i % 2 ? STEEL : 0xc79a3c);
    for (let i = 0; i < 14; i++) { const x = -7.8 - ((i * 37) % 80) / 100, z = 9.1 + ((i * 53) % 220) / 100; g.push().tr(x, Y + 0.006, z).ry(i * 1.7); g.cyl(0, 0, 0.012, 0.004, 0.004, 0.03, STEEL, 'z', 6); g.cyl(0, 0, -0.004, 0.009, 0.009, 0.006, STEEL, 'z', 6); g.pop(); }
  }
  /** Posteggio dei caddy: piazzole segnate da cordoli chiari, contro il fianco della stazione. */
  private parking(g: Geo): void {
    const { x, rows } = PARKING, half = (rows[1] - rows[0]) / 2, a = STATION.x1 + 0.35, b = x + 1.75, z0 = rows[0] - half, z1 = rows[rows.length - 1] + half;
    g.box((a + b) / 2, 0.012, (z0 + z1) / 2, b - a, 0.03, z1 - z0, BRICK);
    for (let i = 0; i <= rows.length; i++) g.box((a + b) / 2, 0.025, z0 + i * half * 2, b - a, 0.05, 0.1, PALE);
    g.box(a, 0.05, (z0 + z1) / 2, 0.16, 0.12, z1 - z0 + 0.1, PALE); g.box(b, 0.025, (z0 + z1) / 2, 0.1, 0.05, z1 - z0 + 0.1, PALE);
  }

  /** Merce sugli scaffali e sui banchi, orologio: tutto sopra o contro ciò che è già un ostacolo. */
  private goods(): Prop[] {
    const out: Prop[] = [], put = (model: string, x: number, y: number, z: number, yaw = 0, scale: Prop['scale'] = 1, pitch = 0) => out.push({ model, x, y, z, yaw, scale, pitch });
   
    const LOW = 1.09, MID = 1.79, TOP = 2.39, BACK = 17.42, DESK = 0.85, FLAT = Math.PI / 2;
    // strumenti: scaffali e bancone
    for (const [i, x] of [-7.6, -6.85, -6.1].entries()) put('metal_detector', x, LOW, BACK, FLAT + i * 0.06, 0.68);
    put('metal_toolbox', -5.35, LOW, BACK, 0.15); put('trowel_01', -4.95, LOW, 17.36, 0.5, 1.1); put('trowel_01', -4.75, LOW, 17.36, 0.4, 1.1); put('treasure_chest', -3.95, LOW, BACK, 0, 0.72); put('metal_jerrycan', -3.2, LOW, BACK, 0.3);
    put('vintage_binocular', -7.75, MID, 17.36, 0.3, 1.3); put('seadogs_compass', -7.35, MID, 17.36, 0, 1.6); put('vintage_oil_lamp', -6.95, MID, BACK, 0, 0.62); put('magnifying_glass_01', -6.55, MID, 17.38, 0.2);
    for (const x of [-6.1, -5.85, -5.6]) put('vintage_flashlight', x, MID, 17.36, 0.35);
    put('Lantern_01', -5.15, MID, BACK, 0.4, 1.3); put('measuring_tape_01', -4.8, MID, 17.36, 1.1, 1.3); put('garden_gloves_01', -4.4, MID, 17.36, 0.3); put('garden_gloves_01', -4.1, MID, 17.36, -0.2); put('wooden_lantern_01', -3.6, MID, BACK, 0, 0.95); put('wicker_basket_01', -3.1, MID, BACK, 0.2);
    put('rusted_spade_01', -7.9, TOP, 17.5, 0, 0.8); put('rusted_spade_01', -2.95, TOP, 17.5, 0, 0.8);
    put('binder_notebook', -4.5, DESK, 15.45, 0.12, 0.75); put('clipboard', -6.3, DESK, 15.42, -0.2); put('desk_lamp_arm_01', -7.6, DESK, 15.55, 0.6, 0.75); put('CashRegister_01', -3.35, DESK, 15.55, 0, 0.7); put('seadogs_compass', -6.75, DESK, 15.35, 0.4, 1.4);
    // vestiario
    put('rubber_boots', 3.4, LOW, BACK, 0.1); put('vintage_suitcase', 4.85, LOW, BACK, 0, 0.8); put('life_jacket', 6.05, LOW, 17.5, 0, 0.62); put('rubber_boots', 7, LOW, BACK, -0.1, 0.9); put('wicker_basket_01', 7.75, LOW, BACK, 0.2, 1.2);
    for (const [i, x] of [3.15, 3.62, 4.09, 6.7].entries()) put('fishermans_hat', x, MID, BACK, i * 0.7, 1.15);
    put('throw_pillows_01', 5.1, MID, BACK, 0, 0.9); put('garden_gloves_01', 5.85, MID, 17.36, 0.3); put('round_spectacles', 6.2, MID, 17.33, 0.2, 1.3); put('garden_gloves_01', 7.2, MID, 17.36, -0.3); put('ornate_mirror_01', 7.72, MID, 17.5, Math.PI, 0.68);
    put('potted_plant_04', 7.6, DESK, 15.55, 0.4, 1.5); put('clipboard', 4.7, DESK, 15.42, 0.25); put('cardboard_box_01', 3.2, DESK, 15.55, 1.2, 0.6); put('fishermans_hat', 6.6, DESK, 15.45, 0.5, 1.1); put('round_spectacles', 6.15, DESK, 15.35, 0.3, 1.3); put('measuring_tape_01', 4.2, DESK, 15.35, 0.9, 1.2);
    // officina
    put('bench_vice_01', -7.95, 0.905, 9.4, FLAT, 1.1); put('cross_pein_hammer', -8.1, 0.92, 9.85, 0.5, 1.2, FLAT); put('pipe_wrench', -7.95, 0.925, 10.3, 1.9, 1, FLAT); put('adjustable_wrench', -8.4, 0.925, 10.25, 1.2, 1.1, FLAT); put('brass_blowtorch', -8.35, 0.905, 10.75, 0.8, 1.2); put('measuring_tape_01', -7.95, 0.905, 10.8, 0.4, 1.3);
    // angolo Club
    put('tea_set_01', 8.22, 0.905, 9.9, 1.57, 0.8); put('binder_notebook', 8.15, 0.905, 10.95, 1.3, 0.8); put('potted_plant_04', 8.4, 0.905, 9.22, 0, 1.3); put('book_encyclopedia_set_01', 8.5, 0.905, 10.5, -FLAT, 0.95); put('mantel_clock_01', 8.35, 1.13, 10.5, -FLAT, 0.8);
    for (const [y, z] of [[0.95, 13.15], [0.95, 13.75], [0.41, 13.4], [0.11, 13.7]]) put('book_encyclopedia_set_01', 8.4, y, z, -FLAT, 0.95);
    put('brass_vase_01', 8.4, 2.01, 13.8, 0, 0.6); put('vintage_oil_lamp', 8.4, 2.01, 13.1, 0, 0.6);
    put('dartboard', 8.66, 1.55, 12.35, -FLAT, 1.15); put('bull_head', 8.62, 2.2, 12.35, -FLAT, 1.3);
    // camino
    put('vintage_oil_lamp', -8.3, 1.38, 12.75, 0.4, 0.55); put('mantel_clock_01', -8.33, 1.38, 13.35, FLAT, 0.95); put('brass_vase_01', -8.3, 1.38, 14, 0, 0.5); put('fancy_picture_frame_02', -8.18, 1.75, 13.35, FLAT, 0.85); put('wicker_basket_01', -8.3, 0.06, 14.62, 0.3, 1.25);
    for (let i = 0; i < 4; i++) for (const x of [-7.2, -4.45, 4.45, 7.2]) put(i % 2 ? 'flower_gazania' : 'periwinkle_plant', x - 0.5 + i * 0.33, 0.95, 7.8, i * 2 + x, i % 2 ? 1.15 : 0.68);
    // magazzino: banco e scaffale
    const store = (STORE_DESK.z0 + STORE_DESK.z1) / 2;
    for (const [m, x, y, a, k] of [['wooden_crate_01', -9.8, 0.91, 0.05, 1], ['wooden_crate_01', -9.75, 1.26, -0.08, 1], ['cardboard_box_01', -8.85, 0.91, 0.4, 1], ['CashRegister_01', -7.75, 0.91, Math.PI, 0.75], ['vintage_suitcase', -6.5, 0.91, 0, 0.62]] as [string, number, number, number, number][]) put(m, x, y, store, a, k);
    for (const [m, y, z, k] of [['cardboard_box_01', 0.12, -18.5, 0.8], ['metal_toolbox', 0.12, -17.95, 0.9], ['wicker_basket_01', 0.62, -18.4, 1], ['metal_jerrycan', 0.62, -17.9, 0.8]] as [string, number, number, number][]) put(m, -10.85, y, z, FLAT, k);
    put('wooden_crate_01', -5.35, 0.52, -19, -FLAT, 0.95); put('ladder_sectioned_01', -5.0, 0.05, -20.6, -FLAT, 1);
    return out;
  }

  /** Tele dentro le cornici della Hall of Fame: i paesaggi della valle. */
  private paintings(): void {
    const tex = new DynamicTexture('paintings', { width: 1024, height: 512 }, this.scene, true), c = tex.getContext() as unknown as CanvasRenderingContext2D;
    [['#e8b27a', '#8d6f86', '#4d5a72', '#5d6b3c'], ['#a9c6d6', '#7c94a8', '#4c6b70', '#7d8a45']].forEach(([sky, far, near, field], k) => {
      const x0 = k * 512, q = c.createLinearGradient(0, 0, 0, 340); q.addColorStop(0, k ? '#6f97b8' : '#5a5f8c'); q.addColorStop(1, sky);
      c.save(); c.beginPath(); c.rect(x0, 0, 512, 512); c.clip(); c.fillStyle = q; c.fillRect(x0, 0, 512, 512);
      c.fillStyle = '#fff2cf'; c.beginPath(); c.arc(x0 + (k ? 380 : 140), 190, 26, 0, 7); c.fill();
      [[far, 250, 90, 0.021], [near, 310, 60, 0.034], [field, 380, 18, 0.013]].forEach(([col, y, a, f], j) => { c.fillStyle = col as string; c.beginPath(); c.moveTo(x0, 512); for (let x = 0; x <= 512; x += 8) c.lineTo(x0 + x, (y as number) - Math.abs(Math.sin(x * (f as number) + j * 2 + k)) * (a as number) - Math.sin(x * 0.11 + j) * 6); c.lineTo(x0 + 512, 512); c.fill(); });
      c.fillStyle = '#2f4433'; for (let i = 0; i < 26; i++) { const x = x0 + ((i * 83) % 512), y = 400 + ((i * 37) % 70), h = 40 + ((i * 29) % 50); c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + h * 0.22, y); c.lineTo(x - h * 0.22, y); c.fill(); }
      // pennellate
      for (let i = 0; i < 1500; i++) { const x = (i * 197) % 512, y = (i * 311) % 512; c.fillStyle = i % 2 ? '#ffffff12' : '#00000012'; c.fillRect(x0 + x, y, 14 + (i % 9), 2 + (i % 3)); }
      c.restore();
    });
    tex.update();
    const mat = new StandardMaterial('paintings', this.scene); mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.emissiveColor.set(0.25, 0.25, 0.25); mat.specularColor.set(0.04, 0.04, 0.04); mat.maxSimultaneousLights = 8; mat.backFaceCulling = false;
    const p: number[] = [], u: number[] = [], id: number[] = [], n: number[] = [], z = MUSEUM.z0 + 0.36;
    [[7.3, 0], [15.2, 1]].forEach(([x, k], i) => { p.push(x + 0.33, 1.41, z, x - 0.33, 1.41, z, x - 0.33, 2.22, z, x + 0.33, 2.22, z); u.push(k * 0.5 + 0.1, 0, k * 0.5 + 0.4, 0, k * 0.5 + 0.4, 1, k * 0.5 + 0.1, 1); n.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1); id.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
    const m = new Mesh('paintings', this.scene), vd = new VertexData(); vd.positions = p; vd.uvs = u; vd.normals = n; vd.indices = id; vd.applyToMesh(m); m.material = mat; m.isPickable = false; this.add(m);
  }

  private sign(key: Key, x: number, y: number, z: number, w: number, h: number, ry: number, look: SignLook): void {
    const tex = new DynamicTexture(`sign-${key}`, { width: 1024, height: Math.round((1024 * h) / w) }, this.scene, true);
    const mat = new StandardMaterial(`sign-${key}`, this.scene);
    mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.emissiveColor.set(0.22, 0.22, 0.22); mat.specularColor.set(0.05, 0.05, 0.05); mat.maxSimultaneousLights = 8; mat.backFaceCulling = false;
    if (!look.board) { tex.hasAlpha = true; mat.useAlphaFromDiffuseTexture = true; }
    const m = new Mesh(`sign-${key}`, this.scene), vd = new VertexData();
    // leggibile guardando verso +z
    vd.positions = [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0];
    vd.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]; vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; vd.indices = [0, 1, 2, 0, 2, 3];
    vd.applyToMesh(m); m.material = mat; m.position.set(x, y, z); m.rotation.y = ry; m.isPickable = false;
    this.signs.push({ mesh: m, tex, key, look });
  }
  /** Ridisegna le insegne nella lingua scelta: lettere d'oro incise nel legno o nella pietra. */
  relabel(): void {
    this.relics.relabel();
    for (const s of this.signs) {
      const c = s.tex.getContext() as unknown as CanvasRenderingContext2D, { width: w, height: h } = s.tex.getSize(), { board, edge, ink } = s.look;
      c.clearRect(0, 0, w, h);
      if (board) {
        c.fillStyle = board; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 46; i++) { c.fillStyle = i % 2 ? '#ffffff0a' : '#00000024'; c.fillRect(0, (i * 7919) % h, w, 1 + (i % 3)); }
        c.strokeStyle = edge; c.lineWidth = h * 0.035; c.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h - h * 0.18); c.lineWidth = h * 0.012; c.strokeRect(h * 0.15, h * 0.15, w - h * 0.3, h - h * 0.3);
        c.fillStyle = edge; for (const x of [h * 0.3, w - h * 0.3]) { c.beginPath(); c.moveTo(x - h * 0.08, h / 2); c.lineTo(x, h * 0.42); c.lineTo(x + h * 0.08, h / 2); c.lineTo(x, h * 0.58); c.fill(); }
      }
      const text = t(s.key).toUpperCase();
      let size = h * (board ? 0.5 : 0.8);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      do { c.font = `800 ${size}px Cinzel, Georgia, serif`; size *= 0.96; } while (c.measureText(text).width > w - h * (board ? 1 : 0.2));
      const y = h * 0.53, d = Math.max(1, h * 0.018);
      c.fillStyle = '#000000aa'; c.fillText(text, w / 2 - d, y - d); c.fillStyle = board ? '#fff3cf55' : '#fff8e0'; c.fillText(text, w / 2 + d, y + d);
      c.fillStyle = ink; c.fillText(text, w / 2, y);
      s.tex.update();
    }
  }
  /** Nelle arene il villaggio non c'è. */
  setVisible(on: boolean): void { for (const m of [...this.meshes, this.panes]) m.setEnabled(on); for (const s of this.signs) s.mesh.setEnabled(on); this.relics.setVisible(on); }
  update(day: number, dt = 0): void {
    const night = 1 - day, k = 0.35 + 0.65 * night;
    this.lit.emissiveColor.set(0.95 * k, 0.72 * k, 0.38 * k); this.glass.emissiveColor.set(0.1 + 0.85 * night, 0.12 + 0.5 * night, 0.13 + 0.12 * night);
    this.monument.update(day); this.relics.update(dt);
  }
}
interface SignLook { /** vuoto = lettere direttamente sulla pietra */ board: string; edge: string; ink: string }
/** Quota del soffitto della stazione. */
const H_CEIL = 3.4;
