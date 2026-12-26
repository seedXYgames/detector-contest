// Aste e scambi fra giocatori. In un'asta il pezzo e le monete dell'offerta migliore li tiene il banco fino alla fine;
// una proposta di scambio non blocca nulla: si verifica tutto quando l'altro accetta.
import { FIND, RARITIES } from '../src/shared/catalog';
import type { Counts, MarketNote, MarketView } from '../src/shared/protocol';
import type { Row } from './db';
import { refuse } from './field';
import type { Game, Session } from './game';

type Later = (() => void)[];
const MINUTE = 60_000;
/** Durate ammesse di un'asta, in minuti. */
export const AUCTION_MINUTES = [10, 60, 720];
const MOST = { auctions: 5, offers: 5, types: 6, each: 20, coins: 1_000_000 };
/** Un'offerta negli ultimi istanti lascia agli altri il tempo di rispondere. */
const LAST_CALL = 30_000;
const OFFER_LIFE = 24 * 60 * MINUTE;

export const nextBid = (a: Row): number => (a.bid === null ? a.min : a.bid + Math.max(1, Math.ceil(a.bid * 0.05)));
const coins = (v: number, least = 0): number => (Number.isInteger(v) && v >= least && v <= MOST.coins ? v : refuse('price'));
const counts = (v: unknown): Counts => {
  if (!v || typeof v !== 'object') return refuse('bad');
  const list = Object.entries(v).filter(([, n]) => n);
  if (list.length > MOST.types) refuse('bad');
  for (const [type, n] of list) if (!FIND.has(type) || !Number.isInteger(n) || n < 1 || n > MOST.each) refuse('bad');
  return Object.fromEntries(list.sort(([a], [b]) => RARITIES.indexOf(FIND.get(b)!.rarity) - RARITIES.indexOf(FIND.get(a)!.rarity)));
};

export class Market {
  constructor(private g: Game) {}
  private free(s: Session): void { if (s.area.match) refuse('inMatch'); }
  private tell(player: number, note: MarketNote, more: { name?: string; type?: string; n?: number }, after: Later): void { after.push(() => this.g.sessionOf(player)?.send({ t: 'market', note, ...more })); }
  private changed(after: Later): void { after.push(() => this.g.broadcast({ t: 'market' })); }

  // ------------------------------------------------------------ aste

  sell(s: Session, item: string, min: number, buyout: number | null, minutes: number, after: Later): { id: number } {
    this.free(s);
    const { db } = this.g, t = this.g.time();
    coins(min, 1);
    if (buyout !== null && coins(buyout, 1) < min) refuse('price');
    if (!AUCTION_MINUTES.includes(minutes)) refuse('bad');
    if (db.get("SELECT count(*) AS n FROM auctions WHERE seller = ? AND state = 'open'", s.player)!.n >= MOST.auctions) refuse('tooMany');
    if (!db.run("UPDATE items SET place = 'sale' WHERE id = ? AND owner = ? AND sold_at IS NULL AND place = 'bag'", item, s.player).changes) refuse('notYours');
    const type = db.get('SELECT type FROM items WHERE id = ?', item)!.type;
    const { id } = db.run('INSERT INTO auctions (item, type, seller, min, buyout, at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)', item, type, s.player, min, buyout, t, t + minutes * MINUTE);
    this.g.log('auction', s.player, { auction: id, item, min, buyout, minutes });
    this.changed(after);
    return { id };
  }
  bid(s: Session, id: number, amount: number, after: Later): { won: boolean } {
    this.free(s);
    const { db } = this.g, t = this.g.time(), a = db.get("SELECT * FROM auctions WHERE id = ? AND state = 'open' AND ends_at > ?", id, t) ?? refuse('noAuction');
    if (a.seller === s.player) refuse('ownAuction');
    const won = a.buyout !== null && amount >= a.buyout, pay = won ? a.buyout : coins(amount, 1);
    if (!won && pay < nextBid(a)) refuse('lowBid');
    // prima si restituisce l'offerta superata: chi rilancia su se stesso paga solo la differenza
    if (a.bidder !== s.player) this.g.requireSpace(s.player);
    if (a.bidder !== null) this.g.give(a.bidder, a.bid, 0, after);
    this.g.pay(s, pay);
    db.run('UPDATE auctions SET bid = ?, bidder = ?, ends_at = max(ends_at, ?) WHERE id = ?', pay, s.player, t + LAST_CALL, id);
    this.g.log('bid', s.player, { auction: id, bid: pay });
    if (a.bidder !== null && a.bidder !== s.player) this.tell(a.bidder, 'outbid', { name: s.view.name, type: a.type, n: pay }, after);
    if (a.bidder === null && !won) this.g.give(a.seller, 0, 0, after);
    if (won) this.settle(db.get('SELECT * FROM auctions WHERE id = ?', id)!, after);
    this.changed(after);
    return { won };
  }
  /** Si può ritirare solo un'asta senza offerte. */
  withdraw(s: Session, id: number, after: Later): void {
    const a = this.g.db.get("SELECT * FROM auctions WHERE id = ? AND seller = ? AND state = 'open'", id, s.player) ?? refuse('noAuction');
    if (a.bidder !== null) refuse('hasBid');
    this.close(a, 'unsold');
    this.g.log('auctionOff', s.player, { auction: id });
    this.changed(after);
  }
  private close(a: Row, state: 'sold' | 'unsold'): void {
    const { db } = this.g;
    db.run('UPDATE auctions SET state = ?, ends_at = min(ends_at, ?) WHERE id = ?', state, this.g.time(), a.id);
    if (state === 'sold') db.run("UPDATE items SET owner = ?, place = 'bag' WHERE id = ?", a.bidder, a.item); else db.run("UPDATE items SET place = 'bag' WHERE id = ?", a.item);
  }
  private settle(a: Row, after: Later): void {
    if (a.bidder === null) { this.close(a, 'unsold'); this.tell(a.seller, 'unsold', { type: a.type }, after); return; }
    this.close(a, 'sold');
    this.g.give(a.seller, a.bid, 0, after);
    this.g.log('auctionSold', a.seller, { auction: a.id, item: a.item, to: a.bidder, price: a.bid });
    this.g.give(a.bidder, 0, 0, after);
    const name = (id: number): string => this.g.db.get('SELECT name FROM players WHERE id = ?', id)?.name ?? '';
    this.tell(a.seller, 'sold', { name: name(a.bidder), type: a.type, n: a.bid }, after);
    this.tell(a.bidder, 'won', { name: name(a.seller), type: a.type, n: a.bid }, after);
  }
  tick(t: number): void {
    const { db } = this.g, over = db.all("SELECT * FROM auctions WHERE state = 'open' AND ends_at <= ?", t);
    const old = db.get("SELECT count(*) AS n FROM offers WHERE state = 'open' AND at < ?", t - OFFER_LIFE)!.n;
    if (!over.length && !old) return;
    const after: Later = [];
    db.tx(() => { for (const a of over) this.settle(a, after); if (old) db.run("UPDATE offers SET state = 'off' WHERE state = 'open' AND at < ?", t - OFFER_LIFE); });
    this.changed(after);
    for (const f of after) f();
  }

  // ------------------------------------------------------------ scambi

  /** Pezzi che un giocatore collegato ha nello zaino, per tipo. */
  bagOf(player: number): Counts {
    if (!this.g.sessionOf(player)) refuse('away');
    return Object.fromEntries(this.g.db.all("SELECT type, count(*) AS n FROM items WHERE owner = ? AND place = 'bag' AND sold_at IS NULL GROUP BY type", player).map((r) => [r.type, r.n]));
  }
  private pick(player: number, want: Counts): string[] {
    return Object.entries(want).flatMap(([type, n]) => {
      const l = this.g.db.all("SELECT id FROM items WHERE owner = ? AND place = 'bag' AND sold_at IS NULL AND type = ? ORDER BY id LIMIT ?", player, type, n);
      return l.length < n ? refuse('tradeGone') : l.map((r) => r.id as string);
    });
  }
  offer(s: Session, to: number, give: unknown, want: unknown, pay: number, ask: number, after: Later): { id: number } {
    this.free(s);
    const { db } = this.g, a = counts(give), b = counts(want);
    coins(pay); coins(ask);
    if (to === s.player || !this.g.sessionOf(to)) refuse('away');
    // da ogni parte deve esserci qualcosa, e le monete vanno in una sola direzione
    if ((!Object.keys(a).length && !pay) || (!Object.keys(b).length && !ask) || (pay && ask) || (!Object.keys(a).length && !Object.keys(b).length)) refuse('emptyTrade');
    if (db.get("SELECT count(*) AS n FROM offers WHERE a = ? AND state = 'open'", s.player)!.n >= MOST.offers) refuse('tooMany');
    this.pick(s.player, a); this.pick(to, b);
    if (pay && db.get('SELECT money FROM players WHERE id = ?', s.player)!.money < pay) refuse('money');
    const { id } = db.run('INSERT INTO offers (a, b, give, want, pay, ask, at) VALUES (?, ?, ?, ?, ?, ?, ?)', s.player, to, JSON.stringify(a), JSON.stringify(b), pay, ask, this.g.time());
    this.g.log('offer', s.player, { offer: id, to, give: a, want: b, pay, ask });
    this.tell(to, 'offer', { name: s.view.name }, after);
    return { id };
  }
  answer(s: Session, id: number, accept: boolean, after: Later): void {
    this.free(s);
    const { db } = this.g, o = db.get("SELECT * FROM offers WHERE id = ? AND b = ? AND state = 'open'", id, s.player) ?? refuse('noOffer');
    if (accept) {
      const mine = this.pick(o.b, JSON.parse(o.want)), theirs = this.pick(o.a, JSON.parse(o.give));
      this.g.requireSpace(o.a, mine.length - theirs.length);
      this.g.requireSpace(o.b, theirs.length - mine.length);
      for (const [from, to, n, code] of [[o.a, o.b, o.pay, 'tradeGone'], [o.b, o.a, o.ask, 'money']] as const) {
        if (!n) continue;
        if (!db.run('UPDATE players SET money = money - ? WHERE id = ? AND money >= ?', n, from, n).changes) refuse(code);
        this.g.give(to, n, 0, after);
      }
      for (const i of mine) db.run('UPDATE items SET owner = ? WHERE id = ?', o.a, i);
      for (const i of theirs) db.run('UPDATE items SET owner = ? WHERE id = ?', o.b, i);
      this.g.log('trade', s.player, { offer: id, with: o.a, items: [...mine, ...theirs], pay: o.pay, ask: o.ask });
      this.g.give(o.a, 0, 0, after);
    }
    db.run('UPDATE offers SET state = ? WHERE id = ?', accept ? 'done' : 'refused', id);
    this.tell(o.a, accept ? 'accepted' : 'refused', { name: s.view.name }, after);
  }
  cancel(s: Session, id: number, after: Later): void {
    const o = this.g.db.get("SELECT b FROM offers WHERE id = ? AND a = ? AND state = 'open'", id, s.player) ?? refuse('noOffer');
    this.g.db.run("UPDATE offers SET state = 'off' WHERE id = ?", id);
    after.push(() => this.g.sessionOf(o.b)?.send({ t: 'market' }));
  }

  view(player: number): MarketView {
    const { db } = this.g;
    return {
      auctions: db.all("SELECT a.*, p.name AS who, q.name AS top FROM auctions a JOIN players p ON p.id = a.seller LEFT JOIN players q ON q.id = a.bidder WHERE a.state = 'open' AND a.ends_at > ? ORDER BY a.seller = ? DESC, a.ends_at LIMIT 300", this.g.time(), player)
        .map((a) => ({ id: a.id, mark:this.g.lore.mark(a.item), serial: db.serial('item:' + a.item), type: a.type, seller: a.who, mine: a.seller === player, bid: a.bid, bidder: a.top, leading: a.bidder === player, next: nextBid(a), buyout: a.buyout, endsAt: a.ends_at })),
      offers: db.all("SELECT o.*, p.name AS an, q.name AS bn FROM offers o JOIN players p ON p.id = o.a JOIN players q ON q.id = o.b WHERE o.state = 'open' AND (o.a = ? OR o.b = ?) ORDER BY o.id DESC LIMIT 50", player, player)
        .map((o) => { const mine = o.a === player, give = JSON.parse(o.give), want = JSON.parse(o.want); return { id: o.id, mine, name: mine ? o.bn : o.an, give: mine ? give : want, get: mine ? want : give, pay: mine ? o.pay : o.ask, earn: mine ? o.ask : o.pay, at: o.at }; }),
      history: db.all("SELECT * FROM auctions WHERE (seller = ? AND state <> 'open') OR (bidder = ? AND state = 'sold') ORDER BY ends_at DESC LIMIT 12", player, player)
        .map((a) => ({ id: a.id, serial: db.serial('item:' + a.item), type: a.type, at: a.ends_at, price: a.bid ?? a.min, kind: a.state === 'unsold' ? 'unsold' : a.seller === player ? 'sold' : 'won' })),
    };
  }

  /** Si chiudono aste e proposte di chi sparisce, e gli altri riprendono ciò che è loro. `keepHistory`: le vendite concluse restano nello storico. */
  dropPlayers(ids: Set<number>, after: Later, keepHistory = false): void {
    const { db } = this.g;
    for (const a of db.all("SELECT * FROM auctions WHERE state = 'open'")) {
      if (ids.has(a.seller)) { if (a.bidder !== null && !ids.has(a.bidder)) this.g.give(a.bidder, a.bid, 0, after); this.close({ ...a, bidder: null }, 'unsold'); }
      else if (ids.has(a.bidder)) db.run('UPDATE auctions SET bid = NULL, bidder = NULL WHERE id = ?', a.id);
    }
    if (keepHistory) for (const id of ids) db.run("UPDATE offers SET state = 'off' WHERE state = 'open' AND (a = ? OR b = ?)", id, id);
    else for (const id of ids) { db.run("DELETE FROM auctions WHERE state <> 'open' AND (seller = ? OR bidder = ?)", id, id); db.run('DELETE FROM offers WHERE a = ? OR b = ?', id, id); }
    this.changed(after);
  }
}
