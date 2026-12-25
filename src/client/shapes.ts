// Ordini di scultura: descrivono un pezzo di personaggio senza dipendere da scena e materiali.
import type { Body, Outfit } from '../shared/catalog';
import { DIGGERS, MAGNETS, PINPOINTERS } from '../shared/catalog';
import type { KeeperId } from '../shared/world';
import { Rough, Soft, Stuff } from './clay';
import { detectorParts } from './detectors';
import type { Geo } from './geo';
import { sculptKeeper, type KeeperPart } from './keeperShapes';
import { sculptHero } from './heroShape';
import { partKey, sculpt, type PartName } from './people';
import { sculptRemain, type RemainKey } from './remains';
import { magnetParts, probeParts, spadeParts, torchParts } from './tools';

export type ToolPart = 'shaft' | 'coil' | 'spade' | 'pin' | 'mag' | 'torch' | 'stem';
export type PartJob = { kind: 'person'; part: PartName; body: Body; outfit: Outfit; equipped: boolean; low: boolean } | { kind: 'keeper'; id: KeeperId; part: KeeperPart; low: boolean } | { kind: 'tool'; part: ToolPart; key: string; low: boolean };
/** Più pezzi in un modello solo, ognuno legato al proprio osso. */
export interface DollJob { kind: 'doll'; of: PartJob[]; /** per chi è molto lontano */ faint?: boolean; /** da vicino: i pezzi restano interi */ whole?: boolean }
/** La statua della piazza. */
export interface HeroJob { kind: 'hero' }
/** Ossa, fossili e insetti nelle buche. */
export interface RemainJob { kind: 'remain'; key: RemainKey }
export type Job = PartJob | DollJob | HeroJob | RemainJob;
export interface Shape { pos: Float32Array; nor: Float32Array; col: Float32Array; idx: Uint32Array; bone?: Float32Array }

/** Chi è vestito uguale chiede lo stesso pezzo. */
export const jobKey = (j: Job): string => j.kind === 'doll' ? `doll${j.faint ? '-faint' : j.whole ? '-whole' : ''}|${j.of.map(jobKey).join('|')}`
  : j.kind === 'hero' ? 'hero' : j.kind === 'remain' ? `remain/${j.key}` : (j.kind === 'keeper' ? `keeper/${j.id}/${j.part}` : j.kind === 'tool' ? `tool/${j.part}/${j.key}` : partKey(j.part, j.body, j.outfit, j.equipped)) + (j.low ? '/far' : '');

function tool(part: ToolPart, key: string, low: boolean): Geo {
  const G = low ? Rough : Soft;
  if (part === 'torch') return torchParts(G);
  if (part === 'spade') return spadeParts(DIGGERS.find((d) => d.key === key) ?? DIGGERS[0], G).geo;
  if (part === 'mag') return magnetParts(MAGNETS.find((d) => d.key === key) ?? MAGNETS[0], G);
  if (part === 'pin') return probeParts(PINPOINTERS.find((d) => d.key === key) ?? PINPOINTERS[0], G).geo;
  return detectorParts(key, G)[part];
}
/** Pezzi leggeri già scolpiti: molti personaggi ne hanno in comune. */
const kept = new Map<string, Shape>();
/** Quanto sono grandi le caselle con cui si alleggerisce un pezzo: crescono con la distanza da cui si guarda. */
const cellOf = (p: PartJob): number => p.kind === 'keeper' ? 0.02 : p.part === 'head' ? 0.021 : p.kind === 'tool' || /^(wrist|hand|grip)/.test(p.part) ? 0.024 : 0.031;
function light(p: PartJob, faint: boolean): Shape {
  const key = jobKey(p) + (faint ? '|faint' : '');
  let s = kept.get(key);
  if (s) return s;
  s = faint ? simplify(light(p, false), cellOf(p) * 1.9) : simplify(carve(p), cellOf(p), p.kind === 'person' && p.part === 'pack');
  kept.set(key, s); if (kept.size > 400) kept.delete(kept.keys().next().value!);
  return s;
}
/** Le falangi uguali si scolpiscono una volta sola. */
function whole(of: PartJob[]): Shape[] { const once = new Map<string, Shape>(); return of.map((p) => { const k = jobKey(p); let s = once.get(k); if (!s) once.set(k, (s = carve(p))); return s; }); }
export function carve(j: Job): Shape {
  if (j.kind === 'doll') return assemble(j.whole ? whole(j.of) : j.of.map((p) => light(p, !!j.faint)));
  const g = j.kind === 'hero' ? sculptHero() : j.kind === 'remain' ? sculptRemain(j.key) : j.kind === 'keeper' ? sculptKeeper(j.id, j.part, j.low) : j.kind === 'tool' ? tool(j.part, j.key, j.low) : sculpt(j.part, j.body, j.outfit, j.equipped, j.low);
  return { pos: new Float32Array(g.pos), nor: new Float32Array(g.nor), col: new Float32Array(g.col), idx: new Uint32Array(g.idx) };
}

/** Unisce i vertici che cadono nella stessa casella, purché guardino dalla stessa parte e abbiano lo stesso colore; gli adesivi dello zaino restano interi. */
export function simplify(s: Shape, cell: number, stickers = false): Shape {
  const n = s.pos.length / 3, to = new Uint32Array(n), seen = new Map<string, number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], many: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 3, c = i * 4, [x, y, z] = [s.nor[a], s.nor[a + 1], s.nor[a + 2]], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    const face = ax > ay && ax > az ? (x < 0 ? 0 : 1) : ay > az ? (y < 0 ? 2 : 3) : z < 0 ? 4 : 5, tint = [0, 1, 2].map((k) => Math.round(s.col[c + k] * 1.6)).join('');
    const key = stickers && Math.abs(s.col[c + 3] - (Stuff.Gloss + 1) / 16) < 1e-3 ? `s${i}` : `${Math.floor(s.pos[a] / cell)},${Math.floor(s.pos[a + 1] / cell)},${Math.floor(s.pos[a + 2] / cell)},${face}${tint},${s.col[c + 3]}`;
    let q = seen.get(key);
    if (q === undefined) { q = many.length; seen.set(key, q); many.push(0); pos.push(0, 0, 0); nor.push(0, 0, 0); col.push(0, 0, 0, 0); }
    to[i] = q; many[q]++;
    for (let k = 0; k < 3; k++) { pos[q * 3 + k] += s.pos[a + k]; nor[q * 3 + k] += s.nor[a + k]; }
    for (let k = 0; k < 4; k++) col[q * 4 + k] += s.col[c + k];
  }
  many.forEach((m, q) => {
    const l = Math.hypot(nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) { pos[q * 3 + k] /= m; nor[q * 3 + k] /= l; }
    for (let k = 0; k < 4; k++) col[q * 4 + k] /= m;
  });
  const done = new Set<string>();
  for (let t = 0; t < s.idx.length; t += 3) {
    const a = to[s.idx[t]], b = to[s.idx[t + 1]], c = to[s.idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    const low = Math.min(a, b, c), key = low === a ? `${a},${b},${c}` : low === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (!done.has(key)) { done.add(key); idx.push(a, b, c); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), idx: new Uint32Array(idx) };
}

function assemble(list: Shape[]): Shape {
  const size = (k: 'pos' | 'nor' | 'col' | 'idx') => list.reduce((a, s) => a + s[k].length, 0);
  const out = { pos: new Float32Array(size('pos')), nor: new Float32Array(size('nor')), col: new Float32Array(size('col')), idx: new Uint32Array(size('idx')), bone: new Float32Array(size('col')) };
  let v = 0, t = 0;
  list.forEach((s, bone) => {
    out.pos.set(s.pos, v * 3); out.nor.set(s.nor, v * 3); out.col.set(s.col, v * 4);
    const n = s.pos.length / 3;
    for (let i = 0; i < n; i++) out.bone[(v + i) * 4] = bone;
    for (let i = 0; i < s.idx.length; i++) out.idx[t + i] = s.idx[i] + v;
    v += n; t += s.idx.length;
  });
  return out;
}
