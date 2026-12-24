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

const parts = (nowMs: number, timeZone: string): Record<string, number> =>
  Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(nowMs)).map((p) => [p.type, Number(p.value)]));
const two = (n: number): string => String(n).padStart(2, '0');
/** Giorno reale «2026-12-24» e ora locale nel fuso del server. */
export function localTime(nowMs: number, timeZone: string): { day: string; hour: number; minute: number } {
  const p = parts(nowMs, timeZone);
  return { day: `${p.year}-${two(p.month)}-${two(p.day)}`, hour: p.hour, minute: p.minute };
}
/** Settimana del giorno indicato, con il nome del suo lunedì: «w2026-12-21». */
export function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return `w${d.toISOString().slice(0, 10)}`;
}
/** Istante della mezzanotte locale fra `days` giorni (1 = la prossima), anche quando cambia l'ora legale. */
export function midnight(nowMs: number, timeZone: string, days = 1): number {
  const p = parts(nowMs, timeZone), t = Math.floor(nowMs / 1000) * 1000 + (days * 86400 - p.hour * 3600 - p.minute * 60 - p.second) * 1000, h = parts(t, timeZone).hour;
  return h === 0 ? t : h > 12 ? t + (24 - h) * 3600_000 : t - h * 3600_000;
}
