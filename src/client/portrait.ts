// Il personaggio nel riquadro dell'inventario: una seconda figura, che sta fuori dalla scena e si gira da sola. Nel mondo non cambia nulla.
import { Constants } from '@babylonjs/core/Engines/constants';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { Material } from '@babylonjs/core/Materials/material';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import type { Scene } from '@babylonjs/core/scene';
import type { Body, Outfit } from '../shared/catalog';
import { Figure } from './figure';
import { heaven, linear } from './skin';

// il ritratto è già in lineare: si copia com'è, alla stessa esposizione a qualunque ora
Effect.ShadersStore.dcCardVertexShader = 'precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;varying vec2 vUv;void main(){vUv=uv;gl_Position=worldViewProjection*vec4(position,1.0);}';
Effect.ShadersStore.dcCardFragmentShader = 'precision highp float;varying vec2 vUv;uniform sampler2D tex;uniform float gain;void main(){gl_FragColor=vec4(texture2D(tex,vUv).rgb*gain,0.2);}';

export interface Look { body: Body; outfit: Outfit; kit: { detector: string; digger: string; pinpointer: string; magnet: string }; levels: Figure['levels'] }
/** Lontano da luci, ombre e case del villaggio. */
const AWAY = 500, FOV = 0.42, SIZE = 1.95, WIDTH = 1.3;

export class Portrait {
  turn = 0;
  private figure: Figure | null = null; private map: RenderTargetTexture | null = null;
  private eye: TargetCamera; private card: Mesh; private paint: ShaderMaterial;
  constructor(private scene: Scene, private mat: Material, private view: TargetCamera, private hemi: HemisphericLight, private sun: DirectionalLight) {
    const main = scene.activeCamera;
    this.eye = new TargetCamera('portrait', new Vector3(0, AWAY, 0), scene); scene.activeCamera = main ?? view;
    this.paint = new ShaderMaterial('portrait', scene, { vertex: 'dcCard', fragment: 'dcCard' }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'gain'], samplers: ['tex'] });
    // un cartoncino davanti alla vista, grande quanto il riquadro
    this.card = CreatePlane('portrait', { size: 1 }, scene);
    this.card.material = this.paint; this.card.isPickable = false; this.card.parent = view; this.card.renderingGroupId = 2; this.card.alwaysSelectAsActiveMesh = true; this.card.setEnabled(false);
  }

  hide(): void { if (this.card.isEnabled(false)) { this.card.setEnabled(false); this.figure?.setVisible(false); if (this.map) this.scene.customRenderTargets = this.scene.customRenderTargets.filter((t) => t !== this.map); } }

  show(dt: number, box: DOMRect, look: Look, sharp: number, exposure: number): void {
    this.paint.setFloat('gain', 1 / exposure);
    const f = (this.figure ??= new Figure(this.scene, this.mat, (m) => { m.receiveShadows = false; }));
    f.town = true; f.levels = look.levels;
    f.dress(look.body, look.outfit, look.kit.detector, look.kit.digger, look.kit.pinpointer, look.kit.magnet);
    f.pose(dt, 0, AWAY, 0, 0, 0, 'detector', new Vector3(0.3, AWAY, 0.8));
    const w = Math.max(64, Math.round(box.width * sharp)), h = Math.max(64, Math.round(box.height * sharp));
    let map = this.map;
    if (!map) {
      map = this.map = new RenderTargetTexture('portrait', { width: w, height: h }, this.scene, { generateMipMaps: false, type: this.scene.getEngine().getCaps().textureHalfFloatRender ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE });
      map.samples = 4; map.activeCamera = this.eye; map.clearColor = new Color4(linear(0.36), linear(0.47), linear(0.45), 1); map.ignoreCameraViewport = true;
      this.studio(map); this.paint.setTexture('tex', map);
    } else { const s = map.getSize(); if (s.width !== w || s.height !== h) map.resize({ width: w, height: h }); }
    const meshes = f.meshList(); for (const m of meshes) m.layerMask = 0;
    map.renderList = meshes;
    // figura intera, al centro
    const aspect = w / h, d = Math.max(SIZE, WIDTH / aspect) / (2 * Math.tan(FOV / 2)), a = this.turn + 0.3;
    this.eye.position.set(Math.sin(a) * d, AWAY + 0.95, Math.cos(a) * d); this.eye.setTarget(new Vector3(0, AWAY + 0.74, 0));
    this.eye.freezeProjectionMatrix(Matrix.PerspectiveFovLH(FOV, aspect, 0.2, 30));
    if (!this.card.isEnabled(false)) { this.card.setEnabled(true); this.scene.customRenderTargets.push(map); }
    const z = this.view.minZ * 4, k = (z * 2 * Math.tan(this.view.fov / 2)) / innerHeight;
    this.card.position.set((box.x + box.width / 2 - innerWidth / 2) * k, (innerHeight / 2 - box.y - box.height / 2) * k, z);
    this.card.scaling.set(box.width * k, box.height * k, 1);
  }

  /** Luce da studio, uguale a ogni ora; finito il ritratto torna quella del mondo. */
  private studio(map: RenderTargetTexture): void {
    const { hemi, sun, scene } = this, was = { h: 0, s: 0, hc: new Color3(), hg: new Color3(), sc: new Color3(), dir: new Vector3(), fog: 0 };
    let sky = { ...heaven };
    map.onBeforeRenderObservable.add(() => {
      was.h = hemi.intensity; was.s = sun.intensity; was.hc.copyFrom(hemi.diffuse); was.hg.copyFrom(hemi.groundColor); was.sc.copyFrom(sun.diffuse); was.dir.copyFrom(sun.direction); was.fog = scene.fogDensity;
      const a = this.turn + 0.3;
      hemi.intensity = 0.5; hemi.diffuse.set(1, 0.98, 0.95); hemi.groundColor.set(0.3, 0.27, 0.3); sun.intensity = 1.5; sun.diffuse.set(1, 0.92, 0.78); scene.fogDensity = 0;
      sky = { ...heaven }; heaven.zenith = [0.16, 0.24, 0.34]; heaven.horizon = [0.42, 0.44, 0.42]; heaven.light = [1, 0.92, 0.78]; heaven.day = 1;
      // da sopra la spalla di chi guarda
      sun.direction.set(-Math.sin(a + 0.6), -0.9, -Math.cos(a + 0.6)).normalize();
    });
    map.onAfterRenderObservable.add(() => {
      hemi.intensity = was.h; hemi.diffuse.copyFrom(was.hc); hemi.groundColor.copyFrom(was.hg); sun.intensity = was.s; sun.diffuse.copyFrom(was.sc); sun.direction.copyFrom(was.dir); scene.fogDensity = was.fog; Object.assign(heaven, sky);
    });
  }
}
