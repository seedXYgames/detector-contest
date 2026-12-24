import {detectorParts} from './detectors';
import { probeParts, spadeParts, torchParts } from './tools';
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
  private parts: Partial<Record<'body' | 'pack' | 'head' | 'legL' | 'legR' | 'armL' | 'armR' | 'wristL' | 'wristR', Mesh>> = {};
  private shaft!: Mesh; private coil!: Mesh; private spade!: Mesh; private pin!: Mesh;
  /** potenziamento di ogni strumento: colore e scintille valgono in mano e appesi alla cintura */
  levels: Partial<Record<Tool, number>> = {};
  private shine: Partial<Record<Tool, StandardMaterial>> = {};
  private stars: Partial<Record<Tool, Mesh[]>> = {};
  private phase = 0;
  /** tempo degli scintillii: scorre sempre uguale, da fermi e di corsa */
  private glint = 0;

  private polish(): void {
    for (const [tool, mesh, long, wide] of [['detector', this.shaft, 1, 0.055], ['digger', this.spade, this.shovelLength, 0.085], ['pinpointer', this.pin, this.probeLength, 0.05]] as const) {
      const n = this.levels[tool] ?? 0, stars = (this.stars[tool] ??= []);
      if(stars.length && stars[0].metadata!==n) {
        for(const m of stars)m.dispose();
        stars.length=0;
      }
      if (!n) {
        mesh.material = this.mat; if (tool === 'detector') this.coil.material = this.mat;
        for (const star of stars) star.setEnabled(false);
        continue;
      }
      const glow = (this.shine[tool] ??= new StandardMaterial('polish', this.scene));
      const pulse = n < 5 ? 0 : (n < 7 ? 0.1 : 0.18 + (n - 7) * 0.082) * (1 + 0.25 * Math.sin(this.glint * 1.7));
      glow.specularPower = 36 + n * 8;
      glow.specularColor.setAll(n / 9);
      const spectrum=n===9?[1.5,0.69,0.09]:n===8?[1.17,0.22,1.48]:n===7?[0.1,1.17,1.45]:[0.27,0.84,0.58];
      glow.emissiveColor.set(pulse*spectrum[0],pulse*spectrum[1],pulse*spectrum[2]);
      mesh.material = glow; if (tool === 'detector') this.coil.material = glow;
      const many = n < 7 ? 0 : [3,6,10][n-7];
      for (let i = 0; i < Math.max(many, stars.length); i++) {
        if (i >= many) { stars[i].setEnabled(false); continue; }
        if (!stars[i]) {
          const g = new Geo(1);
          const shade=n===9?0xffba39:n===8?0xeb8bff:0x7bfffd;
          for(let ray=0;ray<3;ray++){
            g.push();
            if(ray===1)g.rz(Math.PI/2);
            if(ray===2)g.rx(Math.PI/2);
            for(const sign of [-1,1]){
              const len=(ray?0.035:0.056)*(n-3)/5;
              g.cyl(0,sign*len/2,0,sign>0?0.009:0.0002,sign>0?0.0002:0.009,len,shade,'y',4);
            }
            g.pop();
          }
          g.sphere(0,0,0,0.012,0.012,0.012,0xffffff,6,4);
          stars.push(g.build('spark', this.scene, glow, mesh));stars[i].metadata=n;
        }
        const u = (this.glint * 0.24 + i * 0.618) % 1, a = i * 2.4 + this.glint;
        stars[i].setEnabled(true);
        const around=tool==='detector'&&i>=3;
        stars[i].parent=around?this.coil:mesh;
        if(around)stars[i].position.set(Math.sin(a)*0.15,0.028,Math.cos(a)*0.15);
        else stars[i].position.set(Math.sin(a)*wide,Math.cos(a)*wide,u*long);
        stars[i].rotation.set(a,a*0.56,a*1.6);
        stars[i].scaling.setAll((0.15+1.12*Math.sin(u*Math.PI)**4) * (tool === 'pinpointer' ? 0.7 : 1));
      }
    }
  }
  /** Torcia accesa: la tiene la mano libera, puntata verso `gaze` (in coordinate mondo) o avanti. */
  torch = false;
  gaze: Vector3 | null = null;
  private lamp!: Mesh; private raise = 0;
  /** Vetro della torcia in mano, da cui parte la luce; null se non la si tiene. */
  get lens(): Vector3 | null { return this.root.isEnabled() && this.lamp?.isEnabled() ? Vector3.TransformCoordinates(new Vector3(0, 0, 0.36), this.lamp.computeWorldMatrix(true)) : null; }
  private digT = 1;
  private waveT = 9;
  wave(): void { this.waveT=0; }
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
      const shoe=style('boots'),leg=style('legs');
      if(leg==='sideband')g.box(s*0.095,-0.062,0,0.015,0.14,0.042,0xffefd7);
      if(leg==='hunter')for(let i=0;i<4;i++)g.push().ry(i*1.52).box(0,-0.03-i*0.021,0.086,0.089,0.041,0.036,i%2?dark(legs,0.48):light(legs)).pop();
      if(leg==='knees')g.box(0,-0.081,0.089,0.123,0.095,0.022,s<0?0xb08151:0x75889e);
      if(leg==='armour')for(let i=0;i<3;i++)g.cyl(0,-0.022-i*0.045,0,0.111,0.096,0.041,i===1?GOLD:light(legs));
      if(shoe==='polar')for(let i=0;i<12;i++)g.sphere(Math.cos(i*0.524)*0.103,-0.155,Math.sin(i*0.524)*0.103,0.034,0.031,0.034,0xf6e6ca);
      if(shoe==='steel')g.sphere(0,-0.306,0.174,0.092,0.059,0.074,0xb7c2cf);
      if(shoe==='runner')for(let i=0;i<3;i++)g.beam([s*0.103,-0.285,i*0.038],[s*0.102,-0.34,i*0.038+0.032],0.017,0xf6e6ca);
      if(shoe==='mud')for(const y of [-0.184,-0.215])g.cyl(0,y,0,0.112,0.112,0.018,dark(boots,0.51));
      if (style('boots') === 'laced') {
        for (const side of [-1,1]) {
          g.beam([side*0.054,-0.189,0.094],[-side*0.054,-0.221,0.108],0.01,0xf0e2c4);
          g.beam([side*0.054,-0.221,0.108],[-side*0.054,-0.246,0.172],0.01,0xf0e2c4);
        }
      }
      this.part(s < 0 ? 'legL' : 'legR', g, s * (0.124 + (wide - 1) * 0.04), 0.398, 0);
      const a = new Geo(8 + s); a.jit = 0.02;
      a.sphere(0,0,0,0.077,0.077,0.077,top);
      a.cyl(0,0,0.086,0.072,0.058,0.172,top,'z');
      a.sphere(0,0,0.175,0.062,0.062,0.062,dark(top,0.12));
      const fore=new Geo(9+s);
      fore.cyl(0,0,0.066,0.063,0.052,0.135,top,'z');
      fore.cyl(0,0,0.121,0.059,0.057,0.041,light(top),'z');
      fore.sphere(0,0,0.175,0.061,0.056,0.061,skin);
      fore.sphere(-s*0.047,0.029,0.176,0.026,0.026,0.031,skin);
      this.part(s<0?'armL':'armR',a,s*0.216*wide,0.7,0);
      this.part(s<0?'wristL':'wristR',fore,0,0,0);
    }

    const g = new Geo(2); g.jit = 0.02; g.segs = 12;
    g.push().sc(wide, 1, 1);
    g.sphere(0, 0.5, 0, 0.19, 0.16, 0.165, legs, 12, 7); g.sphere(0, 0.6, 0, 0.21, 0.2, 0.175, top, 12, 8);
    const kind = style('top');
    if (kind === 'tee') g.push().sc(1,1,0.84).cyl(0, 0.62, 0, 0.213, 0.21, 0.035, light(top, 0.55)).pop();
    else {
      g.push().sc(1,1,0.81).cyl(0, 0.49, 0, 0.209, 0.203, 0.115, top).pop(); g.cyl(0, 0.75, 0, 0.13, 0.1, 0.07, light(top)); g.box(0, 0.588, 0.174, 0.02, 0.213, 0.02, light(top, 0.5));
      for (const s of [-1, 1]) g.box(s * 0.11, 0.52, 0.165, 0.09, 0.07, 0.03, dark(top));
      const trim:Record<string,number>={gold:GOLD,silver:0xc9e1ea,bronze:0xd68151,trail:0x9aca8a};
      if (trim[kind]) {
        for (const side of [-1,1]) {
          g.beam([side*0.15,0.704,0.11],[0,0.58,0.19],0.023,trim[kind]);
          g.beam([side*0.14,0.733,-0.11],[side*0.19,0.7,0.09],0.026,trim[kind]);
        }
        g.push().sc(1,1,0.83).cyl(0,0.475,0,0.215,0.215,0.025,trim[kind]).pop();
      }
      if(kind==='navy'||kind==='rescue')for(const y of kind==='navy'?[0.495,0.55,0.606,0.662]:[0.512,0.636])
        g.push().sc(1,1,0.847).cyl(0,y,0,0.214,0.214,kind==='navy'?0.024:0.038,kind==='navy'?0xf3ebce:0xe9f84b).pop();
      if(kind==='sash'||kind==='scout')for(const d of kind==='scout'?[-1,1]:[1])g.beam([d*0.145,0.722,0.15],[-d*(kind==='sash'?0.147:0),kind==='sash'?0.476:0.614,0.19],kind==='scout'?0.042:0.062,kind==='sash'?0xa5303b:0xf9ac32);
      for(const d of [-1,1]){
        if(kind==='fisher')for(const y of [0.514,0.6]){g.box(d*0.101,y,0.177,0.134,0.068,0.051,light(top));g.box(d*0.101,y+0.016,0.207,0.117,0.024,0.01,dark(top));}
        if(kind==='guard'||kind==='knight'){
          g.box(d*0.187,0.756,0,0.112,0.044,0.181,kind==='guard'?GOLD:0x8795a7);
          for(let i=0;i<3;i++)g.sphere(d*0.048,0.498+0.052*i,0.195,0.014,0.014,0.014,GOLD);
        }
      }
      if(kind==='knight')for(let i=0;i<4;i++)g.push().sc(1,1,0.847).cyl(0,0.497+i*0.046,0,0.226,0.215,0.044,i%2?light(top,0.45):light(top,0.29)).pop();
      if(kind==='fur')for(let i=0;i<16;i++)g.sphere(Math.cos(i*0.393)*0.157,0.738,Math.sin(i*0.393)*0.147,0.045,0.042,0.047,0xe9d6ad);
      if (kind === 'swallows') {
        for (const [x, y] of [[-0.092, o.patch ? 0.545 : 0.62], [0.092, 0.64], [0, 0.485]]) { g.tri([x - 0.05, y + 0.036, 0.2], [x, y, 0.21], [x - 0.01, y + 0.03, 0.21], GOLD, [0, 0, 1]); g.tri([x + 0.05, y + 0.036, 0.2], [x, y, 0.21], [x + 0.01, y + 0.03, 0.21], GOLD, [0, 0, 1]); }
      }
    }
    if (o.patch) { g.push().tr(-0.062, 0.665, 0.174).rx(-0.15); g.cyl(0, 0, 0, 0.048, 0.048, 0.025, col('patch', GOLD), 'z'); g.cyl(0, 0, 0.012, 0.032, 0.032, 0.02, style('patch')==='hundred'?0xd4e7ef:GOLD, 'z');
      if(style('patch')==='medic') {g.box(0,0,0.026,0.05,0.016,0.008,0xb91d29);g.box(0,0,0.026,0.016,0.05,0.008,0xb91d29);}
      else if(style('patch')==='anchor'){g.ring(0,0,0.027,0.022,0.008,0x243b51,10,Math.PI,2*Math.PI);g.box(0,0,0.026,0.009,0.045,0.01,0x243b51);}
      else if(style('patch')==='crystal')g.push().rz(0.785).box(0,0,0.028,0.034,0.034,0.01,0x4af5fe).pop();
      else if(style('patch')==='leaf')g.push().rz(0.52).sphere(0,0,0.026,0.012,0.026,0.009,0x26724b).pop();
      else if(style('patch')==='sun')g.cyl(0,0,0.026,0.024,0.024,0.01,0xe35a0f,'z',10);
      else if(style('patch')==='ten') {
        for(const a of [-0.65,0.65]) g.push().rz(a).box(0,0,0.025,0.009,0.052,0.006,0x184653).pop();
      } else if(style('patch')!=='coin') for(let i=0;i<5;i++) g.push().rz(i*Math.PI*0.4).box(0,0.012,0.025,0.012,0.034,0.006,0x184653).pop(); g.pop(); }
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
    if(['sailor','ranger','miner','pilot','royal','wizard'].includes(hat)) {
      h.cyl(0,0.35,0,0.276,0.279,0.091,dark(hc,0.27));
      h.sphere(0,0.382,0,0.274,0.161,0.273,hc,18,8);
      if(hat==='miner'){
        h.cyl(0,0.336,0,0.338,0.332,0.028,hc);
        h.cyl(0,0.404,0.27,0.084,0.077,0.072,0x222732,'z',14);
        h.cyl(0,0.404,0.311,0.057,0.057,0.016,0xffef9e,'z',14);
      }
      if(hat==='pilot')for(const d of [-1,1]){
        h.cyl(d*0.113,0.384,0.249,0.105,0.101,0.064,0x674832,'z',12);
        h.cyl(d*0.113,0.384,0.285,0.078,0.073,0.025,0x56bacc,'z',12);
      }
      if(hat==='sailor'){h.cyl(0,0.437,0,0.29,0.32,0.137,0xfff7dc);h.cyl(0,0.487,0,0.324,0.324,0.031,hc);h.sphere(0,0.542,0,0.071,0.068,0.071,0xc93232);}
      if(hat==='royal'){
        h.cyl(0,0.41,0,0.29,0.298,0.122,GOLD);
        for(let i=0;i<10;i++)h.push().ry(i*0.628).tr(0,0.464,0.281).rz(0.785).box(0,0,0,0.132,0.132,0.035,GOLD).box(0,0,0.024,0.06,0.06,0.026,hc).pop();
      }
      if(hat==='ranger'||hat==='wizard'){
        h.cyl(0,0.337,0,0.412,0.407,0.028,hc);
        h.cyl(0,0.478,0,0.269,hat==='wizard'?0.132:0.19,0.256,hc);
        h.cyl(0,0.409,0,0.268,0.259,0.056,0x673f27);
        if(hat==='wizard')h.cyl(0,0.733,0,0.132,0.009,0.26,hc);
        else h.push().tr(0.227,0.569,0).rz(-0.49).sphere(0,0,0,0.049,0.162,0.029,0xf9d1a2).pop();
      }
    }
    if (hat === 'summit') {
      h.cyl(0,0.355,0,0.31,0.29,0.085,hc);
      h.cyl(0,0.469,0,0.287,0.12,0.17,hc);
      h.cyl(0,0.4,0,0.294,0.29,0.037,0xe9f7fe);
      h.sphere(0,0.57,0,0.067,0.067,0.067,0xe9f7fe);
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
    if (!this.lamp) {
      this.lamp = torchParts().build('torch', this.scene, this.mat, this.root);
      this.lamp.scaling.setAll(0.44); this.lamp.receiveShadows = true; this.lamp.setEnabled(false);
      const glass = new StandardMaterial('glass', this.scene); glass.disableLighting = true; glass.emissiveColor.set(1, 0.94, 0.74);
      const g = new Geo(1); g.jit = 0; g.cyl(0, 0, 0.358, 0.14, 0.14, 0.012, 0xffffff, 'z', 20);
      this.meshes.push(this.lamp, g.build('lens', this.scene, glass, this.lamp)); this.onMesh(this.lamp);
    }
    const make = (name: string, g: Geo) => { const m = g.build(name, this.scene, this.mat); this.meshes.push(m); this.onMesh(m); m.receiveShadows = true; m.setEnabled(false); return m; };
    const set=detectorParts(key);
    this.shaft=make('shaft',set.shaft);
    this.coil=make('coil',set.coil);
    const shovel = DIGGERS.find(d => d.key === digger) ?? DIGGERS[0];
    const probe = PINPOINTERS.find(d => d.key === pinpointer) ?? PINPOINTERS[0];
    const spade = spadeParts(shovel), pin = probeParts(probe);
    this.shovelLength = spade.long; this.probeLength = pin.long;
    this.spade = make('spade', spade.geo);
    this.pin = make('pin', pin.geo);
  }

  dig(): void { this.digT = 0; }
  cheer(): void { this.cheerT = 0; }
  /** Un rottame: testa bassa, scuote il capo e lascia cadere le spalle. */
  sigh(): void { this.sadT = 0; }
  /** In città non si cerca: il detector resta in spalla. */
  town = false;

  /** Troppo lontano per vederlo: non si disegna. */
  hide(): void { if (this.root.isEnabled()) { this.root.setEnabled(false); for (const m of [this.shaft, this.coil, this.spade, this.pin]) m.setEnabled(false); } }
  /** Vista dai suoi occhi: la testa non si disegna, corpo, piedi e strumento sì. */
  eyes = false;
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
  slopeX=0;
  slopeZ=0;
  private arm(side:number,bob:number,goal:Vector3):Vector3 {
    const upper=this.parts[side<0?'armL':'armR']!, lower=this.parts[side<0?'wristL':'wristR']!;
    const shoulder=upper.position;
    shoulder.y=0.7+bob;
    const axis=goal.subtract(shoulder), d=Math.min(0.347,axis.length());
    axis.normalize();
    const pole=new Vector3(side*0.73,-1,-0.65);
    const bend=pole.subtract(axis.scale(Vector3.Dot(pole,axis))).normalize();
    const joint=shoulder.add(axis.scale(d/2)).add(bend.scale(Math.sqrt(0.175**2-d*d/4)));
    const hand=shoulder.add(axis.scale(d));
    const point=(m:Mesh,v:Vector3)=>m.rotation.set(-Math.atan2(v.y,Math.hypot(v.x,v.z)),Math.atan2(v.x,v.z),0);
    point(upper,joint.subtract(shoulder));lower.position.copyFrom(joint);point(lower,hand.subtract(joint));
    return hand;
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
    this.phase += dt * (4 + speed * 3.2); this.glint += dt * 4;
    this.digT = Math.min(1, this.digT + dt * 2.8); this.cheerT += dt; this.sadT += dt;
    const sad = this.sadT < 2.2 ? Math.min(1, this.sadT * 4, (2.2 - this.sadT) * 3) : 0;
    const stride = Math.min(1, speed / 1.2), sw = Math.sin(this.phase) * 0.7 * stride, idle = Math.sin(this.phase * 0.5) * 0.008;
    const p = this.parts;
    if (!p.body) return;
    p.legL!.rotation.x = seated ? -1.35 : sw; p.legR!.rotation.x = seated ? -1.35 : -sw;
    if (tuck) { p.legL!.rotation.x = sw * (1 - tuck) - 0.75 * tuck; p.legR!.rotation.x = -sw * (1 - tuck) + 0.45 * tuck; }
    const bob = Math.abs(Math.cos(this.phase)) * 0.03 * stride + idle, cheer = this.cheerT < 1.6 ? Math.abs(Math.sin(this.cheerT * 7)) * 0.12 : 0;
    this.root.position.y += cheer;
    this.waveT += dt;
    p.body.position.y = bob; if (seated) p.pack!.position.set(...PACK_SEAT); else p.pack!.position.set(0, bob, 0);
    p.head!.position.y = 0.77 + bob * 1.2;
    if (p.head!.isEnabled(false) === this.eyes) p.head!.setEnabled(!this.eyes);
    p.head!.rotation.x = tool === 'detector' && !cheer ? 0.12 : target ? 0.25 : 0; if (seated) p.head!.rotation.x = 0; p.head!.rotation.z = Math.sin(this.phase * 0.5) * 0.03;
    const wave=Math.max(0,Math.min(1,this.waveT*5,(1.8-this.waveT)*5));
    const lift=cheer?1:wave;
    this.raise += ((this.torch && !seated ? 1 : 0) - this.raise) * (1 - Math.exp(-dt * 12));
    const up = this.raise * (1 - lift), blend = (a: number, b: number) => a + (b - a) * up;
    // la mano libera: ferma lungo il fianco, oppure avanti con la torcia
    const free = this.arm(-1,bob,new Vector3(blend(-this.hips-0.032-lift*(0.14+0.078*Math.sin(13*this.waveT)),this.eyes?-0.37:-0.2),
      bob+blend(seated?0.615:0.396+lift*0.565,0.6),blend(seated?0.29:0.055+0.085*lift,this.eyes?0.12:0.27)));
    this.lamp.setEnabled(this.raise > 0.35);
    if (this.lamp.isEnabled()) {
      let turn = 0, dip = 0.2;
      if (this.gaze) {
        const gx = this.gaze.x - x, gz = this.gaze.z - z, a = Math.atan2(gx, gz) - yaw;
        turn = Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(a), Math.cos(a))));
        dip = Math.max(-0.8, Math.min(1, Math.atan2(y + free.y - this.gaze.y, Math.hypot(gx, gz))));
      }
      this.lamp.rotation.set(dip, turn, 0);
      // il manico sta nel pugno, la testa sporge
      this.lamp.position.set(free.x + Math.sin(turn) * Math.cos(dip) * 0.07, free.y - Math.sin(dip) * 0.07, free.z + Math.cos(turn) * Math.cos(dip) * 0.07);
    }
    if(sad){p.head!.rotation.x=0.55*sad;p.head!.rotation.y=Math.sin(this.sadT*7)*0.32*sad;p.body.position.y-=0.02*sad;p.head!.position.y-=0.03*sad;}
    else p.head!.rotation.y=0;
    const stop=!target||!!cheer||!!(sad&&tool!=='detector');
    if(stop)this.arm(1,bob,new Vector3(this.hips+(cheer?0.185:0.035),bob+(seated?0.615:cheer?0.96:0.406),seated?0.29:0.072-sw*0.18));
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
    if (!target || stop) return;
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = this.hips + 0.029, hz = 0.24;
    const world = (lx: number, ly: number, lz: number) => new Vector3(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
    const dx=target.x-x,dz=target.z-z,lx=dx*c-dz*s,lz=dx*s+dz*c;
    const swing=Math.atan2(lx-hx,Math.max(0.16,lz)), k=this.carry;
    const mix=(a:number,b:number)=>a+(b-a)*k;
    const [gx,gy,gz]=SHOULDER.hand;
    const stroke=tool==='digger'?Math.sin(this.digT*Math.PI):0;
    const goal=new Vector3(mix(hx+Math.sin(swing)*0.133,gx),
      bob+mix(0.557+Math.max(-0.109,Math.min(0.1,(target.y-y)*0.45))+0.084*(lz-0.72)-stroke*0.104,gy),
      mix(0.125+Math.min(0.16,Math.max(0,lz)*0.145)+stroke*0.05,gz));
    const grip=this.arm(1,bob,goal),hand=world(grip.x,grip.y,grip.z);
    if (tool === 'detector') {
      this.shaft.setEnabled(true); this.coil.setEnabled(true);
      let tip=target.add(new Vector3(0,0.035,0));
      if(k){
        const [ux,uy,uz]=SHOULDER.tip,ay=tip.y-hand.y,az=lz-grip.z;
        const turn=mix(Math.atan2(ay,az),Math.atan2(uy-gy,uz-gz)),len=mix(Math.hypot(ay,az),Math.hypot(uy-gy,uz-gz));
        tip=world(mix(lx,ux),grip.y+Math.sin(turn)*len,grip.z+Math.cos(turn)*len);
      }
      this.shaft.position.copyFrom(hand); this.shaft.lookAt(tip); this.shaft.scaling.z = Vector3.Distance(hand, tip);
      // la piastra è piatta sul terreno; in spalla segue l'asta
      const along = tip.subtract(hand).normalize();
      this.coil.position.copyFrom(tip); this.coil.lookAt(tip.add(new Vector3(mix(s, along.x), mix(this.slopeX*s+this.slopeZ*c, along.y), mix(c, along.z))));
      this.coil.rotation.z=(1-k)*Math.atan(this.slopeX*c-this.slopeZ*s);
    } else {
      const m = tool === 'digger' ? this.spade : this.pin, len = tool === 'digger' ? this.shovelLength : this.probeLength;
      m.setEnabled(true);
      const back = target.subtract(hand).normalize();
      const reach = tool === 'digger' ? Math.sin(Math.min(1, this.digT) * Math.PI) : 1;
      const tip = Vector3.Lerp(hand.add(back.scale(len)), target, this.digT < 1 || tool === 'pinpointer' ? reach : 0);
      m.position.copyFrom(hand); m.scaling.z=Vector3.Distance(hand,tip)/len; m.lookAt(tip);
    }
  }
  setVisible(v: boolean): void { this.root.setEnabled(v); if (!v) for (const m of [this.shaft, this.coil, this.spade, this.pin]) m?.setEnabled(false); }
  dispose(): void { for (const m of this.meshes) m.dispose(); this.root.dispose(); for (const m of Object.values(this.shine)) m.dispose(); }
}
