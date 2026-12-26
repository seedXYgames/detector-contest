// Allestimento della Hall of Fame: teche delle season, pezzi unici, tabelloni. Tutto viene dal server; dove i dati mancano si vede il cantiere o un posto vuoto.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { finish } from '../shared/finish';
import { showcases, TABLETS, UNIQUES, type HallView, type SeasonView, type Showcase, type Trophy } from '../shared/hall';
import { MUSEUM, PODIUM, SEASON_WALL, UNIQUE_CASES, WING, type Vec2 } from '../shared/world';
import { label, lang as L } from './engraving';
import { Geo, type V3 } from './geo';
import { getLang, monthName, num } from './i18n';
import { model } from './metalwork';
import type { Net } from './net';
import { Props, type Prop } from './props';
import { coated, HALL_TINTS, type Village } from './village';

const { MARBLE, PALE, BEAM, OAK, GOLD, VELVET, GREEN, PLANK, WHITE, HONEY } = HALL_TINTS, BLACK = 0x1d1f22;
const FONT = 'Cinzel, Georgia, serif', TEXT = 'Georgia, serif';
type Ctx = CanvasRenderingContext2D;
/** Verso in cui guarda una superficie verticale. */
type Face = [number, number];

/** Rettangolo dritto davanti a chi guarda, con la sua parte di texture. */
class Sheet {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private idx: number[] = [];
  add(x: number, y: number, z: number, w: number, h: number, [nx, nz]: Face, [u0, v0, u1, v1] = [0, 0, 1, 1]): this {
    // destra di chi guarda
    const rx = -nz * (w / 2), rz = nx * (w / 2), o = this.pos.length / 3;
    this.pos.push(x - rx, y - h / 2, z - rz, x + rx, y - h / 2, z + rz, x + rx, y + h / 2, z + rz, x - rx, y + h / 2, z - rz);
    for (let i = 0; i < 4; i++) this.nor.push(nx, 0, nz);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1); this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    return this;
  }
  build(name: string, scene: Scene, mat: StandardMaterial): Mesh {
    const m = new Mesh(name, scene), vd = new VertexData();
    vd.positions = this.pos; vd.normals = this.nor; vd.uvs = this.uv; vd.indices = this.idx; vd.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.freezeWorldMatrix();
    return m;
  }
}
/** Aggiunge un pezzo già modellato, spostato e rimpicciolito. */
function place(g: Geo, p: Geo, x: number, y: number, z: number, size: number, yaw: number): void {
  const o = g.pos.length / 3, c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < p.pos.length; i += 3) {
    g.pos.push(x + (p.pos[i] * c + p.pos[i + 2] * s) * size, y + p.pos[i + 1] * size, z + (p.pos[i + 2] * c - p.pos[i] * s) * size);
    g.nor.push(p.nor[i] * c + p.nor[i + 2] * s, p.nor[i + 1], p.nor[i + 2] * c - p.nor[i] * s);
  }
  for (const v of p.col) g.col.push(v);
  for (const i of p.idx) g.idx.push(i + o);
}
/** Appoggia il pezzo a quota zero, centrato e con il lato maggiore lungo 1. */
function stand(g: Geo): Geo {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  g.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const k = 1 / Math.max(hi[0] - lo[0], hi[1] - lo[1]), off = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  for (let i = 0; i < g.pos.length; i++) g.pos[i] = (g.pos[i] - off[i % 3]) * k;
  return g;
}
/** Sagoma scura di un pezzo mai trovato: si riconosce la forma, non sembra un ritrovamento. */
function shadow(type: string): Geo {
  const g = model(type, null, 2);
  for (let i = 0; i < g.col.length; i++) if (i % 4 < 3) g.col[i] = 0.09 + 0.05 * g.col[i];
  return stand(g);
}
const shape = (t: Trophy): Geo => { const f = finish(t.type, t.serial); return stand(model(t.type, f.rgb, f.grade, t.mark)); };

const DARK = '#122b28', INK = '#fff3d2', GILT = '#e3b95a', AMBER = '#f2b632', NIGHT = '#17181a';
type Rect = [number, number, number, number];
/** Foglio stampato: una texture divisa in riquadri e la maglia che li appende al loro posto. */
class Print {
  readonly tex: DynamicTexture; readonly sheet = new Sheet(); readonly c: Ctx;
  constructor(scene: Scene, readonly w: number, readonly h: number) {
    this.tex = new DynamicTexture('print', { width: w, height: h }, scene, true); this.tex.anisotropicFilteringLevel = 16; this.c = this.tex.getContext() as unknown as Ctx;
  }
  hang(x: number, y: number, z: number, w: number, h: number, f: Face, [a, b, u, v]: Rect = [0, 0, this.w, this.h]): void { this.sheet.add(x, y, z, w, h, f, [a / this.w, 1 - (b + v) / this.h, (a + u) / this.w, 1 - b / this.h]); }
  build(scene: Scene): Mesh {
    const m = new StandardMaterial('print', scene); m.diffuseTexture = this.tex; m.emissiveTexture = this.tex; m.emissiveColor.set(0.55, 0.55, 0.55); m.specularColor.set(0.02, 0.02, 0.02); m.maxSimultaneousLights = 8; m.backFaceCulling = false;
    return this.sheet.build('print', scene, m);
  }
}
/** Tabelloni: [centro x, y, z, larghezza, altezza, verso]. */
const BOARDS: [number, number, number, number, number, Face][] = [
  [7.75, 2.15, MUSEUM.z0 + 0.45, 3.0, 2.2, [0, 1]], [14.75, 2.15, MUSEUM.z0 + 0.45, 3.0, 2.2, [0, 1]],
  [WING.x0 + 0.45, 2.3, -9.05, 2.7, 1.98, [1, 0]], [WING.x0 + 0.15, 2.3, -14.3, 2.6, 1.907, [1, 0]],
];
/** Riquadri del foglio del podio: titolo in alto, sotto i tre gradini. */
const TITLE: Rect = [0, 0, 1280, 170], step = (i: number): Rect => [i * 427, 180, 420, 210], plaque = (i: number): Rect => [(i % 2) * 640, Math.floor(i / 2) * 260, 630, 250];
interface Bay { print: Print; head: Rect; labels: Rect[]; c: Showcase }

export class Hall {
  private view: HallView | null = null;
  private known = ''; private call = 0; private asked = -Infinity; private seen = true; private inside = false;
  private meshes: Mesh[] = []; private spin: Mesh[] = []; private props: Props | null = null;
  private fixed: Mesh[] = [];
  private boards: Print[] = []; private steps: Print; private plaques: Print; private bays: Bay[] = [];
  private metal: StandardMaterial; private dark: StandardMaterial;
  /** Vetro sempre limpido e schienale retroilluminato: di sera le finestre del villaggio si scaldano, le teche no. */
  private clear: StandardMaterial; private back: StandardMaterial;

  constructor(private scene: Scene, private village: Village) {
    const metal = (this.metal = new StandardMaterial('relic', scene)); metal.specularColor.set(0.85, 0.8, 0.7); metal.specularPower = 42; metal.emissiveColor.set(0.24, 0.22, 0.18); metal.maxSimultaneousLights = 8; metal.backFaceCulling = false;
    const dark = (this.dark = new StandardMaterial('shadow', scene)); dark.specularColor.set(0.1, 0.1, 0.1); dark.maxSimultaneousLights = 8; dark.backFaceCulling = false;
    const clear = (this.clear = new StandardMaterial('caseGlass', scene)); clear.alpha = 0.17; clear.specularColor.set(0.5, 0.5, 0.48); clear.specularPower = 90; clear.maxSimultaneousLights = 8; clear.backFaceCulling = false;
    const back = (this.back = new StandardMaterial('caseBack', scene)); back.emissiveColor.set(0.5, 0.43, 0.31); back.diffuseColor.set(0.5, 0.5, 0.5); back.specularColor.set(0, 0, 0); back.maxSimultaneousLights = 8;
    const frames = coated(new Geo(41)); frames.jit = 0.02;
    for (const [x, y, z, w, h, f] of BOARDS) {
      const b = new Print(scene, 1280, 939); this.boards.push(b); b.hang(x + f[0] * 0.02, y, z + f[1] * 0.02, w, h, f); this.fixed.push(b.build(scene));
      const flat = (a: number, b: number, c: number, d: number, e: number, hex: number) => frames.box(x + (f[0] ? c : a), y + b, z + (f[0] ? a : c), f[0] ? 0.05 : d, e, f[0] ? d : 0.05, hex);
      flat(0, 0, -0.03, w + 0.16, h + 0.16, BEAM);
      for (const s of [-1, 1]) { flat(0, s * (h / 2 + 0.05), 0.01, w + 0.2, 0.09, GOLD); flat(s * (w / 2 + 0.05), 0, 0.01, 0.09, h + 0.2, GOLD); }
    }
    const cx = PODIUM[0].x;
    const steps = (this.steps = new Print(scene, 1280, 400)); steps.hang(cx, 3.5, MUSEUM.z0 + 0.42, 3.9, 0.518, [0, 1], TITLE); frames.box(cx, 3.5, MUSEUM.z0 + 0.38, 4.04, 0.64, 0.05, GOLD);
    PODIUM.forEach(({ x, z, h }, i) => steps.hang(x, h / 2 + 0.03, z + 0.475, 0.8, 0.4, [0, 1], step(i)));
    this.fixed.push(steps.build(scene));
    // leggii davanti alle teche dei pezzi unici
    const plaques = (this.plaques = new Print(scene, 1280, 780));
    UNIQUE_CASES.forEach(([x, z], i) => { plaques.hang(x, 0.47, z + 0.475, 0.9, 0.357, [0, 1], plaque(i)); frames.box(x, 0.47, z + 0.44, 0.96, 0.42, 0.05, GOLD); });
    this.fixed.push(plaques.build(scene));
    const m = frames.build('frames', scene, village.stone); m.receiveShadows = true; m.freezeWorldMatrix(); this.fixed.push(m);
    document.fonts.ready.then(() => this.relabel(), () => undefined);
  }

  /** Chiede al server lo stato delle sale. Le teche si rifanno solo se è cambiato qualcosa. */
  async load(net: Net): Promise<void> {
    const call = ++this.call; this.asked = performance.now();
    const r = await net.request('hall');
    if (!r.ok || call !== this.call) return;
    this.view = r.data as HallView;
    const key = JSON.stringify([this.view.now.month, this.view.now.trophies, this.view.past]);
    if (key !== this.known) { this.known = key; this.furnish(showcases(this.view), this.view.now.trophies); }
    this.relabel();
  }
  /** Da lontano l'interno non si disegna; entrando i numeri si aggiornano. */
  update(net: Net, me: Vec2, arena: boolean, dt: number): void {
    const near = !arena && Math.hypot(me.x - 14, me.z + 13) < 34;
    if (near !== this.seen) { this.seen = near; for (const m of [...this.fixed, ...this.meshes, ...this.spin, ...(this.props?.meshes ?? [])]) m.setEnabled(near); }
    if (!near) { this.inside = false; return; }
    for (const m of this.spin) m.rotation.y += dt * 0.5;
    const inside = [MUSEUM, WING].some((b) => me.x > b.x0 && me.x < b.x1 && me.z > b.z0 && me.z < b.z1);
    if (inside && !this.inside && performance.now() - this.asked > 15000) void this.load(net);
    this.inside = inside;
  }

  // ------------------------------------------------------------ teche

  private furnish(cases: Showcase[], mine: Trophy[]): void {
    for (const m of [...this.meshes, ...this.spin]) m.dispose();
    for (const { print } of this.bays) print.tex.dispose();
    this.props?.dispose(); this.meshes = []; this.spin = []; this.bays = [];
    const g = coated(new Geo(17)), glass = new Geo(5), lit = new Geo(7), relics = new Geo(1), dark = new Geo(1), back = new Geo(9), props: Prop[] = []; g.jit = 0.03;
    // in senso orario dall'arco: parete di sinistra verso il fondo, poi quella di destra verso l'ingresso
    const row = Math.ceil(cases.length / 2), room = SEASON_WALL.z1 - SEASON_WALL.z0;
    cases.forEach((c, i) => {
      const left = i < row, n = left ? row : cases.length - row, k = left ? i : i - row, w = room / n, side = left ? -1 : 1;
      this.bay(g, back, glass, lit, relics, dark, props, left ? MUSEUM.x1 - 0.32 : MUSEUM.x0 + 0.32, left ? SEASON_WALL.z1 - (k + 0.5) * w : SEASON_WALL.z0 + (k + 0.5) * w, side, w - 0.2, c, c.n - (this.view?.now.n ?? 0));
    });
    UNIQUE_CASES.forEach(([x, z], i) => {
      const u = UNIQUES[i], won = mine.find((t) => t.type === u?.key);
      g.cyl(x, 0.09, z, 0.5, 0.5, 0.1, PALE, 'y', 28); g.cyl(x, 0.41, z, 0.4, 0.43, 0.6, BEAM, 'y', 28); g.cyl(x, 0.74, z, 0.49, 0.47, 0.08, PALE, 'y', 28); g.cyl(x, 0.795, z, 0.42, 0.42, 0.03, GOLD, 'y', 28); g.cyl(x, 0.82, z, 0.39, 0.39, 0.03, GREEN, 'y', 28);
      glass.cyl(x, 1.24, z, 0.41, 0.41, 0.84, 0xd8ecee, 'y', 28); g.cyl(x, 1.68, z, 0.43, 0.43, 0.05, GOLD, 'y', 28); lit.cyl(x, 1.65, z, 0.36, 0.36, 0.02, 0xfff0cc, 'y', 24); g.sphere(x, 1.73, z, 0.06, 0.06, 0.06, GOLD, 10, 8);
      for (let k = 0; k < 4; k++) { const a = (k + 0.5) * (Math.PI / 2); g.cyl(x + Math.cos(a) * 0.405, 1.24, z + Math.sin(a) * 0.405, 0.012, 0.012, 0.86, GOLD, 'y', 6); }
      if (!u) return;
      const m = (won ? shape(won) : shadow(u.key)).build(`relic.${u.key}`, this.scene, won ? this.metal : this.dark); m.position.set(x, 0.9, z); m.scaling.setAll(0.64); this.spin.push(m);
    });
    const { stone, lit: glow } = this.village;
    for (const [n, geo, mat] of [['cases', g, stone], ['caseGlass', glass, this.clear], ['caseBack', back, this.back], ['caseLight', lit, glow], ['relics', relics, this.metal], ['shadows', dark, this.dark]] as const) {
      if (geo.empty) continue;
      const m = geo.build(n, this.scene, mat); m.freezeWorldMatrix(); m.receiveShadows = n === 'cases'; this.meshes.push(m);
    }
    for (const { print } of this.bays) this.meshes.push(print.build(this.scene));
    this.props = new Props(this.scene, props);
    this.seen = true;
  }
  /**
   * Grande teca a parete, larga `w`, contro il muro in `x` con il centro in `z`; `s` = verso in cui guarda.
   * `ahead`: 0 o meno = finita, 1 = quasi pronta, 2 = ossatura, 3 = ancora sul disegno.
   */
  private bay(g: Geo, back: Geo, glass: Geo, lit: Geo, relics: Geo, dark: Geo, props: Prop[], x: number, z: number, s: 1 | -1, w: number, c: Showcase, ahead: number): void {
    // u = verso destra di chi guarda, d = distanza dal muro
    const box = (to: Geo, u: number, y: number, d: number, su: number, sy: number, sd: number, hex: number) => to.box(x + s * d, y, z + s * u, sd, sy, su, hex);
    const tool = (model: string, u: number, y: number, d: number, yaw: number, scale = 1, pitch = 0) => props.push({ model, x: x + s * d, y, z: z + s * u, yaw: yaw + (s * Math.PI) / 2, scale, pitch });
    const D = 0.84, done = ahead <= 0, col = (w - 0.4) / 3, print = new Print(this.scene, 1280, 1024), hw = w - 0.08, head: Rect = [0, 0, 1280, Math.min(540, Math.round((1280 * 0.66) / hw))], labels: Rect[] = [];
    const face: Face = [s, 0];
    print.hang(x + s * (D + 0.07), 3.02, z, hw, 0.66, face, head);
    this.bays.push({ print, head, labels, c });
    if (ahead <= 1) {
      // base, schienale chiaro, lesene e trabeazione
      box(g, 0, 0.1, D / 2, w, 0.12, D + 0.08, PALE); box(g, 0, 0.36, D / 2, w - 0.04, 0.42, D, BEAM); box(g, 0, 0.6, D / 2, w, 0.07, D + 0.06, PALE);
      box(back, 0, 1.65, 0.05, w - 0.1, 2.05, 0.06, WHITE);
      for (const k of [-1, 1]) { box(g, k * (w / 2 - 0.08), 1.65, D / 2, 0.16, 2.05, D, MARBLE); for (const y of [0.68, 2.62]) box(g, k * (w / 2 - 0.08), y, D / 2, 0.2, 0.07, D + 0.05, GOLD); }
      box(g, 0, 3.02, D / 2, w, 0.7, D + 0.1, BEAM); for (const y of [2.67, 3.38]) box(g, 0, y, D / 2, w + 0.06, 0.05, D + 0.18, GOLD);
      box(lit, 0, 2.62, D - 0.1, w - 0.4, 0.025, 0.05, 0xfff0cc);
      // due ripiani, tre posti ciascuno
      const size = Math.min(0.64, col * 0.72);
      for (const r of [0, 1]) {
        const y = r ? 0.84 : 1.74, d = r ? 0.6 : 0.42;
        box(g, 0, y + 0.03, d / 2, w - 0.34, 0.05, d, BEAM); box(g, 0, y - 0.05 + 0.03, d + 0.01, w - 0.34, 0.24, 0.03, BEAM);
        for (let k = 0; k < 3; k++) {
          const u = (k - 1) * col, i = r * 3 + k, type = UNIQUES[i];
          if (!type || !done) continue;
          const rect: Rect = [k * 427, 1024 - (2 - r) * 226, 420, Math.min(220, Math.round((420 * 0.22) / (col - 0.06)))]; labels[i] = rect;
          print.hang(x + s * (d + 0.035), y - 0.02, z + s * u, col - 0.06, 0.22, face, rect);
          const won = c.trophies.find((t) => t.type === type.key);
          place(won ? relics : dark, won ? shape(won) : shadow(type.key), x + s * (d - 0.2), y + 0.07, z + s * u, size, (s * Math.PI) / 2);
        }
      }
    }
    if (c.state === 'past') box(glass, 0, 1.65, D - 0.02, w - 0.32, 1.98, 0.015, 0xd8ecee);
    if (ahead === 1) {
      // manca il vetro: attrezzi sui ripiani, e il nastro
      tool('metal_toolbox', -col, 0.93, 0.36, 0.2, 1.4); tool('measuring_tape_01', -0.1, 0.93, 0.4, 0.7, 1.7); tool('cross_pein_hammer', 0.3, 0.96, 0.4, 0.6, 1.5, Math.PI / 2); tool('wooden_crate_01', col, 0.9, 0.34, 0.1, 1);
      this.tape(g, box, w, D + 0.05);
    }
    if (ahead >= 2) {
      // il progetto appeso al muro
      const plan: Rect = [0, 520, 1024, 500]; const pw = Math.min(w - 0.5, 3.1); print.hang(x + s * 0.06, 1.75, z, pw, (pw * 500) / 1024, face, plan); blueprint(print.c, plan);
      for (const k of [-1, 1]) for (const d of ahead === 2 ? [0.1, D] : [D]) box(g, k * (w / 2 - 0.08), 1.7, d, 0.09, 3.3, 0.09, OAK);
      box(g, 0, 3.02, D, w, 0.72, 0.07, OAK);
    }
    if (ahead === 2) {
      for (const y of [0.3, 0.62]) for (const d of [0.1, D]) box(g, 0, y, d, w - 0.1, 0.08, 0.06, PLANK);
      for (let k = 0; k < 5; k++) if (k !== 3) box(g, (k - 2) * ((w - 0.2) / 5), 0.68, D / 2, (w - 0.2) / 5 - 0.03, 0.035, D + 0.05, PLANK);
      for (const k of [-1, 1]) box(g, k * (w / 2 - 0.08), 1.7, D / 2, 0.06, 0.08, D, PLANK);
      tool('metal_toolbox', -col, 0.7, 0.34, 0.3, 1.1); tool('wooden_crate_01', w * 0.28, 0.72, 0.42, 0.2, 1.05); this.tape(g, box, w, D + 0.06);
    }
    if (ahead === 3) {
      tool('wooden_crate_01', -w * 0.3, 0.05, 0.45, 0.15, 1.5); tool('wooden_crate_01', -w * 0.29, 0.55, 0.45, -0.12, 1.3); tool('wooden_crate_01', -w * 0.05, 0.05, 0.5, 0.3, 1.35);
      for (let k = 0; k < 7; k++) box(g, w * 0.22, 0.09 + k * 0.055, 0.34, w * 0.4, 0.045, 0.3 + 0.04 * (k % 2), k % 2 ? PLANK : OAK);
      this.tape(g, box, w, D + 0.06);
    }
  }
  /** Un solo nastro giallo e nero, teso da un montante all'altro con un filo di pancia. */
  private tape(g: Geo, box: (to: Geo, u: number, y: number, d: number, su: number, sy: number, sd: number, hex: number) => void, w: number, d: number): void {
    const n = 22; for (let k = 0; k < n; k++) { const q = (k + 0.5) / n; box(g, (q - 0.5) * w, 1.08 - 0.09 * Math.sin(q * Math.PI), d, w / n + 0.004, 0.085, 0.012, k % 2 ? HONEY : BLACK); }
  }

  // ------------------------------------------------------------ scritte

  /** Ridisegna targhe e tabelloni, anche quando cambia la lingua. */
  relabel(): void {
    const v = this.view; if (!v) return;
    const day = (year: boolean) => new Date(v.now.ends - 1).toLocaleDateString(getLang(), { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' as const } : {}) });
    for (const { print, head, labels, c: s } of this.bays) {
      const c = print.c, [, , w, h] = head, wip = s.state === 'next';
      c.fillStyle = wip ? AMBER : DARK; c.fillRect(0, 0, w, h);
      if (wip) { stripes(c, 0, 0, w, h * 0.075); stripes(c, 0, h * 0.925, w, h * 0.075); } else { c.strokeStyle = GILT; c.lineWidth = 7; c.strokeRect(12, 12, w - 24, h - 24); }
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = wip ? NIGHT : INK;
      fit(c, `SEASON ${s.n}`, w / 2, h * 0.31, w - 90, h * 0.38, FONT, 900); fit(c, monthName(s.month), w / 2, h * 0.585, w - 90, h * 0.22, TEXT, 700);
      if (!wip) c.fillStyle = GILT;
      fit(c, wip ? L('Lavori in corso', 'Work in progress') : s.state === 'now' ? L(`In corso, si chiude il ${day(false)}`, `Running, closes on ${day(false)}`) : L(`Pezzi unici trovati: ${s.trophies.length} su ${UNIQUES.length}`, `Unique pieces found: ${s.trophies.length} of ${UNIQUES.length}`), w / 2, h * 0.8, w - 110, h * 0.17, TEXT, 700);
      labels.forEach((r, i) => { const won = s.trophies.find((t) => t.type === UNIQUES[i].key); tag(c, r, label(UNIQUES[i].key, won?.serial), won ? won.by : s.state === 'past' ? L('Mai ritrovato', 'Never found') : ''); });
      print.tex.update();
    }
    UNIQUES.slice(0, UNIQUE_CASES.length).forEach((u, i) => { const won = v.now.trophies.find((t) => t.type === u.key); tag(this.plaques.c, plaque(i), label(u.key, won?.serial), won ? L(`Trovato da ${won.by}`, `Found by ${won.by}`) : L('Ancora da trovare', 'Yet to be found')); });
    this.plaques.tex.update();
    // podio
    const c = this.steps.c, top = v.last?.top ?? [];
    c.fillStyle = DARK; c.fillRect(0, 0, 1280, 400); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK;
    fit(c, v.last ? L(`CAMPIONI DELLA SEASON ${v.last.n}`, `SEASON ${v.last.n} CHAMPIONS`) : L('PODIO DELLA SEASON', 'SEASON PODIUM'), 640, 90, 1180, 96, FONT, 900);
    PODIUM.forEach((_, i) => {
      const [x, y, w, h] = step(i), who = top[i]; c.fillStyle = ['#f0c04a', '#d5dee4', '#d58d57'][i]; c.fillRect(x, y, w, h); c.fillStyle = NIGHT;
      fit(c, `${i + 1}°`, x + w / 2, y + h * (who ? 0.34 : 0.54), w - 40, who ? 110 : 170, TEXT, 900); if (who) fit(c, who.name, x + w / 2, y + h * 0.77, w - 30, 66, TEXT, 700);
    });
    this.steps.tex.update();
    const [left, right, now, race] = this.boards;
    if (v.last) {
      this.draw(left, L('Classifica finale', 'Final standings'), v.last, (c) => ranking(c, v.last!, L('Nessun punteggio', 'No scores')));
      this.draw(right, L('Statistiche', 'Statistics'), v.last, (c) => numbers(c, v.last!));
    } else for (const [b, title] of [[left, L('Classifica finale', 'Final standings')], [right, L('Statistiche', 'Statistics')]] as const)
      this.draw(b, title, null, (c) => {
        stripes(c, 40, 235, 1200, 60); stripes(c, 40, 830, 1200, 60); c.fillStyle = INK; c.textAlign = 'center';
        fit(c, L('In allestimento', 'Being set up'), 640, 420, 1160, 120, FONT, 900);
        fit(c, L(`La Season ${v.now.n} si chiude`, `Season ${v.now.n} closes on`), 640, 570, 1160, 80, TEXT, 700);
        c.fillStyle = GILT; fit(c, L(`il ${day(true)}`, day(true)), 640, 690, 1160, 92, TEXT, 700);
      });
    this.draw(race, L('Classifica', 'Standings'), v.now, (c) => ranking(c, v.now, L('Nessun ritrovamento', 'No finds yet')));
    this.draw(now, L('In numeri', 'In numbers'), v.now, (c) => numbers(c, v.now));
  }
  private draw(b: Print, title: string, s: SeasonView | null, body: (c: Ctx) => void): void {
    const c = b.c;
    c.fillStyle = DARK; c.fillRect(0, 0, b.w, b.h); c.strokeStyle = GILT; c.lineWidth = 6; c.strokeRect(18, 18, b.w - 36, b.h - 36);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = GILT; fit(c, title.toUpperCase(), 640, s ? 92 : 125, 1160, 104, FONT, 900);
    if (s) { c.fillStyle = INK; fit(c, `Season ${s.n} · ${monthName(s.month)}`, 640, 182, 1160, 60, TEXT, 700); c.fillStyle = GILT; c.fillRect(60, 226, b.w - 120, 5); }
    body(c); b.tex.update();
  }
}
/** Scritta che si restringe finché sta nella larghezza data. */
function fit(c: Ctx, text: string, x: number, y: number, room: number, size: number, font: string, weight: number): void {
  c.font = `${weight} ${size}px ${font}`;
  const w = c.measureText(text).width; if (w > room) c.font = `${weight} ${(size * room) / w}px ${font}`;
  c.fillText(text, x, y);
}
/** Bande gialle e nere da cantiere. */
function stripes(c: Ctx, x: number, y: number, w: number, h: number): void {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = AMBER; c.fillRect(x, y, w, h); c.fillStyle = NIGHT;
  for (let k = -h; k < w; k += h * 1.7) { c.beginPath(); c.moveTo(x + k, y + h); c.lineTo(x + k + h * 0.85, y + h); c.lineTo(x + k + h * 1.85, y); c.lineTo(x + k + h, y); c.fill(); }
  c.restore();
}
/** Targhetta: nome su una o due righe e, sotto, chi l'ha trovato. */
function tag(c: Ctx, [x, y, w, h]: Rect, name: string, by: string): void {
  c.fillStyle = DARK; c.fillRect(x, y, w, h); c.strokeStyle = GILT; c.lineWidth = 4; c.strokeRect(x + 5, y + 5, w - 10, h - 10);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK;
  const words = name.split(' '), cut = h > 150 && words.length > 2 ? Math.ceil(words.length / 2) : 0, lines = cut ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [name], rows = lines.length + (by ? 1 : 0), unit = (h - 16) / rows;
  lines.forEach((l, i) => fit(c, l, x + w / 2, y + 8 + unit * (i + 0.52), w - 36, unit * 0.82, TEXT, 700));
  if (by) { c.fillStyle = GILT; fit(c, by, x + w / 2, y + 8 + unit * (rows - 0.48), w - 36, unit * 0.72, TEXT, 700); }
}
/** Disegno tecnico della teca che verrà: linee bianche su carta blu, senza numeri inventati. */
function blueprint(c: Ctx, [x, y, w, h]: Rect): void {
  c.save(); c.translate(x, y); c.fillStyle = '#1f4e7a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffffff24'; c.lineWidth = 2;
  for (let k = 0; k <= w; k += 32) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, h); c.stroke(); } for (let k = 0; k <= h; k += 32) { c.beginPath(); c.moveTo(0, k); c.lineTo(w, k); c.stroke(); }
  c.strokeStyle = '#f2f8ff'; c.lineWidth = 5; c.strokeRect(14, 14, w - 28, h - 28); c.strokeRect(190, 60, 644, 74); c.strokeRect(210, 134, 604, 236); c.strokeRect(190, 370, 644, 60);
  c.lineWidth = 4; c.beginPath(); c.moveTo(210, 252); c.lineTo(814, 252); c.stroke();
  for (const cy of [196, 312]) for (const k of [-1, 0, 1]) { c.beginPath(); c.arc(512 + k * 190, cy, 34, 0, 7); c.stroke(); }
  // quote e squadra
  c.lineWidth = 3; for (const [a, b, d, e] of [[190, 460, 834, 460], [190, 448, 190, 472], [834, 448, 834, 472], [130, 60, 130, 430], [118, 60, 142, 60], [118, 430, 142, 430]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
  c.beginPath(); c.moveTo(880, 420); c.lineTo(970, 420); c.lineTo(880, 300); c.closePath(); c.stroke(); c.restore();
}
function line(c: Ctx, y: number, left: string, right: string, size: number, tint = INK): void {
  c.fillStyle = tint; c.textAlign = 'right'; fit(c, right, 1220, y, 520, size, TEXT, 700); const used = Math.min(520, c.measureText(right).width);
  c.textAlign = 'left'; fit(c, left, 64, y, 1120 - used, size, TEXT, 700); c.textAlign = 'center';
}
function ranking(c: Ctx, s: SeasonView, none: string): void {
  if (!s.top.length) { c.fillStyle = INK; fit(c, none, 640, 560, 1120, 100, TEXT, 700); return; }
  s.top.slice(0, 5).forEach((r, i) => line(c, 306 + i * 132, `${r.rank}. ${r.name}`, num(r.points), 92, ['#ffd56a', '#e6eef4', '#f0b184'][i]));
}
function numbers(c: Ctx, s: SeasonView): void {
  const y = s.tally, rows: [string, string][] = [
    [L('Cercatori', 'Seekers'), num(y.seekers)], [L('Pezzi recuperati', 'Pieces found'), num(y.pieces)], [L('Rari o migliori', 'Rare or better'), num(y.rare)],
    [L('Pezzi unici', 'Unique pieces'), `${s.trophies.length} / ${UNIQUES.length}`], [L('Tavole di rame', 'Copper tablets'), `${y.tablets} / ${TABLETS}`], [L('Buche scavate', 'Holes dug'), num(y.holes)],
  ];
  if (y.deepest) rows.push([L('Più profondo', 'Deepest'), `${Math.round(y.deepest.depth * 100)} cm`]);
  rows.forEach(([a, b], i) => line(c, 292 + i * (rows.length > 6 ? 97 : 112), a, b, 76));
}
