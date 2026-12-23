// Rango competitivo: la stima numerica (MMR) resta sul server, il browser riceve solo rango e divisione.
export type Ranked = 'r1' | 'r5';
export type Mode = Ranked | 'war';
export const TIERS = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'emerald', 'diamond', 'master', 'grandmaster', 'challenger'] as const;
export type Tier = (typeof TIERS)[number];
/** `div` 4..1 dal più basso al più alto; 0 per Master e oltre. */
export interface Rank { tier: Tier; div: 0 | 1 | 2 | 3 | 4 }

export const START_MMR = 1000;
/** Partite di piazzamento in ciascun formato. */
export const PLACEMENT = 5;
const BASE = 600, DIVISION = 50, MASTER = BASE + 28 * DIVISION, TOP = 150;

export function rankOf(mmr: number): Rank {
  if (mmr >= MASTER) return { tier: TIERS[7 + Math.min(2, Math.floor((mmr - MASTER) / TOP))], div: 0 };
  const k = Math.max(0, Math.floor((mmr - BASE) / DIVISION));
  return { tier: TIERS[Math.floor(k / 4)], div: (4 - (k % 4)) as Rank['div'] };
}
/** Ordine crescente, per capire se si è saliti o scesi. */
export const rankIndex = (r: Rank): number => TIERS.indexOf(r.tier) * 4 + (r.div ? 4 - r.div : 0);

/** Probabilità di vittoria di A contro B. */
export const expected = (a: number, b: number): number => 1 / (1 + 10 ** ((b - a) / 400));
/** Quanto si muove la stima: di più nelle partite di piazzamento. */
export const stepOf = (games: number): number => (games < PLACEMENT ? 96 - games * 10 : 32);

export interface Score { points: number; count: number }
/** 0 = prima parte, 1 = seconda, -1 = pareggio. Decidono i punti, poi il numero di pezzi. */
export const winnerOf = (a: Score, b: Score): 0 | 1 | -1 => (a.points !== b.points ? (a.points > b.points ? 0 : 1) : a.count !== b.count ? (a.count > b.count ? 0 : 1) : -1);

/** Differenza di stima ammessa in un duello: si allarga con l'attesa, fino a un limite. */
export const duelRange = (waitedMs: number): number => Math.min(500, 100 + (waitedMs / 1000) * 8);

/** Coppia di avversari più vicini fra chi aspetta, se ne esiste una ammessa. */
export function pairUp<T extends { mmr: number; since: number }>(queue: readonly T[], now: number): [T, T] | null {
  const q = [...queue].sort((a, b) => a.mmr - b.mmr);
  let best: [T, T] | null = null, gap = Infinity;
  for (let i = 1; i < q.length; i++) {
    const d = q[i].mmr - q[i - 1].mmr;
    if (d < gap && d <= Math.max(duelRange(now - q[i].since), duelRange(now - q[i - 1].since))) { gap = d; best = [q[i - 1], q[i]]; }
  }
  return best;
}

/** Divide dieci giocatori in due squadre equilibrate per media e per distribuzione delle abilità. */
export function splitTeams<T extends { mmr: number }>(ten: readonly T[]): [T[], T[]] {
  const p = [...ten].sort((a, b) => b.mmr - a.mmr), half = p.length / 2;
  let best: [T[], T[]] = [p.slice(0, half), p.slice(half)], cost = Infinity;
  for (let mask = 0; mask < 1 << p.length; mask++) {
    if (!(mask & 1)) continue; // il più forte sta sempre nella prima: le altre combinazioni sono speculari
    const a = p.filter((_, i) => mask & (1 << i));
    if (a.length !== half) continue;
    const b = p.filter((_, i) => !(mask & (1 << i)));
    let c = Math.abs(a.reduce((s, x) => s + x.mmr, 0) - b.reduce((s, x) => s + x.mmr, 0)) / half;
    for (let i = 0; i < half; i++) c += Math.abs(a[i].mmr - b[i].mmr) / half; // confronto posto per posto
    if (c < cost) { cost = c; best = [a, b]; }
  }
  return best;
}
/** Dieci giocatori di livello vicino a chi aspetta da più tempo. */
export function gatherTen<T extends { mmr: number; since: number }>(queue: readonly T[], size = 10): T[] | null {
  if (queue.length < size) return null;
  const first = [...queue].sort((a, b) => a.since - b.since)[0];
  return [...queue].sort((a, b) => (a === first ? -1 : b === first ? 1 : Math.abs(a.mmr - first.mmr) - Math.abs(b.mmr - first.mmr))).slice(0, size);
}

/** Quanto vale rivincere contro lo stesso Club in pochi giorni. */
export const REPEAT_DAYS = 7;
export const repeatFactor = (recentWins: number): number => [1, 0.5, 0.25][recentWins] ?? 0.1;
export const WAR_MAX = 5;
