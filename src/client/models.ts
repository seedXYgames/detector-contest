// Magazzino dei pezzi scolpiti: ognuno si calcola una volta sola, in disparte, e si condivide fra chi è vestito uguale.
import { Geometry } from '@babylonjs/core/Meshes/geometry';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { carve, jobKey, type Job, type Shape } from './shapes';

interface Entry { shape: Shape | null; geometry: Geometry | null; scene: Scene | null; waiting: Mesh[] }
const store = new Map<string, Entry>(), wanted = new Map<Mesh, string>();
const queue: { key: string; job: Job; rank: number }[] = [];
/** Pezzi tenuti da parte anche quando nessuno li indossa. */
const KEEP = 420;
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
  if (!team.length) { for (const q of queue.splice(0)) done(q.key, carve(q.job)); return; }
  for (const c of team) if (!c.busy && queue.length) { const q = queue.shift()!; c.busy = q.key; c.w.postMessage({ key: q.key, job: q.job }); }
}
function done(key: string, shape: Shape): void {
  jobs.delete(key);
  const e = store.get(key); if (!e) return;
  e.shape = { pos: shape.pos, nor: shape.nor, col: shape.col, idx: shape.idx };
  for (const m of e.waiting.splice(0)) if (wanted.get(m) === key) put(m, e);
  if (store.size > KEEP) for (const [k, x] of store) { if (store.size <= KEEP) break; if (x.shape && (!x.geometry || x.geometry.isDisposed())) store.delete(k); }
}
function put(m: Mesh, e: Entry): void {
  if (m.isDisposed()) return;
  const scene = m.getScene();
  if (!e.geometry || e.geometry.isDisposed() || e.scene !== scene) {
    const d = new VertexData(), s = e.shape!;
    d.positions = s.pos; d.normals = s.nor; d.colors = s.col; d.indices = s.idx;
    e.geometry = new Geometry(Geometry.RandomId(), scene, d); e.scene = scene;
  }
  if (m.geometry === e.geometry) return;
  m.geometry?.releaseForMesh(m, true);
  e.geometry.applyToMesh(m);
  m.hasVertexAlpha = false;
}
/** Fa indossare a `m` il pezzo descritto; finché non è pronto resta quello di prima. `rank`: 0 = subito. */
export function wearShape(m: Mesh, job: Job, rank: number): void {
  const key = jobKey(job);
  if (wanted.get(m) === key) return;
  if (!wanted.has(m)) m.onDisposeObservable.addOnce(() => wanted.delete(m));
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
