// Il mondo condiviso. Il server decide tutto: posizioni dei reperti, scavi, denaro, punti, meteo e mese.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import {
  BATTERY_MINUTES, BATTERY_PRICE, DEFAULT_OUTFIT, DETECTORS, DIGGERS, findType, FREE_WEAR, HAIRS, isCelebrated, PINPOINTERS, REWARD, SKINS, TOOLS,
  WEAR_BY_KEY, WEAR_COLORS, type Body, type Outfit, type ToolSlot, type WearSlot,
} from '../src/shared/catalog';
import { monthKey } from '../src/shared/clock';
import { deepest, dugAt, HOLE_REACH, MAX_DEPTH, type Scoop } from '../src/shared/holes';
import type { BagItem, BoardRow, ClientMessage, ClubView, FindEntry, HoleView, LogEntry, PlayerView, Profile, ServerMessage, SkyView, Tool } from '../src/shared/protocol';
import { Instrument, pinpoint, QUIET, respond, type Target, type Weather } from '../src/shared/signal';
import { collide, diggable, generateWorld, GENERATOR_VERSION, inVillage, mineralAt, PLACE_REACH, PLACES, SPAWN, TreeIndex, type PlaceId, type World } from '../src/shared/world';
import { bury } from './bury';
import { Db, type Row } from './db';

type ItemState = 'buried' | 'wall' | 'clod' | 'seen' | 'taken';
interface Item extends Target { id: string; state: ItemState; hole: number | null }
interface Hole { id: number; x: number; z: number; scoops: Scoop[]; clod: { x: number; z: number }; closedAt: number | null; fadeUntil: number | null }

export interface Session {
  send(m: ServerMessage): void;
  close(): void;
  player: number;
  view: PlayerView;
  lastMove: number;
  lastDig: number;
  lastChat: number;
  logged: { x: number; z: number; at: number };
  instrument: Instrument;
  seenCoil: number;
}

export interface GameOptions { now?: () => number; timeZone?: string; /** durata della chiazza, ms (per le prove) */ fadeMs?: () => number; random?: () => number }

const WEATHERS: [Weather, number][] = [['sun', 5], ['cloudy', 4], ['wind', 2], ['fog', 1], ['rain', 3], ['snow', 1]];
const WEATHER_MINUTES = [4, 14] as const;
const MAX_SPEED = 6;
const REACH = { coil: 2.4, dig: 2.6, probe: 2.8, hand: 2.8 };
const DIG_PAUSE = 380;
const MINUTE = 60000;

/** Rifiuto previsto di una richiesta: il codice viene tradotto dal browser. */
class Refusal extends Error {}
const refuse = (code: string): never => { throw new Refusal(code); };

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : refuse('bad'));
const str = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v.trim() : refuse('bad'));
const clean = (s: string): string => s.replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim();

export class Game {
  readonly sessions = new Set<Session>();
  month = '';
  world!: World;
  private trees!: TreeIndex;
  private items = new Map<string, Item>();
  private cells = new Map<number, Set<Item>>();
  private holes = new Map<number, Hole>();
  private weather: Weather = 'sun';
  private weatherUntil = 0;
  private lastTick: number;
  private readonly now: () => number;
  private readonly tz: string;
  private readonly fadeMs: () => number;
  private readonly random: () => number;

  constructor(readonly db: Db, o: GameOptions = {}) {
    this.now = o.now ?? Date.now;
    this.tz = o.timeZone ?? 'Europe/Rome';
    this.random = o.random ?? Math.random;
    this.fadeMs = o.fadeMs ?? (() => (5 + 5 * this.random()) * MINUTE);
    this.lastTick = this.now();
    const active = db.get('SELECT month FROM worlds WHERE active_from IS NOT NULL AND closed_at IS NULL');
    if (active) this.load(active.month);
    this.weather = (db.meta('weather') as Weather | undefined) ?? 'sun';
    this.weatherUntil = Number(db.meta('weatherUntil') ?? 0);
    this.tick();
  }

  // ------------------------------------------------------------ mese e mappa

  /** Genera e salva la mappa di un mese, senza attivarla. Ripeterla non cambia nulla. */
  prepare(month: string): void {
    if (this.db.get('SELECT 1 FROM worlds WHERE month = ?', month)) return;
    const seed = randomInt(1, 2 ** 31), secret = randomBytes(16).toString('hex');
    const items = bury(generateWorld(seed), month, secret);
    this.db.tx(() => {
      this.db.run('INSERT INTO worlds (month, seed, secret, generator, prepared_at) VALUES (?, ?, ?, ?, ?)', month, seed, secret, GENERATOR_VERSION, this.now());
      for (const t of items) this.db.run('INSERT INTO items (id, month, type, x, z, depth, angle, salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', t.id, month, t.type, t.x, t.z, t.depth, t.angle, t.salt);
    });
  }

  private activate(month: string): void {
    this.prepare(month);
    this.db.tx(() => {
      const t = this.now();
      this.db.run('UPDATE worlds SET closed_at = ? WHERE active_from IS NOT NULL AND closed_at IS NULL', t);
      this.db.run('UPDATE worlds SET active_from = ? WHERE month = ? AND active_from IS NULL', t, month);
      // la mappa cambia sotto i piedi di tutti: si riparte dal villaggio
      this.db.run('UPDATE players SET x = ?, z = ?', SPAWN.x, SPAWN.z);
      this.log('month', null, { month }, month);
    });
    this.load(month);
    for (const s of this.sessions) {
      s.view.x = SPAWN.x; s.view.z = SPAWN.z; s.view.coil = null; s.instrument.reset();
      this.welcome(s, false);
    }
  }

  private load(month: string): void {
    const w = this.db.get('SELECT seed, generator FROM worlds WHERE month = ?', month)!;
    if (w.generator !== GENERATOR_VERSION) throw new Error(`mappa di ${month} creata con il generatore ${w.generator}, questo è il ${GENERATOR_VERSION}`);
    this.month = month;
    this.world = generateWorld(w.seed);
    this.trees = new TreeIndex(this.world);
    this.items.clear(); this.cells.clear(); this.holes.clear();
    for (const r of this.db.all("SELECT * FROM items WHERE month = ? AND state <> 'taken'", month)) {
      const it: Item = { id: r.id, type: r.type, x: r.x, z: r.z, depth: r.depth, angle: r.angle, salt: r.salt, state: r.state, hole: r.hole };
      this.items.set(it.id, it);
      this.index(it);
    }
    for (const r of this.db.all('SELECT * FROM holes WHERE month = ? AND gone = 0', month))
      this.holes.set(r.id, { id: r.id, x: r.x, z: r.z, scoops: JSON.parse(r.scoops), clod: { x: r.clod_x, z: r.clod_z }, closedAt: r.closed_at, fadeUntil: r.fade_until });
  }

  // ------------------------------------------------------------ tempo che passa

  tick(): void {
    const t = this.now(), dt = Math.max(0, t - this.lastTick);
    this.lastTick = t;
    const month = monthKey(t, this.tz);
    // la mappa successiva è pronta un'ora prima del passaggio
    const next = monthKey(t + 60 * MINUTE, this.tz);
    if (this.month && next > this.month) this.prepare(next);
    if (month > this.month) this.activate(month);

    if (t >= this.weatherUntil) {
      let until = this.weatherUntil || t;
      let w = this.weather;
      while (until <= t) { w = this.drawWeather(w); until += (WEATHER_MINUTES[0] + (WEATHER_MINUTES[1] - WEATHER_MINUTES[0]) * this.random()) * MINUTE; }
      this.weather = w; this.weatherUntil = until;
      this.db.tx(() => { this.db.setMeta('weather', w); this.db.setMeta('weatherUntil', String(until)); this.log('weather', null, { weather: w, until }); });
      this.broadcast({ t: 'sky', sky: this.sky() });
    }

    for (const h of this.holes.values()) if (h.fadeUntil !== null && t >= h.fadeUntil) this.dropPatch(h);

    for (const s of this.sessions) {
      if (!s.view.torch || !dt) continue;
      this.db.run('UPDATE players SET charge = max(0, charge - ?) WHERE id = ?', dt / (BATTERY_MINUTES * MINUTE), s.player);
      if (this.row(s.player).charge <= 0) this.setTorch(s, false);
      s.send({ t: 'profile', profile: this.profile(s.player) });
    }
  }

  private drawWeather(not: Weather): Weather {
    const pool = WEATHERS.filter(([w]) => w !== not);
    let r = this.random() * pool.reduce((a, [, p]) => a + p, 0);
    for (const [w, p] of pool) if ((r -= p) <= 0) return w;
    return pool[0][0];
  }
  private sky(): SkyView { return { weather: this.weather, now: this.now() }; }
  get currentWeather(): Weather { return this.weather; }

  // ------------------------------------------------------------ indice dei reperti

  private cellKey(x: number, z: number): number { return (Math.floor(z) + 1000) * 4000 + Math.floor(x) + 1000; }
  private index(it: Item): void {
    const k = this.cellKey(it.x, it.z);
    const c = this.cells.get(k);
    if (c) c.add(it); else this.cells.set(k, new Set([it]));
  }
  private unindex(it: Item): void { this.cells.get(this.cellKey(it.x, it.z))?.delete(it); }
  private around(x: number, z: number): Item[] {
    const out: Item[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const it of this.cells.get(this.cellKey(x + i, z + j)) ?? []) out.push(it);
    return out;
  }
  private removedAt(x: number, z: number): number {
    let d = 0;
    for (const h of this.holes.values()) if (h.closedAt === null && Math.hypot(h.x - x, h.z - z) < 1.2) d = Math.max(d, dugAt(h, x, z));
    return d;
  }
  /** Bersagli come li sente lo strumento adesso: terra già tolta e pezzi finiti nella zolla. */
  targetsAround(x: number, z: number): Target[] {
    return this.around(x, z).map((it) => {
      if (it.hole !== null && it.state !== 'buried' && it.state !== 'wall') {
        const c = this.holes.get(it.hole)!.clod;
        return { ...it, x: c.x, z: c.z, depth: 0.05 };
      }
      return { ...it, depth: Math.max(0.01, it.depth - 0.75 * this.removedAt(it.x, it.z)) };
    });
  }

  private saveItem(it: Item): void {
    this.db.run('UPDATE items SET x = ?, z = ?, depth = ?, state = ?, hole = ? WHERE id = ?', it.x, it.z, it.depth, it.state, it.hole, it.id);
  }

  // ------------------------------------------------------------ connessioni

  hello(m: Extract<ClientMessage, { t: 'hello' }>, link: Pick<Session, 'send' | 'close'>): Session | null {
    const token = typeof m.token === 'string' && m.token.length >= 32 && m.token.length <= 128 ? createHash('sha256').update(m.token).digest('hex') : null;
    if (!token) { link.close(); return null; }
    let row = this.db.get('SELECT * FROM players WHERE token = ?', token);
    const first = !row;
    if (!row) {
      const name = typeof m.name === 'string' ? clean(m.name) : '';
      if (!name) { link.send({ t: 'needName' }); return null; }
      if (name.length < 2 || name.length > 16) { link.send({ t: 'needName', reason: 'nameLength' }); return null; }
      if (this.db.get('SELECT 1 FROM players WHERE name = ?', name)) { link.send({ t: 'needName', reason: 'nameTaken' }); return null; }
      const pick = (v: unknown, n: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : 0);
      const body: Body = { skin: pick(m.body?.skin, SKINS.length), build: pick(m.body?.build, 3), hair: pick(m.body?.hair, HAIRS.length) };
      this.db.tx(() => {
        const { id } = this.db.run('INSERT INTO players (token, name, created_at, body, detector, digger, pinpointer, outfit, x, z) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          token, name, this.now(), JSON.stringify(body), DETECTORS[0].key, DIGGERS[0].key, PINPOINTERS[0].key, JSON.stringify(DEFAULT_OUTFIT), SPAWN.x, SPAWN.z);
        for (const k of [DETECTORS[0].key, DIGGERS[0].key, PINPOINTERS[0].key, ...FREE_WEAR]) this.db.run('INSERT INTO owned VALUES (?, ?)', id, k);
        this.log('register', id, { name });
      });
      row = this.db.get('SELECT * FROM players WHERE token = ?', token)!;
    }
    for (const s of this.sessions) if (s.player === row.id) { s.send({ t: 'bye', reason: 'elsewhere' }); this.leave(s); s.close(); }
    const t = this.now();
    const s: Session = {
      ...link, player: row.id, lastMove: t, lastDig: 0, lastChat: 0, logged: { x: row.x, z: row.z, at: t }, instrument: new Instrument(), seenCoil: 0,
      view: {
        id: row.id, name: row.name, club: this.clubOf(row.id)?.name ?? null, x: row.x, z: row.z, yaw: 0, tool: 'detector', coil: null,
        torch: false, outfit: JSON.parse(row.outfit), body: JSON.parse(row.body), detector: row.detector,
      },
    };
    // la torcia si spegne da sola quando ci si scollega
    this.db.run('UPDATE players SET torch = 0 WHERE id = ?', row.id);
    this.sessions.add(s);
    this.welcome(s, first);
    this.publish({ kind: 'join', at: t, name: row.name }, row.id);
    return s;
  }

  private welcome(s: Session, first: boolean): void {
    s.send({
      t: 'welcome', first, month: this.month, seed: this.world.seed, profile: this.profile(s.player), holes: [...this.holes.values()].map((h) => this.holeView(h)),
      log: this.recentLog(), sky: this.sky(), x: s.view.x, z: s.view.z,
    });
  }

  leave(s: Session): void {
    if (!this.sessions.delete(s)) return;
    this.db.tx(() => {
      this.db.run('UPDATE players SET x = ?, z = ?, torch = 0 WHERE id = ?', s.view.x, s.view.z, s.player);
      this.log('leave', s.player, { x: s.view.x, z: s.view.z });
    });
  }

  broadcast(m: ServerMessage): void { for (const s of this.sessions) s.send(m); }
  playersMessage(): ServerMessage { return { t: 'players', list: [...this.sessions].map((s) => s.view) }; }

  // ------------------------------------------------------------ messaggi continui

  handle(s: Session, m: ClientMessage): void {
    if (m.t === 'req') return this.request(s, m);
    try {
      if (m.t === 'move') this.move(s, m);
      else if (m.t === 'coil') this.coil(s, m);
      else if (m.t === 'probe') this.probe(s, m);
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
    }
  }

  private move(s: Session, m: Extract<ClientMessage, { t: 'move' }>): void {
    const t = this.now(), v = s.view;
    const x = num(m.x), z = num(m.z);
    const dt = Math.min(1000, t - s.lastMove);
    s.lastMove = t;
    v.yaw = num(m.yaw);
    if (m.tool === 'detector' || m.tool === 'digger' || m.tool === 'pinpointer') v.tool = m.tool satisfies Tool;
    if (v.tool !== 'detector') v.coil = null;
    const ok = collide(this.world, this.trees, x, z);
    if (Math.hypot(x - v.x, z - v.z) > (MAX_SPEED * dt) / 1000 + 0.6 || Math.hypot(ok.x - x, ok.z - z) > 0.25) { s.send({ t: 'place', x: v.x, z: v.z }); return; }
    v.x = x; v.z = z;
    if (t - s.logged.at > 5000 && Math.hypot(x - s.logged.x, z - s.logged.z) > 3) {
      s.logged = { x, z, at: t };
      this.db.tx(() => {
        this.db.run('UPDATE players SET x = ?, z = ? WHERE id = ?', x, z, s.player);
        this.log('move', s.player, { x: +x.toFixed(2), z: +z.toFixed(2) });
      });
    }
  }

  private coil(s: Session, m: Extract<ClientMessage, { t: 'coil' }>): void {
    const t = this.now(), v = s.view;
    const span = Math.min(250, t - s.seenCoil);
    if (v.tool !== 'detector' || span < 15 || !Array.isArray(m.p) || !m.p.length || m.p.length > 12) return;
    s.seenCoil = t;
    const model = DETECTORS.find((d) => d.key === v.detector)!;
    m.p.forEach((p, i) => {
      const x = num(p?.[0]), z = num(p?.[1]), dir = num(p?.[2]);
      if (Math.hypot(x - v.x, z - v.z) > REACH.coil) return;
      v.coil = [+x.toFixed(3), +z.toFixed(3)];
      // in paese non c'è nulla da cercare: lo strumento tace
      const r = inVillage(x, z) ? QUIET : respond(this.targetsAround(x, z), { x, z, dir }, model, mineralAt(this.world, x, z), this.weather);
      s.instrument.push(t - span * (1 - (i + 1) / m.p.length), r);
    });
    const r = s.instrument.drain(t, model);
    if (r.length) s.send({ t: 'signal', r: r.map((q) => [q.id, +q.strength.toFixed(3), +q.good.toFixed(2)]) });
  }

  private probe(s: Session, m: Extract<ClientMessage, { t: 'probe' }>): void {
    const v = s.view, x = num(m.x), y = num(m.y), z = num(m.z);
    if (v.tool !== 'pinpointer' || Math.hypot(x - v.x, z - v.z) > REACH.probe) return;
    // la sonda tocca la terra, non la attraversa
    const tip = Math.max(y, -this.removedAt(x, z));
    const model = PINPOINTERS.find((p) => p.key === this.row(s.player).pinpointer)!;
    const d = this.around(x, z).map((it) => {
      if (it.hole !== null && (it.state === 'clod' || it.state === 'seen')) { const c = this.holes.get(it.hole)!.clod; return Math.hypot(c.x - x, c.z - z) * 0.6; }
      return Math.hypot(it.x - x, it.z - z, -it.depth - tip);
    });
    s.send({ t: 'pin', v: +pinpoint(d, model.range, model.focus).toFixed(3) });
  }

  // ------------------------------------------------------------ richieste

  /** Le operazioni che cambiano qualcosa sono salvate con il loro esito: ripetere la richiesta restituisce lo stesso. */
  private request(s: Session, m: Extract<ClientMessage, { t: 'req' }>): void {
    const id = typeof m.id === 'string' ? m.id.slice(0, 64) : '';
    const reply = (r: { ok: boolean; err?: string; data?: unknown }) => s.send({ t: 'res', id, ...r });
    const args = m.args && typeof m.args === 'object' ? m.args : {};
    const read = this.reads[m.op];
    if (read) {
      try { reply({ ok: true, data: read(s, args) }); } catch (e) { if (!(e instanceof Refusal)) throw e; reply({ ok: false, err: e.message }); }
      return;
    }
    const write = Object.hasOwn(this.writes, m.op) ? this.writes[m.op] : undefined;
    if (!write || !id) return reply({ ok: false, err: 'bad' });
    const done = this.db.get('SELECT response FROM requests WHERE player = ? AND id = ?', s.player, id);
    if (done) return reply(JSON.parse(done.response));
    // gli annunci partono solo dopo il salvataggio
    const after: (() => void)[] = [];
    let res: { ok: boolean; err?: string; data?: unknown };
    try {
      res = this.db.tx(() => {
        const data = write(s, args, after);
        const r = { ok: true, data };
        this.db.run('INSERT INTO requests VALUES (?, ?, ?, ?)', s.player, id, JSON.stringify(r), this.now());
        return r;
      });
    } catch (e) {
      if (!(e instanceof Refusal)) { this.load(this.month); throw e; }
      res = { ok: false, err: e.message };
    }
    reply(res);
    for (const f of after) f();
    if (res.ok) s.send({ t: 'profile', profile: this.profile(s.player) });
  }

  private readonly writes: Record<string, (s: Session, a: Record<string, unknown>, after: (() => void)[]) => unknown> = {
    dig: (s, a, after) => this.dig(s, num(a.x), num(a.z), after),
    cover: (s, a, after) => this.cover(s, num(a.hole), after),
    sift: (s, a, after) => this.sift(s, num(a.hole), after),
    take: (s, a, after) => this.take(s, str(a.item, 32), str(a.month, 7), after),
    sell: (s, a) => this.sell(s, a.items),
    buyTool: (s, a) => this.buyTool(s, str(a.key, 40)),
    buyBattery: (s) => this.buyBattery(s),
    equip: (s, a) => this.equip(s, str(a.key, 40)),
    torch: (s, a) => this.setTorch(s, a.on === true),
    battery: (s) => this.changeBattery(s),
    buyWear: (s, a) => this.buyWear(s, a.keys, a.outfit),
    dress: (s, a) => this.dress(s, a.outfit),
    chat: (s, a, after) => this.chat(s, str(a.text, 400), after),
    clubCreate: (s, a, after) => this.clubCreate(s, str(a.name, 60), a.open === true, after),
    clubJoin: (s, a, after) => this.clubJoin(s, num(a.club), after),
    clubWithdraw: (s, _a, after) => { this.db.run('DELETE FROM applications WHERE player = ?', s.player); this.log('clubWithdraw', s.player, {}); this.clubsChanged(after); },
    clubAnswer: (s, a, after) => this.clubAnswer(s, num(a.player), a.accept === true, after),
    clubLeave: (s, _a, after) => this.clubLeave(s, after),
  };
  private readonly reads: Record<string, (s: Session, a: Record<string, unknown>) => unknown> = {
    bag: (s): BagItem[] => this.db.all('SELECT i.id, i.type, i.month, f.at FROM items i JOIN finds f ON f.item = i.id WHERE i.owner = ? AND i.sold_at IS NULL ORDER BY f.at DESC', s.player) as BagItem[],
    myFinds: (s): FindEntry[] => this.findRows('WHERE f.player = ?', s.player),
    allFinds: (): FindEntry[] => this.findRows('WHERE f.month = ? AND f.points > 0', this.month),
    ledger: () => ({
      month: this.month,
      types: this.db.all('SELECT type, count(*) AS total FROM items WHERE month = ? GROUP BY type', this.month),
    }),
    boards: (s) => ({ month: this.month, total: this.board(s.player, null), monthly: this.board(s.player, this.month) }),
    clubs: (s): ClubView[] => this.clubs(s.player),
  };

  // ------------------------------------------------------------ scavo

  private near(s: Session, x: number, z: number, r: number): void { if (Math.hypot(x - s.view.x, z - s.view.z) > r) refuse('far'); }
  private openHole(s: Session, id: number): Hole {
    const h = this.holes.get(id);
    if (!h || h.closedAt !== null) return refuse('noHole');
    this.near(s, h.x, h.z, REACH.hand);
    return h;
  }

  private dig(s: Session, x: number, z: number, after: (() => void)[]): unknown {
    const t = this.now();
    this.near(s, x, z, REACH.dig);
    if (t - s.lastDig < DIG_PAUSE) refuse('slow');
    if (!diggable(this.world, x, z, this.trees)) refuse(inVillage(x, z) ? 'noDigVillage' : 'noDig');
    const tool = DIGGERS.find((d) => d.key === this.row(s.player).digger)!;
    // un nuovo scavo sostituisce le chiazze vecchie: il loro timer non esiste più
    for (const h of this.holes.values()) if (h.closedAt !== null && Math.hypot(h.x - x, h.z - z) < 0.75) { this.db.run('UPDATE holes SET gone = 1 WHERE id = ?', h.id); after.push(() => this.forget(h.id)); }
    let hole: Hole | undefined;
    for (const h of this.holes.values()) if (h.closedAt === null && Math.hypot(h.x - x, h.z - z) <= HOLE_REACH && (!hole || Math.hypot(h.x - x, h.z - z) < Math.hypot(hole.x - x, hole.z - z))) hole = h;
    const scoop: Scoop = { x: +x.toFixed(3), z: +z.toFixed(3), r: tool.radius, d: tool.bite };
    if (hole && dugAt(hole, x, z) >= MAX_DEPTH - 0.01) refuse('tooDeep');
    s.lastDig = t;
    if (!hole) {
      const a = Math.atan2(z - s.view.z, x - s.view.x) + 1.35;
      const clod = { x: x + Math.cos(a) * 0.72, z: z + Math.sin(a) * 0.72 };
      const { id } = this.db.run('INSERT INTO holes (month, x, z, scoops, clod_x, clod_z, opened_by, opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', this.month, scoop.x, scoop.z, '[]', clod.x, clod.z, s.player, t);
      hole = { id, x: scoop.x, z: scoop.z, scoops: [], clod, closedAt: null, fadeUntil: null };
    } else hole = { ...hole, scoops: [...hole.scoops] };
    hole.scoops.push(scoop);
    this.db.run('UPDATE holes SET scoops = ? WHERE id = ?', JSON.stringify(hole.scoops), hole.id);

    const changed: Item[] = [];
    for (const it of this.around(x, z)) {
      if (it.state !== 'buried' && it.state !== 'wall') continue;
      const d = Math.hypot(it.x - x, it.z - z);
      if (d < tool.radius * 0.85 && it.depth <= dugAt(hole, it.x, it.z) + 0.02) changed.push({ ...it, state: 'clod', hole: hole.id });
      // il colpo lo ha solo sfiorato: spunta dalla parete
      else if (it.state === 'buried' && d < tool.radius * 1.3 && it.depth <= dugAt(hole, x, z)) changed.push({ ...it, state: 'wall', hole: hole.id });
    }
    for (const it of changed) this.saveItem(it);
    this.log('dig', s.player, { hole: hole.id, ...scoop, moved: changed.map((i) => [i.id, i.state]) });
    const h = hole;
    after.unshift(() => { this.holes.set(h.id, h); this.apply(changed); this.showHole(h); });
    return { hole: h.id };
  }

  private sift(s: Session, id: number, after: (() => void)[]): unknown {
    const h = this.openHole(s, id);
    const changed = this.inHole(id).filter((i) => i.state === 'clod').map((i): Item => ({ ...i, state: 'seen' }));
    for (const it of changed) this.saveItem(it);
    this.log('sift', s.player, { hole: id, seen: changed.map((i) => i.id) });
    after.push(() => { this.apply(changed); this.showHole(h); });
    return { found: changed.length };
  }

  private cover(s: Session, id: number, after: (() => void)[]): void {
    const h = this.openHole(s, id), t = this.now();
    const bottom = deepest(h);
    // ciò che era nella zolla torna sottoterra, stesso esemplare
    const back = this.inHole(id).map((i): Item => (i.state === 'wall' ? { ...i, state: 'buried', hole: null } : { ...i, state: 'buried', hole: null, x: h.x, z: h.z, depth: Math.max(0.04, bottom * 0.6) }));
    for (const it of back) this.saveItem(it);
    const closed: Hole = { ...h, closedAt: t, fadeUntil: t + this.fadeMs() };
    this.db.run('UPDATE holes SET closed_at = ?, fade_until = ? WHERE id = ?', t, closed.fadeUntil, id);
    this.log('cover', s.player, { hole: id, until: closed.fadeUntil, back: back.map((i) => i.id) });
    after.push(() => { this.holes.set(id, closed); this.apply(back); this.showHole(closed); });
  }

  private take(s: Session, id: string, month: string, after: (() => void)[]): unknown {
    if (month !== this.month) refuse('oldMonth');
    const it = this.items.get(id);
    if (!it) return refuse('taken');
    if (it.state !== 'seen' && it.state !== 'wall') refuse('notSeen');
    const h = this.openHole(s, it.hole!), t = this.now();
    // la verifica vale nella stessa transazione che assegna il pezzo
    if (!this.db.run("UPDATE items SET state = 'taken', owner = ? WHERE id = ? AND month = ? AND state <> 'taken'", s.player, id, month).changes) refuse('taken');
    const type = findType(it.type), gain = REWARD[type.rarity];
    this.db.run('INSERT INTO finds VALUES (?, ?, ?, ?, ?, ?, ?)', id, month, s.player, it.type, t, gain.points, gain.xp);
    this.db.run('UPDATE players SET xp = xp + ? WHERE id = ?', gain.xp, s.player);
    this.log('find', s.player, { item: id, type: it.type, rarity: type.rarity, x: it.x, z: it.z, hole: h.id, ...gain });
    after.push(() => {
      this.unindex(it); this.items.delete(id);
      this.showHole(h);
      if (type.rarity === 'junk') return;
      this.broadcast({ t: 'log', entry: { kind: 'find', at: t, name: s.view.name, type: it.type, rarity: type.rarity } });
      if (isCelebrated(type.rarity)) this.broadcast({ t: 'beam', x: h.x, z: h.z, name: s.view.name, type: it.type, rarity: type.rarity });
    });
    return { type: it.type, ...gain };
  }

  private inHole(id: number): Item[] {
    const h = this.holes.get(id)!;
    return this.around(h.x, h.z).filter((i) => i.hole === id);
  }
  private apply(list: Item[]): void {
    for (const it of list) { const old = this.items.get(it.id); if (old) this.unindex(old); this.items.set(it.id, it); this.index(it); }
  }
  private holeView(h: Hole): HoleView {
    const t = this.now();
    return {
      id: h.id, x: h.x, z: h.z, scoops: h.scoops, clod: h.clod, open: h.closedAt === null,
      ...(h.fadeUntil !== null ? { fade: { left: Math.max(0, h.fadeUntil - t), total: h.fadeUntil - h.closedAt! } } : {}),
      seen: h.closedAt === null ? this.inHoleOf(h).filter((i) => i.state === 'seen' || i.state === 'wall').map((i) => ({ id: i.id, x: i.x, z: i.z, depth: i.state === 'wall' ? i.depth : null })) : [],
    };
  }
  private inHoleOf(h: Hole): Item[] { return this.around(h.x, h.z).filter((i) => i.hole === h.id); }
  private showHole(h: Hole): void { this.broadcast({ t: 'hole', hole: this.holeView(h) }); }
  private forget(id: number): void { this.holes.delete(id); this.broadcast({ t: 'holeGone', id }); }
  private dropPatch(h: Hole): void {
    this.db.tx(() => { this.db.run('UPDATE holes SET gone = 1 WHERE id = ?', h.id); this.log('settled', null, { hole: h.id }); });
    this.forget(h.id);
  }

  // ------------------------------------------------------------ emporio

  private at(s: Session, ...places: PlaceId[]): void {
    if (!places.some((p) => Math.hypot(PLACES[p].x - s.view.x, PLACES[p].z - s.view.z) <= PLACE_REACH + 0.5)) refuse('notHere');
  }
  private pay(s: Session, price: number): void {
    if (!this.db.run('UPDATE players SET money = money - ? WHERE id = ? AND money >= ?', price, s.player, price).changes) refuse('money');
  }
  private owns(player: number, key: string): boolean { return !!this.db.get('SELECT 1 FROM owned WHERE player = ? AND key = ?', player, key); }

  private sell(s: Session, items: unknown): unknown {
    this.at(s, 'tools');
    if (!Array.isArray(items) || !items.length || items.length > 500) refuse('bad');
    const t = this.now();
    let total = 0;
    for (const id of items as unknown[]) {
      const r = this.db.get('SELECT type FROM items WHERE id = ? AND owner = ? AND sold_at IS NULL', str(id, 32), s.player);
      if (!r) return refuse('notYours');
      this.db.run('UPDATE items SET sold_at = ? WHERE id = ?', t, id);
      total += findType(r.type).value;
    }
    this.db.run('UPDATE players SET money = money + ? WHERE id = ?', total, s.player);
    this.log('sell', s.player, { items, total });
    return { total };
  }

  private slotOf(key: string): ToolSlot {
    for (const slot of Object.keys(TOOLS) as ToolSlot[]) if (TOOLS[slot].some((t) => t.key === key)) return slot;
    return refuse('bad');
  }
  private buyTool(s: Session, key: string): void {
    this.at(s, 'tools');
    const slot = this.slotOf(key), tool = TOOLS[slot].find((t) => t.key === key)!;
    if (this.owns(s.player, key)) refuse('owned');
    this.pay(s, tool.price);
    this.db.run('INSERT INTO owned VALUES (?, ?)', s.player, key);
    this.log('buy', s.player, { key, price: tool.price });
    this.equip(s, key);
  }
  private equip(s: Session, key: string): void {
    const slot = this.slotOf(key);
    if (!this.owns(s.player, key)) refuse('notYours');
    // il nome della colonna viene dall'elenco fisso degli strumenti
    this.db.run(`UPDATE players SET ${slot} = ? WHERE id = ?`, key, s.player);
    if (slot === 'detector') { s.view.detector = key; s.instrument.reset(); }
    this.log('equip', s.player, { key });
  }
  private buyBattery(s: Session): void {
    this.at(s, 'tools');
    this.pay(s, BATTERY_PRICE);
    this.db.run('UPDATE players SET batteries = batteries + 1 WHERE id = ?', s.player);
    this.log('buy', s.player, { key: 'battery', price: BATTERY_PRICE });
  }
  private setTorch(s: Session, on: boolean): void {
    if (on && this.row(s.player).charge <= 0) refuse('flat');
    this.db.run('UPDATE players SET torch = ? WHERE id = ?', on ? 1 : 0, s.player);
    s.view.torch = on;
    this.log('torch', s.player, { on, charge: this.row(s.player).charge });
  }
  private changeBattery(s: Session): void {
    if (!this.db.run('UPDATE players SET batteries = batteries - 1, charge = 1 WHERE id = ? AND batteries > 0', s.player).changes) refuse('noBattery');
    this.log('battery', s.player, {});
  }

  private outfit(s: Session, v: unknown): Outfit {
    if (!v || typeof v !== 'object') return refuse('bad');
    const out: Outfit = {};
    for (const [slot, w] of Object.entries(v as Record<string, { key?: unknown; color?: unknown } | undefined>)) {
      if (!w) continue;
      const item = WEAR_BY_KEY.get(str(w.key, 40)), color = num(w.color);
      if (!item || item.slot !== slot || !Number.isInteger(color) || color < 0 || color >= WEAR_COLORS.length) return refuse('bad');
      if (!this.owns(s.player, item.key)) refuse('notYours');
      out[slot as WearSlot] = { key: item.key, color };
    }
    if (!out.top || !out.legs || !out.boots) refuse('bad');
    return out;
  }
  private buyWear(s: Session, keys: unknown, outfit: unknown): unknown {
    this.at(s, 'wear');
    if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length) return refuse('bad');
    let total = 0;
    for (const k of keys) {
      const item = WEAR_BY_KEY.get(str(k, 40));
      if (!item) return refuse('bad');
      if (this.owns(s.player, item.key)) refuse('owned');
      total += item.price;
    }
    this.pay(s, total);
    for (const k of keys) this.db.run('INSERT INTO owned VALUES (?, ?)', s.player, k);
    this.log('buyWear', s.player, { keys, total });
    this.dress(s, outfit);
    return { total };
  }
  private dress(s: Session, outfit: unknown): void {
    const o = this.outfit(s, outfit);
    this.db.run('UPDATE players SET outfit = ? WHERE id = ?', JSON.stringify(o), s.player);
    s.view.outfit = o;
    this.log('dress', s.player, { outfit: o });
  }

  // ------------------------------------------------------------ comunità

  private chat(s: Session, raw: string, after: (() => void)[]): void {
    const text = clean(raw).slice(0, 200), t = this.now();
    if (!text) refuse('bad');
    if (t - s.lastChat < 700) refuse('slow');
    s.lastChat = t;
    this.log('chat', s.player, { text });
    after.push(() => this.broadcast({ t: 'log', entry: { kind: 'chat', at: t, name: s.view.name, text } }));
  }

  private clubOf(player: number): Row | undefined { return this.db.get('SELECT c.* FROM members m JOIN clubs c ON c.id = m.club WHERE m.player = ?', player); }
  private clubsChanged(after: (() => void)[]): void {
    after.push(() => {
      for (const s of this.sessions) { s.view.club = this.clubOf(s.player)?.name ?? null; s.send({ t: 'profile', profile: this.profile(s.player) }); }
      this.broadcast({ t: 'club' });
    });
  }
  private enter(player: number, club: number): void {
    this.db.run('DELETE FROM applications WHERE player = ?', player);
    this.db.run('INSERT INTO members VALUES (?, ?)', player, club);
  }
  private clubCreate(s: Session, raw: string, open: boolean, after: (() => void)[]): void {
    this.at(s, 'club');
    const name = clean(raw);
    if (name.length < 3 || name.length > 24) refuse('clubName');
    if (this.clubOf(s.player)) refuse('hasClub');
    if (this.db.get('SELECT 1 FROM clubs WHERE name = ?', name)) refuse('nameTaken');
    const { id } = this.db.run('INSERT INTO clubs (name, open, leader) VALUES (?, ?, ?)', name, open ? 1 : 0, s.player);
    this.enter(s.player, id);
    this.log('clubCreate', s.player, { club: id, name, open });
    this.clubsChanged(after);
  }
  private clubJoin(s: Session, id: number, after: (() => void)[]): unknown {
    this.at(s, 'club');
    const c = this.db.get('SELECT * FROM clubs WHERE id = ?', id);
    if (!c) return refuse('bad');
    if (this.clubOf(s.player)) refuse('hasClub');
    if (c.open) this.enter(s.player, id);
    else this.db.run('INSERT INTO applications VALUES (?, ?, ?) ON CONFLICT (player) DO UPDATE SET club = excluded.club, at = excluded.at', s.player, id, this.now());
    this.log(c.open ? 'clubJoin' : 'clubApply', s.player, { club: id });
    this.clubsChanged(after);
    return { member: !!c.open };
  }
  private clubAnswer(s: Session, player: number, accept: boolean, after: (() => void)[]): void {
    const c = this.clubOf(s.player);
    if (!c || c.leader !== s.player) return refuse('notLeader');
    if (!this.db.run('DELETE FROM applications WHERE player = ? AND club = ?', player, c.id).changes) refuse('noRequest');
    if (accept) this.enter(player, c.id);
    this.log('clubAnswer', s.player, { club: c.id, player, accept });
    this.clubsChanged(after);
  }
  private clubLeave(s: Session, after: (() => void)[]): void {
    const c = this.clubOf(s.player);
    if (!c) return refuse('bad');
    this.db.run('DELETE FROM members WHERE player = ?', s.player);
    const heir = this.db.get('SELECT player FROM members WHERE club = ? ORDER BY rowid LIMIT 1', c.id);
    if (!heir) { this.db.run('DELETE FROM applications WHERE club = ?', c.id); this.db.run('DELETE FROM clubs WHERE id = ?', c.id); }
    else if (c.leader === s.player) this.db.run('UPDATE clubs SET leader = ? WHERE id = ?', heir.player, c.id);
    this.log('clubLeave', s.player, { club: c.id });
    this.clubsChanged(after);
  }
  private clubs(player: number): ClubView[] {
    return this.db.all('SELECT c.*, p.name AS chief FROM clubs c JOIN players p ON p.id = c.leader ORDER BY c.name').map((c) => {
      const members = this.db.all('SELECT p.id, p.name FROM members m JOIN players p ON p.id = m.player WHERE m.club = ? ORDER BY p.name', c.id);
      return {
        id: c.id, name: c.name, open: !!c.open, leader: c.chief, members: members.map((m) => m.name), mine: members.some((m) => m.id === player),
        pending: !!this.db.get('SELECT 1 FROM applications WHERE player = ? AND club = ?', player, c.id),
        ...(c.leader === player ? { requests: this.db.all('SELECT p.id, p.name FROM applications a JOIN players p ON p.id = a.player WHERE a.club = ? ORDER BY a.at', c.id) as { id: number; name: string }[] } : {}),
      };
    });
  }

  /** Prime 50 posizioni, più la riga di chi guarda. A pari punti, stessa posizione. */
  private board(player: number, month: string | null): BoardRow[] {
    const rows = this.db.all(
      `SELECT p.id, p.name, coalesce(sum(f.points), 0) AS points, rank() OVER (ORDER BY coalesce(sum(f.points), 0) DESC) AS rank
       FROM players p LEFT JOIN finds f ON f.player = p.id AND (? IS NULL OR f.month = ?) GROUP BY p.id ORDER BY rank, p.name`, month, month);
    return rows.filter((r, i) => i < 50 || r.id === player).map((r) => ({ rank: r.rank, name: r.name, points: r.points, me: r.id === player }));
  }
  private findRows(where: string, arg: unknown): FindEntry[] {
    return this.db.all(`SELECT f.item AS id, f.type, f.month, f.at, p.name AS player, i.sold_at IS NOT NULL AS sold FROM finds f JOIN players p ON p.id = f.player JOIN items i ON i.id = f.item ${where} ORDER BY f.at DESC LIMIT 300`, arg)
      .map((r) => ({ id: r.id, type: r.type, month: r.month, at: r.at, player: r.player, sold: !!r.sold }));
  }

  private row(player: number): Row { return this.db.get('SELECT * FROM players WHERE id = ?', player)!; }
  profile(player: number): Profile {
    const r = this.row(player), club = this.clubOf(player);
    const owned = this.db.all('SELECT key FROM owned WHERE player = ?', player).map((o) => o.key as string);
    return {
      id: r.id, name: r.name, money: r.money, xp: r.xp, points: this.db.get('SELECT coalesce(sum(points), 0) AS n FROM finds WHERE player = ?', player)!.n,
      club: club ? { id: club.id, name: club.name, leader: club.leader === player } : null,
      equipped: { detector: r.detector, digger: r.digger, pinpointer: r.pinpointer },
      tools: owned.filter((k) => !WEAR_BY_KEY.has(k)), wear: owned.filter((k) => WEAR_BY_KEY.has(k)),
      batteries: r.batteries, charge: r.charge, torch: !!r.torch, outfit: JSON.parse(r.outfit), body: JSON.parse(r.body),
    };
  }

  // ------------------------------------------------------------ registro

  private log(kind: string, player: number | null, data: unknown, month = this.month): void {
    this.db.run('INSERT INTO events (at, month, player, kind, data) VALUES (?, ?, ?, ?, ?)', this.now(), month, player, kind, JSON.stringify(data));
  }
  private publish(entry: LogEntry, player: number): void { this.log(entry.kind, player, {}); this.broadcast({ t: 'log', entry }); }
  private recentLog(): LogEntry[] {
    const q = (kinds: string, n: number) => this.db.all(`SELECT e.*, p.name FROM events e JOIN players p ON p.id = e.player WHERE e.kind IN (${kinds}) ORDER BY e.seq DESC LIMIT ${n}`);
    // la chat ha la sua quota: molti ritrovamenti non la fanno sparire
    return [...q("'chat'", 40), ...q("'join','find'", 40)].sort((a, b) => a.seq - b.seq).flatMap((e): LogEntry[] => {
      const d = JSON.parse(e.data);
      if (e.kind === 'chat') return [{ kind: 'chat', at: e.at, name: e.name, text: d.text }];
      if (e.kind === 'join') return [{ kind: 'join', at: e.at, name: e.name }];
      return d.rarity === 'junk' ? [] : [{ kind: 'find', at: e.at, name: e.name, type: d.type, rarity: d.rarity }];
    });
  }
}
