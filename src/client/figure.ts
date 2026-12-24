// Cercatori buffi: due teste e mezzo di altezza, stivali enormi, cuffie vistose. Tutto procedurale.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { DETECTORS, DIGGERS, PINPOINTERS, HAIRS, SKINS, WEAR_BY_KEY, WEAR_COLORS, type Body, type Outfit } from '../shared/catalog';
import type { Tool } from '../shared/protocol';
import { Geo, mixHex } from './geo';

const hex = (s: string): number => parseInt(s.slice(1), 16);
const GOLD = 0xe0b64a;
/** Metal detector in spalla: mano davanti al petto e punta alta dietro la schiena, nelle coordinate del personaggio. */
const SHOULDER = { hand: [0.29, 0.62, 0.26], tip: [0.38, 1.24, -0.6] } as const;
/** Zaino di chi guida: sul sedile accanto, davanti allo schienale. */
const PACK_SEAT = [0.51, 0.005, 0.06] as const;

export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private parts: Partial<Record<'body' | 'pack' | 'head' | 'legL' | 'legR' | 'armL' | 'armR', Mesh>> = {};
  private shaft!: Mesh; private coil!: Mesh; private spade!: Mesh; private pin!: Mesh;
  /** potenziamento di ogni strumento: colore e scintille valgono in mano e appesi alla cintura */
  levels: Partial<Record<Tool, number>> = {};
  private shine: Partial<Record<Tool, StandardMaterial>> = {};
  private stars: Partial<Record<Tool, Mesh[]>> = {};
  private phase = 0;

  private polish(): void {
    for (const [tool, mesh, long, wide] of [['detector', this.shaft, 1, 0.055], ['digger', this.spade, this.shovelLength, 0.085], ['pinpointer', this.pin, this.probeLength, 0.05]] as const) {
      const n = this.levels[tool] ?? 0, stars = (this.stars[tool] ??= []);
      if (!n) {
        mesh.material = this.mat; if (tool === 'detector') this.coil.material = this.mat;
        for (const star of stars) star.setEnabled(false);
        continue;
      }
      const glow = (this.shine[tool] ??= new StandardMaterial('polish', this.scene));
      const pulse = n < 5 ? 0 : (n < 7 ? 0.1 : 0.36 + (n - 7) * 0.19) * (1 + 0.25 * Math.sin(this.phase * 1.7));
      glow.specularPower = 36 + n * 8;
      glow.specularColor.setAll(n / 9);
      glow.emissiveColor.set(pulse, pulse * (n === 8 ? 0.35 : 0.72), pulse * (n === 9 ? 0.18 : 1.5));
      mesh.material = glow; if (tool === 'detector') this.coil.material = glow;
      const many = n < 7 ? 0 : 2 * (n - 5);
      for (let i = 0; i < Math.max(many, stars.length); i++) {
        if (i >= many) { stars[i].setEnabled(false); continue; }
        if (!stars[i]) {
          const g = new Geo(1);
          for (const dim of [[0.08, 0.012, 0.012], [0.012, 0.08, 0.012], [0.012, 0.012, 0.08]]) g.box(0, 0, 0, dim[0], dim[1], dim[2], 0xfff6d2);
          stars.push(g.build('spark', this.scene, glow, mesh));
        }
        const u = (this.phase * 0.24 + i * 0.618) % 1, a = i * 2.4 + this.phase;
        stars[i].setEnabled(true);
        stars[i].position.set(Math.sin(a) * wide, Math.cos(a) * wide, u * long);
        stars[i].scaling.setAll(Math.sin(u * Math.PI) ** 2 * (tool === 'pinpointer' ? 0.7 : 1));
      }
    }
  }
  private digT = 1;
  private cheerT = 9; private sadT = 9;
  /** 0 = detector in mano, 1 = in spalla */
  private carry = 0; private slow = 0; private running = false;
  private look = '';
  private equipment = '';
  private hips = 0.24;
  private shovelLength = 0.6;
  private probeLength = 0.27;
  private equipped = false;

  constructor(private scene: Scene, private mat: Material, private onMesh: (m: Mesh) => void) {
    this.root = new TransformNode('figure', scene);
  }

  dress(body: Body, outfit: Outfit, detector: string, digger?: string, pinpointer?: string): void {
    this.equipped = !!digger && !!pinpointer;
    this.hips = 0.246 + (body.build - 1) * 0.022;
    const look = JSON.stringify([body, outfit, this.equipped]);
    if (look !== this.look) { this.look = look; this.buildBody(body, outfit); }
    const kit = [detector, digger, pinpointer].join('/');
    if (kit !== this.equipment) { this.equipment = kit; this.buildTools(detector, digger, pinpointer); }
  }

  private part(name: keyof Figure['parts'], g: Geo, x: number, y: number, z: number): void {
    if (name === 'body') {
      if (this.spade) this.spade.parent = null;
      if (this.pin) this.pin.parent = null;
    }
    this.parts[name]?.dispose();
    const m = g.build(name, this.scene, this.mat, this.root);
    m.position.set(x, y, z); m.receiveShadows = true;
    this.parts[name] = m; this.meshes.push(m); this.onMesh(m);
  }

  private buildBody(b: Body, o: Outfit): void {
    const skin = hex(SKINS[b.skin]), hair = hex(HAIRS[b.hair]);
    const col = (s: keyof Outfit, d: number) => (o[s] ? hex(WEAR_COLORS[o[s]!.color]) : d);
    const style = (s: keyof Outfit) => (o[s] ? WEAR_BY_KEY.get(o[s]!.key)?.style ?? '' : '');
    const top = col('top', 0xd9812e), legs = col('legs', 0x3d4a6b), boots = col('boots', 0x2f7f86), wide = 1 + (b.build - 1) * 0.13;
    const dark = (c: number, k = 0.25) => mixHex(c, 0x1c140e, k), light = (c: number, k = 0.3) => mixHex(c, 0xfff4dd, k);

    for (const s of [-1, 1]) {
      const g = new Geo(5 + s); g.jit = 0.02;
      g.cyl(0, -0.1, 0, 0.085, 0.1, 0.22, legs);
      if (style('legs') === 'pockets') g.box(s * 0.09, -0.087, 0, 0.05, 0.085, 0.13, dark(legs));
      g.cyl(0, -0.23, 0, 0.103, 0.11, 0.16, boots); g.sphere(0, -0.31, 0.055, 0.111, 0.09, 0.18, boots, 10, 8);
      g.cyl(0, -0.15, 0, 0.116, 0.116, 0.035, light(boots));
      if (style('boots') === 'laced') {
        for (const side of [-1,1]) {
          g.beam([side*0.054,-0.189,0.094],[-side*0.054,-0.221,0.108],0.01,0xf0e2c4);
          g.beam([side*0.054,-0.221,0.108],[-side*0.054,-0.246,0.172],0.01,0xf0e2c4);
        }
      }
      this.part(s < 0 ? 'legL' : 'legR', g, s * (0.124 + (wide - 1) * 0.04), 0.398, 0);
      const a = new Geo(8 + s); a.jit = 0.02;
      a.beam([0, 0, 0], [s * 0.05, -0.2, 0.02], 0.1, top); a.sphere(0, 0, 0, 0.075, 0.075, 0.075, top); a.cyl(s * 0.05, -0.21, 0.02, 0.065, 0.06, 0.05, light(top));
      a.sphere(s * 0.055, -0.27, 0.03, 0.062, 0.06, 0.062, skin); a.sphere(s * 0.02, -0.265, 0.07, 0.025, 0.035, 0.025, skin, 5, 4);
      this.part(s < 0 ? 'armL' : 'armR', a, s * 0.22 * wide, 0.7, 0);
    }

    const g = new Geo(2); g.jit = 0.02; g.segs = 12;
    g.push().sc(wide, 1, 1);
    g.sphere(0, 0.5, 0, 0.19, 0.16, 0.165, legs, 12, 7); g.sphere(0, 0.6, 0, 0.21, 0.2, 0.175, top, 12, 8);
    const kind = style('top');
    if (kind === 'tee') g.push().sc(1,1,0.84).cyl(0, 0.62, 0, 0.213, 0.21, 0.035, light(top, 0.55)).pop();
    else {
      g.push().sc(1,1,0.81).cyl(0, 0.49, 0, 0.209, 0.203, 0.115, top).pop(); g.cyl(0, 0.75, 0, 0.13, 0.1, 0.07, light(top)); g.box(0, 0.588, 0.174, 0.02, 0.213, 0.02, light(top, 0.5));
      for (const s of [-1, 1]) g.box(s * 0.11, 0.52, 0.165, 0.09, 0.07, 0.03, dark(top));
      if (kind === 'swallows') {
        for (const [x, y] of [[-0.092, o.patch ? 0.545 : 0.62], [0.092, 0.64], [0, 0.485]]) { g.tri([x - 0.05, y + 0.036, 0.2], [x, y, 0.21], [x - 0.01, y + 0.03, 0.21], GOLD, [0, 0, 1]); g.tri([x + 0.05, y + 0.036, 0.2], [x, y, 0.21], [x + 0.01, y + 0.03, 0.21], GOLD, [0, 0, 1]); }
      }
    }
    if (o.patch) { g.push().tr(-0.062, 0.665, 0.174).rx(-0.15); g.cyl(0, 0, 0, 0.048, 0.048, 0.025, col('patch', GOLD), 'z'); g.cyl(0, 0, 0.012, 0.032, 0.032, 0.02, GOLD, 'z'); g.pop(); }
    g.pop();
    for (const s of [-1, 1]) g.beam([s * 0.157 * wide, 0.734, 0.085], [s * 0.16 * wide, 0.5, 0.132], 0.031, 0x6d5230);
    g.push().sc(wide,1,0.84).cyl(0,0.447,0,0.217,0.218,0.055,0x513624).pop();
    g.box(0,0.447,0.185,0.078,0.046,0.014,GOLD);
    if (this.equipped) for (const side of [-1,1]) {
      const x = side * this.hips;
      g.beam([side*0.145*wide,0.45,-0.109],[x,0.45,-0.23],0.045,0x6b4327,0.059);
      g.cyl(x,0.45,-0.249,0.046,0.046,0.063,0x774627);
      g.box(x,0.45,-0.295,0.032,0.024,0.008,GOLD);
    }
    this.part('body', g, 0, 0, 0);
    // zaino gonfio con coperta arrotolata: a parte, perché sul caddy si toglie dalle spalle
    const z = new Geo(2); z.jit = 0.02; z.segs = 12;
    z.sphere(0, 0.6, -0.24, 0.17, 0.2, 0.13, 0x8a6a3c, 10, 7); z.box(0, 0.68, -0.33, 0.24, 0.16, 0.06, 0x6d5230); z.box(0, 0.62, -0.365, 0.05, 0.07, 0.02, GOLD); z.cyl(0, 0.787, -0.286, 0.055, 0.055, 0.34, 0x2f7f86, 'x');
    if (kind === 'swallows') for (const s of [-1, 1]) z.tri([s * 0.2, 0.72, -0.4], [0, 0.6, -0.41], [s * 0.03, 0.69, -0.41], GOLD, [0, 0, -1]);
    this.part('pack', z, 0, 0, 0);

    const h = new Geo(4); h.jit = 0.015;
    h.sphere(0, 0.21, 0, 0.255, 0.24, 0.235, skin, 14, 10);
    for (const s of [-1, 1]) {
      if (b.sex === 'female') {
        h.beam([s * 0.098, 0.238, 0.219], [s * 0.123, 0.252, 0.211], 0.006, 0x2a1c14);
        for (let i = 0; i < 5; i++) {
          const x = s * (0.178 + i * 0.014 + (i % 2) * 0.012);
          h.sphere(x, 0.165 - i * 0.048, -0.15, 0.064 - i * 0.006, 0.055, 0.055, i % 2 ? light(hair, 0.08) : hair, 8, 6);
        }
        h.cyl(s * 0.237, -0.065, -0.15, 0.034, 0.034, 0.022, GOLD);
        h.sphere(s * 0.242, -0.096, -0.15, 0.036, 0.035, 0.034, hair, 8, 5);
      }
      h.sphere(s * 0.085, 0.22, 0.208, 0.026, 0.036, 0.02, 0x2a1c14, 8, 6); h.sphere(s * 0.079, 0.233, 0.224, 0.009, 0.011, 0.008, 0xffffff, 5, 4);
      h.sphere(s * 0.145, 0.15, 0.17, 0.045, 0.033, 0.03, mixHex(skin, 0xe0604a, 0.4), 8, 5); h.box(s * 0.085, 0.283, 0.206, 0.06, 0.014, 0.02, dark(hair, 0.2));
    }
    h.sphere(0, 0.175, 0.235, 0.03, 0.026, 0.03, mixHex(skin, 0xe0604a, 0.22), 8, 6); h.box(0, 0.112, 0.213, 0.075, 0.013, 0.014, 0x8c3b3b);
    const hat = style('hat'), hc = col('hat', 0xd9812e);
    h.segs = 16;
    if (!hat) h.sphere(0, 0.29, -0.045, 0.262, 0.2, 0.235, hair, 14, 10);
    else {
      const locks = (i: number, j: number): [number, number, number] => {
        const a = i * Math.PI / 14, y = [0.087 + 0.016 * (i % 2), 0.16, 0.224, 0.285, hat === 'brim' || hat === 'gilded' ? 0.35 : 0.315][j];
        const radius = Math.sqrt(1 - ((y - 0.21) / 0.25) ** 2);
        return [0.266 * radius * Math.cos(a), y, -0.248 * radius * Math.sin(a)];
      };
      for (let i=0;i<14;i++) for (let j=0;j<4;j++) {
        const a = (i+0.5)*Math.PI/14;
        h.quad(locks(i,j),locks(i+1,j),locks(i+1,j+1),locks(i,j+1),hair,[Math.cos(a),0,-Math.sin(a)]);
      }
    }
    if (hat === 'beanie' || hat === 'cap') {
      const wool = hat === 'beanie';
      h.push().sc(1,1,0.95);
      h.cyl(0,0.339,0,0.272,0.268,0.072,wool ? light(hc) : dark(hc,0.12));
      h.cyl(0,0.41,0,0.266,0.235,0.07,hc);
      h.cyl(0,0.47,0,0.235,0.162,0.05,hc);
      h.cyl(0,0.51,0,0.162,0.047,0.03,hc);
      h.pop();
      if (wool) h.sphere(0,0.564,0,0.061,0.061,0.061,light(hc,0.6));
      else {
        h.sphere(0,0.322,0.255,0.195,0.019,0.172,dark(hc),14,6);
        h.sphere(0,0.526,0,0.031,0.018,0.031,dark(hc));
      }
    }
    if (hat === 'brim' || hat === 'gilded') {
      h.cyl(0, 0.36, 0, 0.42, 0.4, 0.03, hc); h.cyl(0, 0.46, 0, 0.255, 0.2, 0.2, hc); h.cyl(0, 0.4, 0, 0.262, 0.255, 0.05, hat === 'gilded' ? GOLD : dark(hc, 0.4));
      if (hat === 'gilded') { h.cyl(0, 0.375, 0, 0.425, 0.42, 0.012, GOLD); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; h.sphere(Math.cos(a) * 0.23, 0.49, Math.sin(a) * 0.23, 0.02, 0.03, 0.02, GOLD, 5, 4); } }
    }
    // cuffie
    for (const s of [-1, 1]) { h.cyl(s * 0.265, 0.2, 0, 0.1, 0.1, 0.075, 0x24343a, 'x'); h.cyl(s * 0.31, 0.2, 0, 0.07, 0.06, 0.03, 0xd9812e, 'x'); }
    if (!hat) h.ring(0, 0.22, 0, 0.3, 0.035, 0x24343a, 12, 0.05, Math.PI - 0.05);
    this.part('head', h, 0, 0.77, 0);
  }

  private buildTools(key: string, digger?: string, pinpointer?: string): void {
    for (const list of Object.values(this.stars)) for (const star of list) star.dispose();
    this.stars = {};
    for (const m of [this.shaft, this.coil, this.spade, this.pin]) m?.dispose();
    const c = hex((DETECTORS.find((d) => d.key === key) ?? DETECTORS[0]).color);
    const make = (name: string, g: Geo) => { const m = g.build(name, this.scene, this.mat); this.meshes.push(m); this.onMesh(m); m.receiveShadows = true; m.setEnabled(false); return m; };
    // asta lunga 1 lungo z: si scala tra mano e piastra
    const a = new Geo(1); a.box(0, 0, 0.5, 0.028, 0.028, 1, 0x24343a); a.box(0, 0, 0.16, 0.042, 0.042, 0.22, c); a.box(0, 0.065, 0.1, 0.09, 0.075, 0.11, 0x24343a); a.box(0, 0.07, 0.04, 0.07, 0.05, 0.012, 0x9fe0c8);
    // filo della piastra: esce dalla centralina, si avvolge all'asta e finisce nell'attacco della piastra
    const WIRE = 0xe8d9b8, TURNS = 7.25, N = 44, coilOf = (i: number): [number, number, number] => { const p = (i / N) * TURNS * Math.PI * 2; return [Math.cos(p) * 0.026, Math.sin(p) * 0.026, 0.32 + (i / N) * 0.61]; };
    const wire: [number, number, number][] = [[0, 0.065, 0.15], [0, 0.045, 0.24], ...Array.from({ length: N + 1 }, (_, i) => coilOf(i)), [0, 0.034, 0.965], [0, 0.02, 1]];
    for (let i = 1; i < wire.length; i++) a.beam(wire[i - 1], wire[i], 0.01, WIRE);
    this.shaft = make('shaft', a);
    const r = new Geo(1); r.segs = 16;
    for (let i = 0; i < 16; i++) { const p = (i / 16) * 6.283, q = ((i + 1) / 16) * 6.283; r.beam([Math.cos(p) * 0.15, 0, Math.sin(p) * 0.15], [Math.cos(q) * 0.15, 0, Math.sin(q) * 0.15], 0.034, 0x24343a, 0.026); }
    r.box(0, 0, 0, 0.29, 0.02, 0.035, c); r.box(0, 0, 0, 0.035, 0.02, 0.29, c); r.cyl(0, 0.022, 0, 0.032, 0.026, 0.04, c); r.cyl(0, 0.048, 0, 0.018, 0.015, 0.022, 0xe8d9b8);
    this.coil = make('coil', r);
    const shovel = DIGGERS.find(d => d.key === digger) ?? DIGGERS[0];
    const probe = PINPOINTERS.find(d => d.key === pinpointer) ?? PINPOINTERS[0];
    const s = new Geo(1), blade = hex(shovel.color), steel = 0xc3cccc, grip = 0x24343a;
    const len = this.shovelLength = 0.46 + (shovel.radius - 0.13) * 1.75;
    const w = shovel.radius * 0.96, neck = len - 0.19;
    s.cyl(0,0,neck/2,0.019,0.016,neck,0x92613c,'z');
    if (shovel.key === 'paletta') s.cyl(0,0,0.061,0.028,0.022,0.16,blade,'z');
    else {
      for (const side of [-1,1]) s.beam([side*0.062,0,0],[0,0,0.085],0.019,blade);
      s.cyl(0,0,0,0.019,0.019,0.138,grip,'x');
    }
    s.cyl(0,0,neck,0.024,0.023,0.09,grip,'z');
    s.push().rx(Math.PI/2);
    const teeth = shovel.key === 'vanga', end = teeth ? len-0.032 : len;
    s.frustum(0,0,neck,w,0.028,end,teeth?w*0.92:w*0.52,0.009,blade);
    s.box(0,neck+0.07,0.013,0.02,0.14,0.009,steel);
    if (teeth) for (let i=-2;i<=2;i++) s.frustum(i*w*0.18,0,end,w*0.17,0.01,len,0.008,0.006,steel);
    s.pop();
    this.spade = make('spade', s);
    const p = new Geo(1), premium = probe.key === 'pungiglione', color = hex(probe.color);
    this.probeLength = premium ? 0.31 : 0.27;
    p.cyl(0,0,0.081,0.034,0.029,0.162,color,'z');
    p.cyl(0,0,0,0.035,0.035,0.029,grip,'z');
    p.cyl(0,0,0.15,0.032,0.025,0.056,grip,'z');
    p.cyl(0,0,(this.probeLength+0.17)/2,0.022,0.013,this.probeLength-0.17,grip,'z');
    p.cyl(0,-0.031,0.066,0.012,0.012,0.009,grip);
    if (premium) for (const z of [0.172,0.193,0.214]) p.cyl(0,0,z,0.024,0.024,0.008,color,'z');
    this.pin = make('pin', p);
  }

  dig(): void { this.digT = 0; }
  cheer(): void { this.cheerT = 0; }
  /** Un rottame: testa bassa, scuote il capo e lascia cadere le spalle. */
  sigh(): void { this.sadT = 0; }
  /** In città non si cerca: il detector resta in spalla. */
  town = false;

  /** Troppo lontano per vederlo: non si disegna. */
  hide(): void { if (this.root.isEnabled()) { this.root.setEnabled(false); for (const m of [this.shaft, this.coil, this.spade, this.pin]) m.setEnabled(false); } }
  /** Il metal detector è in spalla, o ci sta andando: la piastra non cerca. */
  get shouldered(): boolean { return this.running || this.carry > 0.4; }
  /** Di corsa il detector va in spalla; rallentando torna in mano. Un attimo di attesa evita che vada e venga urtando qualcosa. */
  private shoulder(dt: number, speed: number, holds: boolean): void {
    if (holds && this.town) { this.running = true; this.slow = 0; } else {
    this.slow = speed < 2.6 ? this.slow + dt : 0;
    if (!holds || this.slow > 0.2) this.running = false; else if (speed > 3) this.running = true;
    }
    this.carry += ((this.running ? 1 : 0) - this.carry) * (1 - Math.exp(-dt * 11));
    if (!holds || this.carry < 0.002) this.carry = 0;
  }
  /** Posa e strumenti: `target` è dove punta lo strumento, in coordinate mondo. */
  pose(dt: number, x: number, y: number, z: number, yaw: number, speed: number, tool: Tool, target: Vector3 | null, seated = false, air = 0): void {
    // a mezz'aria lo strumento sale con il corpo e le gambe si raccolgono
    if (air) { y += air; if (target) target = target.add(new Vector3(0, air, 0)); }
    const tuck = Math.min(1, air * 3);
    if (!this.root.isEnabled()) this.root.setEnabled(true);
    this.root.position.set(x, y, z); this.root.rotation.y = yaw;
    if (seated) { target = null; speed = 0; }
    this.shoulder(dt, speed, tool === 'detector' && !!target);
    this.phase += dt * (4 + speed * 3.2);
    this.digT = Math.min(1, this.digT + dt * 2.8); this.cheerT += dt; this.sadT += dt;
    const sad = this.sadT < 2.2 ? Math.min(1, this.sadT * 4, (2.2 - this.sadT) * 3) : 0;
    const k = Math.min(1, speed / 1.2), sw = Math.sin(this.phase) * 0.7 * k, idle = Math.sin(this.phase * 0.5) * 0.008;
    const p = this.parts;
    if (!p.body) return;
    p.legL!.rotation.x = seated ? -1.35 : sw; p.legR!.rotation.x = seated ? -1.35 : -sw;
    if (tuck) { p.legL!.rotation.x = sw * (1 - tuck) - 0.75 * tuck; p.legR!.rotation.x = -sw * (1 - tuck) + 0.45 * tuck; }
    const bob = Math.abs(Math.cos(this.phase)) * 0.03 * k + idle, cheer = this.cheerT < 1.6 ? Math.abs(Math.sin(this.cheerT * 7)) * 0.12 : 0;
    this.root.position.y += cheer;
    p.body.position.y = bob; if (seated) p.pack!.position.set(...PACK_SEAT); else p.pack!.position.set(0, bob, 0);
    p.head!.position.y = 0.77 + bob * 1.2;
    p.head!.rotation.x = tool === 'detector' && !cheer ? 0.12 : target ? 0.25 : 0; if (seated) p.head!.rotation.x = 0; p.head!.rotation.z = Math.sin(this.phase * 0.5) * 0.03;
    p.armL!.rotation.x = cheer ? -2.6 : seated ? -1.2 : -sw * 0.8; p.armR!.rotation.x = cheer ? -2.6 : seated ? -1.2 : -1.1 - 0.15 * this.carry;
    if (sad) { p.head!.rotation.x = 0.55 * sad; p.head!.rotation.y = Math.sin(this.sadT * 7) * 0.32 * sad; p.body.position.y -= 0.02 * sad; p.head!.position.y -= 0.03 * sad; p.armL!.rotation.x = 0.12 * sad; if (tool !== 'detector') p.armR!.rotation.x = -1.1 + 1.2 * sad; } else p.head!.rotation.y = 0;
    for (const m of [this.shaft, this.coil, this.spade, this.pin]) m.setEnabled(false);
    if (this.equipped && !seated) {
      for (const m of [this.spade, this.pin]) {
        const shovel = m === this.spade;
        if (target && !cheer && !sad && tool === (shovel ? 'digger' : 'pinpointer')) {
          m.parent = null;
          m.scaling.setAll(1);
          m.rotation.setAll(0);
        } else {
          m.parent = p.body;
          m.position.set((shovel ? -1 : 1)*this.hips,shovel ? 0.588 : 0.532,-0.249);
          m.rotation.set(Math.PI/2,0,0);
          m.scaling.setAll(shovel ? 0.81 : 1);
          m.setEnabled(true);
        }
      }
    }
    this.polish();
    if (!target || cheer || (sad && tool !== 'detector')) return;
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = this.hips + 0.029, hz = 0.24;
    const world = (lx: number, ly: number, lz: number) => new Vector3(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
    const hand = world(hx, 0.6 + bob, hz);
    if (tool === 'detector') {
      this.shaft.setEnabled(true); this.coil.setEnabled(true);
      const k = this.carry, mix = (a: number, b: number) => a + (b - a) * k;
      let tip = target.add(new Vector3(0, 0.05, 0));
      if (k) {
        // l'asta sale e gira sopra la spalla: angolo e lunghezza cambiano insieme, senza attraversare il corpo
        const [gx, gy, gz] = SHOULDER.hand, [ux, uy, uz] = SHOULDER.tip, dx = tip.x - x, dz = tip.z - z;
        const ax = dx * c - dz * s - hx, ay = tip.y - y - 0.6 - bob, az = dx * s + dz * c - hz;
        const turn = mix(Math.atan2(ay, az), Math.atan2(uy - gy, uz - gz)), len = mix(Math.hypot(ay, az), Math.hypot(uy - gy, uz - gz));
        const mx = mix(hx, gx), my = mix(0.6, gy) + bob, mz = mix(hz, gz);
        hand.copyFrom(world(mx, my, mz));
        tip = world(mx + mix(ax, ux - gx), my + Math.sin(turn) * len, mz + Math.cos(turn) * len);
      }
      this.shaft.position.copyFrom(hand); this.shaft.lookAt(tip); this.shaft.scaling.z = Vector3.Distance(hand, tip);
      // la piastra è piatta sul terreno; in spalla segue l'asta
      const along = tip.subtract(hand).normalize();
      this.coil.position.copyFrom(tip); this.coil.lookAt(tip.add(new Vector3(mix(s, along.x), mix(0, along.y), mix(c, along.z))));
    } else {
      const m = tool === 'digger' ? this.spade : this.pin, len = tool === 'digger' ? this.shovelLength : this.probeLength;
      m.setEnabled(true);
      const back = target.subtract(hand).normalize();
      const reach = tool === 'digger' ? Math.sin(Math.min(1, this.digT) * Math.PI) : 1;
      const tip = Vector3.Lerp(hand.add(back.scale(len)), target, this.digT < 1 || tool === 'pinpointer' ? reach : 0);
      m.position.copyFrom(tip.subtract(back.scale(len))); m.lookAt(tip);
    }
  }
  setVisible(v: boolean): void { this.root.setEnabled(v); if (!v) for (const m of [this.shaft, this.coil, this.spade, this.pin]) m?.setEnabled(false); }
  dispose(): void { for (const m of this.meshes) m.dispose(); this.root.dispose(); for (const m of Object.values(this.shine)) m.dispose(); }
}
