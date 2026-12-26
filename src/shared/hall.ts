// Hall of Fame: ciò che il server conserva di ogni season e l'ordine delle teche. Solo dati di gioco, niente esempi.
import type { Mark } from './lore';
import { FINDS, type FindType } from './catalog';

/** Un pezzo unico ritrovato: resta in teca anche se il proprietario lo vende. */
export interface Trophy { type: string; serial: string; by: string; at: number; mark?: Mark; /** abbandonato a terra: adesso è del museo */ kept?: boolean }
export interface Tally {
  /** cercatori con almeno un ritrovamento */
  seekers: number; pieces: number; points: number; holes: number;
  /** pezzi da raro in su, unici compresi */
  rare: number; tablets: number;
  deepest: { type: string; by: string; depth: number } | null;
}
export interface SeasonView {
  /** numero progressivo: la prima mappa del server è la Season 1 */
  n: number; month: string; trophies: Trophy[]; tally: Tally;
  top: { rank: number; name: string; points: number }[]; clubs: { name: string; points: number }[];
}
export interface HallView {
  now: SeasonView & { /** istante in cui la season si chiude */ ends: number };
  /** solo la season appena conclusa */
  last: SeasonView | null;
  /** tutte le season concluse, dalla prima: qui restano soltanto i pezzi unici */
  past: { n: number; month: string; trophies: Trophy[] }[];
}
export const UNIQUES: FindType[] = FINDS.filter((f) => f.rarity === 'unique');
export const TABLETS = 20;

export function monthAfter(month: string, k = 1): string {
  const [y, m] = month.split('-').map(Number), i = y * 12 + m - 1 + k;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}
export interface Showcase { n: number; month: string; state: 'past' | 'now' | 'next'; trophies: Trophy[] }
/** Season future da mostrare in allestimento, oltre a quella in corso. */
export const COMING = 1;
/** Teche da mostrare: le concluse, quella in corso e le prossime da allestire. A spazio finito escono le più vecchie, che restano nell'elenco. */
export function showcases(v: HallView, room = 6): Showcase[] {
  const kept = v.past.slice(-(room - 2)), out: Showcase[] = kept.map((p) => ({ ...p, state: 'past' }));
  for (let k = 0; k <= COMING && out.length < room; k++) out.push({ n: v.now.n + k, month: monthAfter(v.now.month, k), state: k ? 'next' : 'now', trophies: [] });
  return out;
}
