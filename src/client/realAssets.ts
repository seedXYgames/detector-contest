// Materiali e modelli fotografici (Poly Haven, CC0: vedi CREDITS.md). Si caricano una volta sola, prima del menu,
// e restano in memoria fra una partita e l'altra in una scena d'appoggio che non viene mai disegnata.
import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { RawTexture2DArray } from '@babylonjs/core/Materials/Textures/rawTexture2DArray';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Tools } from '@babylonjs/core/Misc/tools';
import index from './assets/real/models.json';
import town from './assets/town/town.json';
import forest from './assets/forest/forest.json';

const FILES = import.meta.glob(['./assets/real/*.{webp,bin}', './assets/town/*.{webp,bin}', './assets/forest/*.{webp,bin}'], { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const URLS = new Map(Object.entries(FILES).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1), v]));
const url = (f: string): string => URLS.get(f)!;

interface Prim { m: string; v: number; i: number; p: number; n: number; u: number; x: number; u0: number; us: number }
export interface ModelVariant { size: number; dim: number[]; prims: { mat: string; vd: VertexData; tris: number }[] }
export interface MatInfo { c: number[]; a: string; r: number; d: boolean; n: boolean; l?: number }
interface Index { models: Record<string, { s: number; d: number[]; prims: Prim[] }[]>; mats: Record<string, MatInfo> }
/** Natura e arredi di base, poi gli oggetti di villaggio e botteghe. */
const PACKS: [string, Index][] = [['models.bin', index as unknown as Index], ['town.bin', town as unknown as Index], ['forest.bin', forest as unknown as Index]];

/** Strati ripetibili del terreno (g) e degli edifici (b), nell'ordine usato dagli shader. */
export const GROUND = { litter: 0, grass: 1, rock: 2, dirt: 3, cobble: 4, snow: 5 } as const;
export const BUILD = { log: 0, plank: 1, plaster: 2, slate: 3, rust: 4, concrete: 5, floor: 6, tile: 7, stone: 8, cloth: 9, door: 10, brick: 11, ashlar: 12, parquet: 13, trim: 14 } as const;

/** Il servito da tè arriva come campionario: piattini in una fila, tazze nell'altra. Qui si apparecchia: ogni pezzo sul suo piattino, teiera al centro.
 *  [centro x nel modello, dove va, giro del piattino e di ciò che regge]. */
const TEA: [number, number, number, number][] = [[-0.365, -0.06, 0.11, 1.45], [-0.115, 0.21, 0.1, 0.5], [0.135, -0.28, -0.08, 2.2], [0.385, 0.27, -0.13, -0.7]];
function layTea(pos: Float32Array, nor: Float32Array): void {
  for (let i = 0; i < pos.length; i += 3) {
    const [cx, x, z, a] = TEA[pos[i] < -0.24 ? 0 : pos[i] < 0.02 ? 1 : pos[i] < 0.26 ? 2 : 3], plate = pos[i + 2] > 0.04, c = Math.cos(a), s = Math.sin(a);
    const px = pos[i] - cx, pz = pos[i + 2] - (plate ? 0.147 : -0.102), nx = nor[i], nz = nor[i + 2];
    pos[i] = x + px * c + pz * s; pos[i + 2] = z - px * s + pz * c; if (!plate) pos[i + 1] += 0.006;
    nor[i] = nx * c + nz * s; nor[i + 2] = nz * c - nx * s;
  }
}

export class RealAssets {
  readonly vault: Scene;
  readonly tex = new Map<string, Texture>();
  readonly models = new Map<string, ModelVariant[]>();
  readonly mats: Record<string, MatInfo> = Object.assign({}, ...PACKS.map(([, p]) => p.mats));
  ground!: RawTexture2DArray; groundN!: RawTexture2DArray;
  build!: RawTexture2DArray; buildN!: RawTexture2DArray;
  private constructor(readonly engine: Engine) { this.vault = new Scene(engine, { virtual: true }); }

  static async load(engine: Engine): Promise<RealAssets> {
    const a = new RealAssets(engine);
    const singles = [...URLS.keys()].filter((k) => k.endsWith('.webp')).map((k) => k.slice(0, -5)).filter((k) => !/^[gb]\d+(_n)?$/.test(k));
    const jobs: Promise<unknown>[] = [
      ...singles.map((k) => a.single(k)),
      a.layers('g', 6, 1024, '').then((t) => { a.ground = t; }), a.layers('g', 6, 1024, '_n').then((t) => { a.groundN = t; }),
      a.layers('b', 15, 512, '').then((t) => { a.build = t; }), a.layers('b', 15, 512, '_n').then((t) => { a.buildN = t; }),
      ...PACKS.map(([bin, pack]) => Tools.LoadFileAsync(url(bin), true).then((b) => a.unpack(pack, b))),
    ];
    await Promise.all(jobs);
    return a;
  }

  /** Una texture che non arriva non ferma il gioco: al suo posto un grigio neutro. */
  private single(name: string): Promise<void> {
    return new Promise((ok) => {
      const t = new Texture(url(name + '.webp'), this.vault, false, true, Texture.TRILINEAR_SAMPLINGMODE, () => ok(), () => {
        this.tex.set(name, RawTexture.CreateRGBATexture(new Uint8Array(name.endsWith('_n') ? [128, 128, 255, 255] : [96, 96, 88, 255]), 1, 1, this.vault, false, false) as Texture); ok();
      });
      t.anisotropicFilteringLevel = 8;
      this.tex.set(name, t);
    });
  }

  private async layers(prefix: string, n: number, size: number, suffix: string): Promise<RawTexture2DArray> {
    const data = new Uint8Array(size * size * 4 * n);
    await Promise.all(Array.from({ length: n }, async (_, k) => {
      const im = new Image();
      im.src = url(`${prefix}${k}${suffix}.webp`);
      try { await im.decode(); } catch { data.fill(128, k * size * size * 4, (k + 1) * size * size * 4); return; }
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!;
      g.translate(0, size); g.scale(1, -1); g.drawImage(im, 0, 0, size, size);
      data.set(g.getImageData(0, 0, size, size).data, k * size * size * 4);
    }));
    const t = RawTexture2DArray.CreateRGBATexture(data, size, size, n, this.vault, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
    return t;
  }

  private unpack(pack: Index, b: ArrayBuffer): void {
    for (const [name, vs] of Object.entries(pack.models)) this.models.set(name, vs.map((v) => ({
      size: v.s, dim: v.d, prims: v.prims.map((p) => {
        const q = new Int16Array(b, p.p, p.v * 3), n = new Int8Array(b, p.n, p.v * 4), u = new Uint16Array(b, p.u, p.v * 2);
        const vd = new VertexData(), pos = new Float32Array(p.v * 3), nor = new Float32Array(p.v * 3), uv = new Float32Array(p.v * 2);
        for (let i = 0; i < p.v; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = (q[i * 3 + k] / 32767) * v.s; nor[i * 3 + k] = n[i * 4 + k] / 127; }
        if (name === 'tea_set_01') layTea(pos, nor);
        for (let i = 0; i < p.v * 2; i++) uv[i] = p.u0 + (u[i] / 65535) * p.us;
        vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = new Uint32Array(new Uint16Array(b, p.x, p.i));
        return { mat: p.m, vd, tris: p.i / 3 };
      }),
    })));
  }
}

let shared: RealAssets | null = null;
export const setRealAssets = (a: RealAssets): void => { shared = a; };
export function realAssets(): RealAssets { if (!shared) throw new Error('materiali non ancora caricati'); return shared; }
