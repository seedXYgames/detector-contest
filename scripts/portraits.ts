// Studio fotografico delle miniature: ogni reperto e attrezzo in metallo fisico, con riflessi e materia fotografica in 4K.
// Ogni reperto ha cinque immagini da 1024: il metallo in grigio per ciascun grado di conservazione, che il gioco colora con l'RGB della matricola,
// e sopra le parti che non cambiano colore (gemme, perle, smalti).
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { HDRCubeTexture } from '@babylonjs/core/Materials/Textures/hdrCubeTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Materials/Textures/Loaders/hdrTextureLoader';
import { Geo, mixHex, rgb, type V3 } from '../src/client/geo';
import { sculpt } from '../src/client/metalwork';
import { caddyParts } from '../src/client/caddy';
import { detectorParts } from '../src/client/detectors';
import { batteryParts, markerParts, magnetParts, probeParts, questParts, spadeParts, torchParts } from '../src/client/tools';
import { CADDY_COLORS, DEFAULT_OUTFIT, DETECTORS, DIGGERS, FINDS, MAGNETS, PINPOINTERS } from '../src/shared/catalog';
import { aged } from '../src/shared/finish';
import { hashString } from '../src/shared/rng';
import { Figure } from '../src/client/figure';

const SIZE = 1024, OVER = 2, ALLOWED = 'bake/';
type Kind = 'metal' | 'gem' | 'pearl' | 'matte' | 'leather';

/** Stesse forme del gioco, ma tornite: anelli continui, spigoli smussati, molti più lati. */
class FineGeo extends Geo {
  kinds: Kind[] = []; hexes: number[] = [];
  constructor(seed: number, private kindOf: (hex: number) => Kind) {
    super(seed);
    Object.defineProperty(this, 'jit', { get: () => 0, set: () => { /* la materia viene dalle fotografie */ } });
    const own = this as any, base = own.poly.bind(this), color = own.c3.bind(this);
    let kind: Kind = 'metal', shade = 0;
    own.c3 = (hex: number) => { kind = this.kindOf(hex); shade = hex; return color(hex); };
    own.poly = (pts: V3[], c: V3, hint?: V3) => { const n = this.idx.length; base(pts, c, hint); for (let i = n; i < this.idx.length; i += 3) { this.kinds.push(kind); this.hexes.push(shade); } };
  }
  override cyl(cx: number, cy: number, cz: number, r0: number, r1: number, h: number, hex: number, axis: 'x' | 'y' | 'z' = 'y', segs = this.segs, caps = true): this {
    const from = this.mark, many = segs === 8 || segs >= 16 ? 72 : segs;
    super.cyl(cx, cy, cz, r0, r1, h, hex, axis, many, caps);
    return many === 72 ? this.soften(from) : this;
  }
  override sphere(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, hex: number): this {
    const from = this.mark; super.sphere(cx, cy, cz, rx, ry, rz, hex, 40, 26); return this.soften(from, 0.4);
  }
  override ring(cx: number, cy: number, cz: number, r: number, th: number, hex: number, n = 10, from = 0, to = Math.PI * 2): this {
    const start = this.mark, whole = Math.abs(to - from) > 6.28, m = n <= 8 ? n : Math.ceil((112 * Math.abs(to - from)) / 6.283), k = 18, q = th * 0.56;
    const at = (i: number, j: number): V3 => { const a = from + ((to - from) * i) / m, b = (j / k) * Math.PI * 2, d = r + Math.cos(b) * q; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d, cz + Math.sin(b) * q]; };
    for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) {
      const a = from + ((to - from) * (i + 0.5)) / m, b = ((j + 0.5) / k) * Math.PI * 2;
      this.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), hex, [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]);
    }
    if (!whole) for (const i of [0, m]) { const p = at(i, 0), o = at(i, k / 2); super.sphere((p[0] + o[0]) / 2, (p[1] + o[1]) / 2, cz, q, q, q, hex, 20, 12); }
    return this.soften(start, 0.5);
  }
  /** Scatola con gli spigoli smussati: è lì che il metallo prende la luce. */
  override box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, hex: number): this {
    const S = [sx / 2, sy / 2, sz / 2], b = Math.min(sx, sy, sz) * 0.2, C = [cx, cy, cz];
    const v = (s: number[], axis: number): V3 => C.map((c, i) => c + s[i] * (S[i] - (i === axis ? 0 : b))) as V3;
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, w = (a + 2) % 3;
      for (const d of [-1, 1]) {
        const c = (p: number, q: number) => { const s = [0, 0, 0]; s[a] = d; s[u] = p; s[w] = q; return s; }, n: V3 = [0, 0, 0]; n[a] = d;
        this.quad(v(c(-1, -1), a), v(c(1, -1), a), v(c(1, 1), a), v(c(-1, 1), a), hex, n);
        for (const e of [-1, 1]) { const m: V3 = [0, 0, 0]; m[a] = d; m[u] = e; this.quad(v(c(e, -1), a), v(c(e, 1), a), v(c(e, 1), u), v(c(e, -1), u), hex, m); }
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) this.tri(v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2), hex, [x, y, z]);
    return this;
  }
}

const canvas = document.createElement('canvas');
canvas.width = canvas.height = SIZE * OVER;
document.body.append(canvas);
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: true });
const scene = new Scene(engine);
scene.clearColor.set(0, 0, 0, 0);
scene.environmentTexture = new HDRCubeTexture(ALLOWED + 'studio_small_09.hdr', scene, 256, false, true, false, true);
scene.environmentTexture.rotationY = 1.57;
scene.imageProcessingConfiguration.toneMappingEnabled = true; scene.imageProcessingConfiguration.toneMappingType = 1;
scene.imageProcessingConfiguration.exposure = 1.25; scene.imageProcessingConfiguration.contrast = 1.25;
const cam = new FreeCamera('studio', new Vector3(0, 0, 8), scene);
cam.setTarget(Vector3.Zero()); cam.mode = 1;
const frame = (r: number): void => { cam.orthoLeft = cam.orthoBottom = -r; cam.orthoRight = cam.orthoTop = r; };
const fill = new HemisphericLight('front', new Vector3(0, 0.35, 1), scene); fill.intensity = 0.55; fill.groundColor = new Color3(0.32, 0.3, 0.28); fill.specular = Color3.Black();
const key = new DirectionalLight('sun', new Vector3(-0.49, -0.65, -1), scene); key.intensity = 2.6;
const edge = new DirectionalLight('edge', new Vector3(1, -0.3, 0.2), scene); edge.intensity = 1.6;

const photo = (file: string, scale: number, level = 1): Texture => { const t = new Texture(`${ALLOWED}${file}_4k.jpg`, scene); t.uScale = t.vScale = scale; t.level = level; t.anisotropicFilteringLevel = 8; return t; };
const looks: Record<string, PBRMaterial> = {};
function look(kind: Kind, grade: number): PBRMaterial {
  return (looks[kind + grade] ??= (() => {
    const m = new PBRMaterial(kind + grade, scene);
    m.backFaceCulling = false; m.environmentIntensity = 1.15;
    if (kind === 'metal') {
      m.metallic = [0.4, 0.72, 0.84, 0.9][grade]; m.roughness = [0.6, 0.44, 0.31, 0.2][grade];
      m.bumpTexture = photo('rusty_metal_04_nor_gl', 0.6, [1.5, 0.9, 0.5, 0.22][grade]);
      if (!grade) m.albedoTexture = photo('rusty_metal_04_diff', 0.6, 5.5);
    } else if (kind === 'gem') { m.metallic = 0.55; m.roughness = 0.09; m.clearCoat.isEnabled = true; m.clearCoat.intensity = 1; m.clearCoat.roughness = 0.02; }
    else if (kind === 'pearl') { m.metallic = 0; m.roughness = 0.24; m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.7; }
    else if (kind === 'leather') { m.metallic = 0; m.roughness = 0.52; m.bumpTexture = photo('brown_leather_nor_gl', 0.8, 1.6); m.albedoTexture = photo('brown_leather_diff', 0.8, 5); }
    else { m.metallic = 0; m.roughness = 0.42; m.bumpTexture = photo('leather_white_nor_gl', 1.2, 0.5); }
    return m;
  })());
}
/** Una mesh per materia; le coordinate delle fotografie sono proiettate sulla faccia dominante. */
function develop(g: FineGeo, grade: number, only?: (triangle: number) => boolean): Mesh {
  const root = new Mesh('piece', scene), lin = (v: number) => Math.pow(v, 2.2);
  for (const kind of new Set(g.kinds)) {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    g.kinds.forEach((k, t) => {
      if (k !== kind || (only && !only(t))) return;
      const v = [0, 1, 2].map((q) => g.idx[t * 3 + q]), n = [0, 1, 2].map((a) => Math.abs(v.reduce((s, i) => s + g.nor[i * 3 + a], 0))), a = n.indexOf(Math.max(...n));
      for (const i of v) {
        const p = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]];
        idx.push(pos.length / 3); pos.push(...p); nor.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]);
        col.push(lin(g.col[i * 4]), lin(g.col[i * 4 + 1]), lin(g.col[i * 4 + 2]), 1); uv.push(p[(a + 1) % 3] + 0.5, p[(a + 2) % 3] + 0.5);
      }
    });
    if (!idx.length) continue;
    const m = new Mesh(kind, scene), d = new VertexData();
    d.positions = pos; d.normals = nor; d.colors = col; d.uvs = uv; d.indices = idx; d.applyToMesh(m);
    m.material = look(kind, grade); m.parent = root; m.hasVertexAlpha = false;
  }
  return root;
}
const small = document.createElement('canvas'); small.width = small.height = SIZE;
const paper = small.getContext('2d')!; paper.imageSmoothingQuality = 'high';
async function shoot(): Promise<string> {
  await scene.whenReadyAsync(); scene.render();
  paper.clearRect(0, 0, SIZE, SIZE); paper.drawImage(canvas, 0, 0, SIZE, SIZE);
  return small.toDataURL('image/webp', 0.72);
}
/** Grigio puro con la luminosità mediana portata a `mid`: lì il gioco mette esattamente il colore del pezzo. */
function greyed(mid: number): string {
  const im = paper.getImageData(0, 0, SIZE, SIZE), d = im.data, count = new Uint32Array(256); let n = 0;
  for (let i = 0; i < d.length; i += 4) { d[i] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); if (d[i + 3] > 200) { count[d[i]]++; n++; } }
  let at = 0; for (let sum = 0; at < 255 && (sum += count[at]) < n / 2;) at++;
  const p = Math.log(mid) / Math.log(Math.min(0.95, Math.max(0.05, at / 255)));
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.round(255 * (d[i] / 255) ** p);
  paper.putImageData(im, 0, 0);
  return small.toDataURL('image/webp', 0.78);
}
const sweep = (): void => { for (const m of [...scene.meshes]) m.dispose(false, false); };

const GEMS = new Set([0xe32240, 0x0cc48b, 0x9155ef, 0x11d8ee, 0xff8c16, 0x039997, 0xdf274b, 0x296adf, 0x8c4de0, 0x0b9471, 0x234262]);
/** Il colore dice la materia: il metallo del pezzo e le sue sfumature, le gemme, il resto. */
function matter(tint: number, grade: number): (hex: number) => Kind {
  const c = aged(tint, grade);
  const metal = [c, mixHex(c, 0xfff5cf, [0.15, 0.26, 0.42, 0.61][grade]), mixHex(c, 0x241d2c, 0.67), mixHex(c, 0xffffff, 0.3), 0xffc33e], facets = [...GEMS].map((g) => mixHex(g, 0xffffff, 0.26));
  return (hex) => metal.includes(hex) ? 'metal' : GEMS.has(hex) || facets.includes(hex) ? 'gem' : hex === 0xf4efe2 ? 'pearl' : 'matte';
}
const DULL = new Set([0x1d6b70, 0x24343a, 0x1b2a30, 0xf7ecd2, 0xc7383a, 0x92613c]), SKIN = new Set([0xb5612d, 0x8a4420]);
const gearMatter = (hex: number): Kind => (SKIN.has(hex) ? 'leather' : GEMS.has(hex) ? 'gem' : DULL.has(hex) ? 'matte' : 'metal');

/** Ridisegna con FineGeo le forme che il gioco costruisce con Geo. */
function fine<T>(make: (g: new (seed?: number) => Geo) => T): T { return make(class extends FineGeo { constructor(seed = 1) { super(seed, gearMatter); } } as unknown as new (seed?: number) => Geo); }
const GEAR: Record<string, () => void> = {};
for (const d of DETECTORS) GEAR[d.key] = () => {
  const { shaft, coil } = fine((G) => detectorParts(d.key, G)), a = develop(shaft as FineGeo, 2), b = develop(coil as FineGeo, 2);
  a.rotation.set(0.86, -0.98, 0.12);
  const delta = Vector3.TransformNormal(new Vector3(0, 0, 1), a.computeWorldMatrix(true));
  a.position.copyFrom(delta.scale(-0.4)); b.position.copyFrom(delta.scale(0.6)); b.rotation.set(-0.64, -0.4, 0.35); frame(0.68);
};
const single = (g: Geo, x: number, y: number, z: number, r = 0.5): void => { g.fit(0.48); const m = develop(g as FineGeo, 2); m.rotation.set(x, y, z); frame(r); };
for (const d of DIGGERS) GEAR[d.key] = () => single(fine((G) => spadeParts(d, G)).geo, 0.8, -0.75, 0.2);
for (const d of PINPOINTERS) GEAR[d.key] = () => single(fine((G) => probeParts(d, G)).geo, 0.7, -0.85, 0.1);
for (const d of MAGNETS) GEAR[d.key] = () => single(fine((G) => magnetParts(d, G)), -0.62, 0.5, 0.12);
GEAR.torch = () => single(fine((G) => torchParts(G)), 0.35, 0.75, 0.25);
GEAR.battery = () => single(fine((G) => batteryParts(G)), 0.3, 0.4, -0.2);
GEAR.marker = () => single(fine((G) => markerParts(G)), 0.1, -0.35, 0.08);
GEAR.quest = () => single(fine((G) => questParts(G)), 0.12, -0.36, -0.1, 0.44);
// i dodici caddy: vernice lucida nel loro colore, visti di tre quarti dal muso
CADDY_COLORS.forEach((c, i) => {
  const paint = parseInt(c.color.slice(1), 16), kind = (hex: number): Kind => (hex === paint || hex === 0xfff0c0 ? 'pearl' : hex === 0xb9c0c2 ? 'metal' : 'matte');
  GEAR[`caddy-${i}`] = () => { const g = new FineGeo(3, kind); caddyParts(g, paint); g.fit(0.48); develop(g, 2).rotation.set(0.3, 0.75, 0); frame(0.47); };
});

Object.assign(window, {
  keys: FINDS.map((f) => f.key), gear: Object.keys(GEAR),
  /** Grado 0-3 = metallo da colorare; 4 = parti dal colore fisso, con il metallo davanti già ritagliato. */
  portrait: async (k: string, i: number) => {
    sweep(); frame(0.5);
    const grade = i > 3 ? 2 : i, make = (tint: number) => { const g = new FineGeo(hashString(k), matter(tint, grade)); sculpt(g, k, tint, grade); return g; };
    // due disegni con tinte diverse: ciò che cambia è il metallo da colorare
    const g = make(0x9a9a9a), other = make(0x3a4a5a).hexes, tinted = (t: number) => g.hexes[t] !== other[t];
    g.fit(0.48);
    const metal = develop(g, grade, tinted), turn = (m: Mesh) => { m.rotation.set(0.24, -0.285, 0.092); };
    turn(metal);
    if (i < 4) { await shoot(); return greyed([0.4, 0.45, 0.5, 0.54][grade]); }
    const rest = develop(g, grade, (t) => !tinted(t)); turn(rest);
    const hide = new StandardMaterial('hide', scene); hide.disableColorWrite = true; hide.backFaceCulling = false;
    scene.setRenderingAutoClearDepthStencil(1, false);
    for (const m of metal.getChildMeshes()) m.material = hide;
    for (const m of rest.getChildMeshes()) m.renderingGroupId = 1;
    return shoot();
  },
  tool: async (k: string) => { sweep(); GEAR[k](); return shoot(); },
  lineup: async () => {
    sweep(); engine.setSize(1380, 540); scene.environmentTexture = null; key.intensity = 0.79; edge.intensity = 0.62; new HemisphericLight('sky', new Vector3(0, 1, 1), scene).intensity = 0.63;
    const mat = new StandardMaterial('cloth', scene); mat.specularColor.setAll(0.02);
    cam.position.set(0, 3.8, 8); cam.setTarget(new Vector3(0, 0.64, 0.2));
    cam.orthoLeft = -2.3; cam.orthoBottom = -0.9; cam.orthoRight = 2.3; cam.orthoTop = 0.9;
    for (let i = 0; i < 3; i++) {
      const f = new Figure(scene, mat, () => { /* nessuna ombra */ }), outfit: any = structuredClone(DEFAULT_OUTFIT);
      ['hat', 'top', 'legs', 'boots', 'patch'].forEach((slot, k) => { outfit[slot] = { key: 'wear-' + [['miner', 'rescue', 'sideband', 'mud', 'medic'], ['pilot', 'fisher', 'hunter', 'steel', 'leaf'], ['royal', 'knight', 'armour', 'polar', 'crystal']][i][k], color: [[0, 1, 7, 4, 0], [7, 4, 3, 7, 6], [12, 5, 5, 9, 12]][i][k] }; });
      f.dress({ hair: i, skin: i, build: i, sex: i === 1 ? 'female' : 'male' }, outfit, ['grillo', 'tasso', 'gufo'][i], 'vanga', 'pungiglione');
      f.levels = { detector: i + 7 };
      const x = (1 - i) * 1.45;
      for (let n = 0; n < 6; n++) f.pose(0.1, x, 0, 0, -0.38, 0, 'detector', new Vector3(x - 0.459, 0, 0.704));
    }
    await scene.whenReadyAsync(); scene.render(); scene.render();
    return canvas.toDataURL('image/png');
  },
});
void rgb;
