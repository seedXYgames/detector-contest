// Vetrine: riquadri che si riempiono appena il ritratto è pronto e poi si riusano.
import type { Body, Outfit } from '../shared/catalog';
import type { KeeperId } from '../shared/world';
import { el } from './dom';
import type { Snap, SnapJob, View } from './snap';

const ready = new Map<string, ImageData>(), waiting = new Map<string, HTMLCanvasElement[]>();
let queue: { key: string; job: SnapJob }[] = [], busy = '', worker: Worker | null = null;
/** Ritratti tenuti da parte. */
const KEEP = 400;

function show(key: string, s: Snap): void {
  const image = new ImageData(s.data, s.w, s.h);
  ready.set(key, image);
  if (ready.size > KEEP) ready.delete(ready.keys().next().value!);
  for (const c of waiting.get(key) ?? []) fill(c, image);
  waiting.delete(key);
}
function fill(c: HTMLCanvasElement, image: ImageData): void { c.width = image.width; c.height = image.height; c.getContext('2d')!.putImageData(image, 0, 0); c.classList.add('ready'); }
function next(): void {
  if (busy || !queue.length) return;
  if (!worker) {
    worker = new Worker(new URL('./snapper.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Snap & { key: string }>) => { busy = ''; show(e.data.key, e.data); next(); };
    worker.onerror = () => { waiting.delete(busy); busy = ''; next(); };
  }
  const j = queue.shift()!; busy = j.key; worker.postMessage(j);
}
function ask(key: string, job: SnapJob, cls: string): HTMLCanvasElement {
  const c = el('canvas', { class: `thumb v-${cls}`, width: job.size, height: job.tall ?? job.size, 'aria-hidden': 'true' }), have = ready.get(key);
  if (have) { fill(c, have); return c; }
  const list = waiting.get(key);
  if (list) list.push(c); else waiting.set(key, [c]);
  if (key !== busy && !queue.some((q) => q.key === key)) queue.push({ key, job });
  setTimeout(next);
  return c;
}
/** Si cambia pagina: ciò che non era ancora cominciato non serve più. */
export function newPage(): void { for (const q of queue) waiting.delete(q.key); queue = []; }
/** Come sta addosso al giocatore: solo ciò che si vede nell'inquadratura conta per riusare il ritratto. */
export function thumb(view: View, body: Body, outfit: Outfit, size = 132, tall?: number): HTMLCanvasElement {
  const o: Outfit = view === 'full' ? outfit : view === 'face' || view === 'close' ? {} : view === 'patch' ? { patch: outfit.patch, top: outfit.top } : { [view]: outfit[view] };
  const seen = view === 'legs' || view === 'boots' ? { build: body.build } : view === 'top' || view === 'patch' ? { build: body.build, skin: body.skin } : body;
  if (view === 'legs') o.boots = outfit.boots;
  if (view === 'top') o.legs = outfit.legs;
  return ask(JSON.stringify([view, seen, o, size, tall]), { view, body, outfit: o, size, tall }, view);
}
export const keeperFace = (id: KeeperId, size = 176): HTMLCanvasElement => ask(`keeper/${id}/${size}`, { view: 'keeper', id, size }, 'keeper');
