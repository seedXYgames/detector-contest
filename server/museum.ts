// Collezione personale: ogni giocatore espone i propri pezzi e può visitare le collezioni degli altri.
import type { MuseumRow, MuseumView } from '../src/shared/protocol';
import { museumPay } from '../src/shared/catalog';
import { refuse } from './field';
import type { Game, Session } from './game';

type Later = (() => void)[];

export class Museum {
  constructor(private g: Game) {}

  /** Espone pezzi dello zaino. Conta per le missioni solo la prima volta che un pezzo va in mostra. */
  show(s: Session, items: string[], after: Later): void {
    const { db } = this.g;
    let fresh = 0;
    this.settle(s.player, after);
    for (const id of items) {
      if (!db.run("UPDATE items SET place = 'museum' WHERE type NOT GLOB 'caddy-*' AND id = ? AND owner = ? AND sold_at IS NULL AND place = 'bag'", id, s.player).changes) refuse('notYours');
      fresh += db.run('UPDATE finds SET exhibited = 1 WHERE item = ? AND exhibited = 0', id).changes;
    }
    this.g.log('museumShow', s.player, { items });
    if (fresh) this.g.quests.hit(s.player, { museum: fresh }, after);
  }
  /** Rimette i pezzi nello zaino. */
  back(s: Session, items: string[], after: Later): void {
    this.settle(s.player, after);
    for (const id of items) if (!this.g.db.run("UPDATE items SET place = 'bag' WHERE id = ? AND owner = ? AND place = 'museum'", id, s.player).changes) refuse('notYours');
    this.g.log('museumBack', s.player, { items });
  }
  /** Mette in tasca le monete maturate fin qui dai pezzi in mostra. Va chiamata prima di ogni cambio, dentro una transazione. */
  settle(player: number, after: Later): number {
    const { db } = this.g, t = this.g.time(), r = db.get('SELECT museum_at, museum_due FROM players WHERE id = ?', player)!;
    const rate = db.all("SELECT type, count(*) n FROM items WHERE owner = ? AND place = 'museum' AND sold_at IS NULL GROUP BY type", player).reduce((n, i) => n + i.n * museumPay(i.type), 0);
    const due = r.museum_due + (rate * Math.max(0, t - (r.museum_at ?? t))) / 3600_000, coins = Math.floor(due + 1e-6);
    db.run('UPDATE players SET museum_at = ?, museum_due = ? WHERE id = ?', t, Math.max(0, due - coins), player);
    if (coins) { this.g.log('museumPay', player, { coins }); this.g.give(player, coins, 0, after); }
    return coins;
  }
  view(player: number, me: number): MuseumView {
    const { db } = this.g, p = db.get('SELECT id, name FROM players WHERE id = ?', player) ?? refuse('bad');
    return {
      id: p.id, name: p.name, club: this.g.clubOf(player)?.name ?? null, mine: player === me,
      items: db.all("SELECT i.id, printf('#%06d', s.serial) AS serial, i.type, i.month, q.name AS by FROM items i JOIN object_ids s ON s.ref='item:'||i.id LEFT JOIN finds f ON f.item = i.id LEFT JOIN players q ON q.id = f.player WHERE i.owner = ? AND i.place = 'museum' AND i.sold_at IS NULL ORDER BY f.at DESC", player)
        .map((r) => ({ id: r.id, mark:this.g.lore.mark(r.id), serial: r.serial, type: r.type, month: r.month, by: r.by })),
    };
  }
  /** Collezioni da visitare: prima quelle con più tipi diversi. */
  list(me: number): MuseumRow[] {
    return this.g.db.all(
      `SELECT p.id, p.name, c.name AS club, count(*) AS pieces, count(DISTINCT i.type) AS kinds
       FROM (SELECT owner,type,place,sold_at FROM items UNION ALL SELECT player,'copper-tablet','museum',NULL FROM copper WHERE player IS NOT NULL) i JOIN players p ON p.id = i.owner LEFT JOIN members m ON m.player = p.id LEFT JOIN clubs c ON c.id = m.club
       WHERE i.place = 'museum' AND i.sold_at IS NULL GROUP BY p.id ORDER BY kinds DESC, pieces DESC, p.name`)
      .map((r) => ({ id: r.id, name: r.name, club: r.club, pieces: r.pieces, kinds: r.kinds, me: r.id === me }));
  }
}
