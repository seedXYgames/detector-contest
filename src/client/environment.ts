// Cielo, luci, meteo, alberi, acqua e montagne. Colori e formule derivano da The Dark Seed.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { heaven, linear, type Skin } from './skin';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import type { Weather } from '../shared/signal';
import { HALLS, HEARTH, heightAt, STATION, type World } from '../shared/world';
import { has, on } from './effects';
import { makePalette, mix, skyColors, sstep, type SkyState, type WeatherState } from './envMath';
import { air, airy, WaterPlugin } from './matter';
import { Mirror, type Basin } from './mirror';
import { Places } from './places';
import { LOOKS, type Quality } from './quality';
import { SkyRenderer } from './sky';
import { BeamHaze, beams, TORCH_ANGLE, TORCH_COLOR, TORCH_POWER, TORCH_RANGE, torchTexture } from './torch';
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
  shadows: CascadedShadowGenerator | null = null;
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
  private places: Places;
  private green: Vegetation;
  private windPhase = 0; private mistY: number | null = null;
  private water: Mesh[] = []; private basins: Basin[] = []; private mirror: Mirror;
  /** Nebbia bassa per la resa finale: densità, quota di valle, quanto si dirada salendo, deriva, tinta, sole, visibilità garantita, specchi vicini. */
  readonly mist = { amount: 0, level: 0, fall: 0.3, drift: 0, tint: [0.5, 0.5, 0.5] as [number, number, number], sun: 0, clear: 0.4, ponds: new Float32Array(16) };
  /** Esposizione della scena: gli occhi si abituano alla notte e agli interni. */
  exposure = 1;
  private waterMat: Skin;
  private world: World | null = null;
  private torchPos = new Vector3();
  private torchDir = new Vector3(0, 0, 1);
  private time = 0;
  private quality: Quality = 'high';
  private casters: Mesh[] = [];
  /** chi tiene la torcia non le fa ombra */
  private own = new Set<Mesh>();

  constructor(private scene: Scene, private camera: Camera) {
    this.hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    this.sun = new DirectionalLight('sun', new Vector3(-0.4, -0.8, 0.3), scene);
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
      l.diffuse.set(1, 0.54, 0.18); l.specular.set(0, 0, 0); l.range = y > 3 ? 22 : 14; l.intensity = 0;
      this.lamps.push(l);
    }
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.places = new Places(scene, (m) => this.cast(m));
    this.green = new Vegetation(scene, (m) => this.cast(m));
    const wm = (this.waterMat = airy('water', scene, 9)); new WaterPlugin(wm);
    wm.diffuseColor.set(0.1, 0.2, 0.19); wm.grain = 0; wm.alpha = 0.82; wm.backFaceCulling = false;
    this.mirror = new Mirror(scene);
  }

  setQuality(q: Quality): void {
    const L = LOOKS[(this.quality = q)];
    this.green.setLook(L); this.fx.setQuality(L.fx); this.mirror.setLook(L); has.fog = L.fog && this.scene.getEngine().getCaps().textureHalfFloatRender ? 1 : 0;
    this.shadows?.dispose(); this.shadows = null; this.torchShadows?.dispose(); this.torchShadows = null;
    if (L.shadowMap) {
      // a cascata: nitida vicino, più larga lontano. I bordi delle cascate si muovono a passi di un punto: camminando non tremola nulla
      CascadedShadowGenerator.MIN_CASCADES_COUNT = 2;
      const g = (this.shadows = new CascadedShadowGenerator(L.shadowMap, this.sun, undefined, this.camera));
      g.numCascades = L.cascades; g.shadowMaxZ = L.shadowRange; g.lambda = 0.72; g.stabilizeCascades = true; g.cascadeBlendPercentage = 0.12; g.depthClamp = true; g.frustumEdgeFalloff = 0.6;
      if (L.contact) { g.useContactHardeningShadow = true; g.contactHardeningLightSizeUVRatio = 0.012; g.filteringQuality = ShadowGenerator.QUALITY_MEDIUM; } else { g.usePercentageCloserFiltering = true; g.filteringQuality = ShadowGenerator.QUALITY_MEDIUM; }
      g.bias = 0.004; g.normalBias = 0.02; g.setDarkness(0.14); this.shade(on.ombre > 0);
      const h = (this.torchShadows = new ShadowGenerator(1024, this.torch));
      h.usePercentageCloserFiltering = true; h.bias = 0.0006; h.normalBias = 0.03; h.setDarkness(0);
      for (const m of this.casters) { g.addShadowCaster(m, false); if (!this.own.has(m)) h.addShadowCaster(m, false); }
    }
  }
  /** Ombre del sole accese o spente, senza ricompilare i materiali. */
  shade(yes: boolean): void { if (this.sun.shadowEnabled !== yes) this.sun.shadowEnabled = yes; const map = this.shadows?.getShadowMap(); if (map) map.refreshRate = yes ? 1 : 0; }
  cast(m: Mesh, own = false): void {
    this.casters = this.casters.filter((c) => !c.isDisposed()); this.casters.push(m); this.shadows?.addShadowCaster(m, false);
    if (!own) { this.torchShadows?.addShadowCaster(m, false); return; }
    for (const o of this.own) if (o.isDisposed()) this.own.delete(o);
    this.own.add(m);
  }

  /** Vegetazione e acqua del mese. */
  load(world: World): void {
    this.world = world;
    for (const m of this.water) m.dispose();
    this.water = []; this.basins = []; this.mistY = this.valley = null;
    this.casters = this.casters.filter((c) => !c.isDisposed());
    this.green.load(world); this.places.load(world);
    const waterMat = this.waterMat;
    // ogni vertice porta la profondità sotto di sé: serve alle rive sfumate, alla risacca e alle onde
    const sheet = (pos: number[], idx: number[], level: (i: number) => number) => {
      const m = new Mesh('water', this.scene), vd = new VertexData(), n = pos.length / 3, col = new Float32Array(n * 4).fill(1);
      for (let i = 0; i < n; i++) col[i * 4 + 3] = level(i) - heightAt(world, pos[i * 3], pos[i * 3 + 2]);
      vd.positions = pos; vd.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0)); vd.indices = idx; vd.colors = col; vd.applyToMesh(m);
      m.material = waterMat; m.isPickable = false; m.receiveShadows = true; m.hasVertexAlpha = false; m.freezeWorldMatrix();
      this.water.push(m); return m;
    };
    for (const p of world.ponds) {
      const R = p.r + 1.2, rings = Math.ceil(R / 0.55), segs = Math.min(110, Math.ceil((R * 6.283) / 0.6)), pos: number[] = [], idx: number[] = [];
      for (let j = 0; j <= rings; j++) for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2, r = (R * j) / rings; pos.push(p.x + Math.cos(a) * r, p.level, p.z + Math.sin(a) * r); }
      for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * segs + i, b = j * segs + ((i + 1) % segs); idx.push(a, a + segs, b, b, a + segs, b + segs); }
      this.basins.push({ mesh: sheet(pos, idx, () => p.level), x: p.x, z: p.z, r: p.r, level: p.level });
    }
    for (const { pts } of world.streams) {
      const pos: number[] = [], idx: number[] = [], lv: number[] = [], C = 8, M = 0.9; let row = 0;
      // alla foce il ruscello lascia il posto allo stagno, senza sovrapporsi
      const mouth = (x: number, z: number) => world.ponds.some((p) => Math.hypot(p.x - x, p.z - z) < p.r - 0.6);
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], q = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, steps = q ? Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 0.8)) : 1;
        const c = q && pts[Math.min(pts.length - 1, i + 2)], l2 = q ? Math.hypot(c!.x - p.x, c!.z - p.z) || 1 : 1, mx = q ? -(c!.z - p.z) / l2 : nx, mz = q ? (c!.x - p.x) / l2 : nz;
        for (let s = 0; s < steps; s++) {
          const t = s / steps, x = q ? mix(p.x, q.x, t) : p.x, z = q ? mix(p.z, q.z, t) : p.z, w = (q ? mix(p.w, q.w, t) : p.w) + M, y = (q ? mix(p.level, q.level, t) : p.level) + 0.02, ox = mix(nx, mx, t), oz = mix(nz, mz, t);
          for (let k = 0; k <= C; k++) { const e = (k / C) * 2 - 1; pos.push(x + ox * w * e, y, z + oz * w * e); lv.push(mouth(x, z) ? -9 : y); }
          if (row) for (let k = 0; k < C; k++) { const o = row * (C + 1) + k, u = o - C - 1; idx.push(u, u + 1, o, u + 1, o + 1, o); }
          row++;
        }
      });
      sheet(pos, idx, (i) => (lv[i] < -5 ? heightAt(world, pos[i * 3], pos[i * 3 + 2]) - 0.05 : lv[i]));
    }
  }

  refreshGrass(): void { this.green.refresh(); }

  update(dt: number, hour: number, weather: Weather, cam: Vector3, focus: Vector3, torch: number, clear: (x: number, z: number) => boolean): void {
    this.time += dt; if (this.shadows) this.shade(on.ombre > 0);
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
    // le intensità nascono in valori da schermo: in lineare il cielo riempie le ombre e il sole aggiunge il resto
    const fill = p.ambientIntensity * 0.95, full = fill + p.lightIntensity * (p.lightIsSun ? 1.1 : 0.9), lin = (c: readonly number[]): [number, number, number] => [linear(c[0]), linear(c[1]), linear(c[2])];
    this.hemi.intensity = linear(fill) * mix(1.9, 1.45, this.day); { const c = lin(p.ambientColor), l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; this.hemi.diffuse.set(mix(c[0], l, 0.5), mix(c[1], l, 0.5), mix(c[2], l, 0.5)); } this.hemi.groundColor.set(...lin(p.groundColor)).scaleToRef(1.7, this.hemi.groundColor);
    const dir = this.sun.direction.set(-p.lightDir[0], -Math.max(0.28, p.lightDir[1]), -p.lightDir[2]).normalize();
    this.sun.intensity = linear(full) - linear(fill); this.sun.diffuse.set(...lin(p.lightColor));
    // ciò che riflessi, controluce e bordi vedono in questo momento
    heaven.zenith = lin(p.zenith); heaven.horizon = lin([0, 1, 2].map((k) => mix(p.horizon[k], p.fog[k], 0.35))); heaven.sun = [-dir.x, -dir.y, -dir.z]; heaven.light = lin(p.lightColor).map((v) => v * Math.min(1, this.sun.intensity)) as [number, number, number]; heaven.day = this.day;
    this.sun.position.set(focus.x - dir.x * 120, focus.y - dir.y * 120, focus.z - dir.z * 120);
    this.hour = hour; this.glowing = lin(p.fog);
    this.scene.fogColor.set(...p.fog);
    this.scene.fogDensity = 0.00155 + 0.0031 * p.night + 0.075 * w.fog ** 1.8 + (w.precipType === 'none' ? 0 : 0.0045 * w.precip);
    this.scene.clearColor.set(p.fog[0], p.fog[1], p.fog[2], 4000);
    this.sky.update(dt, this.time, cam, sky, w, p);
    // di giorno il fascio si perde nella luce
    const lv = torch * (1 - 0.8 * this.day), lit0 = lv > 0.01, map = this.torchShadows?.getShadowMap();
    this.torch.intensity = lv * TORCH_POWER;
    this.torch.projectionTextureUpDirection = Math.abs(this.torch.direction.y) > 0.95 ? Vector3.Forward() : Vector3.Up();
    { const cast = lit0 && on.ombre > 0; if (this.torch.shadowEnabled !== cast) this.torch.shadowEnabled = cast; }
    if (map) map.refreshRate = lit0 ? 1 : 0;
    this.torchPos.copyFrom(this.torch.position); this.torchDir.copyFrom(this.torch.direction);
    this.spill.position.set(focus.x, focus.y + 1.1, focus.z); this.spill.intensity = lv * 0.3;
    beams[0].p.set(this.torchPos.x, this.torchPos.y, this.torchPos.z, lv); beams[0].d.set(this.torchDir.x, this.torchDir.y, this.torchDir.z, 0);
    const wet = w.precipType === 'none' ? 0 : w.precip;
    if (this.scene.activeCamera) this.haze.update(this.scene.activeCamera, this.torchPos, this.torchDir, lv * (0.055 * sstep(0.18, 0.5, w.fog) + 0.012 * wet));
    // sotto un tetto non cadono fiocchi né gocce
    const dry = !!this.world && !this.world.arena && [STATION, ...HALLS].some((b) => cam.x > b.x0 && cam.x < b.x1 && cam.z > b.z0 && cam.z < b.z1);
    this.fx.update(dt, this.time, cam, dry ? { ...w, precip: 0 } : w, p, 0, 0, this.torchPos, this.torchDir, lv);
    this.roofed += ((dry ? 1 : 0) - this.roofed) * (1 - Math.exp(-dt / 0.7));
    this.exposure = mix(1.5, 1, this.day) * mix(1, 1.15, this.roofed);
    const glow = 1 - this.day, lit = this.world && !this.world.arena && Math.hypot(focus.x, focus.z) < 160;
    this.places.update(glow);
    this.breathe(dt, focus, p.zenith, p.night);
    this.green.update(focus.x, focus.z, cam, clear);
    this.lamps.forEach((l, i) => { l.intensity = 0.95 * (i === 3 && this.fireside ? this.fireside * (0.35 + 0.95 * glow) : !lit ? 0 : i < 2 ? 0.45 + 0.35 * glow : i === this.lent ? (this.lentPower + 0.25 * glow) : glow * 1.1); });
  }

  private lent = -1; private lentPower = 0; private fireside = 0;
  /** Le luci sono contate: quella della piazza si presta alla sala in cui si entra (camino, Hall of Fame, magazzino). */
  indoor(x: number, z: number, fire: number, camp: { at: readonly number[]; glow: number } | null = null): void {
    // vicino a un campeggio il lampione del Dungeon diventa la luce del falò
    const c = this.lamps[3]; this.fireside = camp ? camp.glow : 0;
    if (camp) { c.position.set(camp.at[0], camp.at[1] + 0.75, camp.at[2]); c.diffuse.set(1, 0.29, 0.05); c.range = 11; } else { c.position.set(-12, 2.6, -6); c.diffuse.set(1, 0.54, 0.18); c.range = 14; }
    const l = this.lamps[2], hall = HALLS.find((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 2.5);
    this.lent = -1;
    if (hall) { this.lent = 2; this.lentPower = 0.75; l.position.set((hall.x0 + hall.x1) / 2, hall === HALLS[0] ? 2.6 : 3.4, (hall.z0 + hall.z1) / 2 + 0.6); l.diffuse.set(1, 0.72, 0.40); l.range = 16; }
    else if (fire > 0.02 && z > 6.5 && Math.abs(x) < 11) { this.lent = 2; this.lentPower = fire * 0.95; l.position.set(HEARTH.x + 0.55, 0.75, HEARTH.z); l.diffuse.set(1, 0.27, 0.05); l.range = 8.5; }
    else { l.position.set(0, 3.4, 3); l.diffuse.set(1, 0.54, 0.18); l.range = 22; }
  }

  /** Vento, suolo bagnato o innevato e foschia bassa seguono il meteo, senza scatti. */
  private breathe(dt: number, focus: Vector3, zenith: readonly number[], night: number): void {
    const w = this.weather, arena = !this.world || this.world.arena, amp = 0.1 + 0.9 * w.wind, wx = Math.sin(w.windDir) * amp, wz = Math.cos(w.windDir) * amp;
    const go = (v: number, to: number, s: number) => v + (to - v) * (1 - Math.exp(-dt / s));
    // neve a chiazze: il colore del terreno sotto resta riconoscibile
    air.snow = go(air.snow, w.precipType === 'snow' ? 0.74 * sstep(0.05, 0.5, w.precip) : 0, 14); air.wet = go(air.wet, w.precipType === 'rain' ? sstep(0.05, 0.5, w.precip) : 0, 9);
    air.village = arena ? 0 : 1;
    this.windPhase += dt * (0.7 + 1.6 * w.wind); air.windX = wx; air.windZ = wz; air.time = this.windPhase % 4096;
    for (let k = 0; k < 3; k++) air.sky[k] = zenith[k];
    const gy = this.world ? heightAt(this.world, focus.x, focus.z) : 0, m = air.mist;
    m[0] = Math.min(1, (0.09 + 0.5 * night + 0.7 * w.fog + 0.2 * air.wet) * (1 - 0.45 * w.wind));
    m[1] = this.mistY = this.mistY === null || Math.abs(gy - this.mistY) > 25 ? gy : this.mistY + (gy - this.mistY) * Math.min(1, dt * 0.5);
    m[2] = (m[2] + dt * 0.012 * wx) % 1024; m[3] = (m[3] + dt * 0.012 * wz) % 1024;
    this.fx.shelter(!arena);
    this.mirror.update(dt, this.basins, focus.x, focus.z);
    this.banks(dt, focus, arena);
  }

  private valley: number | null = null; private near: Basin[] = []; private probe = 0;
  /** Banchi di nebbia: seguono la quota più bassa dei dintorni, all'alba sono più fitti. */
  private banks(dt: number, focus: Vector3, arena: boolean): void {
    const w = this.weather, f = this.mist, W = this.world; if (!W) return;
    if ((this.probe -= dt) <= 0) {
      this.probe = 0.5; let low = heightAt(W, focus.x, focus.z);
      for (let i = 0; i < 12; i++) { const a = i * 0.524, r = i % 2 ? 22 : 45; low = Math.min(low, heightAt(W, focus.x + Math.cos(a) * r, focus.z + Math.sin(a) * r)); }
      this.low = low; this.near = this.basins.map((b) => ({ b, d: Math.hypot(b.x - focus.x, b.z - focus.z) - b.r })).filter((o) => o.d < 110).sort((a, b) => a.d - b.d).slice(0, 4).map((o) => o.b);
    }
    this.valley = this.valley === null || Math.abs(this.low - this.valley) > 25 ? this.low : this.valley + (this.low - this.valley) * Math.min(1, dt * 0.5);
    const dawn = Math.max(0, 1 - Math.abs(this.hour - 6.4) / 2.1), dusk = Math.max(0, 1 - Math.abs(this.hour - 19.4) / 1.8) * 0.4, home = arena ? 1 : 0.45 + 0.55 * sstep(18, 48, Math.hypot(focus.x, focus.z)), dry = w.precipType === 'snow' ? 0.6 : 1;
    f.amount = (0.0022 + 0.022 * dawn + 0.012 * dusk + 0.006 * (1 - this.day) + 0.05 * w.fog ** 1.3) * (1 - 0.6 * w.wind) * home * dry * (1 - this.roofed);
    f.level = this.valley; f.fall = mix(0.42, 0.2, w.fog); f.drift = (f.drift + dt * 0.03 * (0.3 + w.wind)) % 1000; f.clear = mix(0.6, 0.35, Math.min(1, 0.7 * dawn + w.fog));
    for (let k = 0; k < 3; k++) f.tint[k] = this.glowing[k];
    f.sun = 2.4 * this.day * (1 - 0.75 * w.cloud);
    for (let i = 0; i < 4; i++) { const b = this.near[i]; f.ponds.set(b ? [b.x, b.z, b.r, b.level] : [0, 0, 0, 0], i * 4); }
  }
  private low = 0; private hour = 12; private roofed = 0; private glowing: [number, number, number] = [0, 0, 0];
}
