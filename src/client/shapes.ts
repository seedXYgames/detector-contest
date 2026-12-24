// Ordini di scultura: descrivono un pezzo di personaggio senza dipendere da scena e materiali.
import type { Body, Outfit } from '../shared/catalog';
import type { KeeperId } from '../shared/world';
import { sculptKeeper, type KeeperPart } from './keeperShapes';
import { partKey, sculpt, type PartName } from './people';

export type Job = { kind: 'person'; part: PartName; body: Body; outfit: Outfit; equipped: boolean; low: boolean } | { kind: 'keeper'; id: KeeperId; part: KeeperPart; low: boolean };
export interface Shape { pos: Float32Array; nor: Float32Array; col: Float32Array; idx: Uint32Array }

/** Chi è vestito uguale chiede lo stesso pezzo. */
export const jobKey = (j: Job): string => (j.kind === 'keeper' ? `keeper/${j.id}/${j.part}` : partKey(j.part, j.body, j.outfit, j.equipped)) + (j.low ? '/far' : '');
export function carve(j: Job): Shape {
  const g = j.kind === 'keeper' ? sculptKeeper(j.id, j.part, j.low) : sculpt(j.part, j.body, j.outfit, j.equipped, j.low);
  return { pos: new Float32Array(g.pos), nor: new Float32Array(g.nor), col: new Float32Array(g.col), idx: new Uint32Array(g.idx) };
}
