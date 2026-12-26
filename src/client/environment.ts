// Cielo, luci, meteo, alberi, acqua e montagne. Colori e formule derivano da The Dark Seed.
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import type { Weather } from '../shared/signal';
import { HALL_LIGHTS, HALL_TINT, indoors } from './indoor';
import { CANOPY, HALLS, HEARTH, heightAt, STATION, type Pond, type World } from '../shared/world';
import { makePalette, mix, skyColors, sstep, type SkyState, type WeatherState } from './envMath';
import { air, airy, caustics, WaterPlugin } from './matter';
import { Places } from './places';
import { LOOKS, type Quality } from './quality';
import { SkyRenderer } from './sky';
import { driftFog, layFog } from './fog';
import { PondMirror } from './reflection';
import { aimRim } from './rim';
import { castWalls, holdBack, raiseWalls, reach } from './shade';
import { BeamHaze, beams, TORCH_ANGLE, TORCH_COLOR, TORCH_POWER, TORCH_RANGE, torchTexture } from './torch';
import { Vegetation } from './vegetation';
import { Storm, snowCover } from './storm';
import { WeatherFx } from './weatherFx';

/** Un velo d'acqua: punti, triangoli e, per ogni punto, visibilità e corrente. */
type Sheet = (pos: number[], idx: number[], tint: number[]) => void;

const LOOK: Record<Weather, Omit<WeatherState, 'windDir'>> = {
  sun: { cloud: 0.18, fog: 0.05, precip: 0, precipType: 'none', wind: 0.15 },
  cloudy: { cloud: 0.8, fog: 0.12, precip: 0, precipType: 'none', wind: 0.25 },
  wind: { cloud: 0.45, fog: 0.03, precip: 0, precipType: 'none', wind: 0.95 },
  fog: { cloud: 0.55, fog: 0.42, precip: 0, precipType: 'none', wind: 0.05 },
  rain: { cloud: 0.95, fog: 0.2, precip: 0.65, precipType: 'rain', wind: 0.45 },
  snow: { cloud: 0.85, fog: 0.22, precip: 0.7, precipType: 'snow', wind: 0.2 },
};
/** Coseno dell'angolo di cui il sole si sposta ogni volta: circa 0,15 gradi. */
const SUN_STEP = Math.cos(0.0026);
export class Environment {
  readonly storm = new Storm();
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
  private places: Places;
  private green: Vegetation;
  private windPhase = 0;
  private water: Mesh[] = [];
  private waterMat: StandardMaterial; private mirror: PondMirror;
  private world: World | null = null;
  private torchPos = new Vector3();
  private torchDir = new Vector3(0, 0, 1);
  private time = 0;
  private quality: Quality = 'high';
  private casters: Mesh[] = [];
  /** chi tiene la torcia non le fa ombra */
  private own = new Set<Mesh>();
  private aim = new Vector3(); private spot = new Vector3();

  constructor(private scene: Scene) {
    this.hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    this.hemi.specular.set(0, 0, 0);
    this.sun = new DirectionalLight('sun', new Vector3(-0.4, -0.8, 0.3), scene);
    this.sun.autoUpdateExtends = false;
    this.torch = new SpotLight('torch', new Vector3(), new Vector3(0, 0, 1), TORCH_ANGLE, 0, scene);
    this.torch.range = TORCH_RANGE; this.torch.diffuse.set(...TORCH_COLOR); this.torch.specular.set(0.15, 0.145, 0.135); this.torch.intensity = 0;
    this.torch.shadowMinZ = 0.35; this.torch.shadowMaxZ = TORCH_RANGE * 0.85;
    this.torch.projectionTexture = torchTexture(scene); this.torch.projectionTextureLightNear = 0.05; this.torch.projectionTextureLightFar = TORCH_RANGE + 10;
    this.spill = new PointLight('spill', new Vector3(), scene);
    this.spill.range = 4.5; this.spill.diffuse.set(...TORCH_COLOR); this.spill.specular.set(0, 0, 0); this.spill.intensity = 0;
    this.haze = new BeamHaze(scene);
    this.sky = new SkyRenderer(scene); this.mirror = new PondMirror(scene, this.sky.eye);
    this.fx = new WeatherFx(scene, LOOKS.high.fx);
    for (const [x, y, z] of [[-5, 2.9, 12.5], [5, 2.9, 12.5], [0, 3.4, 3], [-12, 2.6, -6]]) {
      const l = new PointLight('lamp', new Vector3(x, y, z), scene);
      l.diffuse.set(1, 0.72, 0.4); l.specular.set(0, 0, 0); l.range = y > 3 ? 22 : 14; l.intensity = 0;
      this.lamps.push(l);
    }
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.places = new Places(scene, (m) => this.cast(m));
    this.green = new Vegetation(scene, (m) => this.cast(m));
    const wm = (this.waterMat = airy('water', scene, 9)); new WaterPlugin(wm);
    wm.diffuseColor.set(0.1, 0.2, 0.19); wm.specularColor.set(0.9, 0.88, 0.8); wm.specularPower = 180; wm.alpha = 0.82; wm.backFaceCulling = false;
  }

  setQuality(q: Quality): void {
    const L = LOOKS[(this.quality = q)];
    this.green.setLook(L); this.fx.setQuality(L.fx);
    this.shadows?.dispose(); this.shadows = null; this.torchShadows?.dispose(); this.torchShadows = null;
    if (L.shadowMap) {
      const g = (this.shadows = new ShadowGenerator(L.shadowMap, this.sun));
      g.usePercentageCloserFiltering = true; g.normalBias = 0.05; g.setDarkness(0.25); g.frustumEdgeFalloff = 0.4;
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

  /** Vegetazione e acqua del mese. */
  load(world: World): void {
    this.world = world; raiseWalls(world, this.scene);
    for (const m of this.water) m.dispose();
    this.water = []; layFog(world, this.scene);
    this.casters = this.casters.filter((c) => !c.isDisposed());
    this.green.load(world); this.places.load(world);
    const waterMat = this.waterMat;
    // ogni vertice porta la profondità sotto di sé: serve alle rive sfumate, alla risacca e alle onde
    // e nel colore quanto si vede (rosso) e la corrente (verde e blu, 0,5 = ferma)
    const sheet: Sheet = (pos, idx, tint) => {
      const m = new Mesh('water', this.scene), vd = new VertexData(), n = pos.length / 3, col = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) col[i * 4 + k] = tint[i * 3 + k]; col[i * 4 + 3] = pos[i * 3 + 1] - heightAt(world, pos[i * 3], pos[i * 3 + 2]); }
      vd.positions = pos; vd.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0)); vd.indices = idx; vd.colors = col; vd.applyToMesh(m);
      m.material = waterMat; m.isPickable = false; m.receiveShadows = true; m.hasVertexAlpha = false; m.freezeWorldMatrix();
      this.water.push(m);
    };
    for (const p of world.ponds) {
      const R = p.r + 1.2, rings = Math.ceil(R / 0.55), segs = Math.min(110, Math.ceil((R * 6.283) / 0.6)), pos: number[] = [], idx: number[] = [], tint: number[] = [];
      for (let j = 0; j <= rings; j++) for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2, r = (R * j) / rings; pos.push(p.x + Math.cos(a) * r, p.level, p.z + Math.sin(a) * r); tint.push(1 - sstep(p.r, R, r), 0.5, 0.5); }
      for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * segs + i, b = j * segs + ((i + 1) % segs); idx.push(a, a + segs, b, b, a + segs, b + segs); }
      sheet(pos, idx, tint);
    }
    for (const { pts } of world.streams) this.brook(world, pts, sheet);
  }

  /** Nastro d'acqua di un ruscello. Alla foce segue il letto fino al pelo dello stagno e lì si dissolve, così le due acque sono una sola. */
  private brook(world: World, pts: World['streams'][number]['pts'], sheet: Sheet): void {
    const C = 8, M = 0.9, REACH = 9, pos: number[] = [], idx: number[] = [], tint: number[] = [];
    const rows: { x: number; z: number; ox: number; oz: number; w: number; y: number; pond: Pond | null; d: number }[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], q = pts[i + 1] ?? p, c = pts[Math.min(pts.length - 1, i + 2)];
      const l = Math.hypot(q.x - a.x, q.z - a.z) || 1, nx = -(q.z - a.z) / l, nz = (q.x - a.x) / l, l2 = Math.hypot(c.x - p.x, c.z - p.z) || 1;
      const mx = q === p ? nx : -(c.z - p.z) / l2, mz = q === p ? nz : (c.x - p.x) / l2, steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 0.8));
      for (let s = 0; s < steps; s++) {
        const t = s / steps, x = mix(p.x, q.x, t), z = mix(p.z, q.z, t), pond = world.ponds.find((o) => Math.hypot(o.x - x, o.z - z) < o.r + REACH) ?? null, d = pond ? Math.hypot(pond.x - x, pond.z - z) - pond.r : REACH;
        let y = mix(p.level, q.level, t);
        // il torrente può arrivare più alto dello stagno: sulla riva scende con il letto invece di restare sospeso
        if (pond && d < 1.5) y = Math.min(y, Math.max(pond.level, heightAt(world, x, z) + 0.45));
        rows.push({ x, z, ox: mix(nx, mx, t), oz: mix(nz, mz, t), w: mix(p.w, q.w, t), y, pond, d });
      }
    });
    rows.forEach((r, i) => {
      const a = rows[Math.max(0, i - 2)], b = rows[Math.min(rows.length - 1, i + 2)], run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      // più il letto scende e più l'acqua corre; dentro lo stagno si calma
      const merge = r.pond ? sstep(-3.8, -1.2, r.d) : 1, speed = (0.35 + 0.65 * sstep(0.04, 0.45, (a.y - b.y) / run)) * merge;
      for (let k = 0; k <= C; k++) {
        const e = (k / C) * 2 - 1, off = Math.abs(e) * (r.w + M), x = r.x + r.ox * (r.w + M) * e, z = r.z + r.oz * (r.w + M) * e;
        // dove il terreno cade di fianco l'acqua si assottiglia sul bordo e non sporge nel vuoto
        const thin = heightAt(world, x, z) + 0.55 * (1 - sstep(r.w - 0.5, r.w + 0.6, off)), y = Math.min(r.y, r.pond && r.d < 1.5 ? Math.max(r.pond.level, thin) : thin);
        pos.push(x, Math.max(y, r.y - 1.5) + 0.02, z);
        tint.push(merge * (1 - sstep(r.w + 0.2, r.w + M, off)), 0.5 + 0.5 * speed * ((b.x - a.x) / run), 0.5 + 0.5 * speed * ((b.z - a.z) / run));
      }
      if (i) for (let k = 0; k < C; k++) { const o = i * (C + 1) + k, u = o - C - 1; idx.push(u, u + 1, o, u + 1, o + 1, o); }
    });
    sheet(pos, idx, tint);
  }

  /** Riquadro delle ombre del sole: spostato verso ciò che si guarda e agganciato ai propri punti, così camminando non tremola. */
  private frameShadows(focus: Vector3, dir: Vector3): void {
    const L = LOOKS[this.quality], g = this.shadows; if (!g) return;
    const R = L.shadowRange, texel = (R * 2) / L.shadowMap, yaw = (this.scene.activeCamera as TargetCamera | null)?.rotation?.y ?? 0, s = this.sun;
    const at = this.spot.set(focus.x + Math.sin(yaw) * R * 0.6, focus.y, focus.z + Math.cos(yaw) * R * 0.6);
    // gli stessi assi con cui Babylon guarda dalla luce: lo spostamento va arrotondato lungo quelli
    const ax = Vector3.Cross(Vector3.UpReadOnly, dir).normalize(), ay = Vector3.Cross(dir, ax);
    for (const a of [ax, ay]) { const d = Vector3.Dot(at, a); at.addInPlace(a.scale(Math.round(d / texel) * texel - d)); }
    s.position.set(at.x - dir.x * 120, at.y - dir.y * 120, at.z - dir.z * 120);
    s.orthoLeft = s.orthoBottom = -R; s.orthoRight = s.orthoTop = R;
    // solo la profondità che serve, contando alberi alti verso il sole: più precisione e ombre meno staccate dai piedi
    const flat = Math.hypot(dir.x, dir.z) * R, up = -dir.y;
    s.shadowMinZ = Math.max(1, 120 - flat - 45 / up); s.shadowMaxZ = 120 + flat + 30;
    g.bias = (0.06 + texel) / (s.shadowMaxZ - s.shadowMinZ);
  }

  refreshGrass(): void { this.green.refresh(); }

  update(dt: number, hour: number, weather: Weather, cam: Vector3, focus: Vector3, torch: number, clear: (x: number, z: number) => boolean): void {
    this.time += dt;
    const to = LOOK[weather], w = this.weather, k = 1 - Math.exp(-dt * 0.35);
    const rate = this.storm.rate, rain = weather === 'rain', snow = weather === 'snow';
    w.cloud = mix(w.cloud, rain || snow ? 0.6 + 0.4 * rate : to.cloud, k);
    w.fog = mix(w.fog, rain || snow ? 0.06 + (snow ? 0.26 : 0.17) * rate : to.fog, k);
    w.wind = mix(w.wind, rain || snow ? 0.08 + (snow ? 0.45 : 0.69) * rate : to.wind, k);
    if (to.precipType !== 'none' && w.precipType !== to.precipType) { w.precipType = to.precipType; w.precip = 0; }
    w.precip = mix(w.precip, rain || snow ? rate : 0, this.storm.testing ? 1 - Math.exp(-dt * 2.4) : k);
    if (w.precip < 0.01 && to.precipType === 'none') w.precipType = 'none';

    const a = ((hour - 6) / 24) * Math.PI * 2, el = Math.sin(a) * 0.95;
    this.day = sstep(-0.28, 0.16, el);
    const moon = -Math.sin(a) * 0.9, over = 1 - 0.7 * w.cloud;
    const sky: SkyState = {
      sunElevation: el, sunAzimuth: Math.PI / 2 + a, moonElevation: moon, moonAzimuth: Math.PI / 2 + a + Math.PI, moonPhase: 0.46, moonLight: over,
      starVisibility: (1 - this.day) * (1 - w.cloud), ambient: mix(0.25, 0.78 - 0.18 * w.cloud, this.day), starSeed: 7, tint: 0.35,
    };
    const p = skyColors(sky, w, this.pal);
    const flash = this.fx.flash = this.storm.flash;
    this.hemi.intensity = p.ambientIntensity * 0.95 + flash * 1.45;
    this.hemi.diffuse.set(...p.ambientColor); this.hemi.groundColor.set(...p.groundColor);
    // il sole avanza a passi più piccoli di un punto d'ombra: fra un passo e l'altro i bordi restano fermi
    const dir = this.sun.direction, aim = this.aim.set(-p.lightDir[0], -Math.max(0.28, p.lightDir[1]), -p.lightDir[2]).normalize();
    if (Vector3.Dot(dir, aim) < SUN_STEP) dir.copyFrom(aim);
    this.sun.intensity = p.lightIntensity * (p.lightIsSun ? 1.1 : 0.9); this.sun.diffuse.set(...p.lightColor); this.sun.specular.set(...p.lightColor);
    this.frameShadows(focus, dir);
    // la luna e il cielo coperto non disegnano reti di luce sul fondo
    const beam = p.lightIsSun ? Math.max(0, p.lightIntensity - 0.15) / 0.7 : 0;
    for (let i = 0; i < 3; i++) caustics[i] = p.lightColor[i] * beam;
    aimRim(p, this.day, w.cloud, !!this.world && !this.world.arena && [STATION, ...HALLS].some((b) => focus.x > b.x0 && focus.x < b.x1 && focus.z > b.z0 && focus.z < b.z1), dt);
    this.scene.fogColor.set(p.fog[0] + flash * 0.37, p.fog[1] + flash * 0.45, p.fog[2] + flash * 0.58);
    this.sky.bolt.set(this.storm.x, this.storm.z, this.storm.seed, flash);
    this.scene.fogDensity = 0.00155 + 0.0031 * p.night + 0.075 * w.fog ** 1.8 + (w.precipType === 'none' ? 0 : 0.0045 * w.precip);
    this.scene.clearColor.set(p.fog[0], p.fog[1], p.fog[2], 1);
    this.sky.update(dt, this.time, cam, sky, w, p);
    // di giorno il fascio si perde nella luce
    const lv = torch * (1 - 0.8 * this.day), lit0 = lv > 0.01, map = this.torchShadows?.getShadowMap();
    this.torch.intensity = lv * TORCH_POWER;
    this.torch.projectionTextureUpDirection = Math.abs(this.torch.direction.y) > 0.95 ? Vector3.Forward() : Vector3.Up();
    if (this.torch.shadowEnabled !== lit0) this.torch.shadowEnabled = lit0;
    if (map) map.refreshRate = lit0 ? 1 : 0;
    holdBack(focus, this.torch.position);
    this.torchPos.copyFrom(this.torch.position); this.torchDir.copyFrom(this.torch.direction);
    this.spill.position.set(focus.x, focus.y + 1.1, focus.z); this.spill.intensity = lv * 0.55;
    beams[0].p.set(this.torchPos.x, this.torchPos.y, this.torchPos.z, lv); beams[0].d.set(this.torchDir.x, this.torchDir.y, this.torchDir.z, 0);
    castWalls(beams);
    const wet = w.precipType === 'none' ? 0 : w.precip;
    if (this.scene.activeCamera) this.haze.update(this.scene.activeCamera, this.torchPos, this.torchDir, lv * (0.055 * sstep(0.18, 0.5, w.fog) + 0.012 * wet), lv > 0 ? reach(this.torchPos, this.torchDir) : 60);
    // sotto un tetto non cadono fiocchi né gocce
    const dry = !!this.world && !this.world.arena && [STATION, CANOPY, ...HALLS].some((b) => cam.x > b.x0 && cam.x < b.x1 && cam.z > b.z0 && cam.z < b.z1);
    this.fx.update(dt, this.time, cam, dry ? { ...w, precip: 0 } : w, p, 0, 0, this.torchPos, this.torchDir, lv);
    const glow = 1 - this.day, lit = this.world && !this.world.arena && Math.hypot(focus.x, focus.z) < 160;
    this.places.update(glow); indoors.power = 0.75 + 0.25 * glow;
    this.breathe(dt, p.zenith); driftFog(hour, p, w, air.wet, this.quality === 'low');
    this.mirror.update(dt, this.world?.ponds ?? [], cam, this.quality !== 'low');
    this.green.update(focus.x, focus.z, cam, clear); this.green.setWet(air.wet * (1 - air.snow));
    this.lamps.forEach((l, i) => { l.intensity = i === 3 && this.fireside ? this.fireside * (0.35 + 0.95 * glow) : !lit ? 0 : i < 2 ? 0.45 + 0.35 * glow : i === this.lent ? (this.lentPower + 0.25 * glow) : glow * 1.1; });
  }

  private lent = -1; private lentPower = 0; private fireside = 0;
  /** Le luci sono contate: quella della piazza si presta alla sala in cui si entra (camino, Hall of Fame, magazzino). */
  indoor(x: number, z: number, fire: number, camp: { at: readonly number[]; glow: number } | null = null): void {
    // vicino a un campeggio il lampione del Dungeon diventa la luce del falò
    const c = this.lamps[3]; this.fireside = camp ? camp.glow : 0;
    if (camp) { c.position.set(camp.at[0], camp.at[1] + 0.75, camp.at[2]); c.diffuse.set(1, 0.52, 0.2); c.range = 11; } else { c.position.set(-12, 2.6, -6); c.diffuse.set(1, 0.72, 0.4); c.range = 14; }
    const l = this.lamps[2], hall = HALLS.findIndex((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 2.5);
    this.lent = -1; indoors.lent = hall;
    if (hall >= 0) { const h = HALL_LIGHTS[hall]; this.lent = 2; this.lentPower = 0.75; l.position.set(h.x, h.y, h.z); l.diffuse.set(...HALL_TINT); l.range = h.range; l.intensity = indoors.power; }
    else if (fire > 0.02 && z > 6.5 && Math.abs(x) < 11) { this.lent = 2; this.lentPower = fire * 0.95; l.position.set(HEARTH.x + 0.55, 0.75, HEARTH.z); l.diffuse.set(1, 0.5, 0.2); l.range = 8.5; }
    else { l.position.set(0, 3.4, 3); l.diffuse.set(1, 0.72, 0.4); l.range = 22; }
  }

  /** Vento e suolo bagnato o innevato seguono il meteo, senza scatti. */
  private breathe(dt: number, zenith: readonly number[]): void {
    const w = this.weather, arena = !this.world || this.world.arena, amp = 0.1 + 0.9 * w.wind, wx = Math.sin(w.windDir) * amp, wz = Math.cos(w.windDir) * amp;
    const go = (v: number, to: number, s: number) => v + (to - v) * (1 - Math.exp(-dt / s));
    // neve a chiazze: il colore del terreno sotto resta riconoscibile
    air.snow = arena ? 0 : snowCover(air.snow, w.precipType === 'snow' ? w.precip : 0, dt, this.storm.testing); air.wet = go(air.wet, w.precipType === 'rain' ? w.precip : 0, 9);
    air.village = arena ? 0 : 1;
    this.windPhase += dt * (0.7 + 1.6 * w.wind); air.windX = wx; air.windZ = wz; air.time = this.windPhase % 4096;
    for (let k = 0; k < 3; k++) air.sky[k] = zenith[k];
    const m = air.drift; m[0] = (m[0] + dt * 0.012 * wx) % 1024; m[1] = (m[1] + dt * 0.012 * wz) % 1024;
    this.fx.shelter(!arena);
  }
}
