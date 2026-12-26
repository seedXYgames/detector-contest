// Il villaggio permanente: stazione con emporio, officina e Club, magazzino, Hall of Fame, Dungeon, monumento e piazza.
import { glows } from './glow';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { ARCH, BEDS, BENCHES, CANOPY, CANOPY_POSTS, CLUB_TABLE, KIOSK, TYRES, COLUMNS, doorOf, DUNGEON, FURNITURE, HEARTH, KEEPER_AT, LAMPS, LOUNGE, MANHOLES, MUSEUM, PODIUM, PLANTERS, PARKING, PORCH, STATION, STORE_DESK, TOWERS, WAREHOUSE, WELL, WING, type KeeperId } from '../shared/world';
import { detectorParts } from './detectors';
import { probeParts } from './tools';
import { DETECTORS, PINPOINTERS } from '../shared/catalog';
import { Monument, PLAQUE } from './monument';
import { Geo, type V3 } from './geo';
import { t, type Key } from './i18n';
import { column, gable, gableWall, lathe, sash, slab, wall, type Hole, type RoofLook, type Sash } from './masonry';
import { homely } from './indoor';
import { airy } from './matter';
import { FLAG, Pennants } from './pennants';
import { Props, type Prop } from './props';
import { BUILD } from './realAssets';
import { SurfacePlugin } from './surface';
import lettering from './assets/fonts/cinzel.woff2?url';

const CREAM = 0xe9dcc0, TEAL = 0x2a6b72, COPPER = 0xb8733a, WOOD = 0x8a5f3c, DARK = 0x4a3426, HONEY = 0xe0a93f, STONE = 0x9a948a, ROOF = 0x94604e, PLASTER = 0xe6d6b8;
const KEEP = 0x99917f, SLATE = 0x5f6b70, SLATE_PLUM = 0x5c5566, OAK = 0x5a4030, BRICK = 0xa8674c, SOIL = 0x3d2a1c, BEAM = 0x553522, PARQUET = 0xb98a5a, MARBLE = 0xe2dccb, PALE = 0xf0ebdd, BARN = 0x5d7a70, PLANK = 0xb98d5e, COUNTER_RED = 0x9a4a3a, PLUM = 0x5a3d6b, WHITE = 0xf2ecdc, GOLD = 0xd8b04c, VELVET = 0x6d1f2c, GREEN = 0x2f4a3c;

/** Tinte degli arredi delle sale. */
export const HALL_TINTS = { MARBLE, PALE, BEAM, OAK, GOLD, VELVET, GREEN, PLANK, WHITE, HONEY };
/** Colore → materiale fotografico degli edifici. */
export const coated = (g: Geo): Geo => g.paint(BUILD.plank, TEAL, PLUM, COUNTER_RED, BARN, WHITE).paint(BUILD.log, WOOD, DARK, 0xd9b27a, 0xc79a62, COPPER).paint(BUILD.stone, STONE, KEEP, 0x7d7880).paint(BUILD.tile, ROOF).paint(BUILD.slate, SLATE, SLATE_PLUM)
      .paint(BUILD.plaster, CREAM, PLASTER).paint(BUILD.floor, PLANK).paint(BUILD.cloth, 0x8c3b3b, HONEY, VELVET, GREEN).paint(BUILD.door, OAK).paint(BUILD.brick, BRICK).paint(BUILD.ashlar, MARBLE, PALE).paint(BUILD.parquet, PARQUET).paint(BUILD.trim, BEAM);

export class Village {
  private signs: { mesh: Mesh; tex: DynamicTexture; key: Key; look: SignLook }[] = [];
  /** Materiali degli edifici: li usano anche gli allestimenti della Hall of Fame. */
  readonly stone: StandardMaterial; readonly lit: StandardMaterial; readonly glass: StandardMaterial; /** lampade e vetri delle sale: accesi a ogni ora */ readonly on: StandardMaterial; private warm: StandardMaterial; private flags: Pennants;
  readonly meshes: Mesh[] = [];

  constructor(private scene: Scene) {
    const mat = this.stone = airy('village', scene, 0.35); mat.specularColor.set(0.05, 0.05, 0.05); new SurfacePlugin(mat); homely(mat);
    const g = new Geo(11), lit = new Geo(3), glass = new Geo(4), on = new Geo(3), warm = new Geo(4); g.jit = 0.035;
    coated(g);
    const props: Prop[] = this.goods();
    this.station(g, lit, glass); this.warehouse(g, on, warm); this.museum(g, on, warm, props); this.wing(g, on, warm, props); this.dungeon(g, lit, props); this.square(g, lit, props);
    this.add(g.build('village', scene, mat));
    this.meshes.push(...new Props(scene, props).meshes);
    this.lit = new StandardMaterial('lit', scene); glows(this.lit, 1);
    this.lit.emissiveColor.set(0.95, 0.72, 0.38); this.lit.diffuseColor.set(0.3, 0.3, 0.3); this.lit.maxSimultaneousLights = 8;
    this.add(lit.build('windows', scene, this.lit));
    this.on = new StandardMaterial('hallLights', scene); glows(this.on, 1);
    this.on.emissiveColor.set(1, 0.8, 0.5); this.on.diffuseColor.set(0.3, 0.3, 0.3); this.on.maxSimultaneousLights = 8;
    this.add(on.build('hallLights', scene, this.on));
    // vetri: di giorno riflettono appena, la sera si scaldano della luce di dentro
    this.glass = new StandardMaterial('glass', scene);
    this.glass.alpha = 0.3; this.glass.specularColor.set(0.9, 0.9, 0.85); this.glass.specularPower = 90; this.glass.maxSimultaneousLights = 8; this.glass.backFaceCulling = false;
    const panes = glass.build('glass', scene, this.glass); panes.freezeWorldMatrix();
    this.warm = this.glass.clone('hallGlass'); this.warm.emissiveColor.set(0.85, 0.58, 0.28);
    const hallPanes = warm.build('hallGlass', scene, this.warm); hallPanes.freezeWorldMatrix(); this.panes = [panes, hallPanes];
    this.flags = new Pennants(scene); this.meshes.push(...this.flags.meshes);
    this.meshes.push(...new Monument(scene, mat).meshes);

    const wood: SignLook = { board: '#3a2418', edge: '#c8963f', ink: '#f3d58a' }, stone: SignLook = { board: '', edge: '', ink: '#7a5a1e' };
    this.sign('station', 0, 3.72, 6.28, 3.3, 0.6, 0, wood);
    this.sign('warehouse', -8, 2.94, WAREHOUSE.z1 + 0.13, 3.5, 0.52, Math.PI, wood);
    this.sign('museum', 11.25, 4.5, -8.42, 7.4, 0.56, Math.PI, stone);
    // ingressi delle due sale: ala sulla piazza, arco visto dalle due parti
    this.sign('seasonNow', (WING.x0 + WING.x1) / 2, 3.62, WING.z1 + 0.13, 4.6, 0.5, Math.PI, stone);
    this.sign('seasonNow', MUSEUM.x1 - 0.4, 3.3, ARCH.z, 2.1, 0.4, Math.PI / 2, wood); this.sign('seasonPast', WING.x0 + 0.1, 3.3, ARCH.z, 2.1, 0.4, -Math.PI / 2, wood);
    this.sign('dungeon', DUNGEON.x1 + 0.34, 3.86, -6, 2.9, 0.56, -Math.PI / 2, { board: '#241d1b', edge: '#8c6a3a', ink: '#e8c06a' });
    this.sign('tools', -5.4, 2.82, 17.6, 3.7, 0.5, 0, wood); this.sign('wear', 5.4, 2.82, 17.6, 3.7, 0.5, 0, wood);
    this.sign('ledger', 0, 2.6, 17.6, 3, 0.44, 0, wood);
    this.sign('smith', -8.62, 2.6, 10.2, 2.4, 0.44, -Math.PI / 2, wood); this.sign('club', 8.62, 2.62, 10.2, 2.4, 0.44, Math.PI / 2, wood);
    const engraved: SignLook = { board: '', edge: '', ink: '#e8c06a' };
    (['graalTitle', 'graalOf', 'graalYear'] as const).forEach((k, i) => this.sign(k, 0, PLAQUE.lines[i], PLAQUE.z, PLAQUE.w, PLAQUE.h, 0, engraved));
    // sul filo della tettoia, verso il prato e verso la piazza
    this.sign('caddyPark', CANOPY.x1 + 0.03, 3.62, 10.8, 2.6, 0.48, -Math.PI / 2, wood); this.sign('caddyPark', 11.7, 3.02, CANOPY_POSTS[0][1] - 0.13, 2.3, 0.42, 0, wood);
    this.relabel();
    const face = new FontFace('Cinzel', `url(${lettering})`, { weight: '800' });
    face.load().then((f) => { document.fonts.add(f); this.relabel(); }, () => undefined);
  }
  private panes!: Mesh[];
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
    for (const [x, c] of [[-5.4, TEAL], [5.4, COUNTER_RED]]) { this.desk(g, x, 15.5, 0, 5.2, 0.8, 0.85, c); this.dresser(g, x, 17.45, 5.4, c); }

    this.workbench(g, -8.2, 10.2);
    // angolo Club: bacheca, tavolo, sgabelli
    g.box(8.62, 1.75, 10.2, 0.08, 1, 2.4, 0xc79a62); for (let i = 0; i < 7; i++) g.box(8.56, 1.5 + (i % 3) * 0.26, 9.25 + i * 0.3, 0.02, 0.2, 0.2, [CREAM, HONEY, 0xc9584a][i % 3]);
    this.desk(g, 8.25, 10.2, Math.PI / 2, 2.3, 0.85, 0.905, PLUM);
    // leggio dell'inventario pubblico
    this.registry(g, lit);
    // tappeto e lampade
    g.box(0, 0.07, 12, 3, 0.02, 5.4, VELVET); g.box(0, 0.078, 12, 2.6, 0.02, 5, HONEY); g.box(0, 0.086, 12, 2.4, 0.02, 4.8, VELVET);
    this.lounge(g, lit); this.clubroom(g);
    for (const x of [-5, 5]) this.lantern(g, lit, x, 2.55, 12.5);
  }
  /** Angolo del catalogo del mese: grande libro aperto sul leggio, schedari ai lati, carta della valle e campionari alla parete. Chi legge guarda +z. */
  private registry(g: Geo, lit: Geo): void {
    const BRASS = 0xd39a4a, INK = 0x4a3b2c, WALL = 17.7;
    for (const [w, d, c, y] of [[2.9, 1.0, HONEY, 0.056], [2.76, 0.86, GREEN, 0.062], [2.4, 0.5, HONEY, 0.068], [2.34, 0.44, GREEN, 0.074]] as const) g.box(0, y, 16.2, w, 0.01, d, c);
    // schedari: dodici cassettini con targhetta e pomello, sotto un piano di quercia
    for (const s of [-1, 1]) {
      const x = s * 1.14, f = WALL - 0.42;
      g.box(x, 0.1, WALL - 0.2, 0.74, 0.1, 0.36, DARK); g.box(x, 0.54, WALL - 0.21, 0.8, 0.8, 0.4, OAK); g.box(x, 0.965, WALL - 0.225, 0.88, 0.05, 0.45, WOOD);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const dx = x + (j - 1) * 0.25, y = 0.24 + i * 0.195; g.box(dx, y, f, 0.225, 0.17, 0.03, WOOD); g.box(dx, y + 0.035, f - 0.018, 0.1, 0.045, 0.008, CREAM); g.sphere(dx, y - 0.035, f - 0.025, 0.014, 0.014, 0.014, BRASS, 8, 6); }
    }
    // parete: cornice, carta della valle al centro e un campionario di monete per lato
    const y0 = 1.06, y1 = 2.3, ym = (y0 + y1) / 2, z = WALL - 0.03;
    g.box(0, ym, z + 0.01, 3.06, y1 - y0, 0.04, OAK); for (const y of [y0, y1]) g.box(0, y, z - 0.02, 3.14, 0.07, 0.07, WOOD); for (const x of [-1.535, -0.76, 0.76, 1.535]) g.box(x, ym, z - 0.02, 0.07, y1 - y0, 0.07, WOOD);
    g.box(0, ym, z - 0.018, 1.36, 1.06, 0.012, CREAM);
    const m = z - 0.027, path = (l: [number, number][], w: number, c: number) => { for (let i = 1; i < l.length; i++) g.beam([l[i - 1][0], ym + l[i - 1][1], m], [l[i][0], ym + l[i][1], m], w, c, 0.004); };
    path([[-0.62, 0.3], [-0.4, 0.22], [-0.27, 0.05], [-0.08, -0.06], [0.05, -0.24], [0.3, -0.32], [0.62, -0.42]], 0.032, 0x5f93a6);
    path([[-0.6, -0.36], [-0.32, -0.3], [-0.05, 0.1], [0.24, 0.16], [0.6, 0.38]], 0.012, 0x9a6a3c); path([[-0.05, 0.1], [-0.12, 0.46]], 0.012, 0x9a6a3c); path([[0.24, 0.16], [0.42, -0.12], [0.6, -0.16]], 0.012, 0x9a6a3c);
    path([[-0.64, -0.49], [0.64, -0.49], [0.64, 0.49], [-0.64, 0.49], [-0.64, -0.49]], 0.012, INK);
    for (const [x, y] of [[-0.5, 0.02], [-0.44, 0.06], [-0.38, 0], [0.4, 0.05], [0.46, 0.1], [0.5, 0.02], [-0.42, -0.42], [0.1, 0.38], [0.17, 0.34], [0.24, 0.4]]) g.tri([x - 0.026, ym + y, m], [x + 0.026, ym + y, m], [x, ym + y + 0.07, m], 0x5d7a4a, [0, 0, -1]);
    for (const [x, y] of [[-0.05, 0.1], [0.24, 0.16], [-0.32, -0.3], [0.42, -0.12]]) g.cyl(x, ym + y, m - 0.012, 0.016, 0.016, 0.022, 0xb5333a, 'z', 12);
    for (const s of [-1, 1]) {
      g.box(s * 1.148, ym, z - 0.018, 0.68, 1.12, 0.012, s < 0 ? VELVET : GREEN);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = s * 1.148 + (j - 1) * 0.2, y = y1 - 0.2 - i * 0.26, r = 0.042 + ((i * 3 + j * 5) % 4) * 0.006; g.cyl(x, y, z - 0.032, r, r, 0.014, [GOLD, 0xc9d2d4, COPPER][(i + j * 2) % 3], 'z', 20); g.cyl(x, y, z - 0.04, r * 0.68, r * 0.68, 0.006, [HONEY, 0xaab4b8, 0x9a5a34][(i + j * 2) % 3], 'z', 16); g.box(x, y - 0.085, z - 0.026, 0.09, 0.024, 0.006, CREAM); }
    }
    // lume lungo sopra la carta
    for (const x of [-0.4, 0.4]) g.beam([x, y1, z - 0.03], [x, y1 + 0.03, z - 0.15], 0.018, BRASS); g.cyl(0, y1 + 0.03, z - 0.16, 0.03, 0.03, 1.1, BRASS, 'x', 14); lit.box(0, y1 + 0.004, z - 0.16, 1, 0.012, 0.03, 0xffe2a0);
    // leggio: piede tornito su tre zampe e piano inclinato verso chi legge
    const lz = 17.02; for (const a of [0.52, 2.62, 4.71]) g.beam([0, 0.2, lz], [Math.cos(a) * 0.27, 0.075, lz + Math.sin(a) * 0.2], 0.06, OAK, 0.07);
    lathe(g, 0, lz, [[0.07, 0.14], [0.1, 0.2], [0.05, 0.27], [0.045, 0.45], [0.08, 0.55], [0.085, 0.62], [0.05, 0.7], [0.045, 0.86], [0.12, 0.95], [0.12, 0.99]], OAK, 24); lathe(g, 0, lz, [[0.089, 0.57], [0.093, 0.585], [0.089, 0.6]], BRASS, 24);
    g.push().tr(0, 1.06, lz).rx(-0.42);
    g.box(0, 0, 0, 1.2, 0.045, 0.7, WOOD); g.box(0, 0.035, -0.335, 1.2, 0.05, 0.03, OAK); for (const s of [-1, 1]) g.box(s * 0.59, 0.012, 0, 0.03, 0.04, 0.7, OAK);
    g.box(0, 0.032, 0.015, 1.02, 0.018, 0.62, VELVET);
    // pagine che si inarcano dal dorso al taglio, con righe scritte, capilettera e due figure
    const n = 10, W = 0.48, D = 0.285, high = (t: number) => 0.05 + 0.045 * Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.06 + t * 0.8))));
    for (const s of [-1, 1]) {
      const strip = (t0: number, t1: number, za: number, zb: number, up: number, hex: number) => { const x0 = s * W * t0, x1 = s * W * t1, a = high(t0) + up, b = high(t1) + up; g.quad([x0, a, za], [x1, b, za], [x1, b, zb], [x0, a, zb], hex, [0, 1, 0]); };
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n; strip(a, b, 0.015 - D, 0.015 + D, 0, 0xf3e7cc);
        for (const e of [-1, 1]) g.quad([s * W * a, 0.041, 0.015 + e * D], [s * W * b, 0.041, 0.015 + e * D], [s * W * b, high(b), 0.015 + e * D], [s * W * a, high(a), 0.015 + e * D], CREAM, [0, 0, e]);
        if (i > 0 && i < n - 1) for (let k = 0; k < 9; k++) { const q = 0.225 - k * 0.052, figure = k > 1 && k < 6 && (s < 0 ? i > 4 : i < 5); if (!figure && !(k === 8 && i > 4)) strip(a, b, q - 0.008, q + 0.008, 0.0015, INK); }
      }
      g.quad([s * W, 0.041, 0.015 - D], [s * W, 0.041, 0.015 + D], [s * W, high(1), 0.015 + D], [s * W, high(1), 0.015 - D], CREAM, [s, 0, 0]);
      const t = s < 0 ? 0.68 : 0.3; g.cyl(s * W * t, high(t) + 0.001, 0.045, 0.062, 0.062, 0.008, s < 0 ? GOLD : COPPER, 'y', 28); g.cyl(s * W * t, high(t) + 0.005, 0.045, 0.045, 0.045, 0.006, s < 0 ? HONEY : 0x9a5a34, 'y', 24);
    }
    g.beam([0.012, high(0) + 0.004, 0.29], [0.012, high(0) + 0.004, -0.27], 0.016, 0xb5333a, 0.004); g.beam([0.012, high(0) + 0.004, -0.27], [0.03, 0.03, -0.37], 0.016, 0xb5333a, 0.004);
    g.pop();
  }
  /** Bancone da bottega: zoccolo, specchiature smussate, lesene con mensole, dentelli, piano dal bordo tondo e poggiapiedi d'ottone. Il davanti guarda -z; `h` = altezza del piano. */
  private desk(g: Geo, x: number, z: number, turn: number, w: number, d: number, h: number, hex: number): void {
    const f = -d / 2, LIGHT = 0xd9b27a, EDGE = 0xb98a55, BRASS = 0xd39a4a, n = Math.max(2, Math.round(w / 1.05)), bay = (w - 0.2) / n, y0 = 0.24, y1 = h - 0.17, ym = (y0 + y1) / 2, tall = y1 - y0;
    g.push().tr(x, 0, z).ry(turn);
    g.box(0, 0.09, 0.03, w - 0.14, 0.14, d - 0.16, DARK); g.box(0, h / 2 + 0.04, 0.02, w - 0.1, h - 0.16, d - 0.1, hex);
    // zoccolo sagomato tutto attorno
    g.box(0, 0.17, 0, w - 0.02, 0.09, d - 0.02, BEAM); g.cyl(0, 0.225, f + 0.035, 0.022, 0.022, w - 0.06, BEAM, 'x', 10); for (const s of [-1, 1]) g.cyl(s * (w / 2 - 0.035), 0.225, 0, 0.022, 0.022, d - 0.06, BEAM, 'z', 10);
    const panel = (px: number, pw: number) => {
      // cornice e pannello a punta di diamante
      for (const s of [-1, 1]) { g.box(px + (s * (pw - 0.05)) / 2, ym, f + 0.035, 0.05, tall, 0.05, BEAM); g.box(px, ym + (s * (tall - 0.05)) / 2, f + 0.035, pw, 0.05, 0.05, BEAM); }
      g.push().tr(px, ym, f + 0.052).rx(-Math.PI / 2); g.frustum(0, 0, 0, pw - 0.14, tall - 0.14, 0.032, pw - 0.26, tall - 0.26, hex); g.pop();
    };
    for (let i = 0; i < n; i++) panel(-w / 2 + 0.1 + bay * (i + 0.5), bay - 0.17);
    for (let i = 0; i <= n; i++) {
      const px = Math.max(-w / 2 + 0.085, Math.min(w / 2 - 0.085, -w / 2 + 0.1 + bay * i));
      g.box(px, ym, f + 0.02, 0.13, tall + 0.04, 0.06, WOOD); for (const k of [-1, 0, 1]) g.cyl(px + k * 0.034, ym - 0.01, f - 0.01, 0.011, 0.011, tall - 0.12, LIGHT, 'y', 8);
      g.box(px, y0 + 0.02, f + 0.005, 0.15, 0.06, 0.07, WOOD);
      // mensola che regge lo sbalzo
      g.box(px, h - 0.1, f - 0.03, 0.11, 0.09, 0.12, WOOD); g.cyl(px, h - 0.165, f - 0.01, 0.04, 0.04, 0.1, WOOD, 'x', 12); g.cyl(px, h - 0.13, f - 0.055, 0.026, 0.026, 0.112, LIGHT, 'x', 12);
    }
    for (const s of [-1, 1]) { g.push().tr(s * (w / 2 - 0.045), ym, 0).rz(-s * Math.PI / 2); g.frustum(0, 0, 0, tall - 0.1, d - 0.26, 0.035, tall - 0.22, d - 0.4, hex); g.pop(); }
    // fregio con dentelli
    g.box(0, h - 0.1, 0, w - 0.03, 0.07, d - 0.03, BEAM); for (let i = 0, m = Math.floor((w - 0.2) / 0.11); i < m; i++) g.box(-w / 2 + 0.12 + ((w - 0.24) * i) / (m - 1), h - 0.088, f + 0.005, 0.05, 0.036, 0.03, LIGHT);
    // piano: listello, tavola, bordo tondo
    g.box(0, h - 0.058, -0.02, w + 0.1, 0.02, d + 0.1, WOOD); g.box(0, h - 0.025, -0.02, w + 0.14, 0.05, d + 0.12, LIGHT);
    const e = f - 0.08, b = d / 2 + 0.04; g.cyl(0, h - 0.025, e, 0.025, 0.025, w + 0.14, EDGE, 'x', 12); for (const s of [-1, 1]) { g.cyl(s * (w / 2 + 0.07), h - 0.025, (e + b) / 2, 0.025, 0.025, b - e, EDGE, 'z', 12); g.sphere(s * (w / 2 + 0.07), h - 0.025, e, 0.025, 0.025, 0.025, EDGE, 10, 8); }
    // poggiapiedi
    g.cyl(0, 0.17, f - 0.1, 0.018, 0.018, w - 0.3, BRASS, 'x', 12); for (const s of [-1, 1]) g.sphere(s * (w / 2 - 0.15), 0.17, f - 0.1, 0.03, 0.03, 0.03, BRASS, 12, 8);
    for (let i = 0; i <= n; i++) { const px = -w / 2 + 0.22 + ((w - 0.44) * i) / n; g.beam([px, 0.17, f - 0.1], [px, 0.17, f + 0.02], 0.022, BRASS); g.cyl(px, 0.17, f - 0.1, 0.027, 0.027, 0.035, BRASS, 'x', 12); }
    g.pop();
  }
  /** Mobile dietro al banco: ante sotto, tre ripiani con schienale, fianchi e cimasa. */
  private dresser(g: Geo, x: number, z: number, w: number, hex: number): void {
    const LIGHT = 0xd9b27a, f = z - 0.21, n = 6, bay = (w - 0.1) / n;
    g.box(x, 0.06, z + 0.02, w - 0.1, 0.12, 0.38, DARK); g.box(x, 0.56, z + 0.02, w - 0.06, 0.92, 0.42, hex); g.box(x, 1.72, z + 0.235, w - 0.06, 1.34, 0.03, hex);
    for (let i = 0; i < n; i++) {
      const px = x - w / 2 + 0.05 + bay * (i + 0.5), pw = bay - 0.05;
      for (const s of [-1, 1]) { g.box(px + (s * (pw - 0.06)) / 2, 0.55, f + 0.01, 0.06, 0.82, 0.03, WOOD); g.box(px, 0.55 + s * 0.38, f + 0.01, pw, 0.06, 0.03, WOOD); }
      g.push().tr(px, 0.55, f + 0.018).rx(-Math.PI / 2); g.frustum(0, 0, 0, pw - 0.14, 0.68, 0.022, pw - 0.26, 0.56, hex); g.pop();
      g.sphere(px + (i % 2 ? -1 : 1) * (pw / 2 - 0.03), 0.62, f - 0.022, 0.02, 0.02, 0.02, 0xd39a4a, 10, 8);
    }
    for (const y of [1.05, 1.75, 2.35]) { g.box(x, y, z, w, 0.06, 0.5, WOOD); g.cyl(x, y, z - 0.25, 0.03, 0.03, w, 0xb98a55, 'x', 10); }
    for (const s of [-1, 1]) { g.box(x + s * (w / 2 - 0.03), 1.24, z + 0.02, 0.07, 2.3, 0.46, WOOD); g.box(x + s * (w / 2 - 0.03), 2.4, z, 0.13, 0.07, 0.54, LIGHT); }
    // mensoline sagomate sotto i ripiani
    for (const y of [1.72, 2.32]) for (let i = 1; i < n; i += 1) { const px = x - w / 2 + 0.05 + bay * i; g.box(px, y - 0.05, z + 0.12, 0.035, 0.05, 0.2, LIGHT); g.box(px, y - 0.1, z + 0.17, 0.035, 0.06, 0.1, LIGHT); }
  }
  /** Banco da lavoro dell'officina: gambe grosse, tavole spesse, cassetti e un ripiano con i ferri. */
  private workbench(g: Geo, x: number, z: number): void {
    const LIGHT = 0xc79a62, IRON = 0x3a3a3c, L = 2.4, D = 0.86;
    for (const a of [-1, 1]) for (const b of [-1, 0, 1]) { g.box(x + a * (D / 2 - 0.09), 0.4, z + b * (L / 2 - 0.12), 0.13, 0.8, 0.14, WOOD); g.box(x + a * (D / 2 - 0.09), 0.05, z + b * (L / 2 - 0.12), 0.16, 0.1, 0.17, DARK); }
    for (let i = 0; i < 5; i++) g.box(x - 0.4 + i * 0.2, 0.862, z, 0.192, 0.086, L + 0.08 - (i % 2) * 0.02, i % 2 ? WOOD : LIGHT);
    g.box(x, 0.8, z, D - 0.08, 0.05, L - 0.02, DARK);
    for (const b of [-1, 1]) { g.box(x, 0.68, z + b * (L / 2 - 0.12), D - 0.2, 0.18, 0.05, WOOD); g.beam([x - 0.3, 0.12, z + b * (L / 2 - 0.12)], [x + 0.3, 0.6, z + b * (L / 2 - 0.12)], 0.05, WOOD, 0.07); }
    // tre cassetti
    g.box(x + 0.1, 0.69, z, D - 0.34, 0.2, L - 0.3, DARK);
    for (const k of [-1, 0, 1]) { const q = z + k * 0.72; g.box(x + D / 2 - 0.06, 0.69, q, 0.04, 0.17, 0.66, LIGHT); g.box(x + D / 2 - 0.045, 0.69, q, 0.03, 0.11, 0.58, WOOD); for (const s of [-1, 1]) g.box(x + D / 2 - 0.015, 0.69, q + s * 0.07, 0.03, 0.02, 0.02, IRON); g.cyl(x + D / 2, 0.69, q, 0.01, 0.01, 0.18, IRON, 'z', 8); }
    // piastre d'angolo e bulloni
    for (const b of [-1, 1]) { g.box(x + D / 2 + 0.068, 0.862, z + b * (L / 2 - 0.04), 0.012, 0.09, 0.16, IRON); for (const k of [-0.05, 0.05]) g.sphere(x + D / 2 + 0.076, 0.862, z + b * (L / 2 - 0.04) + k, 0.012, 0.012, 0.012, 0xaab4b8, 8, 6); }
    // ripiano basso: incudinella, latte, barre
    for (let i = 0; i < 4; i++) g.box(x - 0.27 + i * 0.18, 0.2, z, 0.17, 0.035, L - 0.3, i % 2 ? LIGHT : WOOD);
    for (const [dz, r, h, c] of [[-0.85, 0.1, 0.22, 0x9a4a3a], [-0.6, 0.085, 0.18, TEAL], [0.2, 0.11, 0.16, 0xc79a3c]]) { g.cyl(x + 0.12, 0.22 + h / 2, z + dz, r, r, h, c, 'y', 18); g.cyl(x + 0.12, 0.225 + h, z + dz, r + 0.006, r + 0.006, 0.014, 0xaab4b8, 'y', 18); }
    for (let i = 0; i < 5; i++) g.cyl(x - 0.2 + i * 0.05, 0.245 + (i % 2) * 0.04, z - 0.1, 0.022, 0.022, 1.7, i % 2 ? IRON : 0x8a4a2c, 'z', 10);
    g.box(x + 0.1, 0.3, z + 0.75, 0.34, 0.16, 0.44, 0x9a4a3a); g.box(x + 0.1, 0.39, z + 0.75, 0.36, 0.03, 0.46, IRON);
  }
  /** Salotto davanti al camino: tappeto ovale a fasce con le frange, lampada a stelo, quadri e mensola. I mobili sono in FURNITURE. */
  private lounge(g: Geo, lit: Geo): void {
    const { x, z, rx, rz } = LOUNGE, n = 56;
    [[1, GREEN], [0.93, HONEY], [0.87, GREEN], [0.62, VELVET], [0.57, HONEY], [0.52, VELVET], [0.2, HONEY]].forEach(([k, c], i) => {
      const y = 0.055 + (i + 1) * 0.0035, p = (a: number): V3 => [x + Math.cos(a) * rx * k, y, z + Math.sin(a) * rz * k];
      for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, b = ((j + 1) / n) * Math.PI * 2; g.tri([x, y, z], p(a), p(b), c, [0, 1, 0]); if (!i) { const q = p(a), o: V3 = [x + Math.cos(a) * (rx + 0.07), 0.052, z + Math.sin(a) * (rz + 0.07)]; g.beam([q[0], 0.054, q[2]], o, 0.014, CREAM); } }
    });
    // lampada a stelo accanto al divano
    const [lx, lz] = LOUNGE.lamp;
    lathe(g, lx, lz, [[0.15, 0.05], [0.15, 0.08], [0.05, 0.11], [0.018, 0.16], [0.018, 0.7], [0.032, 0.74], [0.018, 0.78], [0.018, 1.4], [0.04, 1.43], [0, 1.46]], 0xd39a4a, 16);
    lathe(g, lx, lz, [[0.225, 1.36], [0.13, 1.66], [0.122, 1.66], [0.215, 1.36]], CREAM, 24); lathe(g, lx, lz, [[0.23, 1.35], [0.23, 1.375]], VELVET, 24); lathe(g, lx, lz, [[0.134, 1.65], [0.134, 1.67]], VELVET, 24); lit.sphere(lx, 1.48, lz, 0.055, 0.07, 0.055, 0xffe2a0);
  }
  /** Salotto dei Club: tappeto viola, tavolo tondo, stendardo e credenza con le coppe, festoni di bandierine sotto le travi. Le poltrone sono in FURNITURE. */
  private clubroom(g: Geo): void {
    const { x, z, r } = CLUB_TABLE;
    for (const [w, d, c, y] of [[3.7, 3.9, HONEY, 0.06], [3.5, 3.7, PLUM, 0.066], [3.0, 3.2, HONEY, 0.072], [2.9, 3.1, PLUM, 0.078]]) g.box(x + 0.1, y - 0.005, z, w, 0.012, d, c);
    // tavolo: piede tornito e piano di panno con bordo d'ottone
    lathe(g, x, z, [[0.34, 0.08], [0.34, 0.12], [0.2, 0.17], [0.08, 0.24], [0.07, 0.42], [0.11, 0.5], [0.16, 0.56], [0.3, 0.6]], OAK, 24);
    g.cyl(x, 0.625, z, r, r, 0.05, OAK, 'y', 36); g.cyl(x, 0.654, z, r - 0.05, r - 0.05, 0.012, GOLD, 'y', 36); g.cyl(x, 0.662, z, r - 0.065, r - 0.065, 0.01, GREEN, 'y', 36);
    // due segnaposto e una bandierina di squadra sul panno
    for (const [a, c] of [[0.6, 0xb5333a], [2.2, 0x2f6f9a], [4.1, HONEY]] as const) { const px = x + Math.cos(a) * 0.36, pz = z + Math.sin(a) * 0.36; lathe(g, px, pz, [[0.03, 0.667], [0.03, 0.675], [0.008, 0.685], [0.008, 0.83], [0, 0.84]], GOLD, 10); g.tri([px, 0.83, pz], [px, 0.765, pz], [px + 0.1, 0.798, pz], c, [0, 0, -1]); g.tri([px, 0.83, pz + 0.001], [px, 0.765, pz + 0.001], [px + 0.1, 0.798, pz + 0.001], c, [0, 0, 1]); }
    // credenza sotto lo stendardo, fra le due finestre
    const cx = 5.83, cz = 8.55, f = cz + 0.2;
    g.box(cx, 0.09, cz, 0.94, 0.1, 0.36, DARK); g.box(cx, 0.48, cz, 1.0, 0.7, 0.4, PLUM); g.box(cx, 0.855, cz, 1.06, 0.05, 0.46, OAK);
    for (const s of [-1, 1]) { g.box(cx + s * 0.245, 0.48, f + 0.008, 0.44, 0.6, 0.02, OAK); g.box(cx + s * 0.245, 0.48, f + 0.02, 0.32, 0.48, 0.02, PLUM); g.sphere(cx + s * 0.06, 0.5, f + 0.035, 0.018, 0.018, 0.018, GOLD, 10, 8); }
    for (const [dx, k, c] of [[0, 1.25, GOLD], [-0.32, 0.95, 0xc9d2d4], [0.32, 0.85, COPPER]] as const) {
      const at = (p: [number, number][]) => lathe(g, cx + dx, cz, p.map(([a, b]): [number, number] => [a * k, 0.88 + b * k]), c, 20);
      at([[0.07, 0], [0.07, 0.03], [0.05, 0.04], [0.015, 0.06], [0.015, 0.11], [0.03, 0.125], [0.07, 0.17], [0.085, 0.25], [0.09, 0.26], [0.08, 0.255], [0.05, 0.17], [0, 0.15]]);
      for (const s of [-1, 1]) { g.push().tr(cx + dx + s * 0.095 * k, 0.88 + 0.205 * k, cz); g.ring(0, 0, 0, 0.032 * k, 0.012 * k, c, 12); g.pop(); }
    }
    // stendardo: asta, telo viola orlato d'oro e scudo con due metal detector incrociati
    const b = 8.36; g.cyl(cx, 2.98, b + 0.02, 0.022, 0.022, 0.86, GOLD, 'x', 12); for (const s of [-1, 1]) g.sphere(cx + s * 0.44, 2.98, b + 0.02, 0.035, 0.035, 0.035, GOLD, 10, 8);
    for (const [w, y0, tip, d, c] of [[0.72, 1.62, 1.44, 0, GOLD], [0.64, 1.68, 1.52, 0.006, PLUM]] as const) { const q = b + 0.012 + d; g.quad([cx - w / 2, 2.96, q], [cx + w / 2, 2.96, q], [cx + w / 2, y0, q], [cx - w / 2, y0, q], c, [0, 0, 1]); for (const s of [-1, 1]) g.tri([cx + s * w / 2, y0, q], [cx, y0, q], [cx + s * w / 4, tip, q], c, [0, 0, 1]); }
    g.cyl(cx, 2.36, b + 0.03, 0.2, 0.2, 0.02, GOLD, 'z', 32); g.cyl(cx, 2.36, b + 0.042, 0.17, 0.17, 0.014, VELVET, 'z', 32);
    for (const s of [-1, 1]) { g.beam([cx - s * 0.1, 2.25, b + 0.056 + (s > 0 ? 0 : 0.012)], [cx + s * 0.1, 2.47, b + 0.056 + (s > 0 ? 0 : 0.012)], 0.018, GOLD, 0.01); g.cyl(cx - s * 0.1, 2.25, b + 0.056 + (s > 0 ? 0 : 0.012), 0.035, 0.035, 0.01, GOLD, 'z', 16); }
    // festoni
    for (const q of [9.0, 11.62]) {
      const x0 = 2.9, x1 = 8.55, n = 15, y = (t: number) => 3.12 - 0.3 * 4 * t * (1 - t), px = (t: number) => x0 + (x1 - x0) * t;
      for (let i = 0; i < n; i++) {
        const a = i / n, c = (i + 1) / n, hex = [PLUM, HONEY, CREAM, 0xb5333a][i % 4]; g.beam([px(a), y(a), q], [px(c), y(c), q], 0.012, CREAM);
        const m = (a + c) / 2, w = 0.12; for (const s of [-1, 1]) g.tri([px(m) - w, y(m) - 0.008, q + s * 0.004], [px(m) + w, y(m) - 0.008, q + s * 0.004], [px(m), y(m) - 0.25, q + s * 0.004], hex, [0, 0, s]);
      }
    }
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
    this.desk(g, bx, bz, Math.PI, bw, b.z1 - b.z0, 0.91, BARN);
    for (const z of [z0 + 1.6, cz, z1 - 1.6]) { g.box(cx, H + 0.1, z, x1 - x0 - 0.3, 0.2, 0.2, BEAM); g.box(cx, (H + peak) / 2, z, 0.16, peak - H - 0.3, 0.16, BEAM); for (const s of [-1, 1]) g.beam([cx + s * 2.2, H + 0.2, z], [cx, peak - 0.7, z], 0.12, BEAM, 0.14); }
    this.lantern(g, lit, cx, 2.5, cz + 0.2);
  }

  /** Hall of Fame: pronao con quattro colonne, sala di marmo e parquet, teche illuminate lungo le pareti. */
  private museum(g: Geo, lit: Geo, glass: Geo, props: Prop[]): void {
    const { x0, x1, z0, z1 } = MUSEUM, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 4.2, T = 0.3, d = doorOf(MUSEUM), porch = -8.5;
    g.box(cx, 0.015, cz, x1 - x0, 0.06, z1 - z0, PARQUET); g.box(cx, 0.03, (z1 + porch) / 2 - 0.1, x1 - x0 + 0.3, 0.06, porch - z1 + 0.5, MARBLE); g.box(cx, 0.015, porch + 0.35, x1 - x0 + 0.9, 0.03, 0.7, MARBLE);
    const door: Hole = { c: cx, w: d * 2, y0: 0, y1: 3.15 }, front: Hole[] = [-1, 1].map((s) => ({ c: cx + s * 3.85, w: 1.45, y0: 1.2, y1: 3.1 }));
    wall(g, 'x', z1 - T / 2, x0, x1, 0, H + 0.6, T, MARBLE, [door, ...front]); wall(g, 'x', z0 + T / 2, x0, x1, 0, H + 0.6, T, MARBLE);
    const east = [{ c: ARCH.z, w: ARCH.half * 2, y0: 0, y1: ARCH.h }];
    wall(g, 'z', x0 + T / 2, z0 + T, z1 - T, 0, H + 0.6, T, MARBLE); wall(g, 'z', x1 - T / 2, z0 + T, z1 - T, 0, H + 0.6, T, MARBLE, east);
    const look: Sash = { frame: WHITE, sill: PALE };
    for (const h of front) sash(g, glass, h.c, z1, 0, { ...h, c: 0 }, T, look, 2, 4);
    // riquadri ciechi sul fianco: dentro, quella parete è delle teche
    const bay = (z1 - z0 - 0.6) / 4;
    for (const z of [0, 1, 2, 3].map((k) => z1 - 0.3 - (k + 0.5) * bay)) { g.box(x0, 2.35, z, 0.1, 2.6, 1.9, PALE); g.box(x0 - 0.02, 2.35, z, 0.1, 2.3, 1.6, MARBLE); }
    // zoccolo, lesene, cornicione
    for (const s of [-1, 1]) {
      // sul fianco destro il muro è libero solo oltre l'ala
      const x = s < 0 ? x0 : x1, end = s < 0 ? z1 + 0.08 : WING.z0;
      g.box(x, 0.3, (z0 - 0.08 + end) / 2, 0.16, 0.6, end - z0 + 0.08, PALE); g.box(cx + s * 3.9, 0.3, z1, 4.7, 0.6, 0.16, PALE);
      for (const z of s < 0 ? [0, 1, 2, 3, 4].map((k) => z1 - 0.3 - k * bay) : [WING.z0 - 0.45, (WING.z0 - 0.45 + z0 + 0.3) / 2, z0 + 0.3]) { g.box(x, 2.3, z, 0.18, 3.7, 0.55, PALE); g.box(x, 4.08, z, 0.26, 0.16, 0.66, PALE); }
    }
    g.box(cx, 0.3, z0, x1 - x0 + 0.16, 0.6, 0.16, PALE);
    // portale
    this.portal(g, cx, z1, d);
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
    for (let i = 0; i < Math.ceil((porch - z0 + 0.45) / 0.37); i++) g.cyl(cx, peak + 0.02, porch + 0.1 - i * 0.37, 0.1, 0.12, 0.4, SLATE_PLUM, 'z', 8);
    // stemma nel timpano: medaglione d'oro fra due metal detector
    g.cyl(cx, 5.85, porch - 0.17, 0.5, 0.5, 0.1, PALE, 'z', 28); g.cyl(cx, 5.85, porch - 0.13, 0.4, 0.4, 0.1, GOLD, 'z', 28); g.cyl(cx, 5.85, porch - 0.09, 0.27, 0.27, 0.08, PALE, 'z', 24); g.cyl(cx, 5.85, porch - 0.06, 0.18, 0.18, 0.08, GOLD, 'z', 6);
    for (const s of [-1, 1]) props.push({ model: 'metal_detector', x: cx + s * 1.5, y: 5.12, z: porch - 0.12, yaw: s * 1.5708, scale: [0.6, 1, 1] });

    // sala: pareti rivestite, cornice, soffitto a cassettoni con lucernario
    const panel = (x: number, z: number, sx: number, sz: number) => { const X = sx < 0.1, a = X ? 0.05 : sx, b = X ? sz : 0.05; g.box(x, 0.5, z, a, 0.92, b, BEAM); g.box(x, 1.8, z, X ? 0.03 : sx, 1.66, X ? sz : 0.03, GREEN); g.box(x, 0.98, z, X ? 0.09 : sx, 0.07, X ? sz : 0.09, BEAM); g.box(x, 2.66, z, X ? 0.08 : sx, 0.07, X ? sz : 0.08, GOLD); };
    const jamb = ARCH.z - ARCH.half - 0.1;
    panel(x0 + T + 0.02, cz, 0, z1 - z0 - 0.62); panel(x1 - T - 0.02, (z0 + T + jamb) / 2, 0, jamb - z0 - T);
    this.arch(g);
    panel(cx, z0 + T + 0.02, x1 - x0 - 0.62, 0);
    g.box(cx, H + 0.06, cz, x1 - x0 - 0.5, 0.1, z1 - z0 - 0.5, PALE);
    for (let i = 0; i <= 5; i++) g.box(x0 + 0.4 + ((x1 - x0 - 0.8) * i) / 5, H - 0.06, cz, 0.22, 0.18, z1 - z0 - 0.6, BEAM); for (let i = 0; i <= 6; i++) g.box(cx, H - 0.055, z0 + 0.4 + ((z1 - z0 - 0.8) * i) / 6, x1 - x0 - 0.6, 0.16, 0.22, BEAM);
    // lucernari fra una trave e l'altra
    for (const k of [1, 2, 3, 4]) lit.box(cx, H, z0 + 0.4 + ((z1 - z0 - 0.8) * (k + 0.5)) / 6, 1.9, 0.03, 1.7, 0xfff0cc);
    // tappeto dalla soglia al podio: comincia oltre il marmo e gli sta sopra, altrimenti i due piani sfarfallano
    const pz = PODIUM[0].z, round = 2.3, rz = pz + 0.55, a0 = -11.05, a1 = rz + 1.95, run = a0 - a1, mid = (a0 + a1) / 2;
    g.box(cx, 0.06, mid, 2.6, 0.03, run, VELVET); for (const s of [-1, 1]) g.box(cx + s * 1.2, 0.068, mid, 0.07, 0.03, run, GOLD);
    g.cyl(cx, 0.072, rz, round, round, 0.03, GOLD, 'y', 56); g.cyl(cx, 0.08, rz, round - 0.09, round - 0.09, 0.03, VELVET, 'y', 56);
    // cordoni ai due lati, aperti davanti
    for (const s of [-1, 1]) {
      const at = (k: number): [number, number] => { const a = (-15 + 35 * k) * (Math.PI / 180); return [cx + s * Math.cos(a) * 2.15, rz + Math.sin(a) * 2.15]; };
      for (let k = 0; k < 3; k++) {
        const [px, qz] = at(k); lathe(g, px, qz, [[0.13, 0.05], [0.13, 0.1], [0.025, 0.14], [0.025, 0.86], [0.05, 0.9], [0, 0.96]], GOLD, 12); if (k === 2) break;
        const [ex, ez] = at(k + 1), y = (q: number) => 0.84 - 0.24 * Math.sin(q * Math.PI);
        for (let i = 0; i < 8; i++) { const a = i / 8, b = (i + 1) / 8; g.beam([px + (ex - px) * a, y(a), qz + (ez - qz) * a], [px + (ex - px) * b, y(b), qz + (ez - qz) * b], 0.028, VELVET); }
      }
    }
    // drappo di velluto in fondo, dietro al podio
    for (let i = 0; i < 58; i++) g.cyl(cx - 4.1 + i * (8.2 / 57), 1.56, z0 + T + 0.13, 0.085, 0.085, 3.0, VELVET, 'y', 10);
    g.cyl(cx, 3.09, z0 + T + 0.13, 0.045, 0.045, 8.5, GOLD, 'x', 12); for (const s of [-1, 1]) g.sphere(cx + s * 4.27, 3.09, z0 + T + 0.13, 0.09, 0.09, 0.09, GOLD, 12, 8);
    g.box(cx, 0.09, pz, 3.75, 0.1, 1.3, PALE);
    for (const { x, z, h } of PODIUM) { g.box(x, h / 2, z, 1.02, h, 0.92, MARBLE); g.box(x, h - 0.02, z, 1.1, 0.09, 1.0, PALE); g.box(x, h + 0.028, z, 1.02, 0.02, 0.92, GOLD); }
    const hang = (model: string, x: number, y: number, z: number, yaw: number, scale: number) => props.push({ model, x, y, z, yaw, scale });
    // quattro lampadari ai lati, così il titolo in fondo resta libero
    for (const x of [cx - 2.9, cx + 2.9]) for (const z of [-14.2, -19.4]) { hang('lantern_chandelier_01', x, 3.05, z, 0.3, 1.15); lit.sphere(x, 3.35, z, 0.07, 0.1, 0.07, 0xffe2a0); }
  }

  /** Portale di pietra con i battenti di quercia aperti verso l'interno; `d` = metà della luce. */
  private portal(g: Geo, cx: number, z1: number, d: number): void {
    for (const s of [-1, 1]) { g.box(cx + s * (d + 0.14), 1.58, z1 + 0.04, 0.3, 3.16, 0.24, PALE); g.box(cx + s * (d - 0.06), 1.55, z1 - 0.62, 0.07, 3.05, 0.95, BEAM); for (const y of [0.55, 1.55, 2.5]) g.box(cx + s * (d - 0.1), y, z1 - 0.62, 0.05, 0.72, 0.7, OAK); g.sphere(cx + s * (d - 0.17), 1.2, z1 - 0.98, 0.05, 0.05, 0.05, GOLD, 8, 6); }
    g.box(cx, 3.28, z1 + 0.04, d * 2 + 0.62, 0.26, 0.24, PALE); g.box(cx, 3.46, z1 + 0.09, d * 2 + 0.9, 0.1, 0.36, PALE);
  }
  /** Arco fra le due sale: stipiti, architrave e soglia di marmo. */
  private arch(g: Geo): void {
    const { z, half, h } = ARCH, x = MUSEUM.x1 - 0.15;
    for (const s of [-1, 1]) g.box(x, h / 2, z + s * (half + 0.02), 0.44, h, 0.14, PALE);
    g.box(x, h + 0.06, z, 0.44, 0.2, half * 2 + 0.3, PALE); g.box(x, 0.045, z, 0.6, 0.05, half * 2, MARBLE);
  }

  /** Ala della season in corso: sala bassa di marmo addossata alla Hall of Fame. Le pareti di fondo e di destra sono per le tavole. */
  private wing(g: Geo, lit: Geo, glass: Geo, props: Prop[]): void {
    const { x0, x1, z0, z1 } = WING, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 4.2, T = 0.3, d = doorOf(WING), lip = MUSEUM.z1;
    g.box(cx, 0.015, cz, x1 - x0, 0.06, z1 - z0, PARQUET); g.box(cx, 0.02, z1 + 0.45, d * 2 + 1.2, 0.05, 0.9, MARBLE);
    const front: Hole[] = [-1, 1].map((s) => ({ c: cx + s * 2.72, w: 1.4, y0: 1.2, y1: 3 }));
    wall(g, 'x', z1 - T / 2, x0, x1, 0, H + 0.4, T, MARBLE, [{ c: cx, w: d * 2, y0: 0, y1: 3.15 }, ...front]); wall(g, 'x', z0 + T / 2, x0, x1, 0, H + 0.4, T, MARBLE);
    wall(g, 'z', x1 - T / 2, z0 + T, z1 - T, 0, H + 0.4, T, MARBLE); wall(g, 'z', x0 + T / 2, lip, z1 - T, 0, H + 0.4, T, MARBLE);
    for (const h of front) sash(g, glass, h.c, z1, 0, { ...h, c: 0 }, T, { frame: WHITE, sill: PALE }, 2, 4);
    // zoccolo, lesene, cornicione e tetto basso
    g.box(x1, 0.3, cz, 0.16, 0.6, z1 - z0 + 0.16, PALE); g.box(cx, 0.3, z0, x1 - x0 + 0.16, 0.6, 0.16, PALE); g.box(x0, 0.3, (lip + z1) / 2, 0.16, 0.6, z1 - lip, PALE);
    for (const s of [-1, 1]) g.box(cx + s * ((x1 - x0) / 4 + d / 2 + 0.105), 0.3, z1, (x1 - x0) / 2 - d - 0.05, 0.6, 0.16, PALE);
    for (const z of [0, 1, 2, 3].map((k) => z0 + 0.3 + (k * (z1 - z0 - 0.6)) / 3)) { g.box(x1, 2.2, z, 0.18, 3.7, 0.55, PALE); g.box(x1, 4.02, z, 0.26, 0.16, 0.66, PALE); }
    g.box(cx + 0.1, 4.6, cz, x1 - x0 + 0.3, 0.2, z1 - z0 + 0.5, PALE); g.box(cx + 0.1, 4.44, cz, x1 - x0 + 0.1, 0.14, z1 - z0 + 0.26, PALE);
    g.frustum(cx, cz, 4.7, x1 - x0, z1 - z0, 5.02, x1 - x0 - 3, z1 - z0 - 3, SLATE_PLUM);
    this.portal(g, cx, z1, d);
    // sala: pareti rivestite come nella sala grande, soffitto chiaro e due lampadari
    const inner = (x: number, z: number, sx: number, sz: number) => { const X = sx === 0, a = X ? 0.05 : sx, b = X ? sz : 0.05; g.box(x, 0.5, z, a, 0.92, b, BEAM); g.box(x, 2.5, z, X ? 0.03 : sx, 3.1, X ? sz : 0.03, GREEN); g.box(x, 0.98, z, X ? 0.09 : sx, 0.07, X ? sz : 0.09, BEAM); g.box(x, 4.03, z, X ? 0.08 : sx, 0.07, X ? sz : 0.08, GOLD); };
    inner(x1 - T - 0.02, cz, 0, z1 - z0 - 0.62); inner(cx, z0 + T + 0.02, x1 - x0 - 0.32, 0);
    const s0 = ARCH.z - ARCH.half - 0.1; inner(x0 + 0.02, (z0 + T + s0) / 2, 0, s0 - z0 - T); inner(x0 + T + 0.02, (lip + z1 - T) / 2, 0, z1 - T - lip);
    g.box(cx, H + 0.06, cz, x1 - x0 - 0.1, 0.1, z1 - z0 - 0.5, PALE);
    for (let i = 0; i <= 4; i++) g.box(cx, H - 0.05, z0 + 0.45 + ((z1 - z0 - 0.9) * i) / 4, x1 - x0 - 0.3, 0.16, 0.2, BEAM);
    for (const z of [-10.2, -15.6]) { props.push({ model: 'lantern_chandelier_01', x: cx, y: 3.05, z, yaw: 0.3, scale: 1.15 }); lit.sphere(cx, 3.35, z, 0.07, 0.1, 0.07, 0xffe2a0); }
    g.box(cx, 0.055, cz + 0.1, 5.2, 0.03, 8.4, GREEN); for (const s of [-1, 1]) g.box(cx + s * 2.52, 0.064, cz + 0.1, 0.06, 0.03, 8.4, GOLD);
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
      g.cyl(x, 10.05, z, 0.03, 0.035, 1.3, OAK, 'y', 10); g.sphere(x, FLAG.y + FLAG.h + 0.13, z, 0.075, 0.075, 0.075, GOLD, 12, 8);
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

  /** Piazza: lampioni con filari di luci, aiuole ad arco, panchine, fioriere, pozzo, tombini e posteggio dei caddy. */
  private square(g: Geo, lit: Geo, props: Prop[]): void {
    for (const [x, z] of LAMPS) { props.push({ model: 'street_lamp_01', x, y: 0, z, yaw: Math.atan2(-x, -z), scale: 0.9 }); lit.box(x, 3.02, z, 0.19, 0.24, 0.19, 0xffdf9a); }
    const festoon = (a: V3, b: V3) => {
      const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.55), p = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - 0.55 * Math.sin(k * Math.PI), a[2] + (b[2] - a[2]) * k];
      for (let i = 0; i < n; i++) { g.beam(p(i / n), p((i + 1) / n), 0.018, 0x26201c); if (i) { const [x, y, z] = p(i / n); g.box(x, y - 0.05, z, 0.035, 0.06, 0.035, 0x26201c); lit.sphere(x, y - 0.12, z, 0.045, 0.055, 0.045, 0xffdf9a, 6, 5); } }
    };
    const top = (i: number): V3 => [LAMPS[i][0], 3.3, LAMPS[i][1]];
    festoon(top(0), top(2)); festoon(top(1), top(3)); festoon(top(0), top(7)); festoon(top(1), top(8)); festoon(top(0), [-3, 3.3, 6.4]); festoon(top(1), [3, 3.3, 6.4]);
    for (const [x, z, a] of BENCHES) props.push({ model: 'painted_wooden_bench', x, y: 0, z, yaw: a, scale: [1.32, 1.02, 1.05] });
    for (const [x, z] of PLANTERS) {
      props.push({ model: 'planter_box_02', x, y: 0, z, scale: [0.82, 0.95, 1.1] });
      for (let i = 0; i < 5; i++) { const s = i % 2 ? 'fern_02' : 'periwinkle_plant'; props.push({ model: s, variant: i % 2 ? i % 4 : 0, x: x - 0.34 + i * 0.17, y: 0.36, z: z + ((i * 7) % 3 - 1) * 0.06, yaw: i * 1.9 + x, scale: i % 2 ? 0.42 : 1 }); }
    }
    this.well(g); this.parking(g, lit); this.junk(g);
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
    for (const [model, x, z, yaw, , scale] of FURNITURE) props.push({ model, x, y: Math.hypot((x - LOUNGE.x) / LOUNGE.rx, (z - LOUNGE.z) / LOUNGE.rz) < 1.15 ? 0.075 : (Math.abs(x) < 9 && z > 8) || (z < -15.5) || (x > 5 && z < -10.5) ? 0.05 : 0, z, yaw, scale });
    for (const [x, z, yaw] of MANHOLES) props.push({ model: 'water_manhole_cover', x, y: -0.02, z, yaw, scale: 1.1 });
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
    const [a, b] = [detectorParts('grillo'), detectorParts('tasso')], [p, q] = [probeParts(PINPOINTERS[0]), probeParts(PINPOINTERS.find((x) => x.key === 'pungiglione')!)];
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
  /** Posteggio dei caddy: piazzole sul selciato della piazza, segnate da cordoli chiari, contro il fianco della stazione. */
  private parking(g: Geo, lit: Geo): void {
    const { x, rows } = PARKING, half = (rows[1] - rows[0]) / 2, a = STATION.x1 + 0.35, b = x + 1.75, z0 = rows[0] - half, z1 = rows[rows.length - 1] + half;
    for (let i = 0; i <= rows.length; i++) g.box((a + b) / 2, 0.025, z0 + i * half * 2, b - a, 0.05, 0.1, PALE);
    g.box(a, 0.05, (z0 + z1) / 2, 0.16, 0.12, z1 - z0 + 0.1, PALE); g.box(b, 0.025, (z0 + z1) / 2, 0.1, 0.05, z1 - z0 + 0.1, PALE);
    this.canopy(g, lit);
  }
  /** Tettoia di legno e coppi sopra le piazzole, con il chiosco di Marmitta in testa: banco, pannello dei ricambi, gomme. */
  private canopy(g: Geo, lit: Geo): void {
    const { x0, x1, z0, z1 } = CANOPY, HI = 3.75, LO = 3.35, top = (x: number) => LO + ((x1 - x) / (x1 - x0)) * (HI - LO), [a, b] = [CANOPY_POSTS[0][0], CANOPY_POSTS[1][0]], RUBBER = 0x24262a, STEEL = 0xaab4b8;
    slab(g, [[x1, LO, z0], [x0, HI, z0], [x0, HI, z1], [x1, LO, z1]], 0.14, ROOF, PLANK, BEAM);
    for (let i = 0; i <= 8; i++) { const z = z0 + 0.18 + ((z1 - z0 - 0.36) * i) / 8; g.beam([x0 + 0.04, top(x0) - 0.2, z], [x1 - 0.04, top(x1) - 0.2, z], 0.09, BEAM, 0.12); }
    for (const x of [a, b]) g.box(x, top(x) - 0.34, (z0 + z1) / 2, 0.14, 0.16, z1 - z0 - 0.2, BEAM);
    for (const [x, z] of CANOPY_POSTS) {
      const h = top(x) - 0.42; g.box(x, 0.14, z, 0.3, 0.28, 0.3, STONE); g.box(x, (h + 0.28) / 2, z, 0.16, h - 0.28, 0.16, BEAM);
      // saette lungo la trave, solo verso l'interno
      for (const s of [-1, 1]) if ((s < 0 ? z > z0 + 1 : z < z1 - 1)) g.beam([x, h - 0.5, z + s * 0.06], [x, h + 0.02, z + s * 0.5], 0.09, BEAM, 0.1);
    }
    for (const z of [...new Set(CANOPY_POSTS.map((p) => p[1]))]) g.box((a + b) / 2, 3.02, z, b - a - 0.16, 0.14, 0.12, BEAM);
    for (const z of [8.6, 13]) this.lantern(g, lit, 11.7, 2.12, z);
    // dietro all'insegna sul filo del tetto
    g.box(x1 - 0.01, 3.62, 10.8, 0.04, 0.54, 2.66, OAK);
    // chiosco
    const cx = (KIOSK.x0 + KIOSK.x1) / 2, cz = (KIOSK.z0 + KIOSK.z1) / 2;
    this.desk(g, cx, cz, -Math.PI / 2, 1.56, 0.62, 0.85, TEAL);
    // pannello dei ricambi fra i due montanti di dietro
    g.box(a, 1.55, 7.55, 0.05, 1.3, 1.92, PLANK); for (const y of [0.9, 2.2]) g.box(a, y, 7.55, 0.08, 0.07, 1.92, BEAM);
    const tyre = (x: number, y: number, z: number, axis: 'x' | 'y') => { g.cyl(x, y, z, 0.24, 0.24, 0.17, RUBBER, axis, 28); const off = (k: number): V3 => (axis === 'x' ? [x + k, y, z] : [x, y + k, z]); g.cyl(...off(0.082), 0.14, 0.14, 0.02, STEEL, axis, 20); g.cyl(...off(0.095), 0.045, 0.045, 0.02, 0xb5333a, axis, 12); };
    tyre(a + 0.12, 1.72, 7.0, 'x'); tyre(a + 0.12, 1.72, 7.56, 'x');
    // volante, chiavi inglesi e bandiera a scacchi
    g.push().tr(a + 0.05, 1.86, 8.12).ry(Math.PI / 2); g.ring(0, 0, 0, 0.15, 0.03, RUBBER, 22); for (let i = 0; i < 3; i++) { const t = i * 2.094 + 0.52; g.beam([0, 0, 0], [Math.cos(t) * 0.14, Math.sin(t) * 0.14, 0], 0.024, STEEL, 0.012); } g.cyl(0, 0, 0, 0.035, 0.035, 0.03, 0xb5333a, 'z', 12); g.pop();
    for (let i = 0; i < 4; i++) { const z = 6.86 + i * 0.16, l = 0.3 - i * 0.035; g.box(a + 0.04, 1.2, z, 0.018, l, 0.028, STEEL); g.box(a + 0.04, 1.2 + l / 2, z, 0.018, 0.045, 0.06, STEEL); }
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) g.box(a + 0.032, 1.12 + k * 0.08, 7.76 + i * 0.1, 0.012, 0.08, 0.1, (i + k) % 2 ? WHITE : 0x1d1f22);
    for (let i = 0; i < 3; i++) tyre(TYRES.x, 0.1 + i * 0.175, TYRES.z, 'y');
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
    // Club e chiosco dei caddy
    put('tea_set_01', CLUB_TABLE.x + 0.05, 0.667, CLUB_TABLE.z - 0.02, 0.9, 0.7); put('binder_notebook', CLUB_TABLE.x - 0.3, 0.667, CLUB_TABLE.z - 0.12, 1.4, 0.6);
    put('CashRegister_01', 11.5, 0.85, 7.8, -FLAT, 0.7); put('clipboard', 11.62, 0.85, 7.3, 1.75); put('metal_toolbox', 11.52, 0.85, 6.88, FLAT, 0.75);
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
    // salotto: tè e libri sul tavolino, lume e tazza sul comodino, cuscini, candelabri
    const tea = 0.075 + 0.52 * 0.8; put('tea_set_01', -5.1, tea, 12.74, Math.PI / 2, 0.85); put('book_encyclopedia_set_01', -5.1, tea, 13.28, 0.08, 0.7); put('wicker_basket_01', -6.95, 0.06, 11.45, 0.6, 0.95);
    put('vintage_oil_lamp', -3.72, 0.6, 11.6, 0.3, 0.55); put('round_spectacles', -3.9, 0.6, 11.72, 0.8, 1.2);
    put('throw_pillows_01', -3.62, 0.5, 13.15, -FLAT, 0.62); put('brass_candleholders', -8.42, 1.38, 13.75, FLAT, 0.32);
    // schedari del catalogo del mese
    put('vintage_oil_lamp', -1.36, 0.99, 17.44, 0.3, 0.5); put('magnifying_glass_01', -0.98, 0.99, 17.42, 0.3); put('book_encyclopedia_set_01', 1.22, 0.99, 17.5, 0, 0.85); put('seadogs_compass', 0.88, 0.99, 17.4, 0.3, 1.3);
    // magazzino: banco e scaffale
    const store = (STORE_DESK.z0 + STORE_DESK.z1) / 2;
    for (const [m, x, y, a, k] of [['wooden_crate_01', -9.8, 0.91, 0.05, 1], ['wooden_crate_01', -9.75, 1.26, -0.08, 1], ['cardboard_box_01', -8.85, 0.91, 0.4, 1], ['CashRegister_01', -7.75, 0.91, Math.PI, 0.75], ['vintage_suitcase', -6.5, 0.91, 0, 0.62]] as [string, number, number, number, number][]) put(m, x, y, store, a, k);
    for (const [m, y, z, k] of [['cardboard_box_01', 0.12, -18.5, 0.8], ['metal_toolbox', 0.12, -17.95, 0.9], ['wicker_basket_01', 0.62, -18.4, 1], ['metal_jerrycan', 0.62, -17.9, 0.8]] as [string, number, number, number][]) put(m, -10.85, y, z, FLAT, k);
    put('wooden_crate_01', -5.35, 0.52, -19, -FLAT, 0.95); put('ladder_sectioned_01', -5.0, 0.05, -20.6, -FLAT, 1);
    return out;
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
  setVisible(on: boolean): void { for (const m of [...this.meshes, ...this.panes]) m.setEnabled(on); for (const s of this.signs) s.mesh.setEnabled(on); }
  update(day: number): void {
    const night = 1 - day, k = 0.35 + 0.65 * night;
    this.lit.emissiveColor.set(0.95 * k, 0.72 * k, 0.38 * k); this.glass.emissiveColor.set(0.1 + 0.85 * night, 0.12 + 0.5 * night, 0.13 + 0.12 * night);
    this.flags.update();
  }
}
interface SignLook { /** vuoto = lettere direttamente sulla pietra */ board: string; edge: string; ink: string }
/** Quota del soffitto della stazione. */
const H_CEIL = 3.4;
