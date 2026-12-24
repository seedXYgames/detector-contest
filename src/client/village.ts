// Il villaggio permanente: stazione con emporio e angolo Club, Dungeon, case, fontana e lampioni.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BENCHES, DUNGEON, FOUNTAIN, hallWalls, HOUSES, LAMPS, PLANTERS, PUMPS, STATION, type Box } from '../shared/world';
import { Geo } from './geo';
import { airy } from './matter';
import { Props, type Prop } from './props';
import { BUILD } from './realAssets';
import { SurfacePlugin } from './surface';
import { t, type Key } from './i18n';

const CREAM = 0xf0e2c4, TEAL = 0x2a6b72, COPPER = 0xb8733a, WOOD = 0x8a5f3c, DARK = 0x4a3426, HONEY = 0xe0a93f, STONE = 0x9a948a, ROOF = 0xa05a42;
const PLUM = 0x5b3e6c, KEEP = 0x8f8a88, SLATE_TEAL = 0x5a615c, SLATE_PLUM = 0x7a6285, OAK = 0x5a4030, BRICK = 0x9a4a3a, SOIL = 0x3d2a1c;

export class Village {
  private signs: { mesh: Mesh; tex: DynamicTexture; key: Key | 'title'; fg: string; bg: string }[] = [];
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
    g.cyl(FOUNTAIN.x, 0.25, FOUNTAIN.z, 1.55, 1.45, 0.5, STONE); g.cyl(0, 0.5, 0, 1.6, 1.6, 0.09, 0xb9b2a4); g.cyl(0, 0.52, 0, 1.25, 1.25, 0.07, 0x3f6f78); g.cyl(0, 0.8, 0, 0.22, 0.14, 1.1, STONE); g.cyl(0, 1.38, 0, 0.12, 0.55, 0.18, COPPER);
    g.segs = 8;
    // lampioni, panchine, fioriere
    for (const [x, z] of LAMPS) {
      g.cyl(x, 1.45, z, 0.06, 0.045, 2.9, DARK); g.frustum(x, z, 2.85, 0.16, 0.16, 3.2, 0.32, 0.32, TEAL); lit.box(x, 3.02, z, 0.24, 0.26, 0.24, 0xffdf9a); g.frustum(x, z, 3.2, 0.42, 0.42, 3.42, 0.08, 0.08, COPPER);
    }
    for (const [x, z, a] of BENCHES) props.push({ model: 'painted_wooden_bench', x, y: 0, z, yaw: a, scale: [1.32, 1.02, 1.05] });
    for (const [x, z] of PLANTERS) {
      g.box(x, 0.2, z, 1, 0.4, 0.5, COPPER);
      g.box(x, 0.405, z, 0.9, 0.03, 0.4, SOIL);
      for (let i = 0; i < 5; i++) { const s = i % 2 ? 'fern_02' : 'shrub_03'; props.push({ model: s, variant: i % 4, x: x - 0.36 + i * 0.18, y: 0.4, z: z + ((i * 7) % 3 - 1) * 0.08, yaw: i * 1.9 + x, scale: i % 2 ? 0.42 : 1.05 }); }
    }
    this.add(g.build('village', scene, mat));
    this.meshes.push(...new Props(scene, props).meshes);
    const litMat = new StandardMaterial('lit', scene);
    litMat.emissiveColor.set(0.95, 0.72, 0.38); litMat.diffuseColor.set(0.3, 0.3, 0.3); litMat.maxSimultaneousLights = 8;
    this.lit = litMat;
    this.add(lit.build('windows', scene, litMat));

    // insegne: si leggono arrivando dalla piazza (verso sud, -z)
    this.sign('title', 0, 4.35, STATION.z0 - 0.16, 7.2, 0.95, 0, '#fbeecb', '#1f5a62');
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
    // strumenti esposti
    [0x2f7f86, 0xd9812e, 0xc9a13a].forEach((c, i) => { const x = -7.3 + i * 1.1; g.beam([x, 1.12, 17.4], [x + 0.35, 2.2, 17.6], 0.04, c); g.segs = 12; g.cyl(x, 1.13, 17.3, 0.17, 0.17, 0.04, DARK); g.segs = 8; g.box(x + 0.32, 2.05, 17.5, 0.12, 0.16, 0.08, DARK); });
    [0x7d8a8c, 0xb5642d, 0xc9a13a].forEach((c, i) => { const x = -4 + i * 0.6; g.beam([x, 1.4, 17.5], [x, 2.2, 17.5], 0.05, WOOD); g.frustum(x, 17.5, 1.1, 0.05, 0.03, 1.4, 0.2, 0.04, c); });
    for (let i = 0; i < 6; i++) g.box(-7.4 + i * 0.32, 1.9, 17.4, 0.16, 0.22, 0.16, i % 2 ? HONEY : COPPER);
    // stampelle e manichino
    [0xd9812e, 0x4c6b3c, 0x8c3b3b, 0x3d4a6b, 0xc9a13a].forEach((c, i) => { const x = 3.4 + i * 0.62; g.frustum(x, 17.4, 1.15, 0.5, 0.18, 1.65, 0.34, 0.16, c); g.box(x, 1.55, 17.4, 0.58, 0.14, 0.14, c); });
    for (let i = 0; i < 4; i++) { g.cyl(3.6 + i * 0.75, 1.86, 17.4, 0.17, 0.12, 0.16, [0xc9584a, 0x2f7f86, 0xe0a93f, 0x5a4334][i]); }
    for (let i = 0; i < 3; i++) g.box(6.6 + i * 0.5, 1.17, 17.35, 0.18, 0.2, 0.32, DARK);

    g.box(-8.2, 0.42, 10.2, 0.86, 0.84, 2.4, WOOD);
    g.box(-8.2, 0.86, 10.2, 0.98, 0.09, 2.46, DARK);
    g.frustum(-8.2, 9.55, 0.9, 0.34, 0.52, 1.14, 0.18, 0.31, SLATE_TEAL);
    g.box(-8.2, 1.2, 9.55, 0.38, 0.14, 0.72, KEEP);
    g.box(-8.2, 0.96, 10.86, 0.1, 0.09, 0.55, COPPER);
    g.box(-8.2, 1, 10.61, 0.36, 0.18, 0.17, KEEP);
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
    const out: Prop[] = [], put = (model: string, x: number, y: number, z: number, yaw = 0, scale: Prop['scale'] = 1) => out.push({ model, x, y, z, yaw, scale });
    // banconi
    put('binder_notebook', -4.5, 1.07, 15.45, 0.12, 0.75); put('clipboard', -6.3, 1.07, 15.42, -0.2); put('desk_lamp_arm_01', -7.6, 1.07, 15.55, 0.6, 0.75);
    put('potted_plant_04', 7.6, 1.07, 15.55, 0.4, 1.5); put('clipboard', 4.7, 1.07, 15.42, 0.25); put('cardboard_box_01', 3.2, 1.07, 15.55, 1.2, 0.6);
    // angolo Club e officina
    put('tea_set_01', 8.22, 0.905, 9.9, 1.57, 0.8); put('binder_notebook', 8.2, 0.905, 10.9, 1.3, 0.8); put('potted_plant_04', 8.4, 0.905, 9.22, 0, 1.3);
    // pareti
    put('wall_clock', -8.68, 2.05, 15.2, -1.57, 1.25);
    // vasi accanto alla fontana delle fioriere: sopra le fioriere stesse
    for (const [x, z] of PLANTERS) if (Math.abs(x) > 5) put('potted_plant_02', x, 0.42, z, x, 0.62);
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
      for (let i=-2; i<=2; i++) {
        const x = cx+i, z = b.z0+0.8;
        if (storage) {
          for (let j=0; j<(i%2 ? 1 : 2); j++) {
            const y = 1.16+j*0.64;
            g.box(x,y,z,0.86,0.61,0.74,WOOD);
            for (const s of [-1,1]) g.box(x+s*0.32,y,z,0.065,0.63,0.76,DARK);
            g.box(x,y,z+0.38,0.28,0.13,0.025,CREAM);
          }
        } else {
          g.cyl(x,0.94,z,0.33,0.28,0.18,STONE);
          g.cyl(x,1.3,z,0.24,0.24,0.085,i%2 ? COPPER : HONEY,'z');
          g.cyl(x,1.3,z+0.05,0.16,0.16,0.02,i%2 ? HONEY : COPPER,'z');
          lit.box(x,1.035,z,0.52,0.025,0.44,0xffdf9a);
        }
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
    for (const s of [-1, 1]) { lit.box(cx + s * w * 0.31, 1.5, b.z1 + 0.02, 0.8, 0.8, 0.06, 0xffd98f); g.box(cx + s * w * 0.31, 1.5, b.z1 + 0.05, 0.05, 0.84, 0.05, CREAM); g.box(cx + s * w * 0.31, 1.05, b.z1 + 0.1, 0.95, 0.08, 0.2, CREAM); }
  }

  private dungeon(g: Geo, lit: Geo): void {
    const { x0, x1, z0, z1 } = DUNGEON, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    g.frustum(cx, cz, 0, x1 - x0, z1 - z0, 3.9, x1 - x0 - 0.7, z1 - z0 - 0.6, KEEP);
    for (let i = 0; i < 6; i++) { g.box(x0 + 0.7 + i * 1.1, 4.1, z0 + 0.5, 0.6, 0.5, 0.5, 0x7d7880); g.box(x0 + 0.7 + i * 1.1, 4.1, z1 - 0.5, 0.6, 0.5, 0.5, 0x7d7880); }
    // portone ad arco rivolto alla piazza (+x)
    g.box(x1 - 0.02, 1.1, cz, 0.3, 2.2, 2, OAK); g.segs = 14; g.cyl(x1 - 0.02, 2.2, cz, 1, 1, 0.3, OAK, 'x'); g.segs = 8;
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; g.box(x1 + 0.08, 2.2 + Math.sin(a) * 1.18, cz + Math.cos(a) * 1.18, 0.34, 0.36, 0.4, STONE); }
    for (const s of [-1, 1]) { g.box(x1 + 0.08, 1.1, cz + s * 1.18, 0.34, 2.2, 0.36, STONE); g.cyl(x1 + 0.35, 1.7, cz + s * 1.8, 0.05, 0.08, 0.7, WOOD); lit.sphere(x1 + 0.35, 2.15, cz + s * 1.8, 0.12, 0.2, 0.12, 0xffb050); }
    for (const y of [0.6, 1.7]) g.box(x1 + 0.15, y, cz, 0.05, 0.12, 1.8, COPPER);
    g.cyl(x1 + 0.17, 1.15, cz, 0.16, 0.16, 0.06, HONEY, 'x');
  }

  private sign(key: Key | 'title', x: number, y: number, z: number, w: number, h: number, ry: number, fg: string, bg: string): void {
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
      const text = s.key === 'title' ? 'DETECTOR CONTEST' : t(s.key);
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
