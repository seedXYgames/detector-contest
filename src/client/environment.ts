// Cielo, luci, meteo, alberi, acqua e montagne. Colori e formule derivano da The Dark Seed.
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { hash2, valueNoise2 } from '../shared/rng';
import type { Weather } from '../shared/signal';
import { heightAt, pathAt, shoreAt, VILLAGE_R, type World } from '../shared/world';
import { makePalette, mix, skyColors, sstep, type SkyState, type WeatherState } from './envMath';
import { buildCover, buildFar, buildRock, buildTree, VARIANTS, writeMatrix } from './flora';
import { Places } from './places';
import { SkyRenderer } from './sky';
import { BeamHaze, beams, TORCH_ANGLE, TORCH_COLOR, TORCH_POWER, TORCH_RANGE, torchLit, torchTexture } from './torch';
import { WeatherFx } from './weatherFx';

const LOOK: Record<Weather, Omit<WeatherState, 'windDir'>> = {
  sun: { cloud: 0.18, fog: 0.05, precip: 0, precipType: 'none', wind: 0.15 },
  cloudy: { cloud: 0.8, fog: 0.12, precip: 0, precipType: 'none', wind: 0.25 },
  wind: { cloud: 0.45, fog: 0.03, precip: 0, precipType: 'none', wind: 0.95 },
  fog: { cloud: 0.55, fog: 0.42, precip: 0, precipType: 'none', wind: 0.05 },
  rain: { cloud: 0.95, fog: 0.2, precip: 0.65, precipType: 'rain', wind: 0.45 },
  snow: { cloud: 0.85, fog: 0.22, precip: 0.7, precipType: 'snow', wind: 0.2 },
};
const FX = { low: { rain: 1400, snow: 900, debris: 60, motes: 0 }, high: { rain: 4500, snow: 3000, debris: 180, motes: 0 } };
/** Raggi (m): alberi dettagliati, massi, sagome lontane. */
const TREES = { low: { near: 45, rocks: 70, far: 300 }, high: { near: 75, rocks: 120, far: 560 } };
const NEAR_MAX = 1400, FAR_MAX = 26000;

/** Rami e tronchi fra la telecamera e il giocatore si diradano, così non coprono mai la vista. */
class NearFade extends MaterialPluginBase {
  constructor(material: StandardMaterial) { super(material, 'NearFade', 200, undefined, true, true); }
  override getClassName(): string { return 'NearFade'; }
  override getCustomCode(shaderType: string): { [k: string]: string } | null {
    return shaderType === 'fragment' ? {
      CUSTOM_FRAGMENT_MAIN_BEGIN: 'if (distance(vEyePosition.xyz, vPositionW) < 3.7 + 0.5 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;',
    } : null;
  }
}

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
  /** Un gruppo di piante uguali: matrici e colori di tutta la mappa, copiati nel buffer solo se in vista. */
  private plants: { x: Float32Array; z: Float32Array; far: Uint8Array; m: Float32Array; c: Float32Array; mesh: Mesh; mb: Float32Array; cb: Float32Array; max: number }[] = [];
  private plantsAt = { x: 1e9, z: 1e9 };
  private ridge!: Mesh;
  private places: Places;
  private cover: Mesh[] = [];
  private coverBuf: Float32Array[] = [];
  private coverAt = { x: 1e9, z: 1e9 };
  private water: Mesh[] = [];
  private mats: StandardMaterial[] = [];
  private world: World | null = null;
  private torchPos = new Vector3();
  private torchDir = new Vector3(0, 0, 1);
  private time = 0;
  private quality: 'low' | 'high' = 'high';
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
    this.fx = new WeatherFx(scene, FX.high);
    for (const [x, y, z] of [[-5, 2.9, 12.5], [5, 2.9, 12.5], [0, 3.4, 3], [-12, 2.6, -6]]) {
      const l = new PointLight('lamp', new Vector3(x, y, z), scene);
      l.diffuse.set(1, 0.72, 0.4); l.specular.set(0, 0, 0); l.range = y > 3 ? 22 : 14; l.intensity = 0;
      this.lamps.push(l);
    }
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.mountains();
    this.places = new Places(scene, (m) => this.cast(m));
  }

  private material(name: string): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.specularColor.set(0.02, 0.02, 0.02); m.maxSimultaneousLights = 8;
    return torchLit(m);
  }

  setQuality(q: 'low' | 'high'): void {
    this.quality = q;
    this.plantsAt.x = 1e9;
    this.fx.setQuality(FX[q]);
    this.shadows?.dispose(); this.shadows = null; this.torchShadows?.dispose(); this.torchShadows = null;
    if (q === 'high') {
      const g = (this.shadows = new ShadowGenerator(2048, this.sun));
      g.usePercentageCloserFiltering = true; g.bias = 0.004; g.normalBias = 0.05; g.setDarkness(0.35);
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
    for (const m of [...this.plants.map((p) => p.mesh), ...this.cover, ...this.water]) m.dispose();
    for (const m of this.mats) m.dispose();
    this.plants = []; this.cover = []; this.water = []; this.coverBuf = []; this.mats = []; this.coverAt.x = 1e9; this.plantsAt.x = 1e9;
    this.casters = this.casters.filter((c) => !c.isDisposed());
    const treeMat = this.material('trees'), rockMat = this.material('rocks'), grassMat = this.material('grass'), waterMat = this.material('water');
    treeMat.diffuseColor.set(2.7, 2.7, 2.4); // la tavolozza di The Dark Seed è notturna: qui serve luce
    rockMat.diffuseColor.set(1.7, 1.65, 1.55);
    grassMat.diffuseColor.set(1.75, 1.7, 1.4); grassMat.backFaceCulling = false;
    waterMat.diffuseColor.set(0.16, 0.36, 0.42); waterMat.specularColor.set(0.7, 0.7, 0.65); waterMat.specularPower = 90; waterMat.alpha = 0.82;
    new NearFade(treeMat); new NearFade(rockMat);
    this.mats.push(treeMat, rockMat, grassMat, waterMat);

    const add = (list: World['trees'], vd: VertexData, mat: StandardMaterial, max: number, far: 0 | 1, one: (t: World['trees'][number], i: number) => { y: number; sx: number; sy: number; col: [number, number, number] }) => {
      const n = list.length, g = { x: new Float32Array(n), z: new Float32Array(n), far: new Uint8Array(n).fill(far), m: new Float32Array(n * 16), c: new Float32Array(n * 4), mesh: new Mesh('plants', this.scene), mb: new Float32Array(max * 16), cb: new Float32Array(max * 4), max };
      list.forEach((t, i) => {
        const o = one(t, i), k = 1 + (hash2(Math.round(t.x * 10), Math.round(t.z * 10), 17) - 0.5) * 0.45, w = (hash2(Math.round(t.x * 9), 2, 17) - 0.5) * 0.18;
        g.x[i] = t.x; g.z[i] = t.z;
        writeMatrix(g.m, i * 16, t.x, heightAt(world, t.x, t.z) + o.y, t.z, t.rot, o.sx, o.sy, o.sx);
        g.c.set([k * (1 + w) * o.col[0], k * o.col[1], k * (1 - w) * o.col[2], 1], i * 4);
      });
      vd.applyToMesh(g.mesh); g.mesh.material = mat; g.mesh.isPickable = false; g.mesh.alwaysSelectAsActiveMesh = true;
      g.mesh.thinInstanceSetBuffer('matrix', g.mb, 16, false); g.mesh.thinInstanceSetBuffer('color', g.cb, 4, false); g.mesh.thinInstanceCount = 0;
      if (!far) this.cast(g.mesh);
      this.plants.push(g);
    };
    const tall = (i: number) => 0.9 + 0.25 * hash2(i, 3, 17);
    for (let v = 0; v < 6; v++) add(world.trees.filter((t) => t.variant === v), buildTree(v), treeMat, NEAR_MAX, 0, (t, i) => ({ y: 0, sx: t.s, sy: t.s * tall(i), col: [1, 1, 1] }));
    add(world.rocks, buildRock(1), rockMat, NEAR_MAX, 0, (t, i) => ({ y: -0.06 * t.s, sx: t.s, sy: t.s * tall(i), col: [1, 1, 1] }));
    this.plants[6].far.fill(2);
    const shape = (t: World['trees'][number]) => { const o = VARIANTS[t.variant]; return { y: 0, sx: o.r * t.s, sy: o.h * t.s, col: o.col }; };
    add(world.trees.filter((t) => t.variant < 4), buildFar(false), treeMat, FAR_MAX, 1, shape);
    add(world.trees.filter((t) => t.variant === 4), buildFar(true), treeMat, FAR_MAX / 4, 1, shape);
    this.places.load(world);

    for (let k = 0; k < 3; k++) {
      const m = new Mesh('cover', this.scene), buf = new Float32Array(3000 * 16);
      buildCover(k).applyToMesh(m); m.material = grassMat; m.isPickable = false;
      m.thinInstanceSetBuffer('matrix', buf, 16, false); m.thinInstanceCount = 0; m.alwaysSelectAsActiveMesh = true;
      this.cover.push(m); this.coverBuf.push(buf);
    }
    const sheet = (pos: number[], idx: number[]) => {
      const m = new Mesh('water', this.scene), vd = new VertexData();
      vd.positions = pos; vd.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0)); vd.indices = idx; vd.applyToMesh(m);
      waterMat.backFaceCulling = false; m.material = waterMat; m.isPickable = false; m.receiveShadows = true; m.freezeWorldMatrix();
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

  /** Vicino gli alberi hanno rami e ombra; lontano restano sagome leggere, disegnate in un colpo solo. */
  private forest(cx: number, cz: number): void {
    const R = TREES[this.quality], near = R.near ** 2, far = R.far ** 2, rocks = R.rocks ** 2;
    for (const g of this.plants) {
      let n = 0;
      for (let i = 0; i < g.x.length && n < g.max; i++) {
        const dx = g.x[i] - cx, dz = g.z[i] - cz, d = dx * dx + dz * dz, kind = g.far[i];
        if (kind === 0 ? d >= near : kind === 1 ? d < near || d > far : d > rocks) continue;
        for (let k = 0; k < 16; k++) g.mb[n * 16 + k] = g.m[i * 16 + k];
        for (let k = 0; k < 4; k++) g.cb[n * 4 + k] = g.c[i * 4 + k];
        n++;
      }
      g.mesh.thinInstanceCount = n;
      g.mesh.thinInstanceBufferUpdated('matrix'); g.mesh.thinInstanceBufferUpdated('color');
      g.mesh.setEnabled(n > 0);
    }
  }

  /** Ciuffi d'erba attorno al giocatore. L'erba si apre sopra le buche. */
  private grass(cx: number, cz: number, clear: (x: number, z: number) => boolean): void {
    const R = this.quality === 'high' ? 30 : 14, cell = 1.25, n = [0, 0, 0], w = this.world;
    if (!w) return;
    for (let j = Math.floor((cz - R) / cell); j <= (cz + R) / cell; j++)
      for (let i = Math.floor((cx - R) / cell); i <= (cx + R) / cell; i++) {
        const h = hash2(i, j, 7001);
        if (h > 0.5) continue;
        const x = (i + 0.15 + 0.7 * hash2(i, j, 7002)) * cell, z = (j + 0.15 + 0.7 * hash2(i, j, 7003)) * cell;
        if (Math.hypot(x - cx, z - cz) > R || (!w.arena && Math.hypot(x, z) < VILLAGE_R - 6) || shoreAt(w, x, z) < 0.3 || pathAt(w, x, z) < 0.8 || Math.max(Math.abs(x), Math.abs(z)) > w.half + 20 || w.sites.some((o) => Math.abs(o.x - x) < 5 && Math.abs(o.z - z) < 4) || clear(x, z)) continue;
        const kind = h < 0.36 ? 0 : h < 0.44 ? 1 : 2;
        if (n[kind] >= 3000) continue;
        const s = 0.4 + 0.45 * hash2(i, j, 7004);
        writeMatrix(this.coverBuf[kind], n[kind]++ * 16, x, heightAt(w, x, z) - 0.03, z, hash2(i, j, 7005) * 6.28, s, s * 0.85, s);
      }
    this.cover.forEach((m, k) => { m.thinInstanceCount = n[k]; m.thinInstanceBufferUpdated('matrix'); });
  }
  refreshGrass(): void { this.coverAt.x = 1e9; }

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
    const R = 42, snap = (R * 2) / 1024;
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
    if (Math.hypot(focus.x - this.plantsAt.x, focus.z - this.plantsAt.z) > 8) { this.plantsAt = { x: focus.x, z: focus.z }; this.forest(focus.x, focus.z); }
    this.lamps.forEach((l, i) => { l.intensity = !lit ? 0 : i < 2 ? 0.45 + 0.35 * glow : glow * 1.1; });
    if (Math.hypot(cam.x - this.coverAt.x, cam.z - this.coverAt.z) > 2.5) { this.coverAt = { x: cam.x, z: cam.z }; this.grass(focus.x, focus.z, clear); }
  }
}
