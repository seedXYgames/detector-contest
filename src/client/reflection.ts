// Specchio d'acqua: lo stagno più vicino in vista riflette cielo, nuvole, alberi, rive e chi ci sta intorno. Mezza risoluzione, uno
// stagno alla volta; oltre una certa distanza torna piano piano al solo colore del cielo. Dove non c'è acqua in vista non costa nulla.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import { Frustum } from '@babylonjs/core/Maths/math.frustum';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { Pond } from '../shared/world';
import { on } from './effects';
import { sstep } from './envMath';
import { swap } from './matter';

/** Distanza dalla riva entro cui il riflesso è pieno, e quella a cui è sparito. */
const FULL = 34, GONE = 60;
/** Fin dove arriva ciò che si riflette: alberi, e tutto il resto. */
const TREES = 480, THINGS = 190;
/** Ciò che lo specchio non mostra: l'acqua stessa, il prato, le mani e la sagoma dell'inventario. */
const HIDDEN = new Set(['water', 'meadow', 'hand', 'doll', 'doll-faint']);

/** Di quanti metri il riflesso risale il torrente, sfumando. */
export const UPSTREAM = 10;
/** Letto dall'acqua: immagine, centro, raggio e quota dello stagno, forza. */
export const mirror = { map: null as BaseTexture | null, x: 0, z: 0, r: 0, level: 0, power: 0 };
let blank: BaseTexture | null = null;
export const mirrorMap = (scene: Scene): BaseTexture => mirror.map ?? (blank ??= RawTexture.CreateRGBATexture(new Uint8Array([0, 0, 0, 255]), 1, 1, scene, false, false));

export class PondMirror {
  private map: MirrorTexture | null = null;
  private pond: Pond | null = null; private power = 0; private running = false;
  private near: AbstractMesh[] = []; private wait = 0;
  private lean = Matrix.Identity(); private inverse = Matrix.Identity(); private flip = Matrix.Identity(); private view = Matrix.Identity();
  /** `skyEye`: da dove il cielo crede di essere guardato. */
  constructor(private scene: Scene, private skyEye: Vector3) {}

  update(dt: number, ponds: readonly Pond[], cam: Vector3, allowed: boolean): void {
    const planes = this.scene.frustumPlanes, seen = (p: Pond) => !planes || planes.every((q) => q.normal.x * p.x + q.normal.y * p.level + q.normal.z * p.z + q.d > -p.r - UPSTREAM);
    const away = (p: Pond) => Math.max(0, Math.hypot(p.x - cam.x, p.z - cam.z) - p.r);
    let best: Pond | null = null;
    if (allowed && on.mirror) for (const p of ponds) if (away(p) < GONE && cam.y > p.level + 0.05 && seen(p) && (!best || away(p) < away(best))) best = p;
    const want = (p: Pond) => 1 - sstep(FULL, GONE, away(p));
    let p = this.pond;
    // fuori vista il cambio è immediato; fra due stagni in vista il primo si spegne prima che si accenda il secondo
    if (!p || !best || !seen(p) || cam.y <= p.level + 0.05 || !ponds.includes(p)) { if (p !== best) this.wait = 0; p = best; this.power = p ? want(p) : 0; }
    else if (p !== best && away(best) < away(p) - 6) { this.power -= dt * 1.5; if (this.power <= 0) { p = best; this.power = 0; this.wait = 0; } }
    else this.power += Math.max(-dt * 1.5, Math.min(dt * 1.5, want(p) - this.power));
    this.pond = p;
    const run = !!p && this.power > 0.004;
    if (run !== this.running) {
      this.running = run; const list = this.scene.customRenderTargets;
      if (run) list.push(this.make()); else this.scene.customRenderTargets = list.filter((t) => t !== this.map);
    }
    mirror.power = run ? this.power : 0;
    if (!run || !p) return;
    mirror.x = p.x; mirror.z = p.z; mirror.r = p.r + 1.2; mirror.level = p.level;
    const now = this.map!.getSize(), size = this.half(); if (now.width !== size.width || now.height !== size.height) this.map!.resize(size);
    this.map!.mirrorPlane = new Plane(0, -1, 0, p.level);
    if ((this.wait -= dt) <= 0) { this.wait = 0.4; this.gather(p); }
    this.cull();
  }

  /** Metà esatta dell'immagine: con una frazione Babylon arrotonda alle potenze di due e il riflesso finirebbe fuori posto. */
  private half(): { width: number; height: number } { const e = this.scene.getEngine(); return { width: Math.max(1, Math.round(e.getRenderWidth() / 2)), height: Math.max(1, Math.round(e.getRenderHeight() / 2)) }; }
  private make(): MirrorTexture {
    if (this.map) return this.map;
    const t = (this.map = new MirrorTexture('ponds', this.half(), this.scene, false, Constants.TEXTURETYPE_UNSIGNED_BYTE)), { scene } = this, eye = new Vector3();
    t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE; t.renderList = [];
    let r = 0;
    t.onBeforeRenderObservable.add(() => {
      // il taglio a pelo d'acqua si fa piegando il piano vicino: così i materiali non vanno ricompilati
      scene.clipPlane = null; this.tilt(scene.getViewMatrix(), scene.getProjectionMatrix(), this.pond!.level - 0.05);
      scene.setTransformMatrix(scene.getViewMatrix(), this.lean);
      eye.copyFrom(this.skyEye); this.skyEye.copyFrom(scene._forcedViewPosition ?? eye);
      // nel riflesso tutti gli alberi sono quadri, anche i vicini
      r = swap.r; swap.r = 0;
    });
    t.onAfterRenderObservable.add(() => { this.skyEye.copyFrom(eye); swap.r = r; });
    mirror.map = t;
    return t;
  }

  /** Proiezione il cui piano vicino è la superficie dell'acqua: ciò che sta sotto non si disegna. */
  private tilt(view: Matrix, projection: Matrix, level: number): void {
    view.invertToRef(this.inverse); this.lean.copyFrom(projection);
    const v = this.inverse.m, P = this.lean.asArray() as unknown as number[];
    // il piano y = level, visto dalla telecamera specchiata
    const c = [0, 1, 2, 3].map((i) => v[i * 4 + 1] - level * v[i * 4 + 3]);
    const qx = (Math.sign(c[0]) - P[8]) / P[0], qy = (Math.sign(c[1]) - P[9]) / P[5], qw = (1 - P[10]) / P[14], s = 2 / (c[0] * qx + c[1] * qy + c[2] + c[3] * qw);
    P[2] = s * c[0]; P[6] = s * c[1]; P[10] = s * c[2] - 1; P[14] = s * c[3];
    this.lean.markAsUpdated();
  }

  /** Ogni tanto: chi, attorno allo stagno, può finire nel riflesso. */
  private gather(p: Pond): void {
    this.near = this.scene.meshes.filter((m) => {
      if (HIDDEN.has(m.name) || m.renderingGroupId > 0 || !m.material || !m.subMeshes) return false;
      if (m.name === 'dc.sky') return true;
      // gruppi sempre disegnati: servono solo i massi, non erba, felci, alberi veri, impronte e pioggia
      if (m.alwaysSelectAsActiveMesh) return /^rock\d/.test(m.name);
      const b = m.getBoundingInfo().boundingSphere;
      return Math.hypot(b.centerWorld.x - p.x, b.centerWorld.z - p.z) - b.radiusWorld < (m.name === 'far' ? TREES : THINGS) && !m.material.needAlphaBlendingForMesh(m);
    });
  }
  private cull(): void {
    const camera = this.scene.activeCamera!, list = this.map!.renderList!;
    Matrix.ReflectionToRef(this.map!.mirrorPlane, this.flip); this.flip.multiplyToRef(camera.getViewMatrix(), this.view);
    const planes = Frustum.GetPlanes(this.view.multiply(camera.getProjectionMatrix()));
    list.length = 0;
    for (const m of this.near) if (!m.isDisposed() && m.isEnabled() && (m.alwaysSelectAsActiveMesh || m.isInFrustum(planes))) list.push(m);
  }
}
