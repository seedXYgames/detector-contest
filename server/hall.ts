import { FINDS } from '../src/shared/catalog';
import { localTime, midnight } from '../src/shared/clock';
import { UNIQUES, type HallView, type SeasonView, type Tally, type Trophy } from '../src/shared/hall';
import type { Game } from './game';

/** Mesi veri: le mappe rifatte con \reset vanno in archivio come «2026-12 r1» e non sono season. */
const MONTH = "GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'";
const list = (keys: string[]): string => keys.map((k) => `'${k}'`).join(',');
const SOLO = list(UNIQUES.map((f) => f.key));
const FINE = list(FINDS.filter((f) => ['rare', 'exceptional', 'unique'].includes(f.rarity)).map((f) => f.key));
/** I personaggi cancellati portano una croce e un numero in fondo al nome. */
const plain = (name: string): string => name.replace(/ †\d+$/, '');

/** Hall of Fame: tutto si ricava dai ritrovamenti dei giocatori veri, i bot di prova non contano. */
export class Hall {
  constructor(private g: Game) {}
  private get db() { return this.g.db; }
  view(): HallView {
    const now = this.g.month, months = this.db.all(`SELECT month FROM worlds WHERE active_from IS NOT NULL AND month ${MONTH} AND month <= ? ORDER BY month`, now).map((r) => r.month as string);
    const past = months.slice(0, -1).map((month, i) => ({ n: i + 1, month, trophies: this.trophies(month) })), last = past.at(-1);
    return { now: { ...this.season(months.length, now), ends: this.ends() }, last: last ? this.season(last.n, last.month) : null, past };
  }
  private ends(): number {
    const t = this.g.time(), [y, m, d] = localTime(t, this.g.tz).day.split('-').map(Number);
    return midnight(t, this.g.tz, new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1);
  }
  private season(n: number, month: string): SeasonView {
    const top = month === this.g.month
      ? this.db.all(`SELECT p.name, sum(f.points) points FROM finds f JOIN players p ON p.id = f.player
          WHERE f.month = ? AND p.bot = 0 AND p.gone IS NULL AND f.points > 0 GROUP BY p.id ORDER BY points DESC, max(f.at), p.id LIMIT 10`, month).map((r, i) => ({ rank: i + 1, name: r.name, points: r.points }))
      : this.db.all('SELECT rank, name, points FROM podium WHERE month = ? ORDER BY rank LIMIT 10', month).map((r) => ({ rank: r.rank, name: r.name, points: r.points }));
    return { n, month, trophies: this.trophies(month), tally: this.tally(month), top, clubs: this.g.careers.clubs(month).slice(0, 3).map((c) => ({ name: c.name, points: c.points })) };
  }
  private trophies(month: string): Trophy[] {
    const seen = new Set<string>();
    return this.db.all(`SELECT f.type, f.at, f.item, p.name, printf('#%06d', o.serial) serial, (SELECT place FROM items WHERE id = f.item) place FROM finds f JOIN players p ON p.id = f.player JOIN object_ids o ON o.ref = 'item:' || f.item
      WHERE f.month = ? AND p.bot = 0 AND f.type IN (${SOLO}) ORDER BY f.at`, month)
      .filter((r) => !seen.has(r.type) && seen.add(r.type)).map((r) => ({ type: r.type, serial: r.serial, by: plain(r.name), at: r.at, mark: this.g.lore.mark(r.item), ...(r.place === 'hall' ? { kept: true } : {}) }));
  }
  private tally(month: string): Tally {
    const f = this.db.get(`SELECT count(DISTINCT f.player) seekers, count(*) pieces, coalesce(sum(f.points), 0) points, coalesce(sum(f.type IN (${FINE})), 0) rare
      FROM finds f JOIN players p ON p.id = f.player WHERE f.month = ? AND p.bot = 0`, month)!;
    const deep = this.db.get('SELECT f.type, f.depth, p.name FROM finds f JOIN players p ON p.id = f.player WHERE f.month = ? AND p.bot = 0 AND f.depth > 0 ORDER BY f.depth DESC, f.at LIMIT 1', month);
    return {
      seekers: f.seekers, pieces: f.pieces, points: f.points, rare: f.rare,
      holes: this.db.get('SELECT count(*) n FROM holes h JOIN players p ON p.id = h.opened_by WHERE h.month = ? AND p.bot = 0', month)!.n,
      tablets: this.db.get('SELECT count(*) n FROM copper WHERE month = ? AND player IS NOT NULL', month)!.n,
      deepest: deep ? { type: deep.type, by: plain(deep.name), depth: deep.depth } : null,
    };
  }
}
