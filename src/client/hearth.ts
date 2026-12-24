// Il camino della stazione: acceso dalle 17 alle 10. Chi lo accende e lo spegne cambia ogni giorno e ci va a piedi.
// Tutto deriva dall'ora del server: ogni giocatore vede la stessa persona nello stesso momento.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { DAY_MINUTES } from '../shared/clock';
import { HEARTH, KEEPER_AT, type KeeperId, type Vec2 } from '../shared/world';

export const FIRE = { on: 17, off: 10 };
const DAY = DAY_MINUTES * 60, SPEED = 1.15, ACT = 3.2;
/** Chi sta in stazione e la strada fino al camino, girando attorno ai banconi. */
const ROUTES: [KeeperId, Vec2[]][] = [
  ['tools', [{ x: -2.25, z: 16.45 }, { x: -2.25, z: 14.4 }, { x: -7.35, z: 13.5 }]],
  ['wear', [{ x: 2.25, z: 16.45 }, { x: 2.2, z: 14.3 }, { x: -7.35, z: 13.5 }]],
  ['club', [{ x: 6.9, z: 12.8 }, { x: -7.35, z: 13.5 }]],
  ['smith', [{ x: -7.3, z: 12.1 }, { x: -7.35, z: 13.3 }]],
];
export interface Errand { who: KeeperId; x: number; z: number; yaw: number; walking: boolean; /** 0..1 mentre armeggia col fuoco */ act: number }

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

/** Fiamme, brace e fumo dal comignolo. */
export class HearthFire {
  /** 0 spento, 1 acceso, con il tremolio. */
  glow = 0;
  private heat = 0; private t = 0; private flames: Mesh[] = []; private puffs: Mesh[] = []; private embers: Mesh; private ember: StandardMaterial; private smoke: StandardMaterial;
  constructor(private scene: Scene) {
    const soft = (name: string, draw: (c: CanvasRenderingContext2D) => void): StandardMaterial => {
      const x = new DynamicTexture(name, { width: 128, height: 128 }, scene, true); draw(x.getContext() as unknown as CanvasRenderingContext2D); x.hasAlpha = true; x.update();
      const m = new StandardMaterial(name, scene); m.diffuseTexture = x; m.opacityTexture = x; m.emissiveTexture = x; m.disableLighting = true; m.backFaceCulling = false; m.specularColor.set(0, 0, 0); return m;
    };
    const flame = soft('flame', (c) => {
      const blade = (w: number, h: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(64, 126 - h); c.bezierCurveTo(64 + w * 0.3, 126 - h * 0.62, 64 + w, 126 - h * 0.45, 64 + w * 0.62, 122); c.quadraticCurveTo(64, 132, 64 - w * 0.62, 122); c.bezierCurveTo(64 - w, 126 - h * 0.4, 64 - w * 0.12, 126 - h * 0.55, 64, 126 - h); c.fill(); };
      c.filter = 'blur(3px)'; blade(46, 120, 'rgba(255,96,20,.75)'); blade(34, 92, 'rgba(255,150,40,.9)'); blade(20, 60, 'rgba(255,226,130,1)'); c.filter = 'none';
    });
    flame.alphaMode = Constants.ALPHA_ADD; flame.emissiveColor.set(1.3, 1.1, 1);
    this.smoke = soft('chimneySmoke', (c) => { const q = c.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, 'rgba(205,205,205,.4)'); q.addColorStop(1, 'rgba(205,205,205,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
    const card = (name: string, mat: StandardMaterial, foot: number): Mesh => { const m = new Mesh(name, scene), v = new VertexData(); v.positions = [-0.5, -foot, 0, 0.5, -foot, 0, 0.5, 1 - foot, 0, -0.5, 1 - foot, 0]; v.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; v.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]; v.indices = [0, 1, 2, 0, 2, 3]; v.applyToMesh(m); m.material = mat; m.isPickable = false; m.setEnabled(false); return m; };
    for (let i = 0; i < 7; i++) { const m = card('flame', flame, 0.04); m.billboardMode = Mesh.BILLBOARDMODE_Y; m.position.set(-8.4 + ((i * 3) % 4) * 0.055, 0.3, HEARTH.z - 0.3 + i * 0.1); this.flames.push(m); }
    for (let i = 0; i < 9; i++) { const m = card('smoke', this.smoke, 0.5); m.billboardMode = Mesh.BILLBOARDMODE_ALL; this.puffs.push(m); }
    this.ember = new StandardMaterial('ember', scene); this.ember.disableLighting = true;
    this.embers = card('embers', this.ember, 0.5); this.embers.rotation.x = Math.PI / 2; this.embers.scaling.set(0.34, 0.62, 1); this.embers.position.set(-8.4, 0.135, HEARTH.z); this.embers.setEnabled(true);
  }
  update(dt: number, lit: boolean, wind: { x: number; z: number }, day: number, on: boolean): void {
    this.t += dt; this.heat += ((lit ? 1 : 0) - this.heat) * (1 - Math.exp(-dt / (this.t < 0.5 ? 0.01 : 1.4)));
    const t = this.t, h = this.heat; this.glow = h * (0.86 + 0.1 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 7.1 + 1) * Math.sin(t * 17));
    this.embers.setEnabled(on); this.ember.emissiveColor.set(0.06 + 1.1 * h, 0.045 + 0.32 * this.glow, 0.04 + 0.05 * h);
    this.flames.forEach((m, i) => { m.setEnabled(on && h > 0.03); const w = 1 + 0.25 * Math.sin(t * (7 + i) + i * 2), k = h * (0.36 + 0.1 * (3 - Math.abs(i - 3))); m.scaling.set(k * (0.62 + 0.1 * Math.sin(t * 9 + i * 3)), k * w, 1); });
    this.smoke.emissiveColor.setAll(0.18 + 0.72 * day);
    this.puffs.forEach((m, i) => { const q = (t * 0.11 + i / this.puffs.length) % 1, r = 0.4 + q * 1.7; m.setEnabled(on && h > 0.1); m.position.set(-9.38 + wind.x * q * q * 4 + Math.sin(t + i) * 0.1, 7.45 + q * 4.2, HEARTH.z + wind.z * q * q * 4); m.scaling.set(r, r, 1); m.visibility = h * Math.min(1, q * 6) * (1 - q); });
  }
}
