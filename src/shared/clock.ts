// Orologio di gioco: deriva dall'ora reale del server, quindi scorre anche a server vuoto o spento.
/** Minuti reali di una giornata di gioco. */
export const DAY_MINUTES = 48;

/** Ora di gioco 0..24. */
export const gameHour = (nowMs: number): number => ((nowMs / 60000 / DAY_MINUTES) * 24) % 24;

/** Mese reale «2026-12» nel fuso del server. */
export function monthKey(nowMs: number, timeZone: string): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(new Date(nowMs));
  return `${p.find((x) => x.type === 'year')!.value}-${p.find((x) => x.type === 'month')!.value}`;
}
export const levelOf = (xp: number): number => Math.floor(Math.sqrt(xp / 40)) + 1;
export const xpForLevel = (level: number): number => 40 * (level - 1) ** 2;
