// Collezione personale: ogni giocatore espone i propri pezzi, completa serie e può visitare le collezioni degli altri.
import { SERIES } from '../src/shared/collection';
import type { MuseumRow, MuseumView } from '../src/shared/protocol';
import { refuse } from './field';
import type { Game, Session } from './game';

type Later = (() => void)[];

export class Museum {
  constructor(private g: Game) {}

  /** Espone pezzi dello zaino. Conta per le missioni solo la prima volta che un pezzo va in mostra. */
  show(s: Session, items: string[], after: Later): { done: string[] } {
    const { db } = this.g, t = this.g.time();
    let fresh = 0;
    for (const id of items) {
      if (!db.run("UPDATE items SET place = 'museum' WHERE id = ? AND owner = ? AND sold_at IS NULL AND place = 'bag'", id, s.player).changes) refuse('notYours');
      fresh += db.run('UPDATE finds SET exhibited = 1 WHERE item = ? AND exhibited = 0', id).changes;
    }
    this.g.log('museumShow', s.player, { items });
    const have = this.counts(s.player), done: string[] = [];
    for (const x of SERIES) {
      if (x.need.some(([type, n]) => (have.get(type) ?? 0) < n)) continue;
      if (!db.run('INSERT INTO series VALUES (?, ?, ?) ON CONFLICT DO NOTHING', s.player, x.key, t).changes) continue;
      this.g.give(s.player, x.coins, 0, after);
      this.g.log('series', s.player, { key: x.key, coins: x.coins });
      done.push(x.key);
      after.push(() => s.send({ t: 'series', key: x.key }));
    }
    if (fresh) this.g.quests.hit(s.player, { museum: fresh }, after);
    if (done.length) this.g.award(s.player, after);
    return { done };
  }
  /** Rimette i pezzi nello zaino: le serie già premiate restano tali. */
  back(s: Session, items: string[]): void {
    for (const id of items) if (!this.g.db.run("UPDATE items SET place = 'bag' WHERE id = ? AND owner = ? AND place = 'museum'", id, s.player).changes) refuse('notYours');
    this.g.log('museumBack', s.player, { items });
  }
  counts(player: number): Map<string, number> {
    return new Map(this.g.db.all("SELECT type, count(*) AS n FROM items WHERE owner = ? AND place = 'museum' AND sold_at IS NULL GROUP BY type", player).map((r) => [r.type, r.n]));
  }
  view(player: number, me: number): MuseumView {
    const { db } = this.g, p = db.get('SELECT id, name FROM players WHERE id = ?', player) ?? refuse('bad');
    return {
      id: p.id, name: p.name, club: this.g.clubOf(player)?.name ?? null, mine: player === me,
      items: db.all("SELECT i.id, printf('#%06d', s.serial) AS serial, i.type, i.month, q.name AS by FROM items i JOIN object_ids s ON s.ref='item:'||i.id LEFT JOIN finds f ON f.item = i.id LEFT JOIN players q ON q.id = f.player WHERE i.owner = ? AND i.place = 'museum' AND i.sold_at IS NULL ORDER BY f.at DESC", player)
        .map((r) => ({ id: r.id, serial: r.serial, type: r.type, month: r.month, by: r.by })),
      done: db.all('SELECT key FROM series WHERE player = ?', player).map((r) => r.key),
    };
  }
  /** Collezioni da visitare: prima quelle con più serie e più tipi diversi. */
  list(me: number): MuseumRow[] {
    return this.g.db.all(
      `SELECT p.id, p.name, c.name AS club, count(*) AS pieces, count(DISTINCT i.type) AS kinds, (SELECT count(*) FROM series s WHERE s.player = p.id) AS series
       FROM items i JOIN players p ON p.id = i.owner LEFT JOIN members m ON m.player = p.id LEFT JOIN clubs c ON c.id = m.club
       WHERE i.place = 'museum' AND i.sold_at IS NULL GROUP BY p.id ORDER BY series DESC, kinds DESC, pieces DESC, p.name`)
      .map((r) => ({ id: r.id, name: r.name, club: r.club, pieces: r.pieces, kinds: r.kinds, series: r.series, me: r.id === me }));
  }
}
