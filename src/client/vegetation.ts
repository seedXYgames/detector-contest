// Bosco e sottobosco. Vicino, alberi interi con fronde fotografiche; lontano, quadri ripresi dagli stessi individui.
// Tronchi e massi stanno esattamente dove li mette la mappa condivisa: sono ostacoli. Tutto il resto (erba, felci, getti) è solo
// decorazione che si attraversa, nasce a riquadri ed è sempre uguale per lo stesso seme.
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { HALLS, hallGap, heightAt, logEnds, pathAt, shoreAt, STATION, VILLAGE_R, type World } from '../shared/world';
import { hash3, mix, sstep } from './envMath';
import { writeMatrix } from './geo';
import { ImpostorPlugin, kindOf, toVertexData, treeKit } from './impostors';
import { airy, FoliagePlugin, MeadowPlugin, RockPlugin, swap, tufts } from './matter';
import { modelMaterial } from './props';
import { LOOKS, type Look } from './quality';
import { realAssets } from './realAssets';
import { paintAt, woodAt, type C3 } from './terrain';
<<<<<<< HEAD
import { growBush, growGrass, growMeadow, INDIVIDUALS, SPECIES } from './treeGen';
=======
import { FUNGI, growBranchlet, growCone, growCyclamen, growFungus, growShelves } from './forestFloor';
import { growBush, growGrass, INDIVIDUALS, SPECIES } from './treeGen';
>>>>>>> origin/main
import { embossed } from './relief';

/** Gruppo di istanze che si riempie quando il giocatore si sposta. */
class Pool {
  readonly mesh: Mesh;
  private mats = new Float32Array(16 * 64); private cols = new Float32Array(4 * 64); private cap = 64; n = 0;
  constructor(scene: Scene, name: string, vd: VertexData, material: StandardMaterial, readonly shadow: boolean) {
    const m = (this.mesh = new Mesh(name, scene));
    vd.applyToMesh(m); m.material = material; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = true; m.hasVertexAlpha = false;
    this.bind(); m.setEnabled(false);
  }
  private bind(): void { this.mesh.thinInstanceSetBuffer('matrix', this.mats, 16, false); this.mesh.thinInstanceSetBuffer('color', this.cols, 4, false); }
  /** `dx`, `dz`: spostamento, per matrici scritte rispetto a un riquadro. */
  add(src: Float32Array, i: number, col: Float32Array, dx = 0, dz = 0): void {
    if (this.n === this.cap) {
      const a = new Float32Array(this.cap * 32), b = new Float32Array(this.cap * 8);
      a.set(this.mats); b.set(this.cols); this.mats = a; this.cols = b; this.cap *= 2; this.bind();
    }
    const o = this.n * 16, s = i * 16, q = this.n * 4, t = i * 4;
    for (let k = 0; k < 16; k++) this.mats[o + k] = src[s + k];
    this.mats[o + 12] += dx; this.mats[o + 14] += dz;
    for (let k = 0; k < 4; k++) this.cols[q + k] = col[t + k];
    this.n++;
  }
  flush(): void {
    this.mesh.setEnabled(this.n > 0); this.mesh.thinInstanceCount = this.n;
    if (this.n) { this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('color'); }
  }
}
/** Piante di un tipo su tutta la mappa: matrici, tinte e gruppo di appartenenza. */
interface Stand { m: Float32Array; c: Float32Array; kind: Uint8Array; cells: number[][]; pools: Pool[] }
interface Tile { mats: Float32Array[]; cols: Float32Array[] }
const TILE = 16, CHUNK = 88;
/** Entro quanti metri il prato è disegnato dal gruppo che lascia libere le buche. */
const TUFTS = 24;

export class Vegetation {
  private meadow: StandardMaterial; private tufts: Pool; private meadows: { x: number; z: number; m: Float32Array; c: Float32Array }[] = [];
  private treeMat: StandardMaterial; private farMat: StandardMaterial;
  private wetMats: StandardMaterial[] = [];
  private fades: { p: FoliagePlugin; reach: 'plants' | 'grass' | 'near' }[] = [];
  private treePools: Pool[] = []; private rockPools: Pool[] = []; private stumps: Pool[] = []; private bushes: Pool[] = [];
  private scatter: Pool[] = []; private logPools: Pool[] = [];
  /** Primo gruppo del sottobosco minuto fra quelli di `scatter`. */
  private floor = 0;
  private trees!: Stand; private stones!: Stand; private shoots!: Stand; private logs!: Stand;
  private far: Mesh[] = [];
  private tiles = new Map<number, Tile>();
  private world: World | null = null; private side = 0;
  private at = { x: 1e9, z: 1e9 };
  private look: Look = LOOKS.high;
  private rockVars;

  constructor(private scene: Scene, cast: (m: Mesh) => void) {
    const A = realAssets(), kit = treeKit();
    const skin = (m: StandardMaterial, tex: string, cut = 0.36) => { const t = A.tex.get(tex)!, n = A.tex.get(`${tex}_n`); t.hasAlpha = true; m.diffuseTexture = t; if (n) { m.bumpTexture = n; embossed(m); } m.backFaceCulling = false; m.twoSidedLighting = false; m.alphaCutOff = cut; this.wetMats.push(m); return m; };
    // rami e tronchi fra telecamera e personaggio si diradano: non coprono mai la vista
    this.treeMat = skin(airy('trees', scene, 0.35, 0.0085), 'tree'); new FoliagePlugin(this.treeMat, 3.7, true, true, true);
    const bushMat = skin(airy('bushes', scene, 0.5, 0.07), 'tree'); this.fades.push({ p: new FoliagePlugin(bushMat, 2.2, true, true), reach: 'near' });
    this.farMat = airy('far-trees', scene, 0.45); this.farMat.diffuseTexture = kit.atlas; this.farMat.alphaCutOff = 0.3; this.farMat.backFaceCulling = false; new ImpostorPlugin(this.farMat);
    const pool = (name: string, vd: VertexData, m: StandardMaterial, shadow: boolean) => { const p = new Pool(scene, name, vd, m, shadow); if (shadow) cast(p.mesh); return p; };
    const solid = (name: string, rock = false) => { const fresh = !this.wetMats.includes(modelMaterial(scene, name, 0, 0.3)), m = modelMaterial(scene, name, 0, 0.3); if (fresh) { new FoliagePlugin(m, 2.4, false, false); if (rock) new RockPlugin(m); this.wetMats.push(m); } return m; };
    for (let k = 0; k < SPECIES * INDIVIDUALS; k++) this.treePools.push(pool(`tree${k}`, kit.shapes[k], this.treeMat, true));
    this.rockVars = [...A.models.get('rock_moss_set_01')!, ...A.models.get('rock_moss_set_02')!, ...A.models.get('namaqualand_boulder_02')!].filter((v) => v.dim[1] > 0.3 * v.size && Math.min(v.dim[0], v.dim[2]) > 0.55 * v.size);
    this.rockVars.forEach((v, i) => this.rockPools.push(pool(`rock${i}`, v.prims[0].vd, solid(v.prims[0].mat, true), true)));
    for (const n of ['tree_stump_01', 'tree_stump_02']) { const p = A.models.get(n)![0].prims[0]; this.stumps.push(pool(n, p.vd, solid(p.mat), true)); }
    for (const n of ['dead_tree_trunk', 'dead_tree_trunk_02', 'root_cluster_01']) { const p = A.models.get(n)![0].prims[0]; const m = solid(p.mat, true); if (n === 'root_cluster_01') /* zolla: il retro è un guscio aperto */ m.backFaceCulling = false; this.logPools.push(pool(n, p.vd, m, true)); }
    for (let k = 0; k < 3; k++) this.bushes.push(pool(`bush${k}`, toVertexData(growBush(k)), bushMat, true));
    // sottobosco: l'ordine dei tipi è quello di `tile`
    this.meadow = skin(airy('meadow',scene,0.75,0.08),'grass',0.19);
    new FoliagePlugin(this.meadow, 0.8, false, false); new MeadowPlugin(this.meadow);
    // gli stessi ciuffi attorno al giocatore, dove buche e zolle vanno tenute sgombre
    const close = skin(airy('meadow-near', scene, 0.75, 0.08), 'grass', 0.19); new FoliagePlugin(close, 0.8, false, false); this.tufts = pool('tufts', toVertexData(growMeadow()), close, false);
    const grass = skin(airy('grass', scene, 0.75, 0.2), 'grass'); this.fades.push({ p: new FoliagePlugin(grass, 0.8, false, false), reach: 'grass' });
    for (let k = 0; k < 2; k++) this.scatter.push(pool(`grass${k}`, toVertexData(growGrass(k)), grass, false));
    for (const [name, n, sway] of [['fern_02', 4, 0.16], ['shrub_03', 4, 0.12], ['nettle_plant', 3, 0.14]] as const) {
      const m = modelMaterial(scene, name, sway, 0.6); this.wetMats.push(m); this.fades.push({ p: new FoliagePlugin(m, 1.6, false, true), reach: 'plants' });
      for (const v of A.models.get(name)!.slice(0, n)) this.scatter.push(pool(`${name}-${this.scatter.length}`, v.prims[0].vd, m, false));
    }
    // sottobosco minuto: funghi, pigne, ciclamini e rami secchi. Pochi triangoli, niente ombre, sfuma con le felci
    this.floor = this.scatter.length;
    const small = airy('forest-floor', scene); this.wetMats.push(small); this.fades.push({ p: new FoliagePlugin(small, 1.2, false, false), reach: 'plants' });
    for (let k = 0; k < FUNGI; k++) this.scatter.push(pool(`fungus${k}`, toVertexData(growFungus(k)), small, false));
    for (const [n, a] of [['shelves', growShelves()], ['cone', growCone()], ['cyclamen', growCyclamen()], ['twig', growBranchlet()]] as const) this.scatter.push(pool(n, toVertexData(a), small, false));
    const twigs = modelMaterial(scene, 'dry_branches_medium_01', 0, 0.3); this.wetMats.push(twigs); this.fades.push({ p: new FoliagePlugin(twigs, 1.2, false, false), reach: 'plants' });
    for (const v of A.models.get('dry_branches_medium_01')!) this.scatter.push(pool(`branch${this.scatter.length}`, v.prims[0].vd, twigs, false));
  }
  setLook(l: Look): void { this.look = l; for (const f of this.fades) f.p.end = f.reach === 'near' ? l.near : l[f.reach]; this.refresh(); }
  refresh(): void { this.at.x = 1e9; }
  setWet(wet: number): void { const s = mix(0.02, 0.16, wet); for (const m of [...this.wetMats, this.farMat]) { m.specularColor.set(s, s, s); m.specularPower = mix(20, 48, wet); } }

  private cell(x: number, z: number): number { const g = this.world!.grid, c = (v: number) => Math.max(0, Math.min(this.side - 1, Math.floor((v + g) / CHUNK))); return c(z) * this.side + c(x); }
  private stand(n: number, pools: Pool[]): Stand { return { m: new Float32Array(n * 16), c: new Float32Array(n * 4).fill(1), kind: new Uint8Array(n), cells: Array.from({ length: this.side ** 2 }, () => []), pools }; }

  load(w: World): void {
    this.world = w; this.side = Math.ceil((w.grid * 2) / CHUNK); this.tiles.clear(); this.refresh();
    for (const m of this.far) m.dispose();
    this.far = []; this.meadows = [];
    const cards = toVertexData(growMeadow());
    for (let i=-w.grid;i<w.grid;i+=CHUNK) for (let j=-w.grid;j<w.grid;j+=CHUNK) {
      const ms:number[]=[], cs:number[]=[], tmp=new Float32Array(16);
      // pendenza ogni 4 m: i ciuffi seguono il terreno anche ai lati, senza restare sospesi
      const n=CHUNK/4+1, hs=Float32Array.from({length:n*n},(_,q)=>heightAt(w,i+(q%n)*4,j+Math.floor(q/n)*4));
      for (let a=i;a<i+CHUNK;a+=2) for (let b=j;b<j+CHUNK;b+=2) {
        const x=a+hash3(a,b,32)*2,z=b+hash3(a,b,36)*2;
        if (Math.max(Math.abs(x),Math.abs(z))>w.grid-2 || Math.hypot(x,z)<VILLAGE_R || (!w.arena && hallGap(x,z)<0.6) || pathAt(w,x,z)<1.6 || shoreAt(w,x,z)<0.7) continue;
        const tint=paintAt(w,Math.round(x),Math.round(z));
        if (hash3(a,b,31)>0.53+0.41*tint[3]-0.4*tint[4]) continue;
        const s=0.81+0.66*hash3(a,b,13);
        writeMatrix(tmp,0,x-i,heightAt(w,x,z),z-j,hash3(a,b,24)*6.28,s*1.14,s,s*1.14);
        const q=Math.min(n-2,Math.floor((x-i)/4))+Math.min(n-2,Math.floor((z-j)/4))*n, gx=(hs[q+1]-hs[q])/4, gz=(hs[q+n]-hs[q])/4;
        tmp[1]=gx*tmp[0]+gz*tmp[2]; tmp[9]=gx*tmp[8]+gz*tmp[10];
        ms.push(...tmp); cs.push(3.4*tint[0],3.7*tint[1],3.2*tint[2],1);
      }
      if (!ms.length) continue;
      this.meadows.push({ x: i, z: j, m: new Float32Array(ms), c: new Float32Array(cs) });
      const mesh=new Mesh('meadow',this.scene);
      cards.applyToMesh(mesh); mesh.material=this.meadow; mesh.isPickable=false; mesh.receiveShadows=true; mesh.hasVertexAlpha=false;
      mesh.thinInstanceSetBuffer('matrix',new Float32Array(ms),16,true);
      mesh.thinInstanceSetBuffer('color',new Float32Array(cs),4,true);
      mesh.position.set(i,0,j); mesh.freezeWorldMatrix(); this.far.push(mesh);
    }
    // ---- alberi: posto, taglia e specie dalla mappa; età, altezza, inclinazione e tinta dal numero dell'albero
    const T = (this.trees = this.stand(w.trees.length, []));
    const width = (s: number, k: number) => s * (w.arena ? 1 : 1.27 + 0.32 * hash3(k, 25, 17));
    const shoots: { x: number; z: number; k: number }[] = [];
    w.trees.forEach((t, k) => {
      const age = hash3(k, 7, 17), ind = age < 0.42 ? 0 : age < 0.72 ? 1 : 2, canopy = width(t.s, k), hs = t.s * (0.82 + 0.42 * hash3(k, 3, 17)) * (w.arena ? 1 : 1.22), la = hash3(k, 8, 17) * 6.28, ll = hash3(k, 9, 17) ** 4 * (t.variant === 5 ? 0.18 : 0.08);
      T.kind[k] = kindOf(t.variant, ind); T.cells[this.cell(t.x, t.z)].push(k);
      writeMatrix(T.m, k * 16, t.x, heightAt(w, t.x, t.z), t.z, t.rot, canopy, hs, canopy, Math.cos(la) * ll, Math.sin(la) * ll);
      const b = 1.55 * (0.8 + 0.4 * hash3(k, 1, 17)), q = (hash3(k, 2, 17) - 0.45) * 0.26;
      T.c.set([b * (1 + q), b, b * (1 - q), 1], k * 4);
      // getti bassi al piede di qualche tronco, dove comunque non si scava
      if (hash3(k, 4, 17) < 0.3) { const a = hash3(k, 5, 17) * 6.28; shoots.push({ x: t.x + Math.cos(a) * 0.3, z: t.z + Math.sin(a) * 0.3, k }); }
    });
    // ---- massi e ceppi: stesso ingombro dell'ostacolo
    const R = (this.stones = this.stand(w.rocks.length, [...this.rockPools, ...this.stumps]));
    w.rocks.forEach((t, k) => {
      const y = heightAt(w, t.x, t.z), stump = t.s < 0.75 && woodAt(w, t.x, t.z) > 0.3 && hash3(k, 11, 3) < 0.5, b = 1.5 * (0.85 + 0.3 * hash3(k, 5, 3));
      R.cells[this.cell(t.x, t.z)].push(k); R.c.set([b, b, b, 1], k * 4);
      if (stump) { const c = (2 * t.s) / 1.5; R.kind[k] = this.rockPools.length + (k % 2); writeMatrix(R.m, k * 16, t.x, y - 0.05, t.z, t.rot, c, c * 1.25, c); return; }
      const i = k % this.rockVars.length, v = this.rockVars[i], c = (2 * t.s) / Math.max(v.dim[0], v.dim[2]);
      R.kind[k] = i; writeMatrix(R.m, k * 16, t.x, y - 0.1 * t.s, t.z, t.rot, c, c * (0.95 + 0.35 * hash3(k, 6, 3)), c);
    });
    // ---- tronchi caduti e ceppaie: stesso ingombro dell'ostacolo, coricati sul pendio
    const L = (this.logs = this.stand(w.logs.length, this.logPools)), sink = [0.03, 0.3, 0.07];
    w.logs.forEach((l, k) => {
      const [a, e] = logEnds(l), ya = heightAt(w, a.x, a.z), ye = heightAt(w, e.x, e.z), b = 1.5 * (0.75 + 0.35 * hash3(k, 5, 9));
      L.kind[k] = l.kind; L.cells[this.cell(l.x, l.z)].push(k); L.c.set([b, b, b, 1], k * 4);
      writeMatrix(L.m, k * 16, l.x, (ya + ye) / 2 - sink[l.kind] * l.thick, l.z, l.rot, l.s, l.thick, l.thick);
      L.m[k * 16 + 1] = ((ye - ya) / (2 * l.half)) * l.s;
    });
    if (!w.arena) {
      for (let i=-w.grid;i<w.grid;i+=4) for (let j=-w.grid;j<w.grid;j+=4) {
        const x=i+hash3(i,j,912)*4, z=j+hash3(i,j,913)*4;
        const patch=0.5+0.5*Math.sin(0.18*x+Math.sin(z*0.13)*2)*Math.cos(0.16*z+Math.sin(x*0.07));
        if (hash3(i,j,914)>patch*patch*(0.6+woodAt(w,x,z)) || Math.hypot(x,z)<32) continue;
        for (let n=0;n<3;n++) {
          const k=w.trees.length+((i+w.grid)*w.grid*2+j+w.grid)*3+n;
          const u=x+3.4*(hash3(k,1,16)-0.5), v=z+3.4*(hash3(k,2,16)-0.5);
          if (pathAt(w,u,v)>1.85 && shoreAt(w,u,v)>0.45 && !w.sites.some(o=>Math.hypot(u-o.x,v-o.z)<6)) shoots.push({x:u,z:v,k});
        }
      }
    }
    const B = (this.shoots = this.stand(shoots.length, this.bushes));
    shoots.forEach(({ x, z, k }, i) => {
      const s = 0.5 + 0.74 * hash3(k, 6, 17), b = 1.5 * (0.75 + 0.4 * hash3(k, 10, 17));
      B.kind[i] = Math.floor(hash3(k, 12, 17) * 3); B.cells[this.cell(x, z)].push(i);
      writeMatrix(B.m, i * 16, x, heightAt(w, x, z) - 0.04, z, hash3(k, 13, 17) * 6.28, s, s, s); B.c.set([b, b, b * 0.9, 1], i * 4);
    });
    // ---- lontano: un quadro per albero, a riquadri che la telecamera può scartare
    const quad = new VertexData(), cells = treeKit().cells;
    quad.positions = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]; quad.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; quad.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; quad.indices = [0, 1, 2, 0, 2, 3];
    T.cells.forEach((l, ci) => {
      if (!l.length) return;
      const n = l.length, X = (ci % this.side + 0.5) * CHUNK - w.grid, Z = (Math.floor(ci / this.side) + 0.5) * CHUNK - w.grid, m = new Float32Array(n * 16), c = new Float32Array(n * 4), imp = new Float32Array(n * 4), size = new Float32Array(n * 2);
      let lo = Infinity, hi = -Infinity;
      l.forEach((k, i) => {
        const t = w.trees[k], y = T.m[k * 16 + 13], e = cells[T.kind[k]];
        lo = Math.min(lo, y); hi = Math.max(hi, y);
        writeMatrix(m, i * 16, t.x - X, y, t.z - Z, 0, 1, 1, 1); imp.set([e.u, e.v, e.w, e.h], i * 4);
        size[i * 2] = e.half * width(t.s, k) * (hash3(k, 4, 19) < 0.5 ? -1 : 1); size[i * 2 + 1] = e.tall * T.m[k * 16 + 5];
        c.set(T.c.subarray(k * 4, k * 4 + 4), i * 4);
      });
      const mesh = new Mesh('far', this.scene), h = CHUNK / 2 + 6;
      quad.applyToMesh(mesh); mesh.material = this.farMat; mesh.isPickable = false; mesh.hasVertexAlpha = false;
      mesh.thinInstanceSetBuffer('matrix', m, 16, true); mesh.thinInstanceSetBuffer('color', c, 4, true); mesh.thinInstanceSetBuffer('imp', imp, 4, true); mesh.thinInstanceSetBuffer('impSize', size, 2, true);
      mesh.position.set(X, 0, Z); mesh.setBoundingInfo(new BoundingInfo(new Vector3(-h, lo - 1, -h), new Vector3(h, hi + 24, h))); mesh.freezeWorldMatrix();
      this.far.push(mesh);
    });
  }

  /** Sottobosco di un riquadro: dipende solo dalla mappa, mai da dove si arriva. */
  private tile(ti: number, tj: number): Tile {
    const key = (ti + 512) * 1024 + tj + 512, hit = this.tiles.get(key);
    if (hit) return hit;
    const w = this.world!, mats: number[][] = this.scatter.map(() => []), cols: number[][] = this.scatter.map(() => []), tmp = new Float32Array(16);
    const free = (x: number, z: number, pad: number) => Math.max(Math.abs(x), Math.abs(z)) < w.half + 24 && pathAt(w, x, z) > 0.8 + pad && shoreAt(w, x, z) > 0.3 + pad * 0.5
      && (w.arena || (Math.hypot(x, z) > VILLAGE_R - 9 + 6 * pad && !(x > STATION.x0 - 2 && x < STATION.x1 + 5 && z > 0 && z < STATION.z1 + 2)))
      && (w.arena || !HALLS.some((b) => x > b.x0 - 0.45 && x < b.x1 + 0.45 && z > b.z0 - 0.45 && z < b.z1 + 0.45))
      && !w.colliders.some((b) => x > b.x0 - 0.25 && x < b.x1 + 0.25 && z > b.z0 - 0.25 && z < b.z1 + 0.25) && !w.sites.some((o) => Math.hypot(o.x - x, o.z - z) < 4.5 + pad);
    const put = (kind: number, x: number, z: number, rot: number, s: number, t: C3) => { writeMatrix(tmp, 0, x, heightAt(w, x, z) - 0.03, z, rot, s, s, s); mats[kind].push(...tmp); cols[kind].push(t[0], t[1], t[2], 1); };
    const grid = (size: number, salt: number, fn: (i: number, j: number, x: number, z: number, h: number, wood: number) => void) => {
      const n = Math.round(TILE / size);
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const i = ti * n + a, j = tj * n + b, x = ti * TILE + (a + 0.1 + 0.8 * hash3(i, j, salt + 1)) * size, z = tj * TILE + (b + 0.1 + 0.8 * hash3(i, j, salt + 2)) * size;
        fn(i, j, x, z, hash3(i, j, salt), woodAt(w, x, z));
      }
    };
    // erba: folta nelle radure, a ciuffi radi nel folto. Resta bassa: la piastra e le buche si devono vedere
    grid(2 / 3, 7001, (i, j, x, z, h, wood) => {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.19 + Math.sin(z * 0.13) * 2) * Math.sin(z * 0.17 + 1.3);
      if (h > mix(0.97, 0.43, sstep(0.3, 0.75, wood)) * (0.58 + 0.52 * patch) || !free(x, z, 0)) return;
      const g = paintAt(w, Math.round(x), Math.round(z)), t = (0.85 + 0.3 * hash3(i, j, 7006)) * 3.9, dry = 0.12 * hash3(i, j, 7007);
      if (g[5] > 0.2 || (g[4] > 0.75 && h > 0.2)) return;
      put(hash3(i, j, 7008) < 0.5 ? 0 : 1, x, z, hash3(i, j, 7005) * 6.28, 0.39 + 0.38 * hash3(i, j, 7004), [t * mix(g[1] * 0.72, g[0] * 0.85, 0.5) * (1 + dry), t * g[1], t * mix(g[1] * 0.6, g[2], 0.6)]);
    });
    // felci e piante basse: a gruppi, più felci all'ombra
    grid(2, 7101, (i, j, x, z, h, wood) => {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.11 + 2 + Math.sin(z * 0.09) * 2.4) * Math.sin(z * 0.12);
      if (h > (0.11 + 0.19 * wood + 0.43 * patch * patch) || !free(x, z, 0.5)) return;
      const u = hash3(i, j, 7103), t = 1.6 * (0.8 + 0.35 * hash3(i, j, 7104)), q = hash3(i, j, 7105), k = u < 0.48 + 0.32 * wood ? 2 + Math.floor(q * 4) : u < 0.88 ? 6 + Math.floor(q * 4) : 10 + Math.floor(q * 3);
      put(k, x, z, hash3(i, j, 7106) * 6.28, (k < 6 ? 0.86 : k < 10 ? 1.0 : 2.2) * (0.75 + 0.6 * hash3(i, j, 7107)), [t * 1.05, t, t * 0.85]);
    });
    this.litter(ti, tj, w, free, put, grid);
    const tile = { mats: mats.map((m) => new Float32Array(m)), cols: cols.map((c) => new Float32Array(c)) };
    if (this.tiles.size > 600) this.tiles.delete(this.tiles.keys().next().value!);
    this.tiles.set(key, tile);
    return tile;
  }

  /** Funghi, pigne, ciclamini e rami secchi di un riquadro; attorno ai tronchi caduti crescono più fitti. */
  private litter(ti: number, tj: number, w: World, free: (x: number, z: number, pad: number) => boolean, put: (kind: number, x: number, z: number, rot: number, s: number, t: C3) => void,
    grid: (size: number, salt: number, fn: (i: number, j: number, x: number, z: number, h: number, wood: number) => void) => void): void {
    if (w.arena) return;
    const F = this.floor, SHELVES = F + FUNGI, CONE = SHELVES + 1, CYCLAMEN = SHELVES + 2, TWIG = SHELVES + 3, BRANCH = SHELVES + 4, HONEY = F + 5;
    const near = w.logs.filter((l) => Math.abs(l.x - (ti + 0.5) * TILE) < TILE / 2 + 4 && Math.abs(l.z - (tj + 0.5) * TILE) < TILE / 2 + 4);
    const open = (x: number, z: number) => free(x, z, 0.6) && !near.some((l) => { const c = Math.cos(l.rot), s = -Math.sin(l.rot), u = (x - l.x) * c + (z - l.z) * s; return Math.abs(u) < l.half + l.r + 0.2 && Math.abs((z - l.z) * c - (x - l.x) * s) < l.r + 0.2; });
    const tone = (i: number, j: number, n: number): C3 => { const b = 1.12 * (0.84 + 0.32 * hash3(i, j, n)), q = 0.1 * (hash3(i, j, n + 1) - 0.5); return [b * (1 + q), b, b * (1 - q)]; };
    // funghi: ogni specie forma piccole colonie, sparse nel bosco e rare nelle radure
    grid(4, 7201, (i, j, x, z, h, wood) => {
      if (h > 0.025 + 0.15 * sstep(0.2, 0.6, wood) || !open(x, z)) return;
      const kind = F + Math.floor(hash3(i, j, 7204) * FUNGI), n = 1 + Math.floor(hash3(i, j, 7205) * 2.6);
      for (let k = 0; k < n; k++) {
        const a = hash3(i, j, 7210 + k) * 6.28, d = k ? 0.45 + 0.7 * hash3(i, j, 7220 + k) : 0, u = x + Math.cos(a) * d, v = z + Math.sin(a) * d;
        if (!k || open(u, v)) put(kind, u, v, a, 0.75 + 0.6 * hash3(i, j, 7230 + k), tone(i, j, 7240 + k * 2));
      }
    });
    grid(2, 7301, (i, j, x, z, h, wood) => { if (h < 0.13 * sstep(0.25, 0.6, wood) && open(x, z)) put(hash3(i, j, 7304) < 0.6 ? CONE : TWIG, x, z, hash3(i, j, 7305) * 6.28, 0.8 + 0.5 * hash3(i, j, 7306), tone(i, j, 7307)); });
    grid(4, 7401, (i, j, x, z, h, wood) => { if (h < 0.1 * sstep(0.2, 0.55, wood) && open(x, z)) put(BRANCH + Math.floor(hash3(i, j, 7404) * 3), x, z, hash3(i, j, 7405) * 6.28, 1.1 + 0.9 * hash3(i, j, 7406), [1.5, 1.5, 1.5]); });
    // ciclamini: a chiazze, dove l'ombra si apre
    grid(2, 7501, (i, j, x, z, h, wood) => { const p = 0.5 + 0.5 * Math.sin(x * 0.07 + 1.1) * Math.sin(z * 0.083 + 4 + Math.sin(x * 0.05)); if (h < 0.5 * sstep(0.8, 1, p) * sstep(0.15, 0.4, wood) && open(x, z)) put(CYCLAMEN, x, z, hash3(i, j, 7504) * 6.28, 0.8 + 0.5 * hash3(i, j, 7505), tone(i, j, 7506)); });
    for (const l of near) {
      if (Math.floor(l.x / TILE) !== ti || Math.floor(l.z / TILE) !== tj) continue;
      const a = Math.round(l.x * 10), b = Math.round(l.z * 10), c = Math.cos(l.rot), s = -Math.sin(l.rot);
      for (let k = 0; k < 4; k++) {
        const u = (hash3(a, b, 7601 + k) - 0.5) * 1.7 * l.half, side = hash3(a, b, 7611 + k) < 0.5 ? -1 : 1, q = hash3(a, b, 7621 + k), shelf = l.kind === 0 && q < 0.5;
        if (q > 0.8) continue;
        const d = side * (shelf ? l.r * 0.86 : l.r + 0.22), x = l.x + c * u - s * d, z = l.z + s * u + c * d;
        if (!shelf && !free(x, z, 0.4)) continue;
        // le mensole guardano verso l'esterno del tronco
        put(shelf ? SHELVES : q < 0.68 ? HONEY : F + Math.floor(hash3(a, b, 7631 + k) * FUNGI), x, z, side > 0 ? l.rot - Math.PI / 2 : l.rot + Math.PI / 2, shelf ? l.r * 3.2 : 0.8 + 0.4 * hash3(a, b, 7641 + k), tone(a, b, 7651 + k * 2));
      }
    }
  }

  /** Riempie i gruppi attorno al giocatore. `clear` = punto da tenere sgombro (buche e zolle). */
  update(x: number, z: number, cam: Vector3, clear: (x: number, z: number) => boolean): void {
    swap.eyeX = cam.x; swap.eyeZ = cam.z; swap.x = x; swap.z = z; swap.r = this.look.near; swap.band = this.look.near * 0.22;
    if (!this.world || Math.hypot(x - this.at.x, z - this.at.z) < 4) return;
    this.at = { x, z };
    const L = this.look, reach = L.near;
    const pools = [...this.treePools, this.tufts, ...this.rockPools, ...this.stumps, ...this.logPools, ...this.bushes, ...this.scatter];
    for (const p of pools) p.n = 0;
    const g = this.world.grid;
    const each = (s: Stand, R: number, fn: (k: number, d: number) => void) => {
      const c = (v: number) => Math.max(0, Math.min(this.side - 1, Math.floor((v + g) / CHUNK)));
      for (let j = c(z - R); j <= c(z + R); j++) for (let i = c(x - R); i <= c(x + R); i++) for (const k of s.cells[j * this.side + i]) { const d = Math.hypot(s.m[k * 16 + 12] - x, s.m[k * 16 + 14] - z); if (d < R) fn(k, d); }
    };
    const T = this.trees, R = this.stones, B = this.shoots;
    // 10 m in più del necessario: fra un aggiornamento e l'altro si cammina, e la chioma sporge dal tronco
    each(T, reach + 10, (k) => this.treePools[T.kind[k]].add(T.m, k, T.c));
    // un masso è un ostacolo: si vede da più lontano dell'erba
    each(R, Math.max(reach, 190), (k) => R.pools[R.kind[k]].add(R.m, k, R.c));
    each(this.logs, Math.max(reach, 190), (k) => this.logPools[this.logs.kind[k]].add(this.logs.m, k, this.logs.c));
    each(B, reach + 4, (k,d) => {
      if (d>=24 || !clear(B.m[k*16+12],B.m[k*16+14])) this.bushes[B.kind[k]].add(B.m,k,B.c);
    });
    const far = Math.max(L.grass, L.plants) + TILE;
    for (let tj = Math.floor((z - far) / TILE); tj <= (z + far) / TILE; tj++) for (let ti = Math.floor((x - far) / TILE); ti <= (x + far) / TILE; ti++) {
      const d = Math.hypot((ti + 0.5) * TILE - x, (tj + 0.5) * TILE - z) - TILE * 0.72;
      if (d > far - TILE) continue;
      const t = this.tile(ti, tj), close = d < 24;
      this.scatter.forEach((p, k) => {
        if (d > (k < 2 ? L.grass : L.plants) + 4) return;
        const m = t.mats[k];
        for (let i = 0; i < m.length / 16; i++) if (!close || !clear(m[i * 16 + 12], m[i * 16 + 14])) p.add(m, i, t.cols[k]);
      });
    }
    // prato: vicino lo disegna un gruppo che lascia libere le buche, oltre il riquadro intero. Stesse posizioni, nessun ciuffo sparisce
    tufts.x = x; tufts.z = z; tufts.r = TUFTS;
    for (const c of this.meadows) {
      if (Math.hypot(Math.max(c.x - x, 0, x - c.x - CHUNK), Math.max(c.z - z, 0, z - c.z - CHUNK)) > TUFTS) continue;
      for (let i = 0; i < c.m.length / 16; i++) {
        const X = c.m[i * 16 + 12] + c.x, Z = c.m[i * 16 + 14] + c.z;
        if (Math.hypot(X - x, Z - z) < TUFTS && !clear(X, Z)) this.tufts.add(c.m, i, c.c, c.x, c.z);
      }
    }
    for (const p of pools) p.flush();
  }
}
