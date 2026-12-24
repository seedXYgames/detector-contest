// Il villaggio permanente: stazione con emporio e angolo Club, Dungeon, case, fontana e lampioni.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BENCHES, DUNGEON, FOUNTAIN, FURNITURE, hallWalls, HOUSES, LAMPS, PLANTERS, PUMPS, STATION, type Box } from '../shared/world';
import { Geo } from './geo';
import { airy } from './matter';
import { Props, type Prop } from './props';
import { BUILD } from './realAssets';
import { SurfacePlugin } from './surface';
import { t, type Key } from './i18n';

const CREAM = 0xf0e2c4, TEAL = 0x2a6b72, COPPER = 0xb8733a, WOOD = 0x8a5f3c, DARK = 0x4a3426, HONEY = 0xe0a93f, STONE = 0x9a948a, ROOF = 0xa05a42;
const PLUM = 0x5b3e6c, KEEP = 0x8f8a88, SLATE_TEAL = 0x5a615c, SLATE_PLUM = 0x7a6285, OAK = 0x5a4030, BRICK = 0x9a4a3a, SOIL = 0x3d2a1c;

export class Village {
  private signs: { mesh: Mesh; tex: DynamicTexture; key: Key; fg: string; bg: string }[] = [];
  private glass: StandardMaterial;
  readonly meshes: Mesh[] = [];

  constructor(private scene: Scene) {
    const mat = airy('village', scene, 0.35); mat.specularColor.set(0.05, 0.05, 0.05); new SurfacePlugin(mat);
    this.glass = new StandardMaterial('glass', scene);
    this.glass.diffuseColor.set(0.35, 0.45, 0.5); this.glass.maxSimultaneousLights = 8;
    const g = new Geo(11), lit = new Geo(3);
    g.paint(BUILD.plank, TEAL, 0x5a3d6b, PLUM, BRICK).paint(BUILD.log, WOOD, DARK, 0xd9b27a, 0xc79a62, 0x7a4f30, COPPER).paint(BUILD.stone, STONE, KEEP, 0x7d7880).paint(BUILD.tile, ROOF)
      .paint(BUILD.slate, SLATE_TEAL, SLATE_PLUM).paint(BUILD.plaster, CREAM, 0xe6c9a0, 0xd6d2ba, 0xe0b8a0).paint(BUILD.floor, 0xb98d5e, 0x8d6841).paint(BUILD.cloth, 0x8c3b3b, HONEY).paint(BUILD.door, OAK);
    this.station(g, lit);
    this.dungeon(g, lit);
    HOUSES.forEach((h, i) => this.house(g, lit, h, [0xe6c9a0, 0xd6d2ba, 0xe0b8a0][i], [ROOF, SLATE_TEAL, SLATE_PLUM][i]));
    const props: Prop[] = this.goods();
    // fontana
    g.segs = 14;
    g.cyl(FOUNTAIN.x, 0.25, FOUNTAIN.z, 1.55, 1.45, 0.5, STONE); g.cyl(0, 0.5, 0, 1.6, 1.6, 0.09, 0xb9b2a4); g.cyl(0, 0.52, 0, 1.25, 1.25, 0.07, 0x3f6f78); g.cyl(0, 0.62, 0, 0.62, 0.5, 0.75, STONE); g.cyl(0, 1.02, 0, 0.56, 0.56, 0.07, 0xb9b2a4);
    props.push({ model: 'gothic_statue', x: 0, y: 1.05, z: 0, yaw: Math.PI, scale: 0.8 });
    g.segs = 8;
    // lampioni, panchine, fioriere
    for (const [x, z] of LAMPS) {
      props.push({ model: 'street_lamp_01', x, y: 0, z, yaw: Math.atan2(-x, -z), scale: 0.9 }); lit.box(x, 3.02, z, 0.19, 0.24, 0.19, 0xffdf9a);
    }
    for (const [x, z, a] of BENCHES) props.push({ model: 'painted_wooden_bench', x, y: 0, z, yaw: a, scale: [1.32, 1.02, 1.05] });
    for (const [x, z] of PLANTERS) {
      props.push({ model: 'planter_box_02', x, y: 0, z, scale: [0.82, 0.95, 1.1] });
      for (let i = 0; i < 5; i++) { const s = i % 2 ? 'fern_02' : 'periwinkle_plant'; props.push({ model: s, variant: i % 2 ? i % 4 : 0, x: x - 0.34 + i * 0.17, y: 0.36, z: z + ((i * 7) % 3 - 1) * 0.06, yaw: i * 1.9 + x, scale: i % 2 ? 0.42 : 1 }); }
    }
    for (const [model, x, z, yaw, , scale] of FURNITURE) props.push({ model, x, y: Math.abs(x) < 9 && z > 8 || z < -16 ? 0.05 : 0, z, yaw, scale, tone: model === 'CoffeeCart_01' ? 0.55 : 1 });
    props.push({ model: 'water_manhole_cover', x: 4.4, y: -0.02, z: -7.2, scale: 1.1 });
    this.add(g.build('village', scene, mat));
    this.meshes.push(...new Props(scene, props).meshes);
    const litMat = new StandardMaterial('lit', scene);
    litMat.emissiveColor.set(0.95, 0.72, 0.38); litMat.diffuseColor.set(0.3, 0.3, 0.3); litMat.maxSimultaneousLights = 8;
    this.lit = litMat;
    this.add(lit.build('windows', scene, litMat));

    // insegne: si leggono arrivando dalla piazza (verso sud, -z)
    this.sign('station', 0, 4.35, STATION.z0 - 0.16, 7.2, 0.95, 0, '#fbeecb', '#1f5a62');
    this.sign('warehouse', 8, 2.26, -15.85, 3.8, 0.53, Math.PI, '#fff0c7', '#215359');
    this.sign('museum', -8, 2.26, -15.85, 4.3, 0.53, Math.PI, '#ffe39c', '#442f52');
    this.sign('tools', -5.4, 2.75, 17.6, 4.2, 0.55, 0, '#fbeecb', '#2a6b72');
    this.sign('wear', 5.4, 2.75, 17.6, 4.2, 0.55, 0, '#fbeecb', '#b5533a');
    this.sign('ledger', 0, 2.75, 17.6, 3.4, 0.45, 0, '#3b2a1c', '#e9c877');
    this.sign('smith', -8.6, 2.5, 10.2, 2.6, 0.45, -Math.PI / 2, '#fbeecb', '#8a5f3c');
    this.sign('club', 8.6, 2.5, 10.2, 2.6, 0.45, Math.PI / 2, '#fbeecb', '#5a3d6b');
    this.sign('dungeon', DUNGEON.x1 + 0.2, 3.95, -6, 2.8, 0.5, -Math.PI / 2, '#f0d9a0', '#3a3540');
    this.relabel();
  }
  private lit!: StandardMaterial;
  private add(m: Mesh): void { m.receiveShadows = true; m.freezeWorldMatrix(); this.meshes.push(m); }

  private station(g: Geo, lit: Geo): void {
    const { x0, x1, z0, z1 } = STATION, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = 3.3;
    g.box(cx, 0.02, cz, x1 - x0, 0.06, z1 - z0, 0xb98d5e);
    for (let i = 0; i < 9; i++) g.box(x0 + 1 + i * 2, 0.055, cz, 0.04, 0.02, z1 - z0 - 0.4, 0x8d6841);
    const wall = (ax: number, az: number, sx: number, sz: number) => { g.box(ax, H / 2, az, sx, H, sz, CREAM); g.box(ax, 0.35, az, sx + 0.05, 0.7, sz + 0.05, TEAL); g.box(ax, H - 0.1, az, sx + 0.08, 0.16, sz + 0.08, COPPER); };
    wall(x0 + 0.15, cz, 0.3, z1 - z0); wall(x1 - 0.15, cz, 0.3, z1 - z0); wall(cx, z1 - 0.15, x1 - x0, 0.3);
    wall((x0 - 2.6) / 2, z0 + 0.15, -2.6 - x0, 0.3); wall((x1 + 2.6) / 2, z0 + 0.15, x1 - 2.6, 0.3);
    g.box(0, 3.05, z0 + 0.15, 5.2, 0.5, 0.3, CREAM);
    // vetrine
    for (const x of [-7.2, -4.4, 4.4, 7.2]) { lit.box(x, 1.85, z0 - 0.02, 1.7, 1.3, 0.06, 0xffe2a8); g.box(x, 1.85, z0 - 0.05, 0.06, 1.3, 0.06, TEAL); g.box(x, 1.14, z0 - 0.1, 1.9, 0.1, 0.24, COPPER); }
    // tetto a falde con sporgenza e tettoia da stazione di servizio
    for (const s of [-1, 1]) {
      g.quad([x0 - 0.7, H - 0.05, cz + s * 5.9], [x1 + 0.7, H - 0.05, cz + s * 5.9], [x1 + 0.7, 5.6, cz], [x0 - 0.7, 5.6, cz], ROOF, [0, 1, s * 0.6]);
      g.quad([x0 - 0.7, H - 0.13, cz + s * 5.9], [x1 + 0.7, H - 0.13, cz + s * 5.9], [x1 + 0.7, 5.5, cz], [x0 - 0.7, 5.5, cz], WOOD, [0, -1, -s * 0.6]);
      for (const side of [s, -s]) g.tri([s * x1, H, z0], [s * x1, H, z1], [s * x1, 5.45, cz], CREAM, [side, 0, 0]);
    }
    g.box(6, 5.4, 14.5, 0.8, 1.6, 0.8, STONE);
    g.box(0, 4.35, z0 - 0.08, 7.5, 1.2, 0.12, COPPER); for (const x of [-3.4, 3.4]) g.box(x, 3.6, z0 - 0.08, 0.12, 1, 0.12, DARK);
    // pompe: la vecchia stazione di servizio
    for (const [x] of PUMPS) { g.box(x, 0.1, 9, 1, 0.2, 1.6, STONE); g.box(x, 0.95, 9, 0.6, 1.5, 0.5, x < 0 ? HONEY : TEAL); g.box(x, 1.35, 8.73, 0.42, 0.4, 0.04, CREAM); g.sphere(x, 1.95, 9, 0.24, 0.24, 0.24, CREAM); g.beam([x + 0.32, 1.4, 9], [x + 0.42, 0.5, 8.9], 0.05, DARK); }

    // banconi
    const counter = (x: number, c: number) => { g.box(x, 0.5, 15.5, 5.2, 1, 0.8, c); g.box(x, 1.03, 15.5, 5.4, 0.08, 0.95, 0xd9b27a); g.box(x, 1.75, 17.45, 5.4, 0.08, 0.5, WOOD); g.box(x, 1.05, 17.45, 5.4, 0.08, 0.5, WOOD); g.box(x, 2.35, 17.45, 5.4, 0.08, 0.5, WOOD); };
    counter(-5.4, TEAL); counter(5.4, BRICK);

    g.box(-8.2, 0.42, 10.2, 0.86, 0.84, 2.4, WOOD);
    g.box(-8.2, 0.86, 10.2, 0.98, 0.09, 2.46, DARK);
    // angolo Club: bacheca, tavolo, sgabelli
    g.box(8.62, 1.75, 10.2, 0.08, 1, 2.4, 0xc79a62); for (let i = 0; i < 7; i++) g.box(8.56, 1.5 + (i % 3) * 0.26, 9.25 + i * 0.3, 0.02, 0.2, 0.2, [CREAM, HONEY, 0xc9584a][i % 3]);
    g.box(8.25, 0.42, 10.2, 0.85, 0.84, 2.3, 0x5a3d6b); g.box(8.25, 0.87, 10.2, 0.95, 0.07, 2.4, 0xd9b27a);
    // leggio dell'inventario pubblico
    g.box(0, 0.5, 17.35, 0.7, 1, 0.5, WOOD); g.push().tr(0, 1.1, 17.3).rx(-0.45); g.box(0, 0, 0, 2.2, 0.08, 0.75, 0xd9b27a); g.box(-0.45, 0.06, 0, 0.8, 0.05, 0.6, CREAM); g.box(0.45, 0.06, 0, 0.8, 0.05, 0.6, CREAM); g.pop();
    // tappeto e lampade
    g.box(0, 0.075, 12, 3, 0.02, 5.4, 0x8c3b3b); g.box(0, 0.085, 12, 2.5, 0.02, 4.9, HONEY); g.box(0, 0.095, 12, 2.2, 0.02, 4.6, 0x8c3b3b);
    for (const x of [-5, 5]) { g.beam([x, 4.6, 12.5], [x, 3.15, 12.5], 0.03, DARK); g.frustum(x, 12.5, 2.95, 0.6, 0.6, 3.2, 0.16, 0.16, TEAL); lit.sphere(x, 2.95, 12.5, 0.13, 0.1, 0.13, 0xfff0c0); }
    for (const x of [-9, -3, 3, 9]) g.beam([x, H, z0], [x, H, z1], 0.14, WOOD);
  }

  /** Merce sugli scaffali e sui banchi, orologio: tutto sopra o contro ciò che è già un ostacolo. */
  private goods(): Prop[] {
    const out: Prop[] = [], put = (model: string, x: number, y: number, z: number, yaw = 0, scale: Prop['scale'] = 1, pitch = 0) => out.push({ model, x, y, z, yaw, scale, pitch });
    const LOW = 1.09, MID = 1.79, TOP = 2.39, BACK = 17.42, DESK = 1.07, FLAT = Math.PI / 2;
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
    put('drill_press_01', -8.38, 0.7, 13.2, FLAT, 0.95);
    // angolo Club
    put('tea_set_01', 8.22, 0.905, 9.9, 1.57, 0.8); put('binder_notebook', 8.15, 0.905, 10.95, 1.3, 0.8); put('potted_plant_04', 8.4, 0.905, 9.22, 0, 1.3); put('book_encyclopedia_set_01', 8.5, 0.905, 10.5, -FLAT, 0.95); put('mantel_clock_01', 8.35, 1.13, 10.5, -FLAT, 0.8);
    for (const [y, z] of [[0.95, 13.15], [0.95, 13.75], [0.41, 13.4], [0.11, 13.7]]) put('book_encyclopedia_set_01', 8.4, y, z, -FLAT, 0.95);
    put('brass_vase_01', 8.4, 2.01, 13.8, 0, 0.6); put('vintage_oil_lamp', 8.4, 2.01, 13.1, 0, 0.6);
    put('dartboard', 8.66, 1.55, 12.35, -FLAT, 1.15); put('bull_head', 8.62, 2.2, 12.35, -FLAT, 1.3);
    // museo: pezzi illustri sul bancone e alle pareti
    const back = -20.73, desk = -20.2;
    for (const [i, [m, k]] of ([['brass_vase_01', 0.85], ['marble_bust_01', 1.1], ['brass_goblets', 1], ['horse_statue_01', 2.4], ['antique_ceramic_vase_01', 1.2]] as [string, number][]).entries()) put(m, -10 + i, 1.03, desk, 0, k);
    put('fancy_picture_frame_02', -9.6, 1.72, back, 0, 0.95); put('lion_head', -8, 1.85, back + 0.08, 0, 1.3); put('fancy_picture_frame_01', -6.4, 1.8, back, 0, 1.25);
    put('kite_shield', -10.68, 0.95, -19, FLAT, 0.85); put('antique_estoc', -5.32, 0.85, -18.4, -FLAT, 0.95); put('ornate_war_hammer', -5.32, 1.15, -19.05, -FLAT, 1.2); put('ornate_medieval_dagger', -5.32, 1.3, -17.8, -FLAT, 1.4);
    put('lantern_chandelier_01', -8, 2.3, -18.4, 0.3, 1);
    // deposito
    for (const [m, x, y, a, k] of [['wooden_crate_01', 6.1, 0.85, 0.05, 1], ['wooden_crate_01', 6.15, 1.2, -0.08, 1], ['cardboard_box_01', 7.05, 0.85, 0.4, 1], ['wooden_crate_01', 8.1, 0.85, -0.04, 1], ['vintage_suitcase', 9.35, 0.85, 0, 0.72], ['wooden_crate_01', 10.2, 0.85, 0.1, 0.9], ['metal_toolbox', 10.2, 1.17, 0.2, 1]] as [string, number, number, number, number][]) put(m, x, y, desk, a, k);
    // Dungeon: battenti del portone, scudi e lanterne
    const gate = DUNGEON.x1;
    put('large_castle_door', gate + 0.2, 0.02, -6, FLAT, [1.06, 1.06, 0.8]);
    for (const s of [-1, 1]) { put('kite_shield', gate + 0.02, 1.5, -6 + s * 2.45, FLAT, 0.9); put('potted_plant_02', s * 7, 0.38, 7.4, s, 0.55); }
    // case: cassette fiorite sotto le finestre
    for (const h of HOUSES) for (const s of [-1, 1]) {
      const x = (h.x0 + h.x1) / 2 + s * (h.x1 - h.x0) * 0.31, z = h.z1 + 0.2;
      put('planter_box_01', x, 0.78, z, 0, [1, 0.62, 0.6]);
      for (let i = 0; i < 3; i++) put('periwinkle_plant', x - 0.26 + i * 0.26, 0.98, z, i * 2.1 + s, 0.62);
    }
    put('wall_clock', -8.68, 2.05, 15.2, -1.57, 1.25);
    return out;
  }

  private house(g: Geo, lit: Geo, b: Box, wall: number, roof: number): void {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0, H = 2.7;
    const hall = b === HOUSES[1] || b === HOUSES[2];
    if (hall) {
      const storage = b === HOUSES[1], accent = storage ? TEAL : PLUM;
      const walls = hallWalls(b);
      for (const [i, a] of walls.entries()) {
        const height = i === walls.length - 1 ? 0.8 : H;
        g.box((a.x0+a.x1)/2, height/2, (a.z0+a.z1)/2, a.x1-a.x0, height, a.z1-a.z0, i === walls.length - 1 ? accent : wall);
      }
      g.box(cx, 0.012, cz, w, 0.04, d, 0xb98d5e);
      g.box(cx, 0.042, cz+0.65, 2.2, 0.02, 3.5, accent);
      g.box(cx, 2.35, b.z1-0.125, 2.5, 0.7, 0.25, accent);
      for (const s of [-1,1]) {
        g.box(cx+s*1.28, 1, b.z1, 0.14, 2, 0.2, DARK);
        g.box(cx+s*1.5, 2.08, b.z1+0.1, 0.14, 0.25, 0.2, COPPER);
        lit.box(cx+s*1.5, 1.94, b.z1+0.12, 0.16, 0.2, 0.16, 0xffdf9a);
      }
      g.box(cx, 0.815, b.z0+0.8, 5.3, 0.07, 1, storage ? DARK : HONEY);
      if (!storage) {
        for (let i=-2; i<=2; i++) { g.cyl(cx+i,0.94,b.z0+0.8,0.33,0.28,0.18,STONE); lit.box(cx+i,0.862,b.z0+1.12,0.4,0.02,0.05,0xffdf9a); }
        g.beam([cx,3.1,cz+0.1],[cx,4.5,cz+0.1],0.03,DARK); g.box(cx,4.45,cz+0.1,w,0.14,0.14,DARK);
      }
    } else {
      g.box(cx, H / 2, cz, w, H, d, wall); g.box(cx, 0.2, cz, w + 0.12, 0.4, d + 0.12, STONE);
    }
    for (const s of [-1, 1]) { g.quad([b.x0 - 0.4, H - 0.15, cz + s * (d / 2 + 0.45)], [b.x1 + 0.4, H - 0.15, cz + s * (d / 2 + 0.45)], [b.x1 + 0.4, H + 1.9, cz], [b.x0 - 0.4, H + 1.9, cz], roof, [0, 1, s * 0.6]); g.tri([s > 0 ? b.x1 : b.x0, H, b.z0], [s > 0 ? b.x1 : b.x0, H, b.z1], [s > 0 ? b.x1 : b.x0, H + 1.8, cz], wall, [s, 0, 0]); }
    g.box(cx + w * 0.28, H + 1.5, cz + 0.4, 0.5, 1.4, 0.5, STONE);
    // legature d'angolo, trave di gronda, architrave e soglia
    for (const x of [b.x0 + 0.08, b.x1 - 0.08]) for (const z of [b.z0 + 0.08, b.z1 - 0.08]) g.box(x, H / 2, z, 0.22, H, 0.22, DARK);
    for (const s of [-1, 1]) { g.box(cx, H - 0.12, cz + s * (d / 2 + 0.02), w + 0.7, 0.16, 0.14, DARK); for (let i = 0; i < 7; i++) g.box(b.x0 - 0.1 + ((w + 0.2) * i) / 6, H - 0.12, cz + s * (d / 2 + 0.24), 0.09, 0.12, 0.42, WOOD); }
    if (!hall) {
      g.box(cx, 2.0, b.z1 + 0.06, 1.25, 0.16, 0.12, DARK); g.box(cx, 0.06, b.z1 + 0.18, 1.2, 0.12, 0.3, STONE);
      g.box(cx, 0.95, b.z1 + 0.03, 0.95, 1.9, 0.08, OAK); g.sphere(cx + 0.33, 0.95, b.z1 + 0.09, 0.05, 0.05, 0.05, HONEY, 5, 4);
    }
    for (const s of [-1, 1]) { lit.box(cx + s * w * 0.31, 1.5, b.z1 + 0.02, 0.8, 0.8, 0.06, 0xffd98f); g.box(cx + s * w * 0.31, 1.5, b.z1 + 0.05, 0.05, 0.84, 0.05, CREAM); g.box(cx + s * w * 0.31, 1.05, b.z1 + 0.1, 0.95, 0.08, 0.2, CREAM); for (const e of [-1, 1]) g.box(cx + s * w * 0.31 + e * 0.58, 1.5, b.z1 + 0.05, 0.3, 0.92, 0.06, hall ? DARK : TEAL); }
  }

  private dungeon(g: Geo, lit: Geo): void {
    const { x0, x1, z0, z1 } = DUNGEON, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    g.frustum(cx, cz, 0, x1 - x0, z1 - z0, 3.9, x1 - x0 - 0.7, z1 - z0 - 0.6, KEEP);
    for (let i = 0; i < 6; i++) { g.box(x0 + 0.7 + i * 1.1, 4.1, z0 + 0.5, 0.6, 0.5, 0.5, 0x7d7880); g.box(x0 + 0.7 + i * 1.1, 4.1, z1 - 0.5, 0.6, 0.5, 0.5, 0x7d7880); }
    // portone ad arco rivolto alla piazza (+x)
    g.box(x1 - 0.02, 1.1, cz, 0.3, 2.2, 2, OAK); g.segs = 14; g.cyl(x1 - 0.02, 2.2, cz, 1, 1, 0.3, OAK, 'x'); g.segs = 8;
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; g.box(x1 + 0.08, 2.2 + Math.sin(a) * 1.18, cz + Math.cos(a) * 1.18, 0.34, 0.36, 0.4, STONE); }
    for (const s of [-1, 1]) { g.box(x1 + 0.08, 1.1, cz + s * 1.18, 0.34, 2.2, 0.36, STONE); g.cyl(x1 + 0.35, 1.7, cz + s * 1.8, 0.05, 0.08, 0.7, WOOD); lit.sphere(x1 + 0.35, 2.15, cz + s * 1.8, 0.12, 0.2, 0.12, 0xffb050); }
  }

  private sign(key: Key, x: number, y: number, z: number, w: number, h: number, ry: number, fg: string, bg: string): void {
    const tex = new DynamicTexture(`sign-${key}`, { width: 1024, height: Math.round((1024 * h) / w) }, this.scene, true);
    const mat = new StandardMaterial(`sign-${key}`, this.scene);
    mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.emissiveColor.set(0.35, 0.35, 0.35); mat.specularColor.set(0, 0, 0); mat.maxSimultaneousLights = 8; mat.backFaceCulling = false;
    const m = new Mesh(`sign-${key}`, this.scene), vd = new VertexData();
    // leggibile guardando verso +z
    vd.positions = [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0];
    vd.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]; vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; vd.indices = [0, 1, 2, 0, 2, 3];
    vd.applyToMesh(m); m.material = mat; m.position.set(x, y, z); m.rotation.y = ry; m.isPickable = false;
    this.signs.push({ mesh: m, tex, key, fg, bg });
  }
  /** Ridisegna le insegne nella lingua scelta. */
  relabel(): void {
    for (const s of this.signs) {
      const c = s.tex.getContext() as unknown as CanvasRenderingContext2D, { width: w, height: h } = s.tex.getSize();
      c.fillStyle = s.bg; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#d9a45a'; c.lineWidth = h * 0.05; c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
      const text = t(s.key);
      let size = h * 0.56;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      do { c.font = `800 ${size}px "Trebuchet MS", system-ui, sans-serif`; size *= 0.95; } while (c.measureText(text).width > w * 0.88);
      c.fillStyle = s.fg; c.fillText(text, w / 2, h * 0.53);
      s.tex.update();
    }
  }
  /** Nelle arene il villaggio non c'è. */
  setVisible(on: boolean): void { for (const m of this.meshes) m.setEnabled(on); for (const s of this.signs) s.mesh.setEnabled(on); }
  update(day: number): void { const k = 0.35 + 0.65 * (1 - day); this.lit.emissiveColor.set(0.95 * k, 0.72 * k, 0.38 * k); }
}
