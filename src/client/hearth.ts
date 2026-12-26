// Il camino della stazione: acceso dalle 17 alle 10. Chi lo accende e lo spegne cambia ogni giorno e ci va a piedi.
// Tutto deriva dall'ora del server: ogni giocatore vede la stessa persona nello stesso momento.
import { glow } from './out';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { DAY_MINUTES } from '../shared/clock';
import type { V3 } from './geo';
import { HEARTH, KEEPER_AT, type KeeperId, type Vec2 } from '../shared/world';

export const FIRE = { on: 17, off: 10 };
const DAY = DAY_MINUTES * 60, SPEED = 1.15, ACT = 3.2;
/** Chi sta in stazione e la strada fino al camino, girando attorno ai banconi. */
const ROUTES: [KeeperId, Vec2[]][] = [
  ['tools', [{ x: -2.25, z: 16.45 }, { x: -2.25, z: 14.45 }, { x: -6.9, z: 14.4 }, { x: -7.35, z: 13.6 }]],
  ['wear', [{ x: 2.25, z: 16.45 }, { x: 2.2, z: 14.4 }, { x: -6.9, z: 14.4 }, { x: -7.35, z: 13.6 }]],
  ['club', [{ x: 6.9, z: 12.8 }, { x: 1.6, z: 14.4 }, { x: -6.9, z: 14.4 }, { x: -7.35, z: 13.6 }]],
  ['smith', [{ x: -7.3, z: 12.1 }, { x: -7.35, z: 13.3 }]],
];
export interface Errand { who: KeeperId; x: number; z: number; yaw: number; walking: boolean; /** 0..1 mentre armeggia col fuoco */ act: number }

/** Il Guardiano fa avanti e indietro davanti al portone: un giro al minuto. */
const ROUND: Vec2[] = [KEEPER_AT.dungeon, { x: -12.3, z: -4.4 }, { x: -12.3, z: -7.6 }, { x: -13, z: -8 }];
export function patrolAt(ms: number): Errand | null {
  let len = 0; for (let i = 0; i + 1 < ROUND.length; i++) len += Math.hypot(ROUND[i + 1].x - ROUND[i].x, ROUND[i + 1].z - ROUND[i].z);
  const go = len / 0.8, q = (ms / 1000) % 64, end = ROUND[ROUND.length - 1];
  if (q < 30) return null;
  if (q < 30 + go) return { who: 'dungeon', ...along(ROUND, (q - 30) * 0.8, false), walking: true, act: 0 };
  if (q < 62 - go) return { who: 'dungeon', ...end, yaw: 1.3, walking: false, act: 0 };
  return q < 62 ? { who: 'dungeon', ...along(ROUND, (q - 62 + go) * 0.8, true), walking: true, act: 0 } : null;
}

/** Punto e direzione dopo `d` metri lungo la strada. */
function along(path: Vec2[], d: number, back: boolean): { x: number; z: number; yaw: number } {
  const p = back ? [...path].reverse() : path;
  for (let i = 0; i + 1 < p.length; i++) {
    const dx = p[i + 1].x - p[i].x, dz = p[i + 1].z - p[i].z, l = Math.hypot(dx, dz);
    if (d <= l) return { x: p[i].x + (dx * d) / l, z: p[i].z + (dz * d) / l, yaw: Math.atan2(dx, dz) };
    d -= l;
  }
  const e = p[p.length - 1]; return { ...e, yaw: 0 };
}
/** Fuoco acceso e, vicino alle 17 e alle 10, chi se ne sta occupando. */
export function hearthAt(ms: number): { lit: boolean; errand: Errand | null } {
  const s = ms / 1000, day = Math.floor(s / DAY), now = s % DAY, hour = (now / DAY) * 24;
  let errand: Errand | null = null;
  [FIRE.on, FIRE.off].forEach((h, k) => {
    const [who, way] = ROUTES[Math.floor(Math.abs(Math.sin((day * 2 + k + 1) * 12.9898) * 43758.5453) % 1 * ROUTES.length)], path = [KEEPER_AT[who], ...way];
    let len = 0; for (let i = 0; i + 1 < path.length; i++) len += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
    // il fuoco cambia a metà del gesto, allo scoccare dell'ora
    const go = len / SPEED, q = now - (h / 24) * DAY + ACT / 2 + go;
    if (q < 0 || q > go * 2 + ACT) return;
    if (q < go) errand = { who, ...along(path, q * SPEED, false), walking: true, act: 0 };
    else if (q < go + ACT) errand = { who, ...path[path.length - 1], yaw: -Math.PI / 2, walking: false, act: (q - go) / ACT };
    else errand = { who, ...along(path, (q - go - ACT) * SPEED, true), walking: true, act: 0 };
  });
  return { lit: hour >= FIRE.on || hour < FIRE.off, errand };
}

/** Un fuoco: lingue di fiamma, brace, scintille e fumo che se ne va col vento. */
export class Blaze {
  /** 0 spento, 1 acceso, con il tremolio. */
  glow = 0;
  private heat = 0; private t = 0; private flames: Mesh[] = []; private puffs: Mesh[] = []; private sparks: Mesh[] = []; private embers: Mesh; private ember: StandardMaterial; private smoke: StandardMaterial;
  /** `at` = base del fuoco, `spread` = mezza larghezza in x e z, `tall` = altezza delle fiamme, `flue` = da dove esce il fumo rispetto alla base. */
  constructor(scene: Scene, private at: V3, spread: [number, number], private tall: number, private flue: V3) {
    const soft = (name: string, draw: (c: CanvasRenderingContext2D) => void): StandardMaterial => {
      const x = new DynamicTexture(name, { width: 128, height: 128 }, scene, true); draw(x.getContext() as unknown as CanvasRenderingContext2D); x.hasAlpha = true; x.update();
      const m = new StandardMaterial(name, scene); m.diffuseTexture = x; m.opacityTexture = x; m.emissiveTexture = x; m.disableLighting = true; m.backFaceCulling = false; m.specularColor.set(0, 0, 0); return glow(m, /smoke|fumo/.test(name) ? 1 : 3.2);
    };
    // tre forme diverse: le lingue non sembrano mai lo stesso disegno
    const flames = [0, 1, 2].map((k) => {
      const m = soft(`flame${k}`, (c) => {
        const blade = (w: number, h: number, lean: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(64 + lean, 126 - h); c.bezierCurveTo(64 + lean * 0.4 + w * 0.3, 126 - h * 0.62, 64 + w, 126 - h * 0.45, 64 + w * 0.62, 122); c.quadraticCurveTo(64, 132, 64 - w * 0.62, 122); c.bezierCurveTo(64 - w, 126 - h * 0.4, 64 + lean * 0.3 - w * 0.12, 126 - h * 0.55, 64 + lean, 126 - h); c.fill(); };
        const l = [0, 14, -16][k];
        c.filter = 'blur(4px)'; blade(46, 118, l, 'rgba(255,84,16,.7)'); blade(26, 84, -l * 1.4, 'rgba(255,110,24,.6)'); c.filter = 'blur(2px)'; blade(32, 90, l * 0.7, 'rgba(255,150,40,.9)'); blade(18, 56, l * 0.3, 'rgba(255,230,150,1)'); c.filter = 'none';
      });
      m.alphaMode = Constants.ALPHA_ADD; m.emissiveColor.set(1.3, 1.1, 1); return m;
    });
    const spark = soft('spark', (c) => { const q = c.createRadialGradient(64, 64, 2, 64, 64, 60); q.addColorStop(0, 'rgba(255,220,140,1)'); q.addColorStop(0.3, 'rgba(255,140,40,.8)'); q.addColorStop(1, 'rgba(255,80,10,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
    spark.alphaMode = Constants.ALPHA_ADD; spark.emissiveColor.set(1.6, 1.3, 1);
    this.smoke = soft('smoke', (c) => { const q = c.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, 'rgba(205,205,205,.4)'); q.addColorStop(1, 'rgba(205,205,205,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
    this.ember = new StandardMaterial('ember', scene); this.ember.disableLighting = true; glow(this.ember, 3.4);
    const card = (name: string, mat: StandardMaterial, foot: number, face: number): Mesh => { const m = new Mesh(name, scene), v = new VertexData(); v.positions = [-0.5, -foot, 0, 0.5, -foot, 0, 0.5, 1 - foot, 0, -0.5, 1 - foot, 0]; v.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; v.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]; v.indices = [0, 1, 2, 0, 2, 3]; v.applyToMesh(m); m.material = mat; m.isPickable = false; m.setEnabled(false); m.billboardMode = face; return m; };
    for (let i = 0; i < 9; i++) { const m = card('flame', flames[i % 3], 0.04, Mesh.BILLBOARDMODE_Y), a = i * 2.4, r = Math.sqrt(i / 9); m.metadata = [Math.cos(a) * r * spread[0], Math.sin(a) * r * spread[1], 1.15 - 0.55 * r]; this.flames.push(m); }
    for (let i = 0; i < 9; i++) this.puffs.push(card('smoke', this.smoke, 0.5, Mesh.BILLBOARDMODE_ALL));
    for (let i = 0; i < 8; i++) this.sparks.push(card('spark', spark, 0.5, Mesh.BILLBOARDMODE_ALL));
    this.embers = card('embers', this.ember, 0.5, Mesh.BILLBOARDMODE_NONE); this.embers.rotation.x = Math.PI / 2; this.embers.scaling.set(spread[0] * 2.2, spread[1] * 2.2, 1);
    this.move(at);
  }
  /** Lo stesso fuoco serve il campeggio più vicino. */
  move(at: V3): void { this.at = at; this.embers.position.set(at[0], at[1] + 0.005, at[2]); }
  get place(): V3 { return this.at; }
  update(dt: number, lit: boolean, wind: { x: number; z: number }, day: number, on: boolean): void {
    this.t += dt; this.heat += ((lit ? 1 : 0) - this.heat) * (1 - Math.exp(-dt / (this.t < 0.5 ? 0.01 : 1.4)));
    const t = this.t, h = this.heat, [X, Y, Z] = this.at, [fx, fy, fz] = this.flue; this.glow = h * (0.86 + 0.1 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 7.1 + 1) * Math.sin(t * 17));
    this.embers.setEnabled(on); this.ember.emissiveColor.set(0.06 + 1.1 * h, 0.045 + 0.32 * this.glow, 0.04 + 0.05 * h);
    this.flames.forEach((m, i) => {
      const [dx, dz, k] = m.metadata as V3, q = h * this.tall * k; m.setEnabled(on && h > 0.03); if (!on) return;
      m.position.set(X + dx + Math.sin(t * 3 + i) * 0.012, Y + 0.02, Z + dz); m.scaling.set(q * (0.62 + 0.12 * Math.sin(t * 9 + i * 3)) * (i % 2 ? 1 : -1), q * (1 + 0.28 * Math.sin(t * (7 + (i % 4)) + i * 2)), 1);
    });
    this.sparks.forEach((m, i) => { const q = (t * (0.35 + (i % 3) * 0.09) + i * 0.37) % 1, r = 0.018 * (1 - q); m.setEnabled(on && h > 0.4); m.position.set(X + Math.sin(i * 5 + t * 2.1) * 0.1 * (0.4 + q) + wind.x * q * 0.5, Y + 0.15 + q * this.tall * 2.1, Z + Math.cos(i * 3 + t * 1.7) * 0.1 * (0.4 + q) + wind.z * q * 0.5); m.scaling.set(r, r * 1.6, 1); });
    this.smoke.emissiveColor.setAll(0.18 + 0.72 * day);
    this.puffs.forEach((m, i) => { const q = (t * 0.11 + i / this.puffs.length) % 1, r = 0.4 + q * 1.7; m.setEnabled(on && h > 0.1); m.position.set(X + fx + wind.x * q * q * 4 + Math.sin(t + i) * 0.1, Y + fy + q * 4.2, Z + fz + wind.z * q * q * 4); m.scaling.set(r, r, 1); m.visibility = h * Math.min(1, q * 6) * (1 - q); });
  }
}
/** Il fuoco del camino della stazione, con il fumo che esce dal comignolo. */
export const hearthFire = (scene: Scene): Blaze => new Blaze(scene, [-8.4, 0.13, HEARTH.z], [0.12, 0.32], 0.62, [-0.98, 7.3, 0]);
/** Il falò dei campeggi. */
export const campFire = (scene: Scene): Blaze => new Blaze(scene, [0, 0, 0], [0.2, 0.2], 0.85, [0, 0.9, 0]);
