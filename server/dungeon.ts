// Dungeon: code Ranked, guerre tra Club e gare. Ogni gara ha un terreno proprio, sullo stesso server.
import { randomBytes, randomInt } from 'node:crypto';
import { findType, REWARD } from '../src/shared/catalog';
import type { DungeonView, MatchRow, MatchView, ServerMessage, Standing, WarRow, WarSide, WarView } from '../src/shared/protocol';
import { expected, gatherTen, pairUp, PLACEMENT, rankOf, REPEAT_DAYS, repeatFactor, splitTeams, START_MMR, stepOf, WAR_MAX, winnerOf, type Mode, type Ranked, type Score } from '../src/shared/rank';
import { arenaStart, generateArena, PLACES, type ArenaSize, type Vec2 } from '../src/shared/world';
import { arenaStock, arenaWater, bury, sink } from './bury';
import type { Row } from './db';
import { Field, memoryStore, refuse, type Item } from './field';
import type { Area, Game, Session } from './game';

type Later = (() => void)[];
type Side = 0 | 1;
interface Mate { player: number; name: string; side: Side; ready: boolean; quit: boolean; points: number; count: number }
export interface Match {
  id: number; mode: Mode; area: Area; size: ArenaSize; mates: Map<number, Mate>; names: [string, string]; war: Row | null;
  state: 'loading' | 'countdown' | 'playing' | 'over';
  since: number; startsAt: number; endsAt: number;
  /** momento in cui una parte è rimasta senza nessuno collegato */
  empty: [number | null, number | null];
  best: { player: string; type: string; points: number } | null;
  result: { winner: Side | -1; void?: boolean; delta?: [number, number]; before: Map<number, number>; after: Map<number, number>; games: Map<number, number> } | null;
}
interface Waiting { player: number; mode: Ranked; mmr: number; since: number }

/** Quanto lontano dal portone si resta «presenti al Dungeon». */
const PRESENT = 9;
const LOAD_MS = 90_000, COUNTDOWN_MS = 5000, RESULT_MS = 40_000, FORFEIT_MS = 120_000;
const CLUB_STEP = 40;

export class Dungeon {
  readonly matches = new Map<number, Match>();
  private queue = new Map<number, Waiting>();

  /** `minutes`: durata delle Ranked e delle guerre tra Club. */
  constructor(private g: Game, private readonly minutes: { ranked: number; war: number }) {
    // le gare vivono in memoria: dopo un riavvio si annullano senza vincitori e le guerre si possono ripetere
    g.db.tx(() => {
      g.db.run("UPDATE matches SET state = 'cancelled', ended_at = ? WHERE state = 'playing'", g.time());
      g.db.run("UPDATE wars SET state = 'accepted', ok_a = 0, ok_b = 0, match = NULL WHERE state = 'playing'");
    });
  }

  private lasts(mode: Mode): number { return mode === 'war' ? this.minutes.war : this.minutes.ranked; }

  // ------------------------------------------------------------ presenza e code

  near(s: Session | undefined): boolean { return !!s && !s.area.match && Math.hypot(s.view.x - PLACES.dungeon.x, s.view.z - PLACES.dungeon.z) <= PRESENT; }
  /** Per una guerra basta essere collegati e non in un'altra gara, ovunque ci si trovi. */
  private free(player: number): boolean { const s = this.g.sessionOf(player); return !!s && !s.area.match; }
  private here(player: number): boolean { return this.near(this.g.sessionOf(player)); }

  rating(player: number, mode: Ranked): { mmr: number; games: number } {
    const r = this.g.db.get('SELECT mmr, games FROM ratings WHERE player = ? AND mode = ?', player, mode);
    return { mmr: r?.mmr ?? START_MMR, games: r?.games ?? 0 };
  }
  standing(player: number, mode: Ranked): Standing {
    const r = this.g.db.get('SELECT * FROM ratings WHERE player = ? AND mode = ?', player, mode);
    return { rank: r && r.games >= PLACEMENT ? rankOf(r.mmr) : null, games: r?.games ?? 0, wins: r?.wins ?? 0, losses: r?.losses ?? 0, draws: r?.draws ?? 0 };
  }

  enqueue(s: Session, mode: unknown, after: Later): void {
    if (mode !== 'r1' && mode !== 'r5') return refuse('bad');
    if (!this.near(s)) refuse('notDungeon');
    const { mmr } = this.rating(s.player, mode);
    after.push(() => { this.queue.set(s.player, { player: s.player, mode, mmr, since: this.g.time() }); this.changed(); });
  }
  unqueue(s: Session, after: Later): void { after.push(() => { if (this.queue.delete(s.player)) this.changed(); }); }
  waiting(mode: Ranked): number[] { return [...this.queue.values()].filter((w) => w.mode === mode).map((w) => w.player); }
  /** Fine di una prova: le gare con i giocatori di prova si annullano, senza vincitori. */
  dropPlayers(ids: Set<number>): void {
    for (const p of ids) this.queue.delete(p);
    for (const m of this.matches.values()) if (m.state !== 'over' && [...m.mates.keys()].some((p) => ids.has(p))) this.cancel(m, this.g.time());
  }
  /** Tutto da capo: niente code né gare. Chi era in gara va riportato sulla mappa da chi chiama. */
  clear(): void { this.queue.clear(); this.matches.clear(); }
  /** Chi è davanti al portone o segue una guerra ricarica la schermata. */
  changed(): void { this.g.broadcast({ t: 'dungeon' }); }
  private tell(player: number, m: ServerMessage): void { this.g.sessionOf(player)?.send(m); }

  tick(t: number): void {
    let moved = false;
    for (const w of [...this.queue.values()]) if (!this.here(w.player)) { this.queue.delete(w.player); this.tell(w.player, { t: 'dungeon', note: 'queueLeft' }); moved = true; }
    const of = (mode: Ranked) => [...this.queue.values()].filter((w) => w.mode === mode);
    for (let two = pairUp(of('r1'), t); two; two = pairUp(of('r1'), t)) { this.create('r1', [[two[0].player], [two[1].player]]); moved = true; }
    for (let ten = gatherTen(of('r5')); ten; ten = gatherTen(of('r5'))) { const [a, b] = splitTeams(ten); this.create('r5', [a.map((x) => x.player), b.map((x) => x.player)]); moved = true; }
    if (moved) this.changed();
    for (const m of this.matches.values()) this.step(m, t);
  }

  // ------------------------------------------------------------ gare

  matchOf(player: number): Match | null {
    for (const m of this.matches.values()) { const p = m.mates.get(player); if (p && !p.quit && m.state !== 'over') return m; }
    return null;
  }
  /** Posto in cui un partecipante entra o rientra. */
  startOf(m: Match, player: number): Vec2 {
    const p = m.mates.get(player)!, team = [...m.mates.values()].filter((x) => x.side === p.side);
    return arenaStart(m.area.field.world, p.side, team.indexOf(p));
  }

  private create(mode: Mode, sides: [number[], number[]], war: Row | null = null): Match {
    const g = this.g, t = g.time(), size: ArenaSize = sides[0].length === 1 ? 'duel' : 'team', seed = randomInt(1, 2 ** 31);
    const world = generateArena(seed, size);
    const id = g.db.tx(() => {
      const { id } = g.db.run("INSERT INTO matches (mode, state, at, minutes, seed, war) VALUES (?, 'playing', ?, ?, ?, ?)", mode, t, this.lasts(mode), seed, war?.id ?? null);
      sides.forEach((l, side) => { for (const p of l) g.db.run('INSERT INTO match_players (match, player, side) VALUES (?, ?, ?)', id, p, side); });
      if (war) g.db.run("UPDATE wars SET state = 'playing', match = ? WHERE id = ?", id, war.id);
      g.log('match', null, { match: id, mode, sides, seed });
      return id;
    });
    const area: Area = { key: `match:${id}`, match: null, field: undefined as unknown as Field };
    area.field = new Field(world, memoryStore(), g.showIn(area), () => g.time());
    const secret = randomBytes(16).toString('hex'), stock = [...bury(world, arenaStock(size), `g${id}`, secret), ...sink(world, arenaWater(size), `g${id}w`, secret)];
    g.db.tx(() => {
      for (const it of stock) {
        g.db.run('INSERT INTO object_ids(ref) VALUES (?)', 'item:' + it.id);
        area.field.addItem({ ...it, state: 'buried', hole: null });
      }
    });
    const name = (p: number) => g.db.get('SELECT name FROM players WHERE id = ?', p)!.name as string;
    const mates = new Map<number, Mate>();
    sides.forEach((l, side) => { for (const p of l) mates.set(p, { player: p, name: name(p), side: side as Side, ready: false, quit: false, points: 0, count: 0 }); });
    const m: Match = {
      id, mode, area, size, mates, war, state: 'loading', since: t, startsAt: 0, endsAt: 0, empty: [null, null], best: null, result: null,
      names: war ? [war.name_a, war.name_b] : mode === 'r1' ? [name(sides[0][0]), name(sides[1][0])] : ['', ''],
    };
    area.match = m;
    this.matches.set(id, m);
    for (const p of mates.keys()) { this.queue.delete(p); const s = g.sessionOf(p); if (s) g.enter(s, area, this.startOf(m, p)); }
    this.show(m);
    return m;
  }

  /** Il browser ha finito di caricare la mappa di gara. */
  ready(s: Session): void {
    const m = s.area.match, p = m?.mates.get(s.player);
    if (!m || !p || p.ready) return;
    p.ready = true;
    this.step(m, this.g.time());
    this.show(m);
  }
  /** Prima del via e a tempo scaduto nessuno cerca e nessuno scava. */
  live(m: Match): boolean { const t = this.g.time(); return (m.state === 'countdown' || m.state === 'playing') && t >= m.startsAt && t < m.endsAt; }
  assertLive(m: Match): void { if (!this.live(m)) refuse(m.state === 'loading' || this.g.time() < m.startsAt ? 'notStarted' : 'timeUp'); }

  private step(m: Match, t: number): void {
    const team = (side: Side) => [...m.mates.values()].filter((p) => p.side === side && !p.quit), online = (p: Mate) => this.g.sessionOf(p.player)?.area === m.area;
    if (m.state === 'loading') {
      if ([0, 1].some((x) => !team(x as Side).length) || t - m.since > LOAD_MS) return this.cancel(m, t);
      if ([...m.mates.values()].every((p) => p.quit || (p.ready && online(p)))) { m.state = 'countdown'; m.startsAt = t + COUNTDOWN_MS; m.endsAt = m.startsAt + this.lasts(m.mode) * 60_000; this.show(m); }
      return;
    }
    if (m.state === 'countdown' && t >= m.startsAt) { m.state = 'playing'; this.show(m); }
    if (m.state === 'playing') {
      if (t >= m.endsAt) return this.finish(m, t);
      for (const side of [0, 1] as const) {
        if (!team(side).length) return this.finish(m, t, (1 - side) as Side);
        if (team(side).some(online)) m.empty[side] = null;
        else if (t - (m.empty[side] ??= t) > FORFEIT_MS) return this.finish(m, t, (1 - side) as Side);
      }
    }
    if (m.state === 'over' && t - m.since > RESULT_MS) this.dissolve(m);
  }

  private score(m: Match): [Score, Score] {
    const out: [Score, Score] = [{ points: 0, count: 0 }, { points: 0, count: 0 }];
    for (const p of m.mates.values()) { out[p.side].points += p.points; out[p.side].count += p.count; }
    return out;
  }

  take(s: Session, m: Match, id: string, near: (x: number, z: number) => void, after: Later): unknown {
    this.assertLive(m);
    const { it, hole } = m.area.field.exposed(id);
    near(hole.x, hole.z);
    return this.gain(s, m, it, () => m.area.field.remove(it, hole), after);
  }
  /** Assegna un pezzo di gara; `lift` lo toglie dal terreno. */
  gain(s: Session, m: Match, it: Item, lift: () => void, after: Later): unknown {
    const id = it.id, p = m.mates.get(s.player)!, t = this.g.time();
    const type = findType(it.type), { points } = REWARD[type.rarity];
    this.g.db.run('INSERT INTO match_finds VALUES (?, ?, ?, ?, ?, ?)', m.id, id, s.player, it.type, points, t);
    this.g.log('matchFind', s.player, { match: m.id, item: id, type: it.type, points });
    after.push(() => {
      lift();
      if (type.rarity === 'junk') return;
      p.points += points; p.count++;
      if (!m.best || points > m.best.points) m.best = { player: p.name, type: it.type, points };
      this.g.say(m.area, { t: 'log', entry: { kind: 'find', at: t, name: p.name, type: it.type, rarity: type.rarity } });
      this.show(m);
    });
    return { serial: this.g.db.serial('item:' + id), type: it.type, points, xp: 0, match: true };
  }

  quit(s: Session, after: Later): void {
    const m = s.area.match;
    if (!m) return refuse('bad');
    after.push(() => {
      if (m.state !== 'over') m.mates.get(s.player)!.quit = true;
      this.g.home(s);
      if (m.state !== 'over') { this.step(m, this.g.time()); this.show(m); }
      else if (![...this.g.sessions].some((x) => x.area === m.area)) this.dissolve(m);
    });
  }
  /** Un compagno pianta un segno visibile alla sua squadra. */
  flag(s: Session, x: number, z: number, after: Later): void {
    const m = s.area.match, side = m?.mates.get(s.player)?.side;
    if (!m) return refuse('bad');
    after.push(() => { for (const o of this.g.sessions) if (o !== s && o.area === m.area && m.mates.get(o.player)?.side === side) o.send({ t: 'flag', x, z, name: s.view.name }); });
  }

  private cancel(m: Match, t: number): void {
    this.g.db.tx(() => {
      this.g.db.run("UPDATE matches SET state = 'cancelled', ended_at = ? WHERE id = ?", t, m.id);
      if (m.war) this.g.db.run("UPDATE wars SET state = 'accepted', ok_a = 0, ok_b = 0, match = NULL WHERE id = ?", m.war.id);
      this.g.log('matchOff', null, { match: m.id });
    });
    m.state = 'over'; m.since = t - RESULT_MS + 8000;
    m.result = { winner: -1, void: true, before: new Map(), after: new Map(), games: new Map() };
    this.show(m); this.changed();
  }

  private finish(m: Match, t: number, forced?: Side): void {
    const g = this.g, score = this.score(m), winner = forced ?? winnerOf(...score), won = (side: Side) => (winner === -1 ? 0.5 : winner === side ? 1 : 0);
    const result: NonNullable<Match['result']> = { winner, before: new Map(), after: new Map(), games: new Map() };
    const later: Later = [];
    g.db.tx(() => {
      // una sola chiusura per gara
      if (!g.db.run("UPDATE matches SET state = 'done', winner = ?, ended_at = ? WHERE id = ? AND state = 'playing'", winner, t, m.id).changes) return;
      if (m.mode === 'war') result.delta = this.settleWar(m, score, winner, t);
      else {
        const mode = m.mode, now = new Map([...m.mates.keys()].map((p) => [p, this.rating(p, mode)]));
        const mean = (side: Side) => { const l = [...m.mates.values()].filter((p) => p.side === side); return l.reduce((a, p) => a + now.get(p.player)!.mmr, 0) / l.length; };
        const teams = [mean(0), mean(1)];
        for (const p of m.mates.values()) {
          const r = now.get(p.player)!, s = won(p.side), next = Math.max(0, r.mmr + stepOf(r.games) * (s - expected(teams[p.side], teams[1 - p.side])));
          result.before.set(p.player, r.mmr); result.after.set(p.player, next); result.games.set(p.player, r.games + 1);
          g.db.run(`INSERT INTO ratings VALUES (?, ?, ?, 1, ?, ?, ?) ON CONFLICT (player, mode) DO UPDATE SET mmr = excluded.mmr, games = games + 1,
            wins = wins + excluded.wins, losses = losses + excluded.losses, draws = draws + excluded.draws`, p.player, mode, next, +(s === 1), +(s === 0), +(s === 0.5));
          g.db.run('UPDATE match_players SET before = ?, after = ? WHERE match = ? AND player = ?', r.mmr, next, m.id, p.player);
        }
      }
      g.log('matchEnd', null, { match: m.id, mode: m.mode, score, winner, forced: forced !== undefined, delta: result.delta });
      for (const p of m.mates.keys()) g.award(p, later);
    });
    m.state = 'over'; m.since = t; m.result = result;
    for (const f of later) f();
    this.show(m);
    for (const p of m.mates.keys()) { const s = g.sessionOf(p); if (s) { g.badge(s); s.send({ t: 'profile', profile: g.profile(p) }); } }
    if (m.mode === 'war') {
      g.broadcast({ t: 'club' });
      g.broadcast({ t: 'log', entry: { kind: 'war', at: t, clubs: m.names, end: { winner, points: [score[0].points, score[1].points], forfeit: forced !== undefined } } });
    }
    this.changed();
  }

  /** Tutti tornano davanti al portone e il terreno di gara sparisce. */
  private dissolve(m: Match): void {
    for (const s of [...this.g.sessions]) if (s.area === m.area) this.g.home(s);
    this.matches.delete(m.id);
  }

  view(m: Match, viewer: number): MatchView {
    const r = m.result, mode = m.mode, of = (map: Map<number, number>, games: number) => (map.has(viewer) && games >= PLACEMENT ? rankOf(map.get(viewer)!) : null);
    return {
      id: m.id, mode, state: m.state, mine: m.mates.get(viewer)?.side ?? 0, names: m.names, minutes: this.lasts(mode), startsAt: m.startsAt, endsAt: m.endsAt, score: this.score(m),
      mates: [...m.mates.values()].map((p) => ({ id: p.player, name: p.name, side: p.side, ready: p.ready, here: !p.quit && this.g.sessionOf(p.player)?.area === m.area, points: p.points, count: p.count })),
      ...(r ? { result: { winner: r.winner, best: m.best, void: r.void, delta: r.delta, ...(mode !== 'war' && !r.void ? { before: of(r.before, (r.games.get(viewer) ?? 1) - 1), after: of(r.after, r.games.get(viewer) ?? 0), games: r.games.get(viewer) } : {}) } } : {}),
    };
  }
  private show(m: Match): void { for (const s of this.g.sessions) if (s.area === m.area) s.send({ t: 'match', match: this.view(m, s.player) }); }

  // ------------------------------------------------------------ guerre tra Club

  private leading(s: Session): Row {
    const c = this.g.clubOf(s.player);
    return c && c.leader === s.player ? c : refuse('notLeader');
  }
  private war(s: Session, id: number, ...states: string[]): { w: Row; side: Side; me: Row } {
    const me = this.leading(s), w = this.g.db.get('SELECT * FROM wars WHERE id = ?', id);
    if (!w || (w.a !== me.id && w.b !== me.id) || !states.includes(w.state)) return refuse('noWar');
    return { w, side: w.a === me.id ? 0 : 1, me };
  }
  private leaderOf(club: number): number | undefined { return this.g.db.get('SELECT leader FROM clubs WHERE id = ?', club)?.leader; }
  private notify(club: number, note: Extract<ServerMessage, { t: 'dungeon' }>['note'], name: string, after: Later): void {
    after.push(() => { const l = this.leaderOf(club); if (l !== undefined) this.tell(l, { t: 'dungeon', note, club: name }); this.changed(); });
  }

  declare(s: Session, club: number, after: Later): void {
    const me = this.leading(s), other = this.g.db.get('SELECT * FROM clubs WHERE id = ?', club);
    if (!other || other.id === me.id) return refuse('bad');
    if (this.g.db.get("SELECT 1 FROM wars WHERE state IN ('sent','accepted','playing') AND ((a = ? AND b = ?) OR (a = ? AND b = ?))", me.id, club, club, me.id)) refuse('warOpen');
    const { id } = this.g.db.run("INSERT INTO wars (a, b, name_a, name_b, state, at) VALUES (?, ?, ?, ?, 'sent', ?)", me.id, club, me.name, other.name, this.g.time());
    this.g.log('warSent', s.player, { war: id, from: me.id, to: club });
    this.notify(club, 'warSent', me.name, after);
  }
  answer(s: Session, id: number, accept: boolean, after: Later): void {
    const { w, side } = this.war(s, id, 'sent');
    if (side !== 1) refuse('bad');
    this.g.db.run('UPDATE wars SET state = ?, ended_at = ? WHERE id = ?', accept ? 'accepted' : 'refused', accept ? null : this.g.time(), id);
    this.g.log(accept ? 'warAccepted' : 'warRefused', s.player, { war: id });
    this.notify(w.a, accept ? 'warAccepted' : 'warRefused', w.name_b, after);
    if (accept) after.push(() => this.g.broadcast({ t: 'log', entry: { kind: 'war', at: this.g.time(), clubs: [w.name_a, w.name_b] } }));
  }
  /** Una sfida non ancora giocata si può ritirare: nessuna vittoria, nessuna sconfitta. */
  withdraw(s: Session, id: number, after: Later): void {
    const { w, side, me } = this.war(s, id, 'sent', 'accepted');
    if (w.state === 'sent' && side === 1) refuse('bad');
    this.g.db.run("UPDATE wars SET state = 'off', ended_at = ? WHERE id = ?", this.g.time(), id);
    this.g.log('warOff', s.player, { war: id });
    this.notify(side ? w.a : w.b, 'warOff', me.name, after);
  }
  private members(club: number): Set<number> { return new Set(this.g.db.all('SELECT player FROM members WHERE club = ?', club).map((r) => r.player as number)); }
  private line(w: Row, side: Side): number[] { const all = this.members(side ? w.b : w.a); return (JSON.parse(side ? w.line_b : w.line_a) as number[]).filter((p) => all.has(p)); }
  lineUp(s: Session, id: number, players: unknown, after: Later): void {
    const { side, me } = this.war(s, id, 'accepted'), all = this.members(me.id);
    if (!Array.isArray(players) || players.length > WAR_MAX || new Set(players).size !== players.length || !players.every((p) => all.has(p))) return refuse('bad');
    // cambiare formazione annulla le conferme già date
    this.g.db.run(`UPDATE wars SET ${side ? 'line_b' : 'line_a'} = ?, ok_a = 0, ok_b = 0 WHERE id = ?`, JSON.stringify(players), id);
    this.g.log('warLine', s.player, { war: id, side, players });
    after.push(() => this.changed());
  }
  confirm(s: Session, id: number, after: Later): void {
    const { w, side } = this.war(s, id, 'accepted'), lines: [number[], number[]] = [this.line(w, 0), this.line(w, 1)];
    if (!lines[0].length || lines[0].length !== lines[1].length) refuse('warUneven');
    if (lines.flat().some((p) => !this.free(p))) refuse('warMissing');
    this.g.db.run(`UPDATE wars SET ${side ? 'ok_b' : 'ok_a'} = 1 WHERE id = ?`, id);
    this.g.log('warReady', s.player, { war: id, side });
    const go = side ? w.ok_a : w.ok_b;
    after.push(() => { if (go) this.create('war', lines, w); this.changed(); });
  }
  /** Un Club che si scioglie chiude le sue sfide. */
  clubGone(club: number): void { this.g.db.run("UPDATE wars SET state = 'off', ended_at = ? WHERE state IN ('sent','accepted') AND (a = ? OR b = ?)", this.g.time(), club, club); }

  private settleWar(m: Match, score: [Score, Score], winner: Side | -1, t: number): [number, number] {
    const w = m.war!, db = this.g.db, clubs = [db.get('SELECT * FROM clubs WHERE id = ?', w.a), db.get('SELECT * FROM clubs WHERE id = ?', w.b)];
    const ra = clubs[0]?.rating ?? START_MMR, rb = clubs[1]?.rating ?? START_MMR;
    const ids = [w.a, w.b], winId = winner === -1 ? 0 : ids[winner], loseId = winner === -1 ? 0 : ids[1 - winner];
    const again = winner === -1 ? 0 : db.get(`SELECT count(*) AS n FROM wars WHERE state = 'done' AND ended_at > ? AND ((a = ? AND b = ? AND winner = 0) OR (b = ? AND a = ? AND winner = 1))`, t - REPEAT_DAYS * 86400_000, winId, loseId, winId, loseId)!.n;
    const d = Math.round(CLUB_STEP * ((winner === -1 ? 0.5 : winner === 0 ? 1 : 0) - expected(ra, rb)) * repeatFactor(again));
    const delta: [number, number] = [d, -d];
    [ra, rb].forEach((r, i) => { const next = Math.max(0, r + delta[i]); delta[i] = next - r; db.run('UPDATE clubs SET rating = ?, wars = wars + 1 WHERE id = ?', next, ids[i]); });
    db.run(`UPDATE wars SET state = 'done', winner = ?, points_a = ?, points_b = ?, count_a = ?, count_b = ?, delta_a = ?, delta_b = ?, ended_at = ? WHERE id = ?`,
      winner, score[0].points, score[1].points, score[0].count, score[1].count, delta[0], delta[1], t, w.id);
    return delta;
  }

  // ------------------------------------------------------------ schermate

  private wars(player: number): WarView[] {
    const club = this.g.clubOf(player);
    if (!club) return [];
    return this.g.db.all("SELECT * FROM wars WHERE state IN ('sent','accepted') AND (a = ? OR b = ?) ORDER BY at DESC", club.id, club.id).map((w): WarView => {
      const side = (i: Side): WarSide => {
        const c = this.g.db.get('SELECT c.*, p.name AS chief FROM clubs c JOIN players p ON p.id = c.leader WHERE c.id = ?', i ? w.b : w.a)!;
        return { club: c.id, name: c.name, rank: rankOf(c.rating), leader: c.chief, ok: !!(i ? w.ok_b : w.ok_a), line: this.line(w, i).map((p) => ({ id: p, name: this.g.db.get('SELECT name FROM players WHERE id = ?', p)!.name, ready: this.free(p) })) };
      };
      return { id: w.id, state: w.state, mine: w.a === club.id ? 0 : 1, sides: [side(0), side(1)], minutes: this.minutes.war };
    });
  }
  private history(player: number): MatchRow[] {
    return this.g.db.all("SELECT m.id, m.mode, m.ended_at AS at, m.winner, p.side FROM match_players p JOIN matches m ON m.id = p.match WHERE p.player = ? AND m.state = 'done' ORDER BY m.id DESC LIMIT 15", player).map((r): MatchRow => {
      const sum = (mine: boolean) => this.g.db.get("SELECT coalesce(sum(f.points), 0) AS points, count(f.item) AS count FROM match_finds f JOIN match_players q ON q.match = f.match AND q.player = f.player WHERE f.match = ? AND f.points > 0 AND (q.side = ?) = ?", r.id, r.side, mine ? 1 : 0)!;
      const a = sum(true), b = sum(false);
      return { id: r.id, mode: r.mode, at: r.at, result: r.winner === -1 ? 'draw' : r.winner === r.side ? 'won' : 'lost', points: [a.points, b.points], finds: [a.count, b.count] };
    });
  }
  dungeonView(player: number): DungeonView {
    const w = this.queue.get(player), count = (mode: Ranked) => [...this.queue.values()].filter((x) => x.mode === mode).length;
    return { minutes: this.minutes.ranked, warMinutes: this.minutes.war, queue: w ? { mode: w.mode, waiting: count(w.mode), since: w.since } : null, online: { r1: count('r1'), r5: count('r5') }, wars: this.wars(player), history: this.history(player) };
  }
  warRows(): WarRow[] {
    return this.g.db.all("SELECT * FROM wars WHERE state = 'done' ORDER BY ended_at DESC LIMIT 20").map((w) => ({ id: w.id, at: w.ended_at, clubs: [w.name_a, w.name_b], points: [w.points_a, w.points_b], finds: [w.count_a, w.count_b], winner: w.winner, delta: [w.delta_a, w.delta_b] }));
  }
}
