// Cercatori: proporzioni degli abitanti del villaggio, stivali robusti, cuffie vistose. I modelli stanno in people.ts.
import { glows } from './glow';
import { Aura } from './aura';
import { Bulk, Mast, type Spot } from './clash';
import { Probe, type Soil } from './probe';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { DIGGERS, MAGNETS, PINPOINTERS, type Body, type Outfit } from '../shared/catalog';
import type { Tool } from '../shared/protocol';
import { GRIP_UP } from './detectors';
import { Dangle, hung } from './dangle';
import { Doll } from './doll';
import { Geo, type V3 } from './geo';
import { fits, strip, wearShape } from './models';
import { BUILD, HOOK, hipX, KNEE, RIG, shoulderX, wide, type PartName } from './people';
import type { PartJob, ToolPart } from './shapes';
import { Hand } from './hand';
import { HELM, RACK, ROOF, type Seat } from './caddy';
import type { Rider } from './rider';
import { holsterParts, probeParts, spadeParts } from './tools';

/** Metal detector in spalla: mano davanti al petto e punta alta dietro la schiena, nelle coordinate del personaggio. */
/** Una scavata: l'attrezzo si alza, affonda, fa leva con il busto chino e rovescia la terra di lato. */
const DIG_TIME = 0.85, BITE = 0.36, TOSS = 0.74;
type Curve = readonly (readonly [number, number])[];
const DIG = {
  /** quanto la punta segue il bersaglio invece di stare in mano */
  reach: [[0, 0], [0.18, 1], [0.84, 1], [1, 0]], tip: [[0, 0], [0.2, 0.3], [BITE, -0.05], [0.54, -0.09], [TOSS, 0.24], [1, 0.05]], side: [[0.54, 0], [TOSS + 0.06, 0.3], [1, 0]],
  lean: [[0, 0], [0.2, -0.08], [BITE, 0.5], [0.54, 0.58], [TOSS, 0.2], [1, 0]], hand: [[0, 0], [0.2, 0.13], [BITE, -0.1], [0.54, -0.12], [TOSS, 0.06], [1, 0]], both: [[0, 0], [0.16, 1], [0.8, 1], [1, 0]],
} satisfies Record<string, Curve>;
const along = (c: Curve, t: number): number => {
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (t < c[i][0]) { const [a, x] = c[i - 1], [b, y] = c[i], k = (t - a) / (b - a); return x + (y - x) * k * k * (3 - 2 * k); }
  return c[c.length - 1][1];
};
/** Altezza dell'anca e delle spalle sopra di essa: il busto si piega da lì. */
/** Quanto le spalle sono più alte rispetto alle misure delle pose qui sotto. */
const UP = RIG.shoulder - 0.89;
const HIP = 0.61 + UP, TORSO = RIG.shoulder - HIP;
/** Per riporre il metal detector lo si alza sopra la spalla destra, poi scende nello zaino. */
const SHOULDER = { hand: [0.33, 0.93 + UP, 0.12], tip: [0.2, 1.42 + UP, -0.42] } as const;
const SHIN = RIG.hip - KNEE;
/** Un passo di una gamba: `a` = 0 quando il tallone tocca terra davanti, poi il piede resta indietro fino a mezzo giro e torna avanti in aria.
 *  Restituisce la coscia in avanti, il ginocchio piegato e quanto la gamba arriva in basso. */
/** Salto: altezza da terra, velocità verticale e tempo di spinta che resta prima dello stacco. */
export interface Hop { y: number; v: number; up: boolean; wind: number }
export const LEAP = 4.25;
function stride(a: number, reach: number, run: number, go: number): { thigh: number; knee: number; low: number } {
  const swing = Math.max(0, -Math.sin(a)), thigh = go * (reach * Math.cos(a) + (0.1 + 0.42 * run) * swing * swing);
  const knee = go * ((0.12 + 0.14 * run) * Math.max(0, Math.sin(a)) + (0.95 + 0.8 * run) * Math.max(0, -Math.sin(a + 0.45))), foot = thigh - knee;
  return { thigh, knee, low: KNEE * Math.cos(thigh) + SHIN * Math.cos(foot) + 0.5 * (foot > 0 ? 0.07 : -0.16) * Math.sin(foot) };
}
/** Filo fra l'anello dello zaino e l'occhiello del magnete. */
const CORD = 0.115;
/** Da dove escono dallo zaino e verso dove punta il metal detector riposto; `up`: quanto sporge la piastra. */
const STOW = { metal: { at: [0.07, 0.795, -0.213], way: [0.3, 1, -0.16], up: 0.19, size: 0.84 } } as const;
const BACK = new Vector3(0, 0, -1);
/** Base dello zaino nelle sue coordinate: appoggia da qui e si inclina sullo spigolo. */
const PACK_BASE = { y: 0.42 + BUILD.rise, z: -0.25, half: 0.15 };

/** Occhi strizzati dalla gioia. */
const PIECES: PartName[] = ['body', 'pack', 'head', 'legL', 'legR', 'shinL', 'shinR', 'armL', 'armR', 'wristL', 'wristR', 'handL', 'handR', 'gripL', 'gripR'];
const STILL: PartName[] = ['handL', 'handR', 'gripL', 'gripR'];
const long = new Map<string, number>();
const lengthOf = (key: string, make: () => { long: number }): number => { let l = long.get(key); if (l === undefined) long.set(key, (l = make().long)); return l; };
/** Ruota `m` da +z verso `v` per la via più breve. */
const arc = (m: Mesh, v: Vector3): void => { const l = v.length() || 1; (m.rotationQuaternion ??= new Quaternion()).set(-v.y / l, v.x / l, 0, Math.max(1e-4, 1 + v.z / l)).normalize(); };
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const cheerful = (t: number): boolean => t > 0.15 && t < 1.5;

/** Attrezzi con la testa di traverso: appesi così com'è, gli altri di taglio perché impugnatura e lama restino lungo il fianco. */
const PICKS = new Set(['zappetta', 'piccozza']);
type Gesture = 'straps' | 'scratch' | 'scratchL' | 'hips' | 'scan' | 'watch' | 'stretch';
interface Reach { at: Vector3; pole: Vector3; fist: boolean }
/** Un gesto spontaneo in corso: quanto conta ora, dove vanno le mani e come si muove la testa. */
interface Play { w: number; left: Reach | null; right: Reach | null; yaw: number; nod: number; roll: number }
/** Punti di un pezzo del corpo, diradati: bastano a sapere dove tocca. */
const hulls = new WeakMap<object, Float32Array>();
function hullOf(m: Mesh): Float32Array {
  const g = m.geometry; if (!g) return new Float32Array(0);
  let h = hulls.get(g);
  if (!h) { const p = m.getVerticesData('position') ?? [], n = p.length / 3, step = Math.max(1, Math.floor(n / 500)), out: number[] = []; for (let i = 0; i < n; i += step) out.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); hulls.set(g, (h = new Float32Array(out))); }
  return h;
}

export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private parts: Partial<Record<PartName, Mesh>> = {};
  private shaft!: Mesh; private coil!: Mesh; private spade!: Mesh; private pin!: Mesh; private mag!: Mesh; private stem!: Mesh;
  /** potenziamento di ogni strumento: colore e scintille valgono in mano e appesi alla cintura */
  levels: Partial<Record<Tool, number>> = {};
  private shine: Partial<Record<Tool, StandardMaterial>> = {};
  private stars: Partial<Record<Tool, Mesh[]>> = {};
  private phase = 0;
  /** respiro, sempre uguale */ private calm = 0;
  /** andatura smussata: partendo e fermandosi le gambe non scattano */ private pace = 0;
  /** torsione del busto mentre si cammina */ private twist = 0;
  private side = 0.2;
  /** passi fatti: cambia ogni volta che un piede tocca terra */ steps = 0;
  /** tempo degli scintillii: scorre sempre uguale, da fermi e di corsa */
  private glint = 0;

  private aura: Aura;
  private polish(): void {
    if (this.worn) this.aura.update(this.worn.o, this.glint / 4, this.sparkle && !this.bare && !this.apart, this.other, this.eyes);
    for (const [tool, mesh, long, wide] of [['detector', this.shaft, 1, 0.055], ['digger', this.spade, this.shovelLength, 0.085], ['pinpointer', this.pin, this.probeLength, 0.05], ['magnet', this.mag, 0.12, 0.06]] as const) {
      const n = this.levels[tool] ?? 0, stars = (this.stars[tool] ??= []);
      if(stars.length && stars[0].metadata!==n) {
        for(const m of stars)m.dispose();
        stars.length=0;
      }
      if (!n) {
        mesh.material = this.mat; if (tool === 'detector') this.coil.material = this.stem.material = this.mat;
        for (const star of stars) star.setEnabled(false);
        continue;
      }
      const glow = (this.shine[tool] ??= new StandardMaterial('polish', this.scene));
      const pulse = n < 5 ? 0 : (n < 7 ? 0.1 : 0.18 + (n - 7) * 0.082) * (1 + 0.25 * Math.sin(this.glint * 1.7));
      glow.specularPower = 36 + n * 8; glows(glow, n < 7 ? 0 : 0.35 + (n - 7) * 0.15);
      glow.specularColor.setAll(n / 9);
      const spectrum=n===9?[1.5,0.69,0.09]:n===8?[1.17,0.22,1.48]:n===7?[0.1,1.17,1.45]:[0.27,0.84,0.58];
      glow.emissiveColor.set(pulse*spectrum[0],pulse*spectrum[1],pulse*spectrum[2]);
      mesh.material = glow; if (tool === 'detector') this.coil.material = this.stem.material = glow;
      const many = n < 7 || !this.sparkle ? 0 : [3,6,10][n-7];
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
        stars[i].scaling.setAll((0.15+1.12*Math.sin(u*Math.PI)**4) * (tool === 'pinpointer' || tool === 'magnet' ? 0.7 : 1));
      }
    }
  }
  /** Torcia accesa: la tiene la mano libera, puntata verso `gaze` (in coordinate mondo) o avanti. */
  torch = false;
  /** Gli scintillii si disegnano solo se si possono distinguere. */
  sparkle = true;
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
  private blink = 1; private nextBlink = 2;

  /** Pezzi fini; si spengono tutti insieme quando basta il modello leggero. */
  private group: TransformNode;
  private doll: Doll;
  /** attrezzi che la posa vuole mostrare */
  private shown = new Set<Mesh>(); private asked = new Set<Mesh>();

  /** `onMesh(m, true)`: è il modello che fa ombra. */
  constructor(private scene: Scene, private mat: Material, private onMesh: (m: Mesh, caster: boolean) => void, /** gli altri giocatori: pezzi fini solo da vicino */ private other = false) {
    this.fine = !other; this.aura = new Aura(scene, (n) => this.parts[n]);
    this.root = new TransformNode('figure', scene); this.group = new TransformNode('parts', scene); this.group.parent = this.root;
    this.doll = new Doll(scene, mat, this.root, () => [...PIECES.map((k) => { const m = this.parts[k]; return m && (k.startsWith('hand') || k.startsWith('grip')) && !m.isEnabled(false) ? null : m ?? null; }), ...this.tools.map((m) => (m && this.shown.has(m) && !(this.apart && this.glows(m)) ? m : null))], PIECES.length + 6);
    onMesh(this.doll.mesh, true);
  }
  private get tools(): Mesh[] { return [this.shaft, this.coil, this.spade, this.pin, this.mag, this.stem]; }
  /** Il modello leggero è quello che si vede. */
  private apart = false;
  /** Dal +5 in su lo strumento brilla: resta un oggetto a sé anche da lontano. */
  private glows(m: Mesh): boolean { return (this.levels[m === this.spade ? 'digger' : m === this.pin ? 'pinpointer' : m === this.mag ? 'magnet' : 'detector'] ?? 0) >= 5; }
  /** Sceglie fra pezzi fini e modello leggero: mai un personaggio vestito a metà. */
  settle(): void {
    const near = !this.other || (this.fine && [...PIECES.filter((k) => !STILL.includes(k)).map((k) => this.parts[k]!), ...(this.hands ?? []).map((h) => h.mesh), ...this.tools].every(fits));
    this.apart = !near; this.doll.seen = !near;
    if (this.group.isEnabled(false) !== near) this.group.setEnabled(near);
    for (const m of this.tools) if (m) {
      const on = this.shown.has(m) && (near || this.glows(m));
      if (m.isEnabled(false) !== on) m.setEnabled(on);
      if (on && !m.geometry && !this.asked.has(m)) { this.asked.add(m); this.fit(); }
    }
  }

  dress(body: Body, outfit: Outfit, detector: string, digger?: string, pinpointer?: string, magnet?: string): void {
    this.equipped = !!digger && !!pinpointer;
    this.hips = (0.246 + (body.build - 1) * 0.022) * BUILD.girth;
    const look = JSON.stringify([body, outfit, this.equipped]);
    if (look !== this.look) { this.look = look; this.buildBody(body, outfit); }
    const kit = [detector, digger, pinpointer, magnet].join('/');
    if (kit !== this.equipment) { this.equipment = kit; this.buildTools(detector, digger, pinpointer, magnet); }
  }

  /** I pezzi si creano una volta; cambiando abito cambia solo la geometria, condivisa fra chi è vestito uguale. */
  private buildBody(b: Body, o: Outfit): void {
    const w = wide(b), hip = hipX(w), side = (this.side = shoulderX(w));
    const at: Partial<Record<PartName, V3>> = {
      body: [0, 0, 0], pack: [0, 0, 0], head: [0, RIG.neck, 0], lids: [0, 0, 0],
      legL: [-hip, RIG.hip, 0], legR: [hip, RIG.hip, 0], shinL: [0, -KNEE, 0], shinR: [0, -KNEE, 0],
      armL: [-side, RIG.shoulder, 0], armR: [side, RIG.shoulder, 0], wristL: [0, 0, 0], wristR: [0, 0, 0],
      handL: [0, 0, RIG.arm], handR: [0, 0, RIG.arm], gripL: [0, 0, RIG.arm], gripR: [0, 0, RIG.arm],
    };
    for (const name of Object.keys(at) as PartName[]) {
      let m = this.parts[name];
      if (!m) {
        m = this.parts[name] = new Mesh(name, this.scene); m.material = this.mat; m.isPickable = false; m.receiveShadows = true;
        m.parent = name === 'lids' ? this.parts.head! : name === 'shinL' ? this.parts.legL! : name === 'shinR' ? this.parts.legR! : name === 'handL' || name === 'gripL' ? this.parts.wristL! : name === 'handR' || name === 'gripR' ? this.parts.wristR! : this.group;
        this.meshes.push(m); this.onMesh(m, false);
        if (name === 'lids') m.setEnabled(false);
      }
      m.position.set(...at[name]!);
    }
    // da vicino le mani sono quelle con le dita: queste restano al modello leggero
    for (const n of STILL) this.parts[n]!.isVisible = false;
    this.hands ??= ([-1, 1] as const).map((k) => { const h = new Hand(this.scene, this.mat, this.root, this.group, this.parts[k < 0 ? 'wristL' : 'wristR']!, k); this.onMesh(h.mesh, false); return h; });
    this.hip = hip;
    this.worn = { b: structuredClone(b), o: structuredClone(o) };
    this.fit();
  }
  private hands: Hand[] | null = null; private hip = 0.09;
  private worn: { b: Body; o: Outfit } | null = null;
  private kit = { detector: 'grillo', digger: '', pinpointer: '', magnet: '' };
  /** Abbastanza vicino da meritare i pezzi fini. */
  private fine = true;
  get close(): boolean { return this.fine; }
  set close(v: boolean) { if (v !== this.fine) { this.fine = v; if (v) this.fit(); } }
  /** Uscito di scena da un pezzo: i pezzi fini non occupano più memoria. */
  lighten(): void { if (this.other && !this.fine) for (const m of [...Object.values(this.parts), ...(this.hands ?? []).map((h) => h.mesh), ...this.tools.filter((t) => t && !this.glows(t))]) if (m) strip(m); }
  private fit(): void {
    if (!this.worn || !this.shaft) return;
    const person = (part: PartName, low: boolean): PartJob => ({ kind: 'person', part, body: this.worn!.b, outfit: this.worn!.o, equipped: this.equipped, low });
    const gear = (part: ToolPart, key: string, low: boolean): PartJob => ({ kind: 'tool', part, key, low }), k = this.kit;
    const kits: [ToolPart, string][] = [['shaft', k.detector], ['coil', k.detector], ['spade', k.digger], ['pin', k.pinpointer], ['mag', k.magnet], ['stem', k.detector]];
    this.doll.wear({ kind: 'doll', of: [...PIECES.map((n) => person(n, true)), ...kits.map(([n, key]) => gear(n, key, true))] }, this.other ? 0 : 2);
    kits.forEach(([n, key], i) => { if (!this.other || this.fine || this.glows(this.tools[i])) wearShape(this.tools[i], gear(n, key, this.other), 1); });
    if (this.fine) { for (const n of Object.keys(this.parts) as PartName[]) if (!STILL.includes(n)) wearShape(this.parts[n]!, person(n, false), this.other ? 1 : 0); for (const h of this.hands ?? []) h.wear(this.worn.b, this.worn.o, this.other ? 1 : 0); }
  }

  private buildTools(key: string, digger?: string, pinpointer?: string, magnet?: string): void {
    if (!this.lamp) {
      const make = (name: string) => { const m = new Mesh(name, this.scene); m.material = this.mat; m.isPickable = false; m.receiveShadows = true; m.setEnabled(false); this.meshes.push(m); this.onMesh(m, false); return m; };
      this.lamp = make('torch'); this.lamp.parent = this.root; this.lamp.scaling.setAll(0.44); wearShape(this.lamp, { kind: 'tool', part: 'torch', key: '', low: this.other }, 2);
      const glass = new StandardMaterial('glass', this.scene); glass.disableLighting = true; glows(glass, 1.6); glass.emissiveColor.set(1, 0.94, 0.74);
      const g = new Geo(1); g.jit = 0; g.cyl(0, 0, 0.358, 0.14, 0.14, 0.012, 0xffffff, 'z', 20);
      this.meshes.push(g.build('lens', this.scene, glass, this.lamp));
      this.shaft = make('shaft'); this.coil = make('coil'); this.spade = make('spade'); this.pin = make('pin'); this.mag = make('mag'); this.stem = make('stem');
      const cord = new Geo(1); cord.cyl(0, 0, CORD / 2, 0.0065, 0.0065, CORD, 0xd8b777, 'z', 8);
      for (const [at, r] of [[0.012, 0.0125], [0.024, 0.0105], [CORD - 0.014, 0.0125]]) cord.sphere(0, 0, at, r, r, 0.008, 0xc09a58, 8, 6);
      this.holster = holsterParts().build('holster', this.scene, this.mat, this.group); this.holster.isPickable = false; this.holster.receiveShadows = true; this.meshes.push(this.holster); this.onMesh(this.holster, false);
      this.thread = cord.build('thread', this.scene, this.mat, this.group); this.thread.isPickable = false; this.thread.receiveShadows = true; this.meshes.push(this.thread); this.onMesh(this.thread, false);
    }
    const shovel = DIGGERS.find(d => d.key === digger) ?? DIGGERS[0], probe = PINPOINTERS.find(d => d.key === pinpointer) ?? PINPOINTERS[0];
    this.shovelLength = lengthOf(shovel.key, () => spadeParts(shovel)); this.probeLength = lengthOf(probe.key, () => probeParts(probe));
    this.kit = { detector: key, digger: shovel.key, pinpointer: probe.key, magnet: (MAGNETS.find((d) => d.key === magnet) ?? MAGNETS[0]).key };
    this.fit();
  }

  dig(): void { this.digT = 0; this.before = 0; }
  private stroke(k: keyof typeof DIG): number { return this.digT < 1 ? along(DIG[k], this.digT) : 0; }
  private get digs(): boolean { return this.digT < 1; }
  /** La terra salta: `toss` quando la pala la rovescia, altrimenti quando affonda. Punto e direzione in coordinate mondo. */
  /** Terra vera sotto gli strumenti: con questa il pinpointer ha peso e non la attraversa. */
  private tick = 0; soil: Soil | null = null; readonly probe = new Probe();
  onDirt: ((at: Vector3, right: Vector3, toss: boolean) => void) | null = null;
  /** 1 = in ginocchio, chino verso terra */
  private low = 0;
  get kneeling(): number { return this.low; }
  private lean = 0;
  private lump: Mesh | null = null;
  cheer(): void { this.cheerT = 0; }
  /** Un rottame: testa bassa, scuote il capo e lascia cadere le spalle. */
  sigh(): void { this.sadT = 0; }
  /** In città non si cerca: il detector resta in spalla. */
  town = false;

  /** Troppo lontano per vederlo: non si disegna. */
  hide(): void { if (this.root.isEnabled()) { this.root.setEnabled(false); for (const m of this.tools) m?.setEnabled(false); this.rope?.setEnabled(false); } }
  /** Vista dai suoi occhi: la testa non si disegna, corpo, piedi e strumento sì. */
  eyes = false;
  /** Visto dai propri occhi in ginocchio: resta solo lo strumento, niente braccio, gambe o petto davanti. */
  bare = false;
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
  /** Salto in corso, tenuto da chi muove il personaggio. */
  hop: Hop | null = null;
  /** `flight` = quanto è in volo, `flown` = parte del volo già fatta, `dip` = piegamento delle ginocchia. */
  private flight = 0; private flown = 0; private dip = 0; private dipV = 0; private fell = 0; private wings = 0;
  private spring(dt: number): void {
    const h = this.hop, off = !!h?.up && h.wind <= 0;
    if (off) { this.flown = Math.max(0, Math.min(1, (LEAP - h!.v) / (2 * LEAP))); this.fell = Math.max(0, -h!.v); }
    this.flight += ((off ? 1 : 0) - this.flight) * (1 - Math.exp(-dt * (off ? 20 : 26))); if (!off && this.flight < 0.004) this.flight = 0;
    if (h?.up) { this.dip += ((off ? 0 : 0.85) - this.dip) * (1 - Math.exp(-dt * (off ? 24 : 32))); this.dipV = 0; return; }
    // atterrando il peso scende e poi torna su
    if (this.fell) { this.dipV = 6.2 * this.fell; this.fell = 0; }
    const w = 15, k = Math.exp(-w * dt), a = this.dipV + w * this.dip; this.dipV = (this.dipV - w * a * dt) * k; this.dip = Math.min(1, (this.dip + a * dt) * k); if (this.dip < 0.002 && Math.abs(this.dipV) < 0.01) this.dip = this.dipV = 0;
  }
  /** Quanto l'attrezzo da scavo è pronto a colpire: 0 = portato lungo il fianco, con il braccio sciolto. */
  private ready = 0; private gait = { beat: 0, run: 0 };
  slopeX=0;
  slopeZ=0;
  /** Attacco della spalla, che segue busto e torsione. */
  private socket(side: number, bob: number): Vector3 {
    const at = this.parts[side < 0 ? 'armL' : 'armR']!.position;
    if (this.rider) return at.set(side * this.side, TORSO, 0).applyRotationQuaternionInPlace(this.trunk).addInPlaceFromFloats(0, HIP + bob, 0);
    return at.set(this.shift + side * this.side * Math.cos(this.twist), HIP + bob + TORSO * Math.cos(this.lean), TORSO * Math.sin(this.lean) - side * this.side * Math.sin(this.twist));
  }
  /** Braccio sciolto, al contrario delle gambe: oscilla dalla spalla e si piega solo al gomito, come una cerniera, così l'avambraccio non gira mai su se stesso. */
  private loll(side: number, bob: number, swing: number, run: number): Vector3 {
    const upper = this.parts[side < 0 ? 'armL' : 'armR']!, lower = this.parts[side < 0 ? 'wristL' : 'wristR']!, shoulder = this.socket(side, bob), mix = (a: number, b: number) => a + (b - a) * run;
    const fore = swing * mix(0.42, 0.72) - mix(0, 0.22), bend = mix(0.2 + 0.12 * swing, 1.5 + 0.22 * swing);
    const turn = (m: Mesh, down: number, out: number, inward: number) => (m.rotationQuaternion ??= new Quaternion()).copyFrom(Quaternion.RotationAxis(Z, side * out).multiply(Quaternion.RotationAxis(Y, this.twist * 0.6 - side * inward)).multiply(Quaternion.RotationAxis(X, down)));
    turn(upper, Math.PI / 2 - fore, mix(0.13, 0.2) + this.wings, 0); turn(lower, Math.PI / 2 - fore - bend, mix(0.05, 0.08) + this.wings * 0.8, mix(0.05, 0.3));
    const reach = (m: Mesh) => new Vector3(0, 0, RIG.arm).applyRotationQuaternion(m.rotationQuaternion!);
    lower.position.copyFrom(shoulder).addInPlace(reach(upper));
    return lower.position.add(reach(lower));
  }
  /** Dal braccio sciolto (`w` = 0) alla posa voluta (1): la mano sale passando davanti al corpo e il gomito la segue di lato, mai dietro la schiena. */
  private raiseArm(side: number, bob: number, swing: number, run: number, w: number, goal: Vector3, pole?: Vector3): Vector3 {
    const from = this.loll(side, bob, swing, run); if (w < 0.001) return from;
    const upper = this.parts[side < 0 ? 'armL' : 'armR']!, lower = this.parts[side < 0 ? 'wristL' : 'wristR']!, qa = upper.rotationQuaternion!.clone(), qb = lower.rotationQuaternion!.clone(), shoulder = upper.position;
    const elbow = lower.position.subtract(Vector3.Lerp(shoulder, from, 0.5)).normalize(), aim = (pole ?? new Vector3(side * 0.73, -1, -0.65)).normalizeToNew();
    const rise = Math.max(0, Math.min(1, (goal.y - from.y) / 0.35)), mid = Vector3.Lerp(from, goal, 0.5).addInPlaceFromFloats(side * 0.07 * rise, 0, 0.24 * rise), k = 1 - w;
    const at = from.scale(k * k).addInPlace(mid.scaleInPlace(2 * k * w)).addInPlace(goal.scale(w * w)), out = Vector3.Lerp(elbow, aim, w); out.x += side * 0.5 * k * w * rise;
    const hand = this.arm(side, bob, at, out), t = Math.min(1, w / 0.15);
    // vicino al riposo le due pose quasi coincidono: qui si fondono senza scatti
    if (t < 1) { Quaternion.SlerpToRef(qa, upper.rotationQuaternion!, t, upper.rotationQuaternion!); Quaternion.SlerpToRef(qb, lower.rotationQuaternion!, t, lower.rotationQuaternion!); lower.position.copyFrom(shoulder).addInPlace(new Vector3(0, 0, RIG.arm).applyRotationQuaternion(upper.rotationQuaternion!)); }
    return hand;
  }
  /** `pole`: da che parte sta il gomito. */
  private arm(side:number,bob:number,goal:Vector3,pole=new Vector3(side*0.73,-1,-0.65)):Vector3 {
    const upper=this.parts[side<0?'armL':'armR']!, lower=this.parts[side<0?'wristL':'wristR']!;
    const shoulder=this.socket(side,bob);
    const axis=goal.subtract(shoulder), d=Math.min(RIG.arm*1.983,axis.length());
    axis.normalize();
    const bend=pole.subtract(axis.scale(Vector3.Dot(pole,axis))).normalize();
    const joint=shoulder.add(axis.scale(d/2)).add(bend.scale(Math.sqrt(RIG.arm**2-d*d/4)));
    const hand=shoulder.add(axis.scale(d));
    // la via più breve da `avanti` alla direzione voluta: il polso non gira mai su se stesso
    const point=(m:Mesh,v:Vector3)=>arc(m,v);
    point(upper,joint.subtract(shoulder));lower.position.copyFrom(joint);point(lower,hand.subtract(joint));
    return hand;
  }
  private grasp: [Vector3 | null, Vector3 | null] = [null, null];
  /** Mano aperta, oppure chiusa attorno a un manico rivolto verso `dir` (coordinate del personaggio). */
  private hold(side: number, dir: Vector3 | null): void {
    const l = side < 0, open = this.parts[l ? 'handL' : 'handR']!, shut = this.parts[l ? 'gripL' : 'gripR']!, lower = this.parts[l ? 'wristL' : 'wristR']!;
    if (open.isEnabled(false) === !!dir) open.setEnabled(!dir);
    if (shut.isEnabled(false) !== !!dir) shut.setEnabled(!!dir);
    this.grasp[l ? 0 : 1] = dir ? dir.applyRotationQuaternion(Quaternion.Inverse(lower.rotationQuaternion!)) : null;
    if (!dir) return;
    const v = dir.normalizeToNew().applyRotationQuaternion(Quaternion.Inverse(lower.rotationQuaternion!));
    // il polso si piega, ma non si spezza
    v.z = Math.max(v.z, Math.hypot(v.x, v.y) * 0.6); arc(shut, v);
  }
  // ---- vita da fermo: peso, sguardo, piccoli gesti
  private rest = 0; private shift = 0; private shiftTo = 0; private shiftT = 1; private lookX = 0; private lookY = 0; private toX = 0; private toY = 0; private lookT = 1; private turnT = 0; private life = Math.random() * 90;
  private gesture: { kind: Gesture; t: number; long: number } | null = null; private pause = 2 + Math.random() * 4;
  /** `calm`: 1 = fermo e senza niente da fare; `hands`: anche la destra è libera. */
  private live(dt: number, calm: number, hands: boolean): Play | null {
    const near = (k: number) => 1 - Math.exp(-dt * k), rnd = Math.random;
    this.life += dt; this.rest += (calm - this.rest) * near(calm < this.rest ? 9 : 2.5); if (this.rest < 0.004) this.rest = 0;
    const r = this.rest, sharp = hands ? 1 : 0.35;
    if ((this.shiftT -= dt) < 0) { this.shiftTo = (this.shiftTo > 0 ? -1 : 1) * (0.014 + rnd() * 0.017); this.shiftT = 3.2 + rnd() * 5; }
    this.shift += (this.shiftTo * r - this.shift) * near(r > 0.5 ? 1.8 : 9); if (!r && Math.abs(this.shift) < 0.0005) this.shift = 0;
    if ((this.lookT -= dt) < 0) { this.toY = rnd() < 0.3 ? 0 : (rnd() - 0.5) * 1.25; this.toX = (rnd() - 0.42) * 0.28; this.lookT = 1.1 + rnd() * 3.2; }
    this.lookY += (this.toY * r * sharp - this.lookY) * near(5); this.lookX += (this.toX * r * sharp - this.lookX) * near(4);
    this.turnT = this.lookY * 0.16 + 0.03 * Math.sin(this.life * 0.6) * r;
    const g = this.gesture;
    if (!g) {
      if (r > 0.9 && (this.pause -= dt) < 0) { const list: Gesture[] = hands ? ['straps', 'scratch', 'hips', 'scan', 'watch', 'stretch'] : ['watch', 'scratchL']; const kind = list[Math.floor(rnd() * list.length)]; this.gesture = { kind, t: 0, long: { straps: 3.4, scratch: 2.2, scratchL: 2.2, hips: 4.6, scan: 3.2, watch: 2.6, stretch: 2.8 }[kind] }; }
      return null;
    }
    g.t += dt * (r < 0.6 ? 4 : 1);
    if (g.t >= g.long || !r) { this.gesture = null; this.pause = 3.5 + rnd() * 6; return null; }
    const e = Math.max(0, Math.min(1, g.t / 0.55, (g.long - g.t) / 0.55)), w = e * e * (3 - 2 * e) * r, v = (a: number, b: number, c: number) => new Vector3(a, b, c), play: Play = { w, left: null, right: null, yaw: 0, nod: 0, roll: 0 };
    const pair = (at: Vector3, pole: Vector3, fist = false) => { play.right = { at, pole, fist }; play.left = { at: v(-at.x, at.y, at.z), pole: v(-pole.x, pole.y, pole.z), fist }; };
    if (g.kind === 'straps') { pair(v(0.105, 0.815 + 0.012 * Math.sin(g.t * 5), 0.19), v(0.8, -1, -0.1), true); play.nod = -0.04; }
    else if (g.kind === 'hips') { pair(v(this.hips + 0.035, 0.665, 0.045), v(1, -0.15, -0.55)); play.nod = -0.05; }
    else if (g.kind === 'stretch') { pair(v(0.2, 1.3, 0.03), v(1, 0.05, 0.3)); play.nod = -0.12; }
    else if (g.kind === 'scan') { play.right = { at: v(0.125, 1.25, 0.2), pole: v(1, -0.4, 0.15), fist: false }; play.yaw = 0.5 * Math.sin(g.t * 1.9 - 1.6); }
    else if (g.kind === 'watch') { play.left = { at: v(0.02, 0.88, 0.27), pole: v(-1, -0.7, 0), fist: false }; play.nod = 0.36; play.yaw = -0.12; }
    else { const k = g.kind === 'scratch' ? 1 : -1; play[k > 0 ? 'right' : 'left'] = { at: v(k * 0.19, 1.29 + 0.016 * Math.sin(g.t * 17), 0.03), pole: v(k, -0.35, 0.3), fist: false }; play.roll = -0.12 * k; play.nod = 0.08; }
    return play;
  }
  private rider: Rider | null = null; private place: Seat | null = null; private role = 0; private trunk = new Quaternion();
  /** A bordo del caddy: `at` è la scocca, che si inclina con il terreno e le sospensioni; `role` 0 = guida, 1 = accanto, 2 = sul tetto. */
  drive(dt: number, at: Matrix, rider: Rider, seat: Seat, role: number, tool: Tool): void {
    const spot = Vector3.TransformCoordinates(new Vector3(seat.x + (role === 2 ? rider.slip.x : 0), seat.y - RIG.hip, seat.z + (role === 2 ? rider.slip.z : 0)), at), q = new Quaternion(), yaw = Math.atan2(at.m[8], at.m[10]);
    this.rider = rider; this.place = seat; this.role = role; this.pose(dt, spot.x, spot.y, spot.z, yaw, 0, tool, null, true); this.rider = null;
    at.decompose(undefined, q); this.root.rotation.copyFrom(q.toEulerAngles());
    this.root.position.copyFrom(spot);
    if (role === 2) this.root.position.addInPlaceFromFloats(at.m[4] * this.perch, at.m[5] * this.perch, at.m[6] * this.perch);
  }
  /** Di quanto alzarsi perché gambe e corpo poggino sul tetto senza entrarci: si guarda il punto più basso fra quelli sopra il tetto. */
  private perch = 0;
  private settleOn(roof: number, slip: { x: number; z: number }, seat: Seat): number {
    const p = this.parts, back = Matrix.Invert(this.root.computeWorldMatrix(true)); let low = Infinity;
    for (const part of [p.legL!, p.legR!, p.shinL!, p.shinR!, p.body!]) {
      const h = hullOf(part), m = part.computeWorldMatrix(true).multiply(back).m;
      for (let i = 0; i < h.length; i += 3) {
        const a = h[i], b = h[i + 1], c = h[i + 2], y = a * m[1] + b * m[5] + c * m[9] + m[13]; if (y >= low) continue;
        const x = a * m[0] + b * m[4] + c * m[8] + m[12] + seat.x + slip.x, z = a * m[2] + b * m[6] + c * m[10] + m[14] + seat.z + slip.z;
        if (Math.abs(x) < 0.54 && z > -0.8 && z < 0.6) low = y;
      }
    }
    return low === Infinity ? this.perch : roof - low + 0.004;
  }
  /** Busto, testa e zaino di chi guida: il busto oscilla dalle anche, lo zaino sta nel cesto. */
  private sway(r: Rider, bob: number): void {
    const at = this.place!, p = this.parts, hip = new Vector3(0, HIP + bob, 0), q = Quaternion.RotationYawPitchRollToRef(r.twist, r.pitch, -r.roll, this.trunk);
    p.body!.rotation.set(r.pitch, r.twist, -r.roll); p.body!.position.copyFrom(new Vector3(0, -HIP, 0).applyRotationQuaternionInPlace(q).addInPlace(hip));
    p.head!.position.copyFrom(new Vector3(0, RIG.neck - HIP, 0).applyRotationQuaternionInPlace(q).addInPlace(hip));
    p.head!.rotation.set(r.pitch + r.headPitch, r.twist + r.look, -r.roll - r.headRoll);
    p.legL!.rotation.z = -at.splay - r.roll * 0.3; p.legR!.rotation.z = at.splay - r.roll * 0.3;
    // chi sta sul tetto lo zaino lo tiene in spalla
    if (this.role === 2) {
      // la gamba opposta alla caduta si alza per fare da contrappeso, l'altra si pianta
      const up = Math.max(0, Math.abs(r.roll) - 0.18), l = r.roll > 0 ? p.legL! : p.legR!, k = r.roll > 0 ? p.shinL! : p.shinR!, o = r.roll > 0 ? -1 : 1;
      l.rotation.z += o * up * 1.15; l.rotation.x += up * 0.7; k.rotation.x -= up * 1.9;
      p.pack!.rotation.copyFrom(p.body!.rotation); p.pack!.position.copyFrom(p.body!.position);
      this.perch = this.settleOn(ROOF - at.y + RIG.hip, r.slip, at); return;
    }
    const k = r.pack, e = k.roll < 0 ? -1 : 1, B = PACK_BASE, m = p.pack!;
    m.rotation.set(k.pitch, k.yaw, -k.roll);
    const base = new Vector3(e * B.half, B.y, B.z).applyRotationQuaternionInPlace(Quaternion.RotationYawPitchRoll(k.yaw, k.pitch, -k.roll));
    m.position.set(RACK.x - at.x + k.x + e * B.half - base.x, RACK.y - at.y + RIG.hip + k.y - base.y, RACK.z - at.z + k.z - base.z);
  }
  /** Le mani: sul volante, girando con la corona; sulle ginocchia per chi sta accanto; puntate sul tetto per chi è accovacciato. */
  private steer(side: number, bob: number, r: Rider): void {
    const at = this.place!;
    if (this.role === 1) { this.arm(side, bob, new Vector3(side * 0.12, RIG.hip + 0.075, 0.25)); this.hold(side, null); return; }
    if (this.role === 2) {
      // aggrappato all'orlo del tetto, che resta fermo mentre lui scivola; il braccio che molla mulina in aria
      const w = r.flail(side), s = r.beat * 11 + side, k = w * w * (3 - 2 * w), on = new Vector3(side * 0.3 - r.slip.x, ROOF + 0.045 - at.y + RIG.hip - this.perch, 0.2 - r.slip.z), air = this.socket(side, bob).addInPlaceFromFloats(side * (0.26 + 0.05 * Math.cos(s)), 0.13 + 0.15 * Math.sin(s), 0.04 + 0.15 * Math.cos(s));
      this.arm(side, bob, Vector3.Lerp(on, air, k), new Vector3(side, 0.1 - 0.6 * k, -0.5)); this.hold(side, null); return;
    }
    const a = (side > 0 ? 0.22 : Math.PI - 0.22) - r.wheel, c = Math.cos(HELM.tilt), s = Math.sin(HELM.tilt), on = (x: number, y: number, z: number) => new Vector3(x, y * c - z * s, y * s + z * c);
    const hub = new Vector3(HELM.x - at.x, HELM.y - at.y + RIG.hip, HELM.z - at.z), rim = on(Math.cos(a) * HELM.r, Math.sin(a) * HELM.r, 0).addInPlace(hub);
    this.arm(side, bob, rim, new Vector3(side * 0.9, -1, -0.35)); this.hold(side, on(-Math.sin(a) * side, Math.cos(a) * side, 0));
  }
  /** Posa e strumenti: `target` è dove punta lo strumento, in coordinate mondo. */
  pose(dt: number, x: number, y: number, z: number, yaw: number, speed: number, tool: Tool, target: Vector3 | null, seated = false, air = 0): void {
    this.tick = dt;
    // a mezz'aria lo strumento sale con il corpo e le gambe si raccolgono
    if (air) { y += air; if (target) target = target.add(new Vector3(0, air, 0)); }
    this.spring(dt); const tuck = this.flight, dip = this.dip, t = this.flown, apex = Math.sin(Math.PI * t), aloft = tuck > 0.01 || dip > 0.02 || !!this.hop?.up;
    if (!this.root.isEnabled()) this.root.setEnabled(true);
    this.root.position.set(x, y, z); this.root.rotation.set(0, yaw, 0);
    if (seated) { target = null; speed = 0; } else if (tool === 'none') target = null;
    this.shoulder(dt, speed, tool === 'detector' && !!target);
    this.pace += (Math.min(speed, 5.5) - this.pace) * (1 - Math.exp(-dt * 12)); if (seated || this.pace < 0.02) this.pace = 0;
    // falcata e cadenza vanno insieme, così i piedi non scivolano sul terreno
    const pace = this.pace, run = Math.max(0, Math.min(1, (pace - 2.6) / 1.6)), go = Math.min(1, pace / 0.7), reach = pace < 2.4 ? 0.3 + 0.108 * pace : 0.56 + 0.1 * (pace - 2.4);
    const was = this.phase; this.phase += (1 - tuck) * dt * pace / (reach * RIG.hip * (1 + 0.15 * run)); this.calm += dt * 4; this.glint += dt * 4;
    if (Math.floor(was / Math.PI) !== Math.floor(this.phase / Math.PI)) this.steps++;
    this.digT = Math.min(1, this.digT + dt / DIG_TIME); this.cheerT += dt; this.sadT += dt;
    const sad = this.sadT < 2.2 ? Math.min(1, this.sadT * 4, (2.2 - this.sadT) * 3) : 0;
    const left = stride(this.phase, reach, run, go), right = stride(this.phase + Math.PI, reach, run, go), beat = Math.cos(this.phase) * go, idle = Math.sin(this.calm * 0.5) * 0.006;
    // il bacino segue la gamba d'appoggio; di corsa, fra un passo e l'altro, si stacca da terra
    const ride = (1 - tuck) * (go ? Math.max(left.low, right.low) - RIG.hip + 0.05 * run * Math.max(0, Math.cos(2 * this.phase)) : 0);
    const p = this.parts;
    if (!p.body) return;
    const digs = tool === 'digger' && !!target && this.digs;
    this.ready = Math.max(0, Math.min(1, this.ready + (digs || this.bare || this.eyes ? dt / 0.13 : -dt / 0.28))); this.gait.beat = beat; this.gait.run = run;
    // con il pinpointer, da fermi, un ginocchio a terra
    const kneels = tool === 'pinpointer' && !!target && !this.town && !aloft && speed < 0.35 && this.cheerT >= 1.6 && !sad;
    this.low += ((kneels ? 1 : 0) - this.low) * (1 - Math.exp(-dt * 9)); if (seated || this.low < 0.004) this.low = 0;
    const low = this.low, far = low && target ? Math.max(0, Math.min(1, (Math.hypot(target.x - x, target.z - z) - 0.3) / 0.36)) : 0, bow = digs ? this.stroke('lean') : 0, gait = seated || low > 0.01 || digs ? 0 : go * (0.05 + 0.2 * run) - 0.045 * (1 - go), lean = this.lean = seated ? 0 : low * (0.55 + 0.6 * far) + bow + gait + 0.34 * dip + tuck * (0.16 * t - 0.05), squat = Math.max(0, bow);
    // molleggio: ginocchia piegate prima di staccarsi da terra e quando si atterra
    const knee = dip * (1 - low) * (1 - 0.45 * go), thighs = 0.95 * knee, calves = 0.72 * knee;
    const drop = low * (RIG.hip - KNEE - 0.07) + squat * 0.11 + KNEE * (1 - Math.cos(thighs)) + SHIN * (1 - Math.cos(calves)) - 0.05 * Math.sin(calves);
    p.legL!.position.y = p.legR!.position.y = RIG.hip - drop + ride;
    const leg = (hip: Mesh, shin: Mesh, st: { thigh: number; knee: number }, up: number, bent: number, out: number) => {
      hip.rotation.x = seated ? this.place!.thigh : -st.thigh * (1 - tuck) + up * tuck; shin.rotation.x = seated ? this.place!.shin : st.knee * (1 - tuck) + bent * tuck;
      // da fermo i piedi stanno un po' larghi, ben piantati
      hip.rotation.z = seated ? 0 : out * (1 - go) * (1 - low);
    };
    // in volo: distese allo stacco, raccolte in cima (di corsa una resta indietro), di nuovo tese verso terra
    leg(p.legL!, p.shinL!, left, -0.04 - 0.98 * apex - 0.26 * t, 0.12 + 1.2 * apex + 0.14 * t, -0.085); leg(p.legR!, p.shinR!, right, 0.22 * (1 - t) - (0.5 - 0.95 * run) * apex - 0.1 * t, 0.16 + 1.05 * apex, 0.085);
    if (knee) { for (const m of [p.legL!, p.legR!]) m.rotation.x -= thighs; for (const m of [p.shinL!, p.shinR!]) m.rotation.x += thighs + calves; }
    if (low || squat) {
      const bent = (m: Mesh, to: number) => { m.rotation.x += (to - m.rotation.x) * low; };
      bent(p.legL!, -1.22); bent(p.shinL!, 1.22); bent(p.legR!, 0.12); bent(p.shinR!, 1.5);
      p.legL!.rotation.x -= squat * 0.95; p.legR!.rotation.x -= squat * 0.95; p.shinL!.rotation.x += squat * 1.55; p.shinR!.rotation.x += squat * 1.55;
    }
    this.blink += dt; if (this.blink > 0.13) { const open = this.blink < this.nextBlink; if (!open) { this.blink = 0; this.nextBlink = 1.6 + Math.random() * 4.2; } }
    p.lids!.setEnabled(this.blink < 0.13 || cheerful(this.cheerT));
    const bob = ride + idle - drop + (this.rider?.lift ?? 0), cheer = this.cheerT < 1.6 ? Math.abs(Math.sin(this.cheerT * 7)) * 0.12 : 0;
    this.root.position.y += cheer;
    this.waveT += dt;
    p.body.position.set(0, bob, 0); p.pack!.position.set(0, bob, 0);
    p.head!.position.y = RIG.neck + bob + idle * 0.3; p.head!.position.z = 0;
    // il busto si piega dall'anca e si porta dietro zaino e testa
    const lc = Math.cos(lean), ls = Math.sin(lean), hip = HIP + bob;
    for (const m of [p.body, p.pack!, p.head!]) { const h = m.position.y - hip, d = m.position.z; m.position.y = hip + h * lc - d * ls; m.position.z = h * ls + d * lc; }
    p.body.rotation.x = p.pack!.rotation.x = lean;
    const away = tool === 'detector' && !!target && this.carry > 0.5, play = this.live(dt, (seated || this.eyes || low > 0.01 || digs || aloft || cheer || sad ? 0 : 1) * (1 - go), !target || away);
    // il peso passa da una gamba all'altra: i piedi restano dove sono, l'altra gamba si rilassa
    const d = this.shift, ease = Math.min(1, Math.abs(d) / 0.03), slack = d > 0 ? [p.legL!, p.shinL!] : [p.legR!, p.shinR!];
    p.legL!.position.x = d - this.hip; p.legR!.position.x = d + this.hip; p.legL!.rotation.z -= d / RIG.hip; p.legR!.rotation.z -= d / RIG.hip;
    slack[0].rotation.x -= 0.12 * ease; slack[1].rotation.x += 0.22 * ease;
    const breath = Math.sin(this.calm * 0.5); p.body.scaling.set(1 + 0.005 * breath, 1, 1 + 0.016 * breath);
    // le spalle girano al contrario delle gambe; con uno strumento in mano, meno
    const tw = this.twist = -beat * (0.15 + 0.17 * run) * (target && !this.carry ? 0.45 : 1) + this.turnT, tc = Math.cos(tw), ts = Math.sin(tw);
    p.body.rotation.y = tw; p.pack!.rotation.y = tw; p.body.rotation.z = p.pack!.rotation.z = 0;
    for (const m of [p.body, p.pack!]) { m.position.x = m.position.z * ts; m.position.z *= tc; }
    p.body.position.x += d; p.pack!.position.x += d; p.head!.position.x = d;
    const see = (m: Mesh, on: boolean) => { if (m.isEnabled(false) !== on) m.setEnabled(on); };
    see(p.head!, !this.eyes); for (const m of [p.body, p.pack!, p.legL!, p.legR!]) see(m, !this.bare);
    for (const m of [p.armL!, p.wristL!]) see(m, !this.bare || this.torch); for (const m of [p.armR!, p.wristR!]) see(m, !this.bare);
    p.head!.rotation.x = away ? 0 : tool === 'detector' && !cheer ? 0.12 : target ? 0.25 : 0; p.head!.rotation.x += (lean - gait) * 0.45; p.head!.rotation.z = Math.sin(this.calm * 0.35) * 0.025;
    const wave=Math.max(0,Math.min(1,this.waveT*5,(1.8-this.waveT)*5));
    const lift=cheer?Math.min(1,this.cheerT*8,(1.6-this.cheerT)*6):wave;
    this.raise += ((this.torch && !seated ? 1 : 0) - this.raise) * (1 - Math.exp(-dt * 12));
    const up = this.raise * (1 - lift);
    // la mano libera: lungo il fianco, oppure avanti con la torcia, oppure in alto
    const mixed = (a: number, b: number) => a + (b - a) * lift;
    const spare = play?.left && lift < 0.001 && up < 0.001 ? play.left : null, busy = spare ? play!.w : 1 - (1 - lift) * (1 - up);
    const lifted = spare ? spare.at.add(new Vector3(this.shift, bob, 0)) : new Vector3(mixed(this.eyes ? -0.34 : -this.hips - 0.05, -this.hips - 0.172 - 0.078 * Math.sin(13 * this.waveT)), bob + mixed(this.eyes ? 0.77 : 0.6 + 0.02 * Math.abs(beat), 1.17) + UP, mixed(this.eyes ? 0.14 : 0.235 - beat * (0.035 + 0.03 * run), 0.14));
    // torcia bassa al fianco: gomito raccolto dietro, avambraccio in avanti e in giù, polso dritto
    const tuckIn = !spare && !lift && !this.eyes ? new Vector3(-0.3, -0.75, -1) : undefined;
    // le braccia vanno indietro nella spinta, su con il corpo e poi larghe per l'equilibrio
    const push = this.hop?.up ? dip : 0, throwArms = (s: number) => s * (1 - tuck) * (1 - push) - 1.7 * push + tuck * (1 - push) * (3.7 * (1 - t) ** 1.5 + 0.25 * t);
    this.wings = tuck * (0.2 + 0.55 * t) + 0.3 * dip * (1 - push);
    const free = this.raiseArm(-1, bob, throwArms(-beat), run * (1 - tuck), busy, lifted, spare?.pole ?? tuckIn);
    this.lamp.setEnabled(this.raise > 0.35);
    this.hold(-1, spare?.fist && busy > 0.6 ? new Vector3(0, 1, 0) : null);
    if (this.lamp.isEnabled()) {
      let turn = 0, dip = 0.2;
      if (this.gaze) {
        const gx = this.gaze.x - x, gz = this.gaze.z - z, a = Math.atan2(gx, gz) - yaw;
        turn = Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(a), Math.cos(a))));
        dip = Math.max(-0.8, Math.min(1, Math.atan2(y + free.y - this.gaze.y, Math.hypot(gx, gz))));
      }
      this.lamp.rotation.set(dip, turn, 0);
      // il manico sta nel pugno, la testa sporge
      this.hold(-1, new Vector3(Math.sin(turn) * Math.cos(dip), -Math.sin(dip), Math.cos(turn) * Math.cos(dip)));
      this.lamp.position.set(free.x + Math.sin(turn) * Math.cos(dip) * 0.07, free.y - Math.sin(dip) * 0.07, free.z + Math.cos(turn) * Math.cos(dip) * 0.07);
    }
    if(sad){p.head!.rotation.x=0.55*sad;p.head!.rotation.y=Math.sin(this.sadT*7)*0.32*sad;p.body.position.y-=0.02*sad;p.head!.position.y-=0.03*sad;}
    else { p.head!.rotation.y = this.lookY + (play ? play.w * play.yaw : 0); p.head!.rotation.x += this.lookX + (play ? play.w * play.nod : 0); p.head!.rotation.z += this.lookY * 0.1 + (play ? play.w * play.roll : 0); }
    const stop=!target||away||!!cheer||!!(sad&&tool!=='detector');
    if(stop){
      const [gx, gy, gz] = SHOULDER.hand, act = play?.right, stowing = away ? Math.min(1, (1 - this.carry) * 2) : 0, joy = cheer ? lift : Math.max(stowing, act ? play!.w : 0);
      this.raiseArm(1, bob, throwArms(beat), run * (1 - tuck), joy, cheer ? new Vector3(this.hips + 0.22, bob + 1.19 + UP, 0.08) : act && !stowing ? act.at.add(new Vector3(this.shift, bob, 0)) : new Vector3(gx, bob + gy, gz), act && !stowing && !cheer ? act.pole : undefined);
      this.hold(1, act?.fist && joy > 0.6 ? new Vector3(0, 1, 0) : null);
    }
    if (this.rider) { this.sway(this.rider, bob); this.steer(-1, bob, this.rider); this.steer(1, bob, this.rider); }
    this.shown.clear();
    this.ballast(dt, bob, seated);
    if (this.equipped && !seated) {
      const using = (k: Tool, m: Mesh) => { const on = !!target && tool === k && (k === 'magnet' || (!cheer && !sad)); if (on) this.take(m); return on; };
      if (using('digger', this.spade)) { this.loose[0].drop(); this.blade = null; } else this.dangle(dt, this.spade, 0, x, y + cheer, z, yaw, lc, ls, tc, ts, tw);
      // la fondina resta al suo posto anche vuota
      this.dangle(dt, using('pinpointer', this.pin) ? null : this.pin, 1, x, y + cheer, z, yaw, lc, ls, tc, ts, tw);
      if (using('magnet', this.mag)) { this.loose[2].drop(); this.ball = null; } else this.dangle(dt, this.mag, 2, x, y + cheer, z, yaw, lc, ls, tc, ts, tw);
    } else for (const l of Object.values(this.loose)) l.drop();
    this.holster.setEnabled(this.equipped && !seated && !this.bare);
    if (target && tool === 'detector' && !stop) { this.take(this.shaft); this.take(this.coil); }
    else if (!seated) this.stow(dt, x, y + cheer, z, yaw);
    if (seated || (target && tool === 'detector' && !stop)) this.mast.drop();
    this.thread.setEnabled(this.shown.has(this.mag) && this.mag.parent === this.root);
    this.polish();
    if (this.rope && (tool !== 'magnet' || !target)) this.rope.setEnabled(false);
    if (target && tool === 'magnet') this.angle(dt, x, y, z, yaw, bob, stop);
    else if (target && !stop) this.aim(x, y, z, yaw, tool, target, bob);
    this.hands?.forEach((h, i) => { h.move(dt, this.grasp[i], 1 - run); const on = this.parts[i ? 'wristR' : 'wristL']!.isEnabled(false); if (h.mesh.isEnabled(false) !== on) h.mesh.setEnabled(on); });
    this.settle();
  }
  // ---- attrezzi appesi allo zaino
  private loose = { 0: new Dangle([0.4], 3.6, 0.42), 1: new Dangle([0.22], 7, 0.2), 2: new Dangle([CORD, 0.09], 2, 1.05) };
  private thread!: Mesh; private holster!: Mesh;
  // ---- ingombri: ciò che si porta addosso urta il corpo e il resto, senza passarci attraverso
  private solids: Bulk[] = []; private skull: Bulk | null = null; private mast = new Mast(); private sag = { y: 0, v: 0, tilt: 0 }; private ball: Vector3 | null = null; private blade: [Vector3, Vector3] | null = null;
  /** Punto dello zaino in coordinate del personaggio. */
  private onPack(v: Vector3): Vector3 { const m = this.parts.pack!; return v.applyRotationQuaternion(Quaternion.RotationYawPitchRoll(m.rotation.y, m.rotation.x, 0)).addInPlace(m.position); }
  /** Lo zaino ha peso: a ogni passo resta un attimo indietro, e se la testa lo tocca si scosta. Poi si prendono le misure del corpo. */
  private ballast(dt: number, bob: number, seated: boolean): void {
    const p = this.parts, pack = p.pack!, g = this.sag, turn = (m: Mesh) => m.rotationQuaternion ?? Quaternion.RotationYawPitchRoll(m.rotation.y, m.rotation.x, m.rotation.z);
    this.solids = []; this.skull = null; if (!this.fine || seated) { g.y = bob; g.v = g.tilt = 0; return; }
    const h = Math.min(dt, 0.04); g.v += ((bob - g.y) * 620 - g.v * 24) * h; g.y += g.v * h; if (Math.abs(g.y - bob) > 0.016) { g.y = bob + Math.sign(g.y - bob) * 0.016; g.v *= 0.5; }
    const box = p.head!.geometry?.extend, lo = box?.minimum ?? new Vector3(-0.15, -0.02, -0.16), hi = box?.maximum ?? new Vector3(0.15, 0.36, 0.18), hq = turn(p.head!);
    // capelli, cuffie e cappello compresi
    const mid = lo.add(hi).scaleInPlace(0.5); this.skull = Bulk.egg(mid.applyRotationQuaternion(hq).addInPlace(p.head!.position), hi.subtract(lo).scaleInPlace(0.5), hq);
    // perno agli spallacci
    const rest = pack.position.clone(), base = pack.rotation.x, pivot = new Vector3(0, 0.62 + BUILD.rise, -0.1), lift = g.y - bob, set = (tilt: number) => { pack.position.copyFrom(rest); pack.rotation.x = base; const at = this.onPack(pivot.clone()); pack.rotation.x = base + tilt; pack.position.setAll(0); const off = this.onPack(pivot.clone()); pack.position.copyFrom(at.subtractInPlace(off)); pack.position.y += lift; };
    let want = -lift * 2.2; set(want);
    for (let i = 0; i < 3; i++) { let deep = 0; for (const e of [-0.09, 0, 0.09]) deep = Math.max(deep, this.skull.push(this.onPack(new Vector3(e, 0.79 + BUILD.rise, -0.15)), 0.004)); if (deep < 0.001) break; want -= deep / 0.2; set(want); }
    g.tilt += (want - g.tilt) * (want < g.tilt ? 1 : Math.min(1, dt * 9)); set(Math.max(-0.4, g.tilt));
    const q = Quaternion.RotationYawPitchRoll(pack.rotation.y, pack.rotation.x, 0), S = this.solids;
    S.push(Bulk.box(this.onPack(new Vector3(0, 0.6 + BUILD.rise, -0.206)), new Vector3(0.126, 0.175, 0.088), q), Bulk.box(this.onPack(new Vector3(0, 0.545 + BUILD.rise, -0.205)), new Vector3(0.168, 0.082, 0.056), q));
    for (const [leg, shin] of [[p.legL!, p.shinL!], [p.legR!, p.shinR!]]) {
      const a = turn(leg), knee = shin.position.applyRotationQuaternion(a).addInPlace(leg.position), foot = new Vector3(0, KNEE - RIG.hip + 0.06, 0).applyRotationQuaternion(a.multiply(turn(shin))).addInPlace(knee);
      S.push(Bulk.rod(leg.position.clone(), knee, 0.078), Bulk.rod(knee, foot, 0.076));
    }
    for (const [up, low] of [[p.armL!, p.wristL!], [p.armR!, p.wristR!]]) { const hand = new Vector3(0, 0, RIG.arm + 0.035).applyRotationQuaternion(turn(low)).addInPlace(low.position); S.push(Bulk.rod(up.position.clone(), low.position.clone(), 0.045), Bulk.rod(low.position.clone(), hand, 0.04)); }
  }
  /** Sagoma di una piastra: centro e bordo. */
  private rim(): readonly Spot[] { const r = 0.132 * STOW.metal.size, out: Spot[] = [[0, 0, 0.02]]; for (let i = 0; i < 8; i++) for (const k of [0.55, 1]) out.push([Math.cos(i * 0.7854) * r * k, Math.sin(i * 0.7854) * r * k, 0.018]); return out; }
  private disc = this.rim();
  /** Metal detector nello zaino: spunta la piastra, e se la testa o un braccio la toccano va indietro. */
  private stow(dt: number, x: number, y: number, z: number, yaw: number): void {
    const { at, way: w, size, up } = STOW.metal, pack = this.parts.pack!, trunk = Quaternion.RotationYawPitchRoll(pack.rotation.y, pack.rotation.x, 0), foot = this.onPack(new Vector3(at[0], at[1] + BUILD.rise, at[2]));
    const lay = (m: Mast) => { const way = new Vector3(w[0] + m.x, w[1], w[2] + m.z).normalize(), right = Vector3.Cross(BACK, way).normalize(); return { way, right }; };
    const c = Math.cos(yaw), s = Math.sin(yaw), arms = this.solids.slice(6), hard = this.skull ? [this.skull, ...arms] : [], back = Quaternion.Inverse(trunk);
    this.mast.step(dt, new Vector3(x + foot.x * c + foot.z * s, y + foot.y, z - foot.x * s + foot.z * c), yaw + pack.rotation.y, (m) => {
      for (let k = 0; k < 3 && hard.length; k++) {
        const { way, right } = lay(m); let deep = 0; const shove = new Vector3();
        for (const [a, b, r] of this.disc) { const p = way.scale(up + a).addInPlace(right.scale(b)).applyRotationQuaternionInPlace(trunk).addInPlace(foot), q = p.clone(); let d = 0; for (const o of hard) d = Math.max(d, o.push(q, r)); if (d > deep) { deep = d; q.subtractToRef(p, shove).scaleInPlace(1 / Math.max(0.12, up + a)); } }
        if (deep < 0.0008) break;
        shove.applyRotationQuaternionInPlace(back); m.x += shove.x * 0.8;
        // la testa la manda sempre indietro, mai davanti al viso
        m.z += Math.min(-Math.abs(deep) * 1.6, shove.z);
      }
      m.x = Math.max(-0.8, Math.min(0.8, m.x)); m.z = Math.max(-0.95, m.z);
    });
    const { way, right } = lay(this.mast), q = trunk.multiply(Quaternion.RotationQuaternionFromAxis(right, Vector3.Cross(way, right), way));
    const spot = way.scale(up).applyRotationQuaternionInPlace(trunk).addInPlace(foot);
    for (const m of [this.stem, this.coil]) { m.parent = this.root; m.scaling.setAll(size); m.position.copyFrom(spot); (m.rotationQuaternion ??= new Quaternion()).copyFrom(q); if (!this.bare) this.shown.add(m); }
  }
  /** In mano: coordinate del mondo. */
  private take(m: Mesh): void { if (m.parent || m.rotationQuaternion) { m.parent = null; m.rotationQuaternion = null; m.rotation.setAll(0); } m.scaling.setAll(1); }
  /** Un attrezzo appeso: il gancio segue il busto, il resto lo fa il peso. */
  private dangle(dt: number, m: Mesh | null, which: 0 | 1 | 2, x: number, y: number, z: number, yaw: number, lc: number, ls: number, tc: number, ts: number, tw: number): void {
    const back = which === 2, shovel = !which, side = back ? 0 : shovel ? -1 : 1, c = Math.cos(yaw), s = Math.sin(yaw), others = this.solids, along = new Vector3(Math.sin(tw), 0, Math.cos(tw)), root = new Vector3();
    // la pala sta nel passante sul fianco, scostata dalla tasca: l'impugnatura non tocca lo zaino
    const h = (back ? HOOK[1] : shovel ? 0.63 : 0.532) + BUILD.rise, hook0 = this.onPack(new Vector3(side * (this.hips + (shovel ? 0.024 : 0)), h, (back ? HOOK[2] : -0.249) * BUILD.depth)), { x: hx, y: hy, z: hz } = hook0, chain = this.loose[which];
    const world = (v: Vector3) => new Vector3(x + v.x * c + v.z * s, y + v.y, z - v.x * s + v.z * c), inner = (v: Vector3) => new Vector3((v.x - x) * c - (v.z - z) * s, v.y - y, (v.x - x) * s + (v.z - z) * c);
    const hook = world(new Vector3(hx, hy, hz));
    chain.step(dt, hook, (p) => {
      // non entra nelle gambe né sotto terra
      const q = inner(p); let hit = false;
      if (others.length) {
        if (back) {
          // filo e magnete: lo zaino, le gambe e gli altri attrezzi li fermano
          const r = p === chain.end(1) ? 0.07 : 0.01; if (r > 0.02) q.y -= 0.02;
          for (const o of others) if (o.push(q, r)) hit = true;
          if (r > 0.02) { q.y += 0.02; for (const e of this.blade ? [this.blade] : []) if (Bulk.rod(e[0], e[1], 0.02).push(q, r) || Bulk.rod(Vector3.Lerp(e[0], e[1], 0.8), e[1], PICKS.has(this.kit?.digger ?? '') ? 0.115 : 0.07).push(q, r)) hit = true; }
        } else {
          const long = shovel ? this.shovelLength * 0.81 : this.probeLength, spots: readonly Spot[] = shovel ? [[long * 0.3, 0, 0.018], [long * 0.55, 0, 0.018], [long * 0.72, 0.055, 0.014], [long * 0.72, -0.055, 0.014], [long * 0.95, 0.04, 0.012], [long * 0.95, -0.04, 0.012]] : [[long * 0.35, 0, 0.044], [long * 0.75, 0, 0.034], [long, 0, 0.016]];
          for (let k = 0; k < 2; k++) for (const [a, b, r] of spots) {
            const d = q.subtract(root.set(hx, hy, hz)), l = d.length() || 1e-4; d.scaleInPlace(1 / l);
            const at = root.add(d.scale(a)).addInPlace(along.scale(b)), was = at.clone(); let deep = 0;
            // il proprio passante sta sullo zaino: lì sopra contano solo gambe, braccia e magnete
            for (const o of a < long * 0.4 ? others.slice(2) : others) deep = Math.max(deep, o.push(at, r));
            if (this.ball) deep = Math.max(deep, Bulk.rod(this.ball, this.ball, 0.056).push(at, r));
            if (deep) { q.addInPlace(at.subtract(was).scaleInPlace(Math.min(3, l / a))); hit = true; }
          }
        }
      }
      if (back) { const most = hz + 0.035; if (q.z > most) { q.z = most; hit = true; } } else if (q.x * side < this.hips - 0.012) { q.x = side * (this.hips - 0.012); hit = true; }
      if (q.y < 0.05) { q.y = 0.05; hit = true; }
      if (hit) p.copyFrom(world(q));
    });
    const top = new Vector3(hx, hy, hz), low = inner(chain.end(0));
    if (back) this.ball = m ? inner(chain.end(1)) : null; else if (shovel) { const e = low.subtract(top).normalize().scaleInPlace(this.shovelLength * 0.81).addInPlace(top); this.blade = m ? [top, e] : null; }
    if (which === 1) { this.holster.position.copyFrom(top); hung(top, low, tw, (this.holster.rotationQuaternion ??= new Quaternion())); }
    if (!m) return;
    m.parent = this.root; m.scaling.setAll(shovel ? 0.81 : 1);
    if (back) {
      m.position.copyFrom(low); hung(low, inner(chain.end(1)), tw, (m.rotationQuaternion ??= new Quaternion()));
      this.thread.position.copyFrom(top); hung(top, low, tw, (this.thread.rotationQuaternion ??= new Quaternion()));
    } else { m.position.copyFrom(top); hung(top, low, tw + (shovel && !PICKS.has(this.kit?.digger ?? '') ? Math.PI / 2 : 0), (m.rotationQuaternion ??= new Quaternion())); }
    if (!this.bare) this.shown.add(m);
  }
  // ---- pesca con il magnete
  /** Occhiello del magnete lanciato, in coordinate mondo; null = penzola dalla mano. */
  cord: Vector3 | null = null;
  /** 0 = corda molle, 1 = tesa al limite: si raddrizza e si scalda di colore */
  tension = 0;
  /** metri di corda recuperati: le mani si danno il cambio */
  tug = 0;
  private castT = 9; private rope: Mesh | null = null; private ropeMat: StandardMaterial | null = null; private swing = 0;
  /** Il braccio carica dietro la spalla e lancia. */
  cast(): void { this.castT = 0; }
  /** Dove si trova il magnete quando è in mano. */
  get bait(): Vector3 { return this.mag.position.clone(); }
  private angle(dt: number, x: number, y: number, z: number, yaw: number, bob: number, busy: boolean): void {
    const c = Math.cos(yaw), s = Math.sin(yaw), world = (v: Vector3) => new Vector3(x + v.x * c + v.z * s, y + v.y, z - v.x * s + v.z * c), inner = (v: Vector3) => new Vector3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
    this.castT += dt;
    const u = this.castT / 0.62, high = this.eyes ? 0.2 : 0, h = bob + UP;
    let grip = this.parts.wristR!.position.add(new Vector3(0, 0, RIG.arm).applyRotationQuaternion(this.parts.wristR!.rotationQuaternion ?? Quaternion.Identity())), front = grip;
    if (!busy) {
      if (this.cord) {
        // tira con le due mani: una va avanti mentre l'altra torna
        const d = inner(this.cord.subtract(new Vector3(x, y, z))), a = Math.atan2(d.x, Math.max(0.3, d.z)) * 0.6, w = Math.sin(this.tug * 9) * 0.075;
        const at = (sx: number, sy: number, sz: number) => new Vector3(sx * Math.cos(a) + sz * Math.sin(a), h + sy + high, sz * Math.cos(a) - sx * Math.sin(a));
        grip = this.arm(1, bob, at(0.09, 0.72, 0.25 - w)); front = this.arm(-1, bob, at(-0.03, 0.76, 0.4 + w));
        this.hold(1, front.subtract(grip)); this.hold(-1, d.subtract(front));
      } else {
        const back = u < 1 ? along([[0, 0], [0.42, 1], [0.62, 0.15], [1, 0]], u) : 0, fwd = u < 1 ? along([[0.42, 0], [0.66, 1], [1, 0]], u) : 0;
        grip = front = this.arm(1, bob, new Vector3(this.hips + 0.07 + back * 0.08 - fwd * 0.1, h + 0.7 + high + back * 0.5 + fwd * 0.28, 0.25 - back * 0.32 + fwd * 0.2));
        this.hold(1, new Vector3(0, 0.15, 1));
      }
    }
    // in mano penzola e dondola con il passo
    this.swing += ((this.pace ? Math.cos(this.phase) * 0.2 : Math.sin(this.calm * 0.4) * 0.04) - this.swing) * (1 - Math.exp(-dt * 6));
    const from = world(front), hang = 0.3, m = this.mag, end = this.cord ?? from.add(new Vector3(Math.sin(yaw) * this.swing * hang, -hang * Math.cos(this.swing), Math.cos(yaw) * this.swing * hang));
    this.shown.add(m); m.position.copyFrom(end);
    if (this.cord) { const d = from.subtract(end).normalize(); d.y = Math.max(0.35, d.y); m.lookAt(end.subtract(d)); } else m.rotation.set(Math.PI / 2 - this.swing, yaw, 0);
    this.string([...(front === grip ? [] : [world(grip.add(new Vector3(0.05, -0.3, 0.02))), world(grip)]), from], end, this.cord ? Math.min(0.5, Vector3.Distance(from, end) * 0.07) * (1 - this.tension) : 0);
  }
  /** La corda: passa per le mani e pende fino al magnete. */
  private string(first: Vector3[], end: Vector3, sag: number): void {
    const from = first[first.length - 1], n = 16, path = [...first];
    while (path.length < 3) path.unshift(path[0].add(new Vector3(0, -0.004, 0)));
    for (let i = 1; i <= n; i++) { const t = i / n, p = Vector3.Lerp(from, end, t); p.y -= sag * 4 * t * (1 - t); path.push(p); }
    if (!this.ropeMat) { const k = (this.ropeMat = new StandardMaterial('rope', this.scene)); k.specularColor.set(0.05, 0.05, 0.05); k.maxSimultaneousLights = 4; }
    const hot = this.tension; this.ropeMat.diffuseColor.set(0.86 + 0.1 * hot, 0.72 - 0.42 * hot, 0.46 - 0.3 * hot); this.ropeMat.emissiveColor.set(0.1 + 0.45 * hot * hot, 0.08, 0.05);
    if (this.rope) CreateTube('rope', { path, radius: 0.0075, instance: this.rope });
    else { this.rope = CreateTube('rope', { path, radius: 0.0075, tessellation: 6, updatable: true, cap: 3 }, this.scene); this.rope.material = this.ropeMat; this.rope.isPickable = false; this.rope.alwaysSelectAsActiveMesh = true; }
    if (!this.rope.isEnabled(false)) this.rope.setEnabled(true);
  }
  /** Strumento in mano, puntato verso `target`. */
  private aim(x: number, y: number, z: number, yaw: number, tool: Tool, target: Vector3, bob: number): void {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = this.hips + 0.032, hz = 0.24;
    const world = (lx: number, ly: number, lz: number) => new Vector3(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
    const dx=target.x-x,dz=target.z-z,lx=dx*c-dz*s,lz=dx*s+dz*c;
    const swing=Math.atan2(lx-hx,Math.max(0.16,lz)), k=Math.min(1,this.carry*2);
    const mix=(a:number,b:number)=>a+(b-a)*k;
    const [gx,gy,gz]=SHOULDER.hand;
    const u=tool==='digger'?this.digT:1, digs=tool==='digger'&&this.digs, both=digs?this.stroke('both'):0;
    const goal=new Vector3(mix(hx+Math.sin(swing)*0.133,gx),
      bob+mix(0.73+UP+Math.max(-0.109,Math.min(0.1,(target.y-y)*0.45))+0.084*(lz-0.72)+(digs?this.stroke('hand'):0),gy),
      mix(0.14+Math.min(0.18,Math.max(0,lz)*0.16)+both*0.1,gz));
    goal.x+=(0.08-goal.x)*both;
    const poke = tool === 'pinpointer' && this.low > 0.3 && this.soil ? this.probe : null;
    if (!poke) this.probe.rest();
    if (poke) {
      // la fisica decide dove finisce davvero la punta e come si inclina il corpo; la mano le va dietro
      const from = this.bare ? world(this.hips + 0.1, target.y - y + 0.42, Math.min(0.1, lz - 0.35)) : world(this.parts.armR!.position.x, HIP + bob + TORSO * Math.cos(this.lean), TORSO * Math.sin(this.lean));
      poke.move(this.tick, this.soil!, target, from.subtract(target).normalize(), this.probeLength);
      const at = poke.tip.add(poke.dir.scale(this.probeLength)).subtractInPlace(new Vector3(x, y, z)), local = new Vector3(at.x * c - at.z * s, at.y, at.x * s + at.z * c);
      Vector3.LerpToRef(goal, local, this.low, goal);
    } else if(tool==='pinpointer'&&this.low){
      // in ginocchio la mano scende finché la sonda tocca il punto
      const at=new Vector3(lx,target.y-y,lz),from=new Vector3(this.parts.armR!.position.x,HIP+bob+TORSO*Math.cos(this.lean),TORSO*Math.sin(this.lean));
      Vector3.LerpToRef(goal,at.add(from.subtract(at).normalize().scale(this.probeLength)),this.low,goal);
    }
    // il metal detector si porta come una stampella: gomito nel bracciolo, avambraccio lungo l'asta, mano sul manico
    let pole: Vector3 | undefined;
    if (tool === 'detector') {
      const far = Math.hypot(lx, lz), across = Math.max(0, -Math.sin(swing)), root = this.socket(1, bob), up = new Vector3(0, 1, 0);
      const reach = Math.max(-0.12, Math.min(0.75, (far - 0.72) * 1.1)) + across * 0.55, spot = new Vector3(lx, target.y - y + 0.035, lz);
      const out = new Vector3(0.3 + 0.22 * Math.max(0, Math.sin(swing)) - 0.1 * across, -1, reach).normalize(), elbow = root.add(out.scale(RIG.arm));
      let way = spot.subtract(elbow).normalize();
      for (let i = 0; i < 3; i++) way = spot.subtract(elbow).add(up.subtract(way.scale(way.y)).normalize().scale(GRIP_UP)).normalize();
      Vector3.LerpToRef(elbow.add(way.scale(RIG.arm)), goal, k, goal);
      pole = Vector3.Lerp(out, new Vector3(0.52, -0.71, -0.46), k);
    }
    // zappa e pale si portano a braccio disteso, impugnate a metà manico con la testa in avanti
    const slack = tool === 'digger' ? 1 - this.ready ** 2 * (3 - 2 * this.ready) : 0;
    const grip=slack>0.001?this.raiseArm(1,bob,this.gait.beat*0.55,this.gait.run*0.4,1-slack,goal):this.arm(1,bob,goal,pole),hand=world(grip.x,grip.y,grip.z);
    const inner=(v:Vector3)=>new Vector3(v.x*c-v.z*s,v.y,v.x*s+v.z*c);
    if (tool === 'detector') {
      this.shown.add(this.shaft).add(this.coil);
      let tip=target.add(new Vector3(0,0.035,0));
      if(k){
        const [ux,uy,uz]=SHOULDER.tip,ay=tip.y-hand.y,az=lz-grip.z;
        const turn=mix(Math.atan2(ay,az),Math.atan2(uy-gy,uz-gz)),len=mix(Math.hypot(ay,az),Math.hypot(uy-gy,uz-gz));
        tip=world(mix(lx,ux),grip.y+Math.sin(turn)*len,grip.z+Math.cos(turn)*len);
      }
      // l'asta passa sotto la mano; in spalla la si stringe direttamente
      const lie = tip.subtract(hand).normalize(), above = new Vector3(-lie.x * lie.y, 1 - lie.y * lie.y, -lie.z * lie.y).normalize(), stem = hand.subtract(above.scale(GRIP_UP * (1 - k)));
      this.hold(1, inner(Vector3.Lerp(above.scale(0.85).add(lie.scale(0.52)), lie, k)));
      this.shaft.position.copyFrom(stem); this.shaft.lookAt(tip); this.shaft.scaling.z = Vector3.Distance(stem, tip);
      // la piastra è piatta sul terreno; in spalla segue l'asta
      const along = tip.subtract(hand).normalize();
      this.coil.position.copyFrom(tip); this.coil.lookAt(tip.add(new Vector3(mix(s, along.x), mix(this.slopeX*s+this.slopeZ*c, along.y), mix(c, along.z))));
      this.coil.rotation.z=(1-k)*Math.atan(this.slopeX*c-this.slopeZ*s);
    } else {
      const m = tool === 'digger' ? this.spade : this.pin, len = tool === 'digger' ? this.shovelLength : this.probeLength;
      this.shown.add(m);
      if (this.bare && m === this.pin) {
        // dai propri occhi la sonda arriva dove guarda chi la tiene, anche oltre il braccio
        if (poke) { m.position.copyFrom(poke.tip).addInPlace(poke.dir.scale(len)); m.scaling.z = 1; m.lookAt(poke.tip); return; }
        const from = world(this.hips + 0.1, target.y - y + 0.42, Math.min(0.1, lz - 0.35));
        m.position.copyFrom(target).addInPlace(from.subtract(target).normalize().scale(len)); m.scaling.z = 1; m.lookAt(target);
        return;
      }
      const back = (poke ? poke.tip : target).subtract(hand).normalize();
      if (poke) {
        // il braccio può non arrivare: anche allora niente passa sotto la terra
        const end = hand.add(back.scale(len)), up = back.scale(-1); poke.clear(this.soil!, end, up, len);
        this.hold(1, inner(up.scale(-1))); m.scaling.z = 1; m.position.copyFrom(end).addInPlace(up.scale(len)); m.lookAt(end); return;
      }
      const reach = digs ? this.stroke('reach') : 0, side = digs ? this.stroke('side') : 0;
      const goal = target.add(new Vector3(c * side, digs ? this.stroke('tip') : 0, -s * side));
      // il pinpointer resta della sua misura: punta verso il bersaglio e non si allunga
      const tip = Vector3.Lerp(hand.add(back.scale(len)), goal, reach);
      if (slack > 0.001) {
        const sway = this.gait.beat * 0.16, ahead = new Vector3(s, -0.2 + sway, c).normalize(), way = Vector3.Lerp(tip.subtract(hand).normalize(), ahead, slack).normalize(), slid = len * 0.3 * slack;
        this.hold(1, inner(way)); m.scaling.z = 1; m.position.copyFrom(hand).subtractInPlace(way.scale(slid)); m.lookAt(m.position.add(way)); this.before = u;
        if (this.lump) this.lump.setEnabled(false);
        return;
      }
      if (tool === 'digger') this.spill(tip, new Vector3(c, 0, -s), u, len);
      // la sinistra aiuta sul manico, se non regge la torcia
      const help = both * (1 - this.raise);
      if (help > 0.01) {
        const d = tip.subtract(hand).normalize().scale(0.1), rest = new Vector3(-this.hips - 0.032, bob + 0.49 + UP, 0.055);
        this.arm(-1, bob, Vector3.Lerp(rest, grip.add(new Vector3(d.x * c - d.z * s, d.y, d.x * s + d.z * c)), help));
        if (help > 0.5) this.hold(-1, inner(d));
      }
      this.hold(1, inner(tip.subtract(hand)));
      m.position.copyFrom(hand); m.scaling.z=Vector3.Distance(hand,tip)/len; m.lookAt(tip);
    }
  }
  private before = 1;
  /** La zolla sulla pala, dal morso al rovescio. */
  private spill(tip: Vector3, right: Vector3, u: number, len: number): void {
    const was = this.before; this.before = u;
    if (was < BITE && u >= BITE) this.onDirt?.(tip, right, false);
    if (was < TOSS + 0.04 && u >= TOSS + 0.04) this.onDirt?.(tip, right, true);
    const full = u > 0.5 && u < TOSS + 0.04;
    if (full && !this.lump) { const g = new Geo(5); g.jit = 0.12; g.sphere(0, 0, 0, 0.062, 0.042, 0.07, 0x5a3a26, 8, 6); g.sphere(0.03, 0.02, 0.02, 0.03, 0.026, 0.03, 0x6b4730, 6, 5); this.lump = g.build('lump', this.scene, this.mat, this.spade); this.lump.isPickable = false; }
    if (this.lump) { this.lump.setEnabled(full); if (full) { this.lump.position.set(0, 0.03, len * 0.9); this.lump.scaling.z = 1 / Math.max(0.3, this.spade.scaling.z); } }
  }
  /** Tutto ciò che si vede da vicino, attrezzi e scintillii compresi. */
  meshList(): Mesh[] { return [...this.root.getChildMeshes(), ...this.tools.flatMap((m) => (m && m.parent === null ? [m, ...m.getChildMeshes()] : [])), ...(this.rope ? [this.rope] : [])].filter((m) => m !== this.doll.mesh) as Mesh[]; }
  setVisible(v: boolean): void { this.root.setEnabled(v); if (!v) { for (const m of this.tools) m?.setEnabled(false); this.rope?.setEnabled(false); } }
  dispose(): void { this.aura.clear(); for (const h of this.hands ?? []) h.dispose(); this.rope?.dispose(); this.ropeMat?.dispose(); this.doll.dispose(); for (const m of this.meshes) m.dispose(); this.root.dispose(); for (const m of Object.values(this.shine)) m.dispose(); }
}
