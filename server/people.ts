// Chi sono i giocatori di prova: carattere, abilità e orari. Tutto dipende dal loro numero, così restano gli stessi a ogni accesso.

export type KindKey = 'club' | 'ranked' | 'seeker' | 'casual' | 'trader' | 'fisher' | 'maps' | 'collector';
export interface Kind {
  key: KindKey; it: string; en: string;
  /** ore al giorno, minimo e massimo */
  hours: [number, number];
  /** quanto spesso viene scelto per una Ranked: 1 = nella media */
  ranked: number;
  /** minuti di ricerca fra un ritorno in paese e l'altro */
  trip: [number, number];
  /** quanto lontano va, rispetto a ciò che il livello permette; `most` = metri al massimo */
  far: number; most: number;
  /** probabilità di seguire una mappa del tesoro, pescare con il magnete, proporre uno scambio, fermarsi in piazza */
  map: number; fish: number; trade: number; rest: number;
  /** aste aperte insieme, rilanci a ogni visita, probabilità di comprare un vestito */
  lots: number; bids: number; wear: number;
}
const KINDS: Record<KindKey, Kind> = {
  club: { key: 'club', it: 'Capoclub', en: 'Club leader', hours: [6, 11], ranked: 1.5, trip: [3, 6], far: 0.8, most: 250, map: 0.7, fish: 0.05, trade: 0.3, rest: 0.25, lots: 2, bids: 2, wear: 0.35 },
  ranked: { key: 'ranked', it: 'Competitivo', en: 'Competitor', hours: [7, 12], ranked: 12, trip: [1, 2.5], far: 0.5, most: 110, map: 0.2, fish: 0, trade: 0.1, rest: 0.05, lots: 1, bids: 1, wear: 0.15 },
  seeker: { key: 'seeker', it: 'Cercatore', en: 'Seeker', hours: [4, 12], ranked: 0.05, trip: [8, 18], far: 1.4, most: 420, map: 0.6, fish: 0.05, trade: 0.15, rest: 0.03, lots: 2, bids: 1, wear: 0.15 },
  casual: { key: 'casual', it: 'Occasionale', en: 'Casual', hours: [2, 3.5], ranked: 0.4, trip: [1.5, 4], far: 0.6, most: 140, map: 0.4, fish: 0.15, trade: 0.15, rest: 0.6, lots: 1, bids: 1, wear: 0.7 },
  trader: { key: 'trader', it: 'Mercante', en: 'Trader', hours: [3, 8], ranked: 0.05, trip: [2, 4], far: 0.7, most: 180, map: 0.3, fish: 0.05, trade: 0.95, rest: 0.2, lots: 5, bids: 5, wear: 0.2 },
  fisher: { key: 'fisher', it: 'Pescatore', en: 'Magnet fisher', hours: [3, 7], ranked: 0.05, trip: [3, 6], far: 1, most: 300, map: 0.3, fish: 0.85, trade: 0.15, rest: 0.15, lots: 2, bids: 1, wear: 0.25 },
  maps: { key: 'maps', it: 'Cacciatore di tesori', en: 'Treasure hunter', hours: [4, 9], ranked: 0.1, trip: [5, 10], far: 1.2, most: 380, map: 1, fish: 0.03, trade: 0.2, rest: 0.05, lots: 2, bids: 1, wear: 0.2 },
  collector: { key: 'collector', it: 'Collezionista', en: 'Collector', hours: [3, 8], ranked: 0.05, trip: [4, 8], far: 1, most: 300, map: 0.6, fish: 0.2, trade: 0.8, rest: 0.1, lots: 1, bids: 6, wear: 0.3 },
};
/** Su dieci: un capoclub, poi questi nove, in ordine diverso in ogni decina. */
const CAST: KindKey[] = ['ranked', 'seeker', 'casual', 'trader', 'seeker', 'fisher', 'ranked', 'maps', 'casual'];

/** Numero fra 0 e 1, sempre lo stesso per lo stesso giocatore e lo stesso uso. */
const die = (n: number, use: number): number => { let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(use + 1, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
/** Ora attorno a cui si concentra il gioco: mattina, pomeriggio, sera, notte. */
const PEAKS = [10.5, 15.5, 20.5, 25];

export interface Persona { kind: Kind; /** abilità da 0 a 1 */ wit: number; hours: number; /** minuti del giorno in cui è collegato: inizio e durata */ sittings: [number, number][] }
export function persona(n: number): Persona {
  const decade = Math.floor(n / 10), cast = n % 10 ? CAST[(n % 10 - 1 + decade) % CAST.length] : 'club';
  const kind = KINDS[cast === 'trader' && decade % 2 ? 'collector' : cast];
  const [a, b] = kind.hours, hours = Math.min(b, Math.max(a, Math.round((a - 0.5 + (b - a + 1) * die(n, 1)) * 2) / 2));
  const wit = Math.min(1, 0.1 + 0.9 * die(n, 2) + (kind.key === 'ranked' ? 0.12 : 0));
  // chi gioca a lungo fa delle pause e si collega più volte
  const times = hours <= 3.5 ? 1 : hours <= 8 ? 2 : 3, pause = 50 + Math.round(die(n, 3) * 70), part = Math.round((hours * 60) / times);
  const p = die(n, 4), peak = PEAKS[p < 0.18 ? 0 : p < 0.45 ? 1 : p < 0.85 ? 2 : 3] + (die(n, 5) - 0.5) * 3;
  const first = Math.round(peak * 60 - (hours * 60 + pause * (times - 1)) / 2);
  return { kind, wit, hours, sittings: Array.from({ length: times }, (_, i): [number, number] => [(((first + i * (part + pause)) % 1440) + 1440) % 1440, part]) };
}
/** Minuti che restano prima di scollegarsi; 0 = non è il suo orario. */
export const timeLeft = (p: Persona, minute: number): number => p.sittings.reduce((left, [from, long]) => Math.max(left, long - ((minute - from + 1440) % 1440)), 0);
