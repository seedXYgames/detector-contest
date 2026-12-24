// Magazzino dei pezzi scolpiti: ognuno si calcola una volta sola, in disparte, e si condivide fra chi è vestito uguale.
import { Geometry } from '@babylonjs/core/Meshes/geometry';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { carve, jobKey, type Job, type Shape } from './shapes';

interface Entry { shape: Shape | null; geometry: Geometry | null; scene: Scene | null; waiting: Mesh[] }
type After = (m: Mesh) => void;
const store = new Map<string, Entry>(), wanted = new Map<Mesh, string>(), after = new WeakMap<Mesh, After>();
const queue: { key: string; job: Job; rank: number }[] = [];
/** Byte tenuti da parte per pezzi che al momento nessuno indossa. */
const KEEP = 48e6;
const weight = (s: Shape): number => s.pos.byteLength + s.nor.byteLength + s.col.byteLength + s.idx.byteLength + (s.bone?.byteLength ?? 0);
const idle = (e: Entry): boolean => !!e.shape && (!e.geometry || e.geometry.isDisposed());
function tidy(): void {
  let spare = 0;
  for (const e of store.values()) if (idle(e)) spare += weight(e.shape!);
  for (const [k, e] of store) { if (spare <= KEEP) return; if (idle(e)) { spare -= weight(e.shape!); store.delete(k); } }
}
let crew: { w: Worker; busy: string | null }[] | null = null;

function hire(): { w: Worker; busy: string | null }[] {
  if (crew) return crew;
  crew = [];
  if (typeof Worker === 'undefined') return crew;
  for (let i = 0; i < 2; i++) {
    const c = { w: new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' }), busy: null as string | null };
    c.w.onmessage = (e: MessageEvent<Shape & { key: string }>) => { c.busy = null; done(e.data.key, e.data); next(); };
    // senza aiutanti si scolpisce qui: più lento, ma i personaggi ci sono comunque
    c.w.onerror = () => { const lost = c.busy; crew = crew!.filter((x) => x !== c); if (lost) { const j = jobs.get(lost); if (j) done(lost, carve(j)); } next(); };
    crew.push(c);
  }
  return crew;
}
const jobs = new Map<string, Job>();
function next(): void {
  const team = hire();
  queue.sort((a, b) => a.rank - b.rank);
  // chi ha già cambiato abito o se n'è andato non aspetta più
  while (queue.length && !store.get(queue[0].key)?.waiting.some((m) => wanted.get(m) === queue[0].key)) { const q = queue.shift()!; store.delete(q.key); jobs.delete(q.key); }
  if (!team.length) { for (const q of queue.splice(0)) done(q.key, carve(q.job)); return; }
  for (const c of team) if (!c.busy && queue.length) { const q = queue.shift()!; c.busy = q.key; c.w.postMessage({ key: q.key, job: q.job }); }
}
function done(key: string, shape: Shape): void {
  jobs.delete(key);
  const e = store.get(key); if (!e) return;
  e.shape = { pos: shape.pos, nor: shape.nor, col: shape.col, idx: shape.idx, bone: shape.bone };
  for (const m of e.waiting.splice(0)) if (wanted.get(m) === key) put(m, e);
  tidy();
}
function put(m: Mesh, e: Entry): void {
  if (m.isDisposed()) return;
  const scene = m.getScene();
  if (!e.geometry || e.geometry.isDisposed() || e.scene !== scene) {
    const d = new VertexData(), s = e.shape!;
    d.positions = s.pos; d.normals = s.nor; d.colors = s.col; d.indices = s.idx;
    if (s.bone) { const w = new Float32Array(s.bone.length); for (let i = 0; i < w.length; i += 4) w[i] = 1; d.matricesIndices = s.bone; d.matricesWeights = w; }
    e.geometry = new Geometry(Geometry.RandomId(), scene, d); e.scene = scene;
  }
  if (m.geometry === e.geometry) return;
  m.geometry?.releaseForMesh(m, true);
  // Babylon terrebbe il numero di facce del modello di prima e ne disegnerebbe solo una parte
  if (m.subMeshes?.length) m.releaseSubMeshes();
  e.geometry.applyToMesh(m);
  m.hasVertexAlpha = false;
  after.get(m)?.(m);
}
/** Il pezzo chiesto è già addosso. */
export function fits(m: Mesh): boolean { const e = store.get(wanted.get(m) ?? ''); return !!e?.geometry && m.geometry === e.geometry; }
/** Toglie il pezzo e, se non serve ad altri, libera la scheda grafica. */
export function strip(m: Mesh): void {
  if (!wanted.has(m)) return;
  wanted.delete(m); m.geometry?.releaseForMesh(m, true); if (m.subMeshes?.length) m.releaseSubMeshes(); m.subMeshes = [];
}
/** Fa indossare a `m` il pezzo descritto; finché non è pronto resta quello di prima. `rank`: 0 = subito. */
const known = new WeakSet<Mesh>();
export function wearShape(m: Mesh, job: Job, rank: number, then?: After): void {
  const key = jobKey(job);
  if (wanted.get(m) === key) return;
  if (!known.has(m)) { known.add(m); m.onDisposeObservable.addOnce(() => wanted.delete(m)); }
  if (then) after.set(m, then);
  wanted.set(m, key);
  // un pezzo ancora vuoto deve potersi disegnare lo stesso: può essere la versione da lontano di uno già pronto
  m.subMeshes ??= [];
  let e = store.get(key);
  if (e?.shape) { store.delete(key); store.set(key, e); put(m, e); return; }
  if (!e) { store.set(key, (e = { shape: null, geometry: null, scene: null, waiting: [] })); jobs.set(key, job); queue.push({ key, job, rank }); }
  else { const q = queue.find((x) => x.key === key); if (q) q.rank = Math.min(q.rank, rank); }
  e.waiting.push(m);
  next();
}
