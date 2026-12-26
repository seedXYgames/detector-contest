// Allestimento della Hall of Fame: teche delle season, pezzi unici, tabelloni. Tutto viene dal server; dove i dati mancano si vede il cantiere o un posto vuoto.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { finish } from '../shared/finish';
import { showcases, TABLETS, UNIQUES, type HallView, type SeasonView, type Showcase, type Trophy } from '../shared/hall';
import { MUSEUM, PODIUM, SEASON_CASES, UNIQUE_CASES, WING, type Vec2 } from '../shared/world';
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
const shape = (t: Trophy): Geo => { const f = finish(t.type, t.serial); return model(t.type, f.rgb, f.grade, t.mark); };

interface Board { tex: DynamicTexture; w: number; h: number }
/** Tabelloni: [centro x, y, z, larghezza, altezza, verso]. */
const BOARDS: [number, number, number, number, number, Face][] = [
  [7.55, 2.3, MUSEUM.z0 + 0.45, 2.7, 1.9, [0, 1]], [14.95, 2.3, MUSEUM.z0 + 0.45, 2.7, 1.9, [0, 1]],
  [WING.x0 + 0.45, 2.3, -9.05, 2.7, 1.9, [1, 0]], [WING.x0 + 0.15, 2.3, -14.3, 2.55, 1.795, [1, 0]],
];
const PLATES = SEASON_CASES.length + UNIQUE_CASES.length, ROWS = Math.ceil(PLATES / 2), CELL = [512, 176] as const;

export class Hall {
  private view: HallView | null = null;
  private known = ''; private call = 0; private asked = -Infinity; private seen = true; private inside = false;
  private meshes: Mesh[] = []; private spin: Mesh[] = []; private props: Props | null = null;
  private fixed: Mesh[] = [];
  private boards: Board[] = []; private plates: DynamicTexture;
  private metal: StandardMaterial;

  constructor(private scene: Scene, private village: Village) {
    const metal = (this.metal = new StandardMaterial('relic', scene)); metal.specularColor.set(0.85, 0.8, 0.7); metal.specularPower = 42; metal.emissiveColor.set(0.24, 0.22, 0.18); metal.maxSimultaneousLights = 8; metal.backFaceCulling = false;
    const frames = coated(new Geo(41)); frames.jit = 0.02;
    for (const [x, y, z, w, h, f] of BOARDS) {
      const tex = new DynamicTexture('board', { width: 1024, height: 720 }, scene, true); this.boards.push({ tex, w: 1024, h: 720 });
      this.fixed.push(new Sheet().add(x + f[0] * 0.02, y, z + f[1] * 0.02, w, h, f).build('board', scene, this.printed(tex)));
      const flat = (a: number, b: number, c: number, d: number, e: number, hex: number) => frames.box(x + (f[0] ? c : a), y + b, z + (f[0] ? a : c), f[0] ? 0.05 : d, e, f[0] ? d : 0.05, hex);
      flat(0, 0, -0.03, w + 0.16, h + 0.16, BEAM);
      for (const s of [-1, 1]) { flat(0, s * (h / 2 + 0.05), 0.01, w + 0.2, 0.09, GOLD); flat(s * (w / 2 + 0.05), 0, 0.01, 0.09, h + 0.2, GOLD); }
    }
    const m = frames.build('frames', scene, village.stone); m.receiveShadows = true; m.freezeWorldMatrix(); this.fixed.push(m);
    // targhette di ottone di tutte le teche, in un'unica texture
    this.plates = new DynamicTexture('casePlates', { width: CELL[0] * 2, height: CELL[1] * ROWS }, scene, true);
    const plates = new Sheet(), part = (i: number) => { const u = (i % 2) / 2, v = 1 - (Math.floor(i / 2) + 1) / ROWS; return [u, v, u + 0.5, v + 1 / ROWS] as [number, number, number, number]; };
    SEASON_CASES.forEach(([x, z, side], i) => plates.add(x + side * 0.4, 0.66, z, 0.8, 0.275, [side, 0], part(i)));
    UNIQUE_CASES.forEach(([x, z], i) => plates.add(x, 0.7, z + 0.4, 0.62, 0.213, [0, 1], part(SEASON_CASES.length + i)));
    this.fixed.push(plates.build('casePlates', scene, this.printed(this.plates)));
    document.fonts.ready.then(() => this.relabel(), () => undefined);
  }
  private printed(tex: DynamicTexture): StandardMaterial {
    const m = new StandardMaterial('printed', this.scene); m.specularColor.set(0.08, 0.08, 0.06); m.maxSimultaneousLights = 8; m.diffuseTexture = tex; m.emissiveTexture = tex; m.emissiveColor.set(0.42, 0.42, 0.42); m.backFaceCulling = false;
    return m;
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
    this.props?.dispose(); this.meshes = []; this.spin = [];
    const g = coated(new Geo(17)), glass = new Geo(5), lit = new Geo(7), relics = new Geo(1), props: Prop[] = []; g.jit = 0.03;
    SEASON_CASES.forEach(([x, z, side], i) => {
      const c = cases[i];
      if (c.state === 'next') this.site(g, props, x, z, side, i); else this.season(g, glass, lit, relics, x, z, side, c);
    });
    UNIQUE_CASES.forEach(([x, z], i) => {
      this.vitrine(g, glass, lit, x, z, 0.8, 0.8, 0.92, 0.72);
      const won = mine.find((t) => t.type === UNIQUES[i]?.key);
      g.cyl(x, 0.985, z, 0.17, 0.15, 0.05, VELVET, 'y', 20);
      if (!won) return;
      const m = shape(won).build(`relic.${won.type}`, this.scene, this.metal); m.position.set(x, 1.29, z); m.scaling.setAll(0.52); this.spin.push(m);
    });
    if (!this.view?.last) for (const { x, z, h } of PODIUM) this.sheet(g, x, z, h + 0.05, 1.02, 0.96);
    const { stone, glass: pane, lit: glow } = this.village;
    for (const [n, geo, mat] of [['cases', g, stone], ['caseGlass', glass, pane], ['caseLight', lit, glow], ['relics', relics, this.metal]] as const) {
      if (geo.empty) continue;
      const m = geo.build(n, this.scene, mat); m.freezeWorldMatrix(); m.receiveShadows = n === 'cases'; this.meshes.push(m);
    }
    this.props = new Props(this.scene, props);
    this.seen = true;
  }
  /** Teca finita: base di marmo e quercia, spigoli d'ottone, vetro e luce. `sx`, `sz` = lati; `h` = piano; `tall` = vetro. */
  private vitrine(g: Geo, glass: Geo, lit: Geo, x: number, z: number, sx: number, sz: number, h: number, tall: number): void {
    g.box(x, 0.09, z, sx + 0.08, 0.1, sz + 0.08, PALE); g.box(x, h / 2 + 0.05, z, sx - 0.06, h - 0.1, sz - 0.06, BEAM); g.box(x, h, z, sx + 0.04, 0.07, sz + 0.04, PALE); g.box(x, h + 0.04, z, sx - 0.08, 0.04, sz - 0.08, GREEN);
    const a = sx / 2 - 0.015, b = sz / 2 - 0.015;
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) g.box(x + s * a, h + tall / 2, z + k * b, 0.022, tall, 0.022, GOLD);
      g.box(x, h + tall, z + s * b, sx, 0.03, 0.03, GOLD); g.box(x + s * a, h + tall, z, 0.03, 0.03, sz, GOLD);
      lit.box(x, h + tall - 0.03, z + s * (b - 0.035), sx - 0.12, 0.018, 0.018, 0xfff0cc);
    }
    glass.box(x, h + tall / 2 + 0.03, z, sx - 0.05, tall - 0.04, sz - 0.05, 0xd8ecee);
  }
  /** Una season intera in una teca: sei posti, su due gradini. Il posto di un pezzo mai ritrovato resta vuoto. */
  private season(g: Geo, glass: Geo, lit: Geo, relics: Geo, x: number, z: number, side: number, c: Showcase): void {
    const H = 0.92, open = c.state === 'now';
    if (!open) this.vitrine(g, glass, lit, x, z, 0.78, 1.24, H, 0.72);
    else {
      // la prossima da inaugurare: base pronta, vetro ancora da montare
      g.box(x, 0.09, z, 0.86, 0.1, 1.32, PALE); g.box(x, H / 2 + 0.05, z, 0.72, H - 0.1, 1.18, BEAM); g.box(x, H, z, 0.82, 0.07, 1.28, PALE); g.box(x, H + 0.04, z, 0.7, 0.04, 1.16, GREEN);
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + a * 0.375, H + 0.36, z + b * 0.605, 0.022, 0.72, 0.022, GOLD);
    }
    g.box(x - side * 0.17, H + 0.13, z, 0.32, 0.16, 1.12, GREEN);
    UNIQUES.slice(0, 6).forEach((u, i) => {
      const back = i < 3, px = x + side * (back ? -0.17 : 0.17), py = H + (back ? 0.21 : 0.06), pz = z + ((i % 3) - 1) * 0.37, won = c.trophies.find((t) => t.type === u.key);
      g.cyl(px, py + 0.015, pz, 0.1, 0.09, 0.03, VELVET, 'y', 16);
      if (won) place(relics, shape(won), px, py + 0.17, pz, 0.28, (side * Math.PI) / 2);
    });
  }
  /** Cantiere di una teca futura: telaio di legno grezzo, telo, nastro e attrezzi. */
  private site(g: Geo, props: Prop[], x: number, z: number, side: number, i: number): void {
    const a = 0.34, b = 0.56, at = (dx: number, y: number, dz: number): V3 => [x + side * dx, y, z + dz];
    for (const s of [-1, 1]) for (const k of [-1, 1]) g.box(x + s * a, 0.78, z + k * b, 0.07, 1.5, 0.07, OAK);
    for (const y of [0.16, 0.9, 1.5]) for (const s of [-1, 1]) { g.box(x + s * a, y, z, 0.05, 0.07, b * 2, PLANK); g.box(x, y, z + s * b, a * 2, 0.07, 0.05, PLANK); }
    for (let k = 0; k < 4; k++) g.box(x, 0.95, z - 0.42 + k * 0.28, a * 2 + 0.1, 0.03, 0.25, PLANK);
    // nastro bianco e rosso, a croce sul davanti
    for (const s of [-1, 1]) for (let k = 0; k < 10; k++) { const p = (q: number): V3 => at(a + 0.05 + (s > 0 ? 0.006 : 0), s > 0 ? 0.95 + q * 0.52 : 1.47 - q * 0.52, -b + q * b * 2); g.beam(p(k / 10), p((k + 1) / 10), 0.008, k % 2 ? HONEY : BLACK, 0.06); }
    // tavola su cui è fissata la targhetta
    g.box(x + side * 0.37, 0.66, z, 0.04, 0.34, 0.88, PLANK);
    const kind = i % 4, tool = (model: string, dx: number, y: number, dz: number, yaw: number, scale = 1, pitch = 0) => { const [px, , pz] = at(dx, 0, dz); props.push({ model, x: px, y, z: pz, yaw, scale, pitch }); };
    if (kind === 0) { this.sheet(g, x, z, 1.56, a * 2 + 0.14, b * 2 + 0.14, 0.4); tool('metal_toolbox', 0, 0.97, 0.1, side * 1.4); }
    if (kind === 1) { tool('wooden_crate_01', 0, 0.97, -0.05, Math.PI / 2 + 0.12, 0.9); tool('cross_pein_hammer', 0.02, 1.29, 0, 0.6, 1, Math.PI / 2); }
    if (kind === 2) { tool('measuring_tape_01', 0.12, 0.97, 0.25, 0.7, 1.4); for (let k = 0; k < 5; k++) g.box(x - side * 0.08, 0.985 + k * 0.035, z - 0.08, 0.16, 0.03, 0.8, k % 2 ? PLANK : OAK); }
    if (kind === 3) { this.sheet(g, x, z, 1.0, a * 2 + 0.02, b * 2 + 0.02, 0.24); tool('metal_toolbox', 0.02, 1.02, -0.2, side * 1.7); tool('measuring_tape_01', 0.1, 1.02, 0.28, 0.3, 1.4); }
  }
  /** Telo antipolvere: piano morbido e bordi che ricadono a onde. */
  private sheet(g: Geo, x: number, z: number, y: number, sx: number, sz: number, drop = 0.3): void {
    const n = 7, rim: V3[] = [], low: V3[] = [];
    const side = (ax: number, az: number, bx: number, bz: number) => { for (let k = 0; k < n; k++) { const q = k / n, dx = ax + (bx - ax) * q, dz = az + (bz - az) * q, out = 1.02 + 0.06 * Math.sin((rim.length) * 2.1); rim.push([x + dx * sx / 2, y + 0.012 * Math.sin(rim.length * 1.7), z + dz * sz / 2]); low.push([x + dx * out * sx / 2, y - drop * (0.8 + 0.25 * Math.sin(rim.length * 1.3)), z + dz * out * sz / 2]); } };
    side(-1, -1, 1, -1); side(1, -1, 1, 1); side(1, 1, -1, 1); side(-1, 1, -1, -1);
    rim.forEach((a, i) => { const j = (i + 1) % rim.length; g.quad(a, rim[j], low[j], low[i], WHITE, [a[0] - x, 0, a[2] - z]); g.tri([x, y + 0.02, z], a, rim[j], WHITE, [0, 1, 0]); });
  }

  // ------------------------------------------------------------ scritte

  /** Ridisegna targhette e tabelloni, anche quando cambia la lingua. */
  relabel(): void {
    const v = this.view; if (!v) return;
    const c = this.plates.getContext() as unknown as Ctx;
    const plate = (i: number, big: string, small: string, bare = false) => {
      const x = (i % 2) * CELL[0], y = Math.floor(i / 2) * CELL[1];
      c.fillStyle = bare ? '#d9bf8f' : '#c9a24a'; c.fillRect(x, y, ...CELL); c.strokeStyle = bare ? '#1d1f22' : '#6b4a1a'; c.lineWidth = 6; c.setLineDash(bare ? [26, 18] : []); c.strokeRect(x + 11, y + 11, CELL[0] - 22, CELL[1] - 22); c.setLineDash([]);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2c1d0c';
      fit(c, big, x + 256, y + 66, 450, 46, FONT, 800); fit(c, small, x + 256, y + 124, 450, 34, TEXT, 700);
    };
    const cases = showcases(v);
    cases.forEach((s, i) => plate(i, `Season ${s.n} · ${monthName(s.month)}`, s.state === 'past' ? L(`Pezzi unici ${s.trophies.length} su ${UNIQUES.length}`, `Unique pieces ${s.trophies.length} of ${UNIQUES.length}`) : s.state === 'now' ? L('In corso, si inaugura a fine mese', 'In progress, opens at month end') : L('Lavori in corso', 'Work in progress'), s.state === 'next'));
    UNIQUE_CASES.forEach((_, i) => {
      const u = UNIQUES[i]; if (!u) return;
      const won = v.now.trophies.find((t) => t.type === u.key);
      plate(cases.length + i, label(u.key, won?.serial), won ? L(`Trovato da ${won.by}`, `Found by ${won.by}`) : L('Ancora da trovare', 'Yet to be found'));
    });
    this.plates.update();
    const [left, right, now, race] = this.boards;
    if (v.last) {
      this.draw(left, L('Podio', 'Podium'), v.last, (c) => ranking(c, v.last!, L('Nessun punteggio in questa season', 'No scores this season')));
      this.draw(right, L('Statistiche', 'Statistics'), v.last, (c) => numbers(c, v.last!));
    } else for (const [b, title] of [[left, L('Podio', 'Podium')], [right, L('Statistiche', 'Statistics')]] as const)
      this.draw(b, title, null, (c) => {
        c.save(); c.beginPath(); c.rect(40, 200, 944, 70); c.rect(40, 590, 944, 70); c.clip();
        for (let k = -8; k < 16; k++) { c.fillStyle = k % 2 ? '#1d1f22' : '#e0a93f'; c.beginPath(); const x = k * 74; c.moveTo(x, 660); c.lineTo(x + 74, 660); c.lineTo(x + 534, 200); c.lineTo(x + 460, 200); c.fill(); }
        c.restore();
        c.fillStyle = '#f6e6bf'; fit(c, L('Lavori in corso', 'Work in progress'), 512, 360, 880, 74, FONT, 800);
        const day = new Date(v.now.ends - 1).toLocaleDateString(getLang(), { day: 'numeric', month: 'long', year: 'numeric' });
        fit(c, L(`La Season ${v.now.n} si chiude il ${day}`, `Season ${v.now.n} closes on ${day}`), 512, 460, 880, 44, TEXT, 700);
        fit(c, L('Da quel giorno qui restano i suoi risultati', 'Its results will be kept here from that day'), 512, 524, 880, 38, TEXT, 400);
      });
    this.draw(race, L('Classifica', 'Standings'), v.now, (c) => ranking(c, v.now, L('Nessun ritrovamento, per ora', 'No finds yet')));
    this.draw(now, L('La season in numeri', 'The season in numbers'), v.now, (c) => numbers(c, v.now));
  }
  private draw(b: Board, title: string, s: SeasonView | null, body: (c: Ctx) => void): void {
    const c = b.tex.getContext() as unknown as Ctx;
    c.fillStyle = '#1d3a36'; c.fillRect(0, 0, b.w, b.h); c.strokeStyle = '#c39855'; c.lineWidth = 4; c.strokeRect(18, 18, b.w - 36, b.h - 36);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f3d58a'; fit(c, title.toUpperCase(), 512, 76, 900, 60, FONT, 800);
    if (s) { c.fillStyle = '#d9c9a0'; fit(c, `Season ${s.n} · ${monthName(s.month)}`, 512, 136, 900, 36, TEXT, 700); }
    c.fillStyle = '#c39855'; c.fillRect(60, 168, b.w - 120, 3);
    body(c); b.tex.update();
  }
}
/** Scritta che si restringe finché sta nella larghezza data. */
function fit(c: Ctx, text: string, x: number, y: number, room: number, size: number, font: string, weight: number): void {
  c.font = `${weight} ${size}px ${font}`;
  const w = c.measureText(text).width; if (w > room) c.font = `${weight} ${(size * room) / w}px ${font}`;
  c.fillText(text, x, y);
}
function line(c: Ctx, y: number, left: string, right: string, size: number, tint = '#f6e6bf'): void {
  c.fillStyle = tint; c.textAlign = 'right'; c.font = `700 ${size}px ${TEXT}`; c.fillText(right, 950, y); const used = c.measureText(right).width;
  c.textAlign = 'left'; fit(c, left, 74, y, 840 - used, size, TEXT, 700); c.textAlign = 'center';
}
function ranking(c: Ctx, s: SeasonView, none: string): void {
  if (!s.top.length) { c.fillStyle = '#f6e6bf'; fit(c, none, 512, 400, 860, 46, TEXT, 700); return; }
  s.top.forEach((r, i) => line(c, 208 + i * (i < 3 ? 52 : 47) + (i < 3 ? 0 : 15), `${r.rank}.  ${r.name}`, num(r.points), i < 3 ? 42 : 34, ['#ffd56a', '#dbe6ee', '#e0a273'][i]));
}
function numbers(c: Ctx, s: SeasonView): void {
  const y = s.tally, rows: [string, string][] = [
    [L('Cercatori con un ritrovamento', 'Seekers with a find'), num(y.seekers)], [L('Pezzi recuperati', 'Pieces recovered'), num(y.pieces)], [L('Rari o migliori', 'Rare or better'), num(y.rare)],
    [L('Pezzi unici', 'Unique pieces'), `${s.trophies.length} / ${UNIQUES.length}`], [L('Tavole di rame', 'Copper tablets'), `${y.tablets} / ${TABLETS}`], [L('Buche scavate', 'Holes dug'), num(y.holes)], [L('Punti assegnati', 'Points awarded'), num(y.points)],
  ];
  if (y.deepest) rows.push([L('Più profondo', 'Deepest'), `${Math.round(y.deepest.depth * 100)} cm · ${y.deepest.by}`]);
  if (s.clubs[0]) rows.push([L('Club in testa', 'Top Club'), s.clubs[0].name]);
  rows.forEach(([a, b], i) => line(c, 212 + i * 54, a, b, 37));
}
