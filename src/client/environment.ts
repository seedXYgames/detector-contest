// Cielo, luci, meteo, alberi, acqua e montagne. Colori e formule derivano da The Dark Seed.
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { valueNoise2 } from '../shared/rng';
import type { Weather } from '../shared/signal';
import { heightAt, type World } from '../shared/world';
import { makePalette, mix, skyColors, sstep, type SkyState, type WeatherState } from './envMath';
import { air, airy, WaterPlugin } from './matter';
import { Places } from './places';
import { LOOKS, type Quality } from './quality';
import { SkyRenderer } from './sky';
import { BeamHaze, beams, TORCH_ANGLE, TORCH_COLOR, TORCH_POWER, TORCH_RANGE, torchLit, torchTexture } from './torch';
import { Vegetation } from './vegetation';
import { WeatherFx } from './weatherFx';

const LOOK: Record<Weather, Omit<WeatherState, 'windDir'>> = {
  sun: { cloud: 0.18, fog: 0.05, precip: 0, precipType: 'none', wind: 0.15 },
  cloudy: { cloud: 0.8, fog: 0.12, precip: 0, precipType: 'none', wind: 0.25 },
  wind: { cloud: 0.45, fog: 0.03, precip: 0, precipType: 'none', wind: 0.95 },
  fog: { cloud: 0.55, fog: 0.42, precip: 0, precipType: 'none', wind: 0.05 },
  rain: { cloud: 0.95, fog: 0.2, precip: 0.65, precipType: 'rain', wind: 0.45 },
  snow: { cloud: 0.85, fog: 0.22, precip: 0.7, precipType: 'snow', wind: 0.2 },
};
export class Environment {
  readonly hemi: HemisphericLight;
  readonly sun: DirectionalLight;
  readonly torch: SpotLight;
  shadows: ShadowGenerator | null = null;
  private torchShadows: ShadowGenerator | null = null;
  /** riflesso della propria torcia attorno ai piedi */
  private spill: PointLight;
  private haze: BeamHaze;
  /** 0 = notte, 1 = giorno */
  day = 1;
  weather: WeatherState = { ...LOOK.sun, windDir: 0.8 };
  private pal = makePalette();
  private sky: SkyRenderer;
  private fx: WeatherFx;
  private lamps: PointLight[] = [];
  private ridge!: Mesh;
  private places: Places;
  private green: Vegetation;
  private windPhase = 0; private mistY: number | null = null;
  private water: Mesh[] = [];
  private waterMat: StandardMaterial;
  private world: World | null = null;
  private torchPos = new Vector3();
  private torchDir = new Vector3(0, 0, 1);
  private time = 0;
  private quality: Quality = 'high';
  private casters: Mesh[] = [];
  /** chi tiene la torcia non le fa ombra */
  private own = new Set<Mesh>();

  constructor(private scene: Scene) {
    this.hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    this.hemi.specular.set(0, 0, 0);
    this.sun = new DirectionalLight('sun', new Vector3(-0.4, -0.8, 0.3), scene);
    this.sun.autoUpdateExtends = false;
    this.sun.shadowMinZ = 1; this.sun.shadowMaxZ = 260;
    this.torch = new SpotLight('torch', new Vector3(), new Vector3(0, 0, 1), TORCH_ANGLE, 0, scene);
    this.torch.range = TORCH_RANGE; this.torch.diffuse.set(...TORCH_COLOR); this.torch.specular.set(0.15, 0.145, 0.135); this.torch.intensity = 0;
    this.torch.shadowMinZ = 0.35; this.torch.shadowMaxZ = TORCH_RANGE * 0.85;
    this.torch.projectionTexture = torchTexture(scene); this.torch.projectionTextureLightNear = 0.05; this.torch.projectionTextureLightFar = TORCH_RANGE + 10;
    this.spill = new PointLight('spill', new Vector3(), scene);
    this.spill.range = 4.5; this.spill.diffuse.set(...TORCH_COLOR); this.spill.specular.set(0, 0, 0); this.spill.intensity = 0;
    this.haze = new BeamHaze(scene);
    this.sky = new SkyRenderer(scene);
    this.fx = new WeatherFx(scene, LOOKS.high.fx);
    for (const [x, y, z] of [[-5, 2.9, 12.5], [5, 2.9, 12.5], [0, 3.4, 3], [-12, 2.6, -6]]) {
      const l = new PointLight('lamp', new Vector3(x, y, z), scene);
      l.diffuse.set(1, 0.72, 0.4); l.specular.set(0, 0, 0); l.range = y > 3 ? 22 : 14; l.intensity = 0;
      this.lamps.push(l);
    }
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.mountains();
    this.places = new Places(scene, (m) => this.cast(m));
    this.green = new Vegetation(scene, (m) => this.cast(m));
    const wm = (this.waterMat = airy('water', scene, 9)); new WaterPlugin(wm);
    wm.diffuseColor.set(0.1, 0.2, 0.19); wm.specularColor.set(0.9, 0.88, 0.8); wm.specularPower = 180; wm.alpha = 0.82; wm.backFaceCulling = false;
  }

  private material(name: string): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.specularColor.set(0.02, 0.02, 0.02); m.maxSimultaneousLights = 8;
    return torchLit(m);
  }

  setQuality(q: Quality): void {
    const L = LOOKS[(this.quality = q)];
    this.green.setLook(L); this.fx.setQuality(L.fx);
    this.shadows?.dispose(); this.shadows = null; this.torchShadows?.dispose(); this.torchShadows = null;
    if (L.shadowMap) {
      const g = (this.shadows = new ShadowGenerator(L.shadowMap, this.sun));
      g.usePercentageCloserFiltering = true; g.bias = 0.004; g.normalBias = 0.05; g.setDarkness(0.25);
      const h = (this.torchShadows = new ShadowGenerator(1024, this.torch));
      h.usePercentageCloserFiltering = true; h.bias = 0.0006; h.normalBias = 0.03; h.setDarkness(0);
      for (const m of this.casters) { g.addShadowCaster(m, false); if (!this.own.has(m)) h.addShadowCaster(m, false); }
    }
  }
  cast(m: Mesh, own = false): void {
    this.casters = this.casters.filter((c) => !c.isDisposed()); this.casters.push(m); this.shadows?.addShadowCaster(m, false);
    if (!own) { this.torchShadows?.addShadowCaster(m, false); return; }
    for (const o of this.own) if (o.isDisposed()) this.own.delete(o);
    this.own.add(m);
  }

  /** Montagne all'orizzonte: tre creste frastagliate, sempre uguali. */
  private mountains(): void {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    [[414, 47, 0], [594, 112, 1], [846, 212, 2]].forEach(([r, h, k]) => {
      const n = 96, base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const top = h * (0.45 + 0.9 * valueNoise2(c * 5 + 20, s * 5 + k * 9, 77 + k)) + (i % 2) * h * 0.08;
        pos.push(c * r, -40, s * r, c * (r + h * 0.5), top, s * (r + h * 0.5));
        nor.push(-c * 0.8, 0.6, -s * 0.8, -c * 0.8, 0.6, -s * 0.8);
        const g = [[0.16, 0.26, 0.16], [0.24, 0.31, 0.32], [0.38, 0.42, 0.5]][k];
        col.push(g[0], g[1], g[2], 1, g[0] * 1.35 + (k === 2 ? 0.3 : 0), g[1] * 1.35 + (k === 2 ? 0.3 : 0), g[2] * 1.35 + (k === 2 ? 0.28 : 0), 1);
        if (i < n) { const b = base + i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
    });
    const m = new Mesh('mountains', this.scene), vd = new VertexData();
    vd.positions = pos; vd.normals = nor; vd.colors = col; vd.indices = idx; vd.applyToMesh(m);
    // fanno da sfondo: seguono la telecamera e il terreno le copre sempre
    const mat = this.material('mountains'); mat.backFaceCulling = false; mat.disableDepthWrite = true;
    m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; this.ridge = m;
  }

  /** Vegetazione e acqua del mese. */
  load(world: World): void {
    this.world = world;
    for (const m of this.water) m.dispose();
    this.water = []; this.mistY = null;
    this.casters = this.casters.filter((c) => !c.isDisposed());
    this.green.load(world); this.places.load(world);
    const waterMat = this.waterMat;
    const sheet = (pos: number[], idx: number[]) => {
      const m = new Mesh('water', this.scene), vd = new VertexData();
      vd.positions = pos; vd.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0)); vd.indices = idx; vd.applyToMesh(m);
      m.material = waterMat; m.isPickable = false; m.receiveShadows = true; m.freezeWorldMatrix();
      this.water.push(m);
    };
    for (const p of world.ponds) {
      const pos = [p.x, p.level, p.z], idx: number[] = [], n = 28;
      for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pos.push(p.x + Math.cos(a) * p.r * 1.02, p.level, p.z + Math.sin(a) * p.r * 1.02); if (i < n) idx.push(0, i + 1, i + 2); }
      sheet(pos, idx);
    }
    for (const { pts } of world.streams) {
      const pos: number[] = [], idx: number[] = [];
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (-(b.z - a.z) / l) * (p.w + 0.25), nz = ((b.x - a.x) / l) * (p.w + 0.25);
        pos.push(p.x + nx, p.level + 0.02, p.z + nz, p.x - nx, p.level + 0.02, p.z - nz);
        if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      });
      sheet(pos, idx);
    }
  }

  refreshGrass(): void { this.green.refresh(); }

  update(dt: number, hour: number, weather: Weather, cam: Vector3, focus: Vector3, torch: number, clear: (x: number, z: number) => boolean): void {
    this.time += dt;
    const to = LOOK[weather], w = this.weather, k = 1 - Math.exp(-dt * 0.35);
    w.cloud = mix(w.cloud, to.cloud, k); w.fog = mix(w.fog, to.fog, k); w.wind = mix(w.wind, to.wind, k);
    if (to.precipType !== 'none' && w.precip < 0.05) w.precipType = to.precipType;
    w.precip = mix(w.precip, to.precipType === w.precipType ? to.precip : 0, k);
    if (w.precip < 0.01 && to.precipType === 'none') w.precipType = 'none';

    const a = ((hour - 6) / 24) * Math.PI * 2, el = Math.sin(a) * 0.95;
    this.day = sstep(-0.28, 0.16, el);
    const moon = -Math.sin(a) * 0.9, over = 1 - 0.7 * w.cloud;
    const sky: SkyState = {
      sunElevation: el, sunAzimuth: Math.PI / 2 + a, moonElevation: moon, moonAzimuth: Math.PI / 2 + a + Math.PI, moonPhase: 0.46, moonLight: over,
      starVisibility: (1 - this.day) * (1 - w.cloud), ambient: mix(0.25, 0.78 - 0.18 * w.cloud, this.day), starSeed: 7, tint: 0.35,
    };
    const p = skyColors(sky, w, this.pal);
    this.hemi.intensity = p.ambientIntensity * 0.95;
    this.hemi.diffuse.set(...p.ambientColor); this.hemi.groundColor.set(...p.groundColor);
    const dir = this.sun.direction.set(-p.lightDir[0], -Math.max(0.28, p.lightDir[1]), -p.lightDir[2]).normalize();
    this.sun.intensity = p.lightIntensity * (p.lightIsSun ? 1.1 : 0.9); this.sun.diffuse.set(...p.lightColor); this.sun.specular.set(...p.lightColor);
    const L = LOOKS[this.quality], R = L.shadowRange || 42, snap = (R * 2) / (L.shadowMap || 1024);
    this.sun.position.set(Math.round(focus.x / snap) * snap - dir.x * 120, focus.y - dir.y * 120, Math.round(focus.z / snap) * snap - dir.z * 120);
    this.sun.orthoLeft = this.sun.orthoBottom = -R; this.sun.orthoRight = this.sun.orthoTop = R;
    this.scene.fogColor.set(...p.fog);
    this.scene.fogDensity = 0.0009 + 0.075 * w.fog ** 1.8 + (w.precipType === 'none' ? 0 : 0.0045 * w.precip);
    this.scene.clearColor.set(p.fog[0], p.fog[1], p.fog[2], 1);
    this.sky.update(dt, this.time, cam, sky, w, p);
    // di giorno il fascio si perde nella luce
    const lv = torch * (1 - 0.8 * this.day), lit0 = lv > 0.01, map = this.torchShadows?.getShadowMap();
    this.torch.intensity = lv * TORCH_POWER;
    this.torch.projectionTextureUpDirection = Math.abs(this.torch.direction.y) > 0.95 ? Vector3.Forward() : Vector3.Up();
    if (this.torch.shadowEnabled !== lit0) this.torch.shadowEnabled = lit0;
    if (map) map.refreshRate = lit0 ? 1 : 0;
    this.torchPos.copyFrom(this.torch.position); this.torchDir.copyFrom(this.torch.direction);
    this.spill.position.set(focus.x, focus.y + 1.1, focus.z); this.spill.intensity = lv * 0.55;
    beams[0].p.set(this.torchPos.x, this.torchPos.y, this.torchPos.z, lv); beams[0].d.set(this.torchDir.x, this.torchDir.y, this.torchDir.z, 0);
    const wet = w.precipType === 'none' ? 0 : w.precip;
    if (this.scene.activeCamera) this.haze.update(this.scene.activeCamera, this.torchPos, this.torchDir, lv * (0.055 * sstep(0.18, 0.5, w.fog) + 0.012 * wet));
    this.fx.update(dt, this.time, cam, w, p, 0, 0, this.torchPos, this.torchDir, lv);
    const glow = 1 - this.day, lit = this.world && !this.world.arena && Math.hypot(focus.x, focus.z) < 160;
    this.places.update(glow);
    this.ridge.position.set(cam.x, cam.y * 0.7, cam.z);
    this.breathe(dt, focus, p.zenith, p.night);
    this.green.update(focus.x, focus.z, cam, clear); this.green.setWet(air.wet * (1 - air.snow));
    this.lamps.forEach((l, i) => { l.intensity = !lit ? 0 : i < 2 ? 0.45 + 0.35 * glow : glow * 1.1; });
  }

  /** Vento, suolo bagnato o innevato e foschia bassa seguono il meteo, senza scatti. */
  private breathe(dt: number, focus: Vector3, zenith: readonly number[], night: number): void {
    const w = this.weather, arena = !this.world || this.world.arena, amp = 0.1 + 0.9 * w.wind, wx = Math.sin(w.windDir) * amp, wz = Math.cos(w.windDir) * amp;
    const go = (v: number, to: number, s: number) => v + (to - v) * (1 - Math.exp(-dt / s));
    // neve a chiazze: il colore del terreno sotto resta riconoscibile
    air.snow = go(air.snow, w.precipType === 'snow' ? 0.62 * sstep(0.05, 0.5, w.precip) : 0, 14); air.wet = go(air.wet, w.precipType === 'rain' ? sstep(0.05, 0.5, w.precip) : 0, 9);
    air.village = arena ? 0 : 1;
    this.windPhase += dt * (0.7 + 1.6 * w.wind); air.windX = wx; air.windZ = wz; air.time = this.windPhase % 4096;
    for (let k = 0; k < 3; k++) air.sky[k] = zenith[k];
    const gy = this.world ? heightAt(this.world, focus.x, focus.z) : 0, m = air.mist;
    m[0] = Math.min(1, (0.05 + 0.3 * night + 0.7 * w.fog + 0.2 * air.wet) * (1 - 0.45 * w.wind));
    m[1] = this.mistY = this.mistY === null || Math.abs(gy - this.mistY) > 25 ? gy : this.mistY + (gy - this.mistY) * Math.min(1, dt * 0.5);
    m[2] = (m[2] + dt * 0.012 * wx) % 1024; m[3] = (m[3] + dt * 0.012 * wz) % 1024;
    this.fx.shelter(!arena);
  }
}
