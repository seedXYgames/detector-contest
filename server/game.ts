// Il mondo condiviso. Il server decide tutto: posizioni dei reperti, scavi, denaro, punti, meteo e mese.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { ACHIEVEMENTS, DEEP, type Measure } from '../src/shared/achievements';
import {
  BAG_CAPACITY, CADDY_COLORS, CADDY_HOURS, CADDY_PRICE, CADDY_RENT, caddyColor, caddyKey, isCaddy, DIG_COOLDOWN, boosted, upgradePrice, UPGRADE_CHANCES, ARENA_KIT, BATTERY_MINUTES, BATTERY_PRICE, DRAG_SPEED, haulSpeed, isSunk, MAGNETS, MARKER_PRICE, MARKERS_MAX, MARKERS_START, MARKER_LIFE, cleanBody, DEFAULT_OUTFIT, DETECTORS, DIGGERS, FIND, FINDS, findType, FREE_WEAR, isCelebrated, isNotable, PINPOINTERS, RARITIES, REWARD, TOOLS,
  ARMOURS, ARMOUR_SLOTS, isArmour, worn, WEAR_BY_KEY, WEAR_COLORS, wearKind, type Body, type Outfit, type ToolSlot, type WearSlot,
} from '../src/shared/catalog';
import { DAY_MINUTES, gameHour, levelOf, localTime, monthKey } from '../src/shared/clock';
import type { AchievementView, BagItem, BoardRow, ClientMessage, ClubView, FindEntry, LobbyView, LogEntry, MarkerView, PlayerView, Profile, Role, ServerMessage, SkyView, SlotView, Tool, LedgerPage, LifeStats, Roster } from '../src/shared/protocol';
import { SLOTS } from '../src/shared/protocol';
import { NEAR_WATER, QUEST_DEEP } from '../src/shared/quests';
import { PLACEMENT, rankOf, type Rank, type Ranked } from '../src/shared/rank';
import { Instrument, pinpoint, QUIET, respond, type Weather } from '../src/shared/signal';
import { atKiosk, CADDY, COIL_R, type Pose, collide, fishable, generateWorld, GENERATOR_VERSION, inVillage, mineralAt, atPlace, PLACES, rollCaddy, sameVillage, shoreAt, soilAt, solidGap, SPAWN, type PlaceId, type Vec2 } from '../src/shared/world';
import type { Account } from './account';
import { Bots } from './bots';
import { bury, monthStock, scatter, sink, waterStock, type Buried, type Stock } from './bury';
import { Caddies } from './caddies';
import { Db, type Row } from './db';
import { Dungeon, type Match } from './dungeon';
import { Field, Refusal, refuse, type Hole, type Item, type Show, type Store } from './field';
import { Market } from './market';
import { Litter } from './litter';
import { Lore } from './lore';
import { tablet } from '../src/shared/lore';
import { TARGETS, TOSS_LIFE } from '../src/shared/catalog';
import { Hall } from './hall';
import { Museum } from './museum';
import { Social } from './social';
import { Careers } from './career';
import { toolLevel, endurance } from '../src/shared/career';
import { Quests } from './quests';
import { Treasures } from './treasures';

/** Dove si trova un giocatore: la mappa del mese oppure l'arena di una gara. */
export interface Area { key: string; field: Field; match: Match | null }

export interface Session {
  send(m: ServerMessage): void;
  close(): void;
  player: number;
  view: PlayerView;
  area: Area;
  lastMove: number;
  lastDig: number;
  lastChat: number;
  tutorial: number;
  lastEmote?: number;
  logged: { x: number; z: number; at: number };
  /** ultimo colpo di clacson */
  honked: number; shoved: number;
  instrument: Instrument;
  seenCoil: number;
  /** magnete in acqua e pezzo agganciato */
  line?: { x: number; z: number; at: number; item: string | null; /** pezzo appena sfuggito: serve un attimo per riprenderlo */ lost?: { id: string; until: number } } | null;
  /** connessione autorizzata alla modalità god */
  trusted: boolean;
  god: boolean;
}

/** Risposta ai comandi \item e \tutti. */
type Gift = { list: true } | { bots: Roster } | { suit: string; level: number } | { key?: string; level: number };
export interface GameOptions { now?: () => number; timeZone?: string; /** durata della chiazza, ms (per le prove) */ fadeMs?: () => number; random?: () => number; /** durata delle gare */ rankedMinutes?: number; warMinutes?: number; /** nomi utente SeedXY ammessi alla modalità god */ gods?: string[] }

const WEATHERS: [Weather, number][] = [['sun', 5], ['cloudy', 4], ['wind', 2], ['fog', 1], ['rain', 1], ['snow', 1]];
const WEATHER_MINUTES = [4, 14] as const;
const MAX_SPEED = 6;
const REACH = { coil: 1.5, dig: 2.6, probe: 2.8, hand: 2.8 };
/** Fra una scavata e l'altra; al giocatore ne vengono chiesti DIG_COOLDOWN, qui si tollera il ritardo della rete. */
const DIG_PAUSE = DIG_COOLDOWN - 100;
const MINUTE = 60000;
const TYPE_INDEX = new Map(TARGETS.map((f, i) => [f.key, i]));
/** Entro questa distanza (m) i movimenti degli altri arrivano in tempo reale. */
const NEARBY = 150;

/** Pezzi per pagina nel Catalogo del mese. */
const LEDGER_PAGE = 60;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : refuse('bad'));
const str = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v.trim() : refuse('bad'));
const clean = (s: string): string => s.replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim();

/** Livrea dei caddy a noleggio. */
const RENT_COLOR = 1;
/** Ciò che non si può fare dal sedile di un caddy. */
const HANDS = new Set(['dig', 'cover', 'sift', 'take', 'cast', 'haul']);

/** L'UFO passa una volta per giorno di gioco. */
const UFO_DAY = DAY_MINUTES * MINUTE;

export class Game {
  readonly sessions = new Set<Session>();
  month = '';
  main!: Area;
  readonly dungeon: Dungeon;
  /** giocatori simulati della prova dal vivo */
  readonly bots = new Bots(this);
  readonly lore = new Lore(this);
  readonly museum = new Museum(this);
  readonly hall = new Hall(this);
  readonly careers = new Careers(this);
  readonly social = new Social(this);
  readonly quests = new Quests(this);
  readonly market = new Market(this);
  readonly treasures: Treasures;
  readonly litter: Litter;
  private leftIn = new WeakMap<Area, number[]>();
  caddies!: Caddies;
  private byPlayer = new Map<number, Session>();
  private turn = 0;
  private readonly gods: Set<string>;
  private weather: Weather = 'sun';
  private weatherUntil = 0;
  private lastTick: number;
  private nextStockCheck = 0; private nextUfoLook = 0; private nextPay = 0; private ufo = { day: -1, at: 0 };
  private replenish(t: number): void {
    this.nextStockCheck = t + MINUTE;
    const {day} = localTime(t, this.tz);
    if (+day.slice(-2) < 15 || this.db.meta('restock') === day) return;
    const stock = monthStock().filter(([type]) => type.rarity === 'common' || type.rarity === 'uncommon');
    const total = stock.reduce((n, [,count]) => n + count, 0);
    const [, common, uncommon] = this.left(this.main).n;
    if (common + uncommon >= total / 5) return;
    const after: (() => void)[] = [];
    this.db.tx(() => {
      const extra: Stock = stock.map(([type,count]) => [type, Math.floor(500 * count / total)]);
      const list = this.plant({x:0,z:0}, this.world.half - 5, extra, 'stock-' + day, after);
      this.db.setMeta('restock', day);
      this.log('restock', null, {day, count:list.length});
    });
    for (const apply of after) apply();
  }
  private readonly now: () => number;
  readonly tz: string;
  private readonly fadeMs: () => number;
  readonly random: () => number;

  constructor(readonly db: Db, o: GameOptions = {}) {
    this.now = o.now ?? Date.now;
    this.tz = o.timeZone ?? 'Europe/Rome';
    this.random = o.random ?? Math.random;
    this.fadeMs = o.fadeMs ?? (() => (5 + 5 * this.random()) * MINUTE);
    this.gods = new Set((o.gods ?? []).map((n) => n.toLowerCase()));
    this.lastTick = this.now();
    const active = db.get('SELECT month FROM worlds WHERE active_from IS NOT NULL AND closed_at IS NULL');
    if (active) this.load(active.month);
    this.weather = (db.meta('weather') as Weather | undefined) ?? 'sun';
    this.weatherUntil = Number(db.meta('weatherUntil') ?? 0);
    this.dungeon = new Dungeon(this, { ranked: o.rankedMinutes ?? 8, war: o.warMinutes ?? 15 });
    this.treasures = new Treasures(this);
    this.litter = new Litter(this);
    this.tick();
  }
  time(): number { return this.now(); }
  get world() { return this.main.field.world; }

  // ------------------------------------------------------------ mese e mappa

  /** Genera e salva la mappa di un mese, senza attivarla. Ripeterla non cambia nulla. */
  prepare(month: string, prefix = month): void {
    if (this.db.get('SELECT 1 FROM worlds WHERE month = ?', month)) return;
    const seed = randomInt(1, 2 ** 31), secret = randomBytes(16).toString('hex');
    this.db.tx(() => {
      const items=this.lore.generate(month,seed,secret,prefix);
      this.db.run('INSERT INTO worlds (month, seed, secret, generator, prepared_at) VALUES (?, ?, ?, ?, ?)', month, seed, secret, GENERATOR_VERSION, this.now());
      for (const t of items) this.db.run('INSERT INTO items (id, month, type, x, z, depth, depth0, angle, salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', t.id, month, t.type, t.x, t.z, t.depth, t.depth, t.angle, t.salt);
    });
  }

  private activate(month: string): void {
    this.prepare(month);
    this.db.tx(() => {
      const t = this.now();
      this.careers.finish(this.month);
      this.lore.finish(this.month);
      this.db.run('UPDATE worlds SET closed_at = ? WHERE active_from IS NOT NULL AND closed_at IS NULL', t);
      this.db.run('UPDATE worlds SET active_from = ? WHERE month = ? AND active_from IS NULL', t, month);
      // la mappa cambia sotto i piedi di tutti: si riparte dal villaggio
      this.db.run('UPDATE players SET x = ?, z = ?', SPAWN.x, SPAWN.z);
      this.log('month', null, { month }, month);
      // le mappe del tesoro appartenevano alla mappa vecchia
      this.treasures.monthChanged();
    });
    this.load(month);
    // chi è in gara la finisce: troverà la mappa nuova al ritorno
    for (const s of this.sessions) if (!s.area.match) this.enter(s, this.main, SPAWN);
  }

  /**
   * Rifà la mappa come a un cambio di stagione, restando nella stagione in corso: niente premi né albo d'oro.
   * La mappa vecchia va in archivio con i suoi ritrovamenti; personaggi, zaini, monete e Club non cambiano.
   */
  regenerate(by?: Session): void {
    const from = performance.now(), month = this.month, old = this.main.field.world, tables = ['worlds', 'items', 'holes', 'finds', 'treasures', 'markers'];
    this.db.backup(`${month}-reset-${new Date(this.now()).toISOString().slice(0, 19).replace(/[:T]/g, '-')}`, Number.MAX_SAFE_INTEGER);
    this.db.tx(() => {
      let n = 1;
      while (this.db.get('SELECT 1 FROM worlds WHERE month = ?', `${month} r${n}`)) n++;
      for (const table of tables) this.db.run(`UPDATE ${table} SET month = ? WHERE month = ?`, `${month} r${n}`, month);
      this.db.run('UPDATE worlds SET closed_at = ? WHERE active_from IS NOT NULL AND closed_at IS NULL', this.now());
      this.db.run('DELETE FROM caddies WHERE month = ?', month);
      this.prepare(month, `${month}-r${n}`);
      this.db.run('UPDATE worlds SET active_from = ? WHERE month = ?', this.now(), month);
      this.db.run('UPDATE players SET x = ?, z = ?', SPAWN.x, SPAWN.z);
      this.log('reset', by?.player ?? null, { month, n });
    });
    this.treasures.monthChanged();
    this.load(month);
    for (const s of this.sessions) if (!s.area.match) this.enter(s, this.main, SPAWN);
    by?.send({ t: 'reset', pieces: this.main.field.items.size, holes: this.main.field.holes.size, square: sameVillage(old, this.main.field.world), seconds: (performance.now() - from) / 1000 });
  }

  /** Il mondo torna al primo giorno. Dei personaggi restano nome, aspetto e accesso; una copia di tutto va prima in `backup`. */
  private wipe(by: Session): void {
    const month = this.month, db = this.db, t = this.now();
    db.backup(`${month}-hreset-${new Date(t).toISOString().slice(0, 19).replace(/[:T]/g, '-')}`, Number.MAX_SAFE_INTEGER);
    this.bots.halt();
    for (const s of [...this.sessions]) if (this.row(s.player).bot) this.leave(s); else this.reelIn(s);
    this.dungeon.clear(); this.social.clear();
    db.tx(() => {
      db.run('DELETE FROM players WHERE bot = 1 OR gone IS NOT NULL');
      db.run(`UPDATE players SET created_at = ?, money = 0, xp = 0, earned = 0, shown = 'r1', batteries = 0, charge = 1, torch = 0, markers = ?, caddy = NULL, museum_at = NULL, museum_due = 0,
        detector = ?, digger = ?, pinpointer = ?, magnet = ?, outfit = ?, x = ?, z = ?`, t, MARKERS_START, DETECTORS[0].key, DIGGERS[0].key, PINPOINTERS[0].key, MAGNETS[0].key, JSON.stringify(DEFAULT_OUTFIT), SPAWN.x, SPAWN.z);
      // ogni altra tabella si svuota, anche quelle che verranno; object_ids per ultima, perché le altre la toccano
      const tables = db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT IN ('players', 'meta', 'object_ids')").map((r) => r.name as string);
      for (const table of [...tables, 'object_ids']) db.run(`DELETE FROM ${table}`);
      db.run("DELETE FROM sqlite_sequence WHERE name <> 'players'");
      db.run("DELETE FROM meta WHERE key IN ('testaserver', 'ufo', 'restock')");
      for (const k of [DETECTORS[0].key, DIGGERS[0].key, PINPOINTERS[0].key, MAGNETS[0].key, ...FREE_WEAR]) db.run('INSERT INTO owned SELECT id, ? FROM players', k);
      this.prepare(month);
      db.run('UPDATE worlds SET active_from = ? WHERE month = ?', t, month);
      this.log('wipe', by.player, {});
    });
    this.treasures.monthChanged();
    this.ufo = { day: -1, at: 0 };
    this.load(month); this.litter.load();
    for (const s of this.sessions) {
      const r = this.row(s.player);
      s.tutorial = 0;
      Object.assign(s.view, { level: 1, club: null, torch: false, outfit: this.wearing(s.player), detector: r.detector, digger: r.digger, pinpointer: r.pinpointer, magnet: r.magnet });
      this.enter(s, this.main, SPAWN);
      s.send({ t: 'wiped', by: by.view.name });
    }
    this.lobbyAt = -Infinity;
    this.broadcast({ t: 'club' }); this.dungeon.changed();
  }

  private load(month: string): void {
    let w = this.db.get('SELECT seed, generator FROM worlds WHERE month = ?', month)!;
    if (w.generator !== GENERATOR_VERSION) { this.replaceWorld(month, w.generator); w = this.db.get('SELECT seed, generator FROM worlds WHERE month = ?', month)!; }
    const area: Area = { key: `month:${month}:${w.seed}`, match: null, field: undefined as unknown as Field };
    const f = (area.field = new Field(this.lore.load(month,w.seed), this.monthStore(month), this.showIn(area), this.now));
    const counts = new Map(this.db.all('SELECT type, count(*) n FROM items WHERE month = ? GROUP BY type', month).map(r => [r.type, r.n]));
    const extra: Stock = [];
    for (const [type, n] of monthStock()) {
      if ((type.rarity === 'junk' || type.rarity === 'unique') && (counts.get(type.key)??0) < n) extra.push([type, n - (counts.get(type.key)??0)]);
    }
    if (extra.length) {
      const existing = this.db.all('SELECT type,x,z,depth,angle,salt FROM items WHERE month = ?', month) as unknown as Buried[];
      const items = bury(f.world, extra, month + '-extra-'+randomBytes(4).toString('hex'), randomBytes(16).toString('hex'), existing);
      this.db.tx(() => {
        for (const t of items) this.db.run('INSERT INTO items (id,month,type,x,z,depth,depth0,angle,salt) VALUES (?,?,?,?,?,?,?,?,?)', t.id, month, t.type, t.x, t.z, t.depth, t.depth, t.angle, t.salt);
      });
    }
    // mappe preparate prima del magnete: il ferro finisce in acqua adesso
    const wet: Stock = waterStock().map(([type, n]): [typeof type, number] => [type, n - (counts.get(type.key) ?? 0)]).filter(([, n]) => n > 0);
    if (wet.length) {
      const items = sink(f.world, wet, `${month}-w${randomBytes(4).toString('hex')}`, randomBytes(16).toString('hex'));
      this.db.tx(() => {
        for (const t of items) this.db.run('INSERT INTO items (id,month,type,x,z,depth,depth0,angle,salt) VALUES (?,?,?,?,?,?,?,?,?)', t.id, month, t.type, t.x, t.z, t.depth, t.depth, t.angle, t.salt);
      });
    }
    for (const r of this.db.all("SELECT * FROM items WHERE month = ? AND state <> 'taken'", month))
      f.addItem({ id: r.id, type: r.type, x: r.x, z: r.z, depth: r.depth, angle: r.angle, salt: r.salt, state: r.state, hole: r.hole });
    for (const r of this.db.all('SELECT * FROM holes WHERE month = ? AND gone = 0', month))
      f.setHole({ id: r.id, x: r.x, z: r.z, scoops: JSON.parse(r.scoops), clod: { x: r.clod_x, z: r.clod_z }, closedAt: r.closed_at, fadeUntil: r.fade_until });
    // mappe sepolte prima che tende, legna e sassi facessero da ostacolo
    this.db.tx(() => { const n = f.freeCovered(); if (n) this.log('resettled', null, { items: n }, month); });
    const old = this.main as Area | undefined;
    this.month = month; this.main = area;
    this.caddies = new Caddies(this.db, month, f, this.now());
    for (const s of this.sessions) if (s.area === old) {
      s.area = area; delete s.view.ride; delete s.view.seat;
      s.send({ t: 'caddies', list: this.caddies.views(), all: true });
    }
  }
  private replaceWorld(month: string, generator: number): void {
    this.db.backup(month+'-before-v'+GENERATOR_VERSION,Number.MAX_SAFE_INTEGER);
    const {seed,secret} = this.db.get('SELECT seed,secret FROM worlds WHERE month=?',month)!;
    const counts = new Map(this.db.all("SELECT type,count(*) n FROM items WHERE month=? AND state='taken' GROUP BY type",month).map(r=>[r.type,r.n]));
    const stock: Stock = monthStock().map(([f,n])=>[f,Math.max(0,n-(counts.get(f.key)??0))]);
    this.db.tx(() => {
      const items = this.lore.generate(month,seed,secret,month+'-v'+GENERATOR_VERSION,stock);
      this.db.run("DELETE FROM items WHERE month=? AND state<>'taken' AND (src IS NULL OR src NOT GLOB 't[0-9]*')",month);
      this.db.run("UPDATE items SET state='buried',hole=NULL WHERE month=? AND state<>'taken'",month);
      for (const t of items) this.db.run('INSERT INTO items (id,month,type,x,z,depth,depth0,angle,salt) VALUES (?,?,?,?,?,?,?,?,?)',t.id,month,t.type,t.x,t.z,t.depth,t.depth,t.angle,t.salt);
      this.db.run('UPDATE holes SET gone=1 WHERE month=?',month);
      this.db.run('DELETE FROM caddies WHERE month=?',month);
      this.db.run('UPDATE players SET x=?, z=?',SPAWN.x,SPAWN.z);
      this.db.run('UPDATE worlds SET generator=? WHERE month=?',GENERATOR_VERSION,month);
      this.log('regenerated', null, { month, generator }, month);
    });
  }
  /** Come un terreno mostra i suoi cambiamenti a chi ci sta sopra. */
  showIn(area: Area): Show {
    return {
      hole: (hole) => this.say(area, { t: 'hole', hole }), gone: (id) => this.say(area, { t: 'holeGone', id }),
      item: (i, at) => { this.godTell(area, at ? { t: 'god', items: [[i.id, TYPE_INDEX.get(i.type)!, +at.x.toFixed(2), +at.z.toFixed(2), +i.depth.toFixed(2)]], one: true } : { t: 'godGone', id: i.id }); if (!at) { const n = this.leftIn.get(area); if (n) n[RARITIES.indexOf(findType(i.type).rarity)]--; this.say(area, this.left(area)); } },
    };
  }
  private monthStore(month: string): Store {
    const db = this.db;
    return {
      serial:id=>db.serial('item:'+id),
      mark:(id,type)=>this.lore.visible(id,type),
      item: (it) => { db.run('UPDATE items SET x = ?, z = ?, depth = ?, state = ?, hole = ? WHERE id = ?', it.x, it.z, it.depth, it.state, it.hole, it.id); },
      open: (h, player, at) => db.run('INSERT INTO holes (month, x, z, scoops, clod_x, clod_z, opened_by, opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', month, h.x, h.z, '[]', h.clod.x, h.clod.z, player, at).id,
      scoops: (h) => { db.run('UPDATE holes SET scoops = ? WHERE id = ?', JSON.stringify(h.scoops), h.id); },
      close: (h) => { db.run('UPDATE holes SET closed_at = ?, fade_until = ? WHERE id = ?', h.closedAt, h.fadeUntil, h.id); },
      gone: (id) => { db.run('UPDATE holes SET gone = 1 WHERE id = ?', id); },
    };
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
    if (t >= this.nextStockCheck) this.replenish(t);

    if (t >= this.weatherUntil) {
      let until = this.weatherUntil || t;
      let w = this.weather;
      while (until <= t) { w = this.drawWeather(w); until += (WEATHER_MINUTES[0] + (WEATHER_MINUTES[1] - WEATHER_MINUTES[0]) * this.random()) * MINUTE; }
      this.weather = w; this.weatherUntil = until;
      this.db.tx(() => { this.db.setMeta('weather', w); this.db.setMeta('weatherUntil', String(until)); this.log('weather', null, { weather: w, until }); });
      this.broadcast({ t: 'sky', sky: this.sky() });
    }

    for (const h of this.main.field.expired(t)) {
      this.db.tx(() => { this.main.field.settle(h); this.log('settled', null, { hole: h.id }); });
      this.main.field.forget(h.id);
    }
    for (const m of this.dungeon.matches.values()) for (const h of m.area.field.expired(t)) m.area.field.forget(h.id);
    this.dungeon.tick(t);
    this.treasures.tick();
    this.expireMarkers(t);
    this.litter.tick(t);
    this.payMuseums(t);
    this.market.tick(t);
    const back = this.caddies.tidy(t, [...this.sessions].filter((s) => s.area === this.main).map((s) => s.view));
    if (back.length) this.say(this.main, { t: 'caddies', list: back });
    this.checkCaddies(t);
    this.watchUfo(t);

    // un solo salvataggio per tutte le torce accese
    const lit = dt ? [...this.sessions].filter((s) => s.view.torch) : [];
    if (lit.length) this.db.tx(() => {
      for (const s of lit) {
        this.db.run('UPDATE players SET charge = max(0, charge - ?) WHERE id = ?', dt / (BATTERY_MINUTES * MINUTE * (1 + endurance(s.view.level)/100)), s.player);
        // finita la carica si passa da soli alla batteria di scorta
        const p = this.row(s.player);
        if (p.charge <= 0) { if (p.batteries > 0) this.changeBattery(s); else this.setTorch(s, false); }
      }
    });
    for (const s of lit) s.send({ t: 'profile', profile: this.profile(s.player) });
  }

  /** Una volta al minuto la collezione di chi è collegato versa le sue monete. */
  private payMuseums(t: number): void {
    if (t < this.nextPay) return; this.nextPay = t + MINUTE;
    const after: (() => void)[] = [];
    this.db.tx(() => { for (const s of this.sessions) this.museum.settle(s.player, after); });
    for (const f of after) f();
  }

  /** L'UFO: una volta per giorno di gioco, a un'ora a caso, sopra un pezzo che gli interessa vicino a chi è nei campi. */
  private watchUfo(t: number): void {
    if (t < this.nextUfoLook) return; this.nextUfoLook = t + 5000;
    const day = Math.floor(t / UFO_DAY);
    // non oltre i due terzi del giorno: resta tempo per aspettare che qualcuno esca dal villaggio
    if (this.ufo.day !== day) this.ufo = { day, at: Math.max(t, (day + 0.66 * this.random()) * UFO_DAY) };
    if (t < this.ufo.at || this.db.meta('ufo') === String(day)) return;
    const near = [...this.sessions].filter((s) => s.area === this.main && !inVillage(this.world, s.view.x, s.view.z) && !this.db.get('SELECT 1 FROM players WHERE id = ? AND bot = 1', s.player)).map((s) => this.ufoTarget(s.view)).filter((i) => i !== null);
    const it = near[Math.floor(this.random() * near.length)]; if (!it) return;
    this.db.tx(() => { this.db.setMeta('ufo', String(day)); this.log('ufo', null, { item: it.id, type: it.type, x: it.x, z: it.z }); });
    this.say(this.main, { t: 'ufo', at: t, x: it.x, z: it.z });
  }
  /** Pezzo ancora sepolto nei dintorni: non comune o raro, rarissimamente eccezionale, mai unico né in fondo all'acqua. */
  private ufoTarget(who: Vec2): Item | null {
    const roll = this.random(), order: (typeof RARITIES)[number][] = roll < 0.02 ? ['exceptional', 'rare', 'uncommon'] : roll < 0.4 ? ['rare', 'uncommon'] : ['uncommon', 'rare'];
    const close = [...this.main.field.items.values()].filter((i) => { const d = Math.hypot(i.x - who.x, i.z - who.z); return i.state === 'buried' && d > 18 && d < 110 && !isSunk(findType(i.type)); });
    for (const r of order) { const some = close.filter((i) => findType(i.type).rarity === r); if (some.length) return some[Math.floor(this.random() * some.length)]; }
    return null;
  }

  private drawWeather(not: Weather): Weather {
    const pool = WEATHERS.filter(([w]) => w !== not);
    let r = this.random() * pool.reduce((a, [, p]) => a + p, 0);
    for (const [w, p] of pool) if ((r -= p) <= 0) return w;
    return pool[0][0];
  }
  private sky(): SkyView { return { weather: this.weather, now: this.now() }; }
  get currentWeather(): Weather { return this.weather; }

  // ------------------------------------------------------------ connessioni

  /** `account` è già verificato; senza account il personaggio è legato alla chiave del browser. */
  hello(m: Extract<ClientMessage, { t: 'hello' }>, link: Pick<Session, 'send' | 'close'>, account: Account | null = null, trusted = false): Session | null {
    const token = this.keyOf(m.token), slot = m.slot ?? 0;
    if (!token || !this.isSlot(slot)) { link.close(); return null; }
    // i posti oltre il primo sono solo dei profili SeedXY: se l'accesso non è confermato si torna alla scelta
    if (!account && slot) { link.send(this.slotsView(token, null, 'account')); return null; }
    let row = this.roster(token, account).find((r) => r.slot === slot);
    // un personaggio già legato a un account si apre solo accedendo a quell'account
    if (row?.uid && !account) { link.send({ t: 'needName', reason: 'signIn' }); return null; }
    const first = !row;
    if (!row) {
      const fixed = (!slot && account?.name) || undefined, name = fixed ?? (typeof m.name === 'string' ? clean(m.name) : '');
      if (!name || !m.body) { link.send({ t: 'needName', fixed }); return null; }
      if (!fixed && (name.length < 2 || name.length > 16)) { link.send({ t: 'needName', reason: 'nameLength' }); return null; }
      if (!fixed && this.db.get('SELECT 1 FROM players WHERE name = ?', name)) { link.send({ t: 'needName', reason: 'nameTaken' }); return null; }
      const body = cleanBody(m.body);
      // la chiave del browser può già appartenere a un altro personaggio: quello dell'account ne riceve una sua
      const key = slot || this.db.get('SELECT 1 FROM players WHERE token = ?', token) ? `uid:${account!.uid}:${slot}` : token;
      const id = this.db.tx(() => {
        if (fixed) this.freeName(fixed, 0);
        const { id } = this.db.run('INSERT INTO players (token, uid, slot, name, created_at, body, detector, digger, pinpointer, magnet, outfit, x, z) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          key, account?.uid ?? null, slot, name, this.now(), JSON.stringify(body), DETECTORS[0].key, DIGGERS[0].key, PINPOINTERS[0].key, MAGNETS[0].key, JSON.stringify(DEFAULT_OUTFIT), SPAWN.x, SPAWN.z);
        for (const k of [DETECTORS[0].key, DIGGERS[0].key, PINPOINTERS[0].key, MAGNETS[0].key, ...FREE_WEAR]) this.db.run('INSERT INTO owned VALUES (?, ?)', id, k);
        this.log('register', id, { name });
        return id;
      });
      row = this.row(id);
    } else if (!slot && account?.name && account.name !== row.name) {
      // il primo personaggio porta il nome utente scelto una volta per tutte
      const id = row.id, name = account.name;
      this.db.tx(() => { this.freeName(name, id); this.db.run('UPDATE players SET name = ? WHERE id = ?', name, id); this.log('renamed', id, { name }); });
      this.say(this.main, { t: 'markers', list: this.markers(), all: true });
      row = this.row(id);
    }
    // un profilo sta nel mondo con un personaggio alla volta
    const uid = row.uid;
    for (const s of [...this.sessions]) if (s.player === row.id || (uid && this.row(s.player).uid === uid)) { s.send({ t: 'bye', reason: 'elsewhere' }); this.leave(s); s.close(); }
    const t = this.now();
    const s: Session = {
      ...link, tutorial: this.careers.view(row.id,row.xp).tutorial, player: row.id, lastMove: t, lastDig: 0, lastChat: 0, honked: 0, shoved: 0, logged: { x: row.x, z: row.z, at: t }, instrument: new Instrument(), seenCoil: 0, trusted: trusted || (!!row.uid && this.gods.has(row.name.toLowerCase())), god: false,
      view: {
        id: row.id, name: row.name, level: levelOf(row.xp), club: this.clubOf(row.id)?.name ?? null, x: row.x, z: row.z, yaw: 0, tool: 'detector', coil: null,
        torch: false, outfit: this.wearing(row.id), body: JSON.parse(row.body), detector: row.detector, digger: row.digger, pinpointer: row.pinpointer, magnet: row.magnet, badge: null,
      },
      area: this.main,
    };
    // la torcia si spegne da sola quando ci si scollega
    this.db.run('UPDATE players SET torch = 0 WHERE id = ?', row.id);
    this.sessions.add(s); this.byPlayer.set(s.player, s);
    const match = this.dungeon.matchOf(row.id);
    if (match) this.enter(s, match.area, this.dungeon.startOf(match, row.id));
    else { this.badge(s); this.welcome(s, first); }
    this.publish({ kind: 'join', at: t, name: row.name }, row.id);
    // ciò che la collezione ha reso mentre non c'era
    const after: (() => void)[] = [], coins = this.db.tx(() => this.museum.settle(row.id, after));
    for (const f of after) f();
    if (coins) s.send({ t: 'museumPay', coins });
    this.dungeon.changed();
    return s;
  }

  private keyOf(token: unknown): string | null { return typeof token === 'string' && token.length >= 32 && token.length <= 128 ? createHash('sha256').update(token).digest('hex') : null; }
  private isSlot(n: unknown): n is number { return Number.isInteger(n) && (n as number) >= 0 && (n as number) < SLOTS; }
  /** Personaggi del profilo. Al primo accesso quello creato come ospite in questo browser passa al profilo. */
  private roster(token: string, account: Account | null): Row[] {
    const guest = () => this.db.all('SELECT * FROM players WHERE token = ?', token);
    if (!account) return guest();
    const list = () => this.db.all('SELECT * FROM players WHERE uid = ? ORDER BY slot', account.uid);
    const mine = list(), [old] = mine.length ? [] : guest();
    if (!old || old.uid) return mine;
    this.db.tx(() => { this.db.run('UPDATE players SET uid = ?, slot = 0 WHERE id = ?', account.uid, old.id); this.log('linked', old.id, {}); });
    return list();
  }
  private slotsView(token: string, account: Account | null, reason?: string): ServerMessage {
    const rows = this.roster(token, account);
    if (!account && rows[0]?.uid) return { t: 'needName', reason: 'signIn' };
    const list = Array.from({ length: SLOTS }, (_, i): SlotView | null => {
      const r = rows.find((q) => q.slot === i);
      return r ? { name: r.name, level: levelOf(r.xp), club: this.clubOf(r.id)?.name ?? null, body: JSON.parse(r.body), outfit: this.wearing(r.id) } : null;
    });
    return { t: 'slots', list, account: !!account, fixed: account?.name ?? undefined, reason, month: this.month, area: this.main.key, seed: this.main.field.world.seed, sky: this.sky() };
  }
  /** Schermata dei personaggi: chi c'è già e quali posti sono liberi. */
  slots(m: { token: string }, link: Pick<Session, 'send' | 'close'>, account: Account | null = null): void {
    const token = this.keyOf(m.token);
    if (token) link.send(this.slotsView(token, account)); else link.close();
  }
  /**
   * Cancella un personaggio e libera posto e nome. Esce da Club, aste, amicizie e classifiche;
   * la riga resta, senza profilo, perché il catalogo del mese dice ancora chi ha trovato ogni pezzo.
   */
  erase(m: { token: string; slot: number; name: string }, link: Pick<Session, 'send' | 'close'>, account: Account | null = null): void {
    const token = this.keyOf(m.token);
    if (!token) { link.close(); return; }
    const row = this.roster(token, account).find((r) => r.slot === m.slot);
    if (!row || row.name !== m.name || (row.uid && !account)) { link.send(this.slotsView(token, account, row ? 'account' : undefined)); return; }
    if (this.dungeon.matchOf(row.id)) { link.send(this.slotsView(token, account, 'inMatch')); return; }
    const id = row.id as number, ids = new Set([id]), after: (() => void)[] = [];
    this.dungeon.dropPlayers(ids);
    const s = this.byPlayer.get(id);
    if (s) { s.send({ t: 'bye', reason: 'elsewhere' }); this.leave(s); s.close(); }
    this.db.tx(() => {
      this.market.dropPlayers(ids, after, true);
      this.treasures.dropPlayers(ids, after);
      if (this.clubOf(id)) this.clubLeave(id, id, after);
      const rented = this.caddies.rental(id); if (rented) this.puff(rented.id);
      for (const table of ['applications', 'markers']) this.db.run(`DELETE FROM ${table} WHERE player = ?`, id);
      this.db.run('DELETE FROM friendships WHERE sender = ? OR recipient = ?', id, id);
      this.museum.settle(id, after);
      this.db.run("UPDATE items SET place = 'bag' WHERE owner = ? AND place = 'museum'", id);
      this.db.run('UPDATE players SET uid = NULL, slot = 0, token = ?, name = ?, gone = ? WHERE id = ?', `gone:${id}`, `${row.name} †${id}`, this.now(), id);
      this.log('erased', id, { name: row.name, slot: row.slot, uid: row.uid });
    });
    for (const f of after) f();
    this.lobbyAt = -Infinity;
    this.say(this.main, { t: 'markers', list: this.markers(), all: true });
    link.send(this.slotsView(token, account));
  }

  /** Il nome utente dell'account ha la precedenza: chi lo usava senza account ne riceve uno simile. */
  private freeName(name: string, keep: number): void {
    const other = this.db.get('SELECT id, name FROM players WHERE name = ? AND id <> ?', name, keep);
    if (!other) return;
    let n = 2;
    while (this.db.get('SELECT 1 FROM players WHERE name = ?', `${other.name.slice(0, 13)} ${n}`)) n++;
    const next = `${other.name.slice(0, 13)} ${n}`;
    this.db.run('UPDATE players SET name = ? WHERE id = ?', next, other.id);
    this.log('renamed', other.id, { name: next });
    const s = this.byPlayer.get(other.id);
    if (s) s.view.name = next;
  }

  private welcome(s: Session, first: boolean): void {
    this.refreshBoosts(s);
    const { field, key, match } = s.area;
    s.send({
      t: 'welcome', first, month: this.month, area: key, arena: match?.size ?? null, seed: field.world.seed, profile: this.profile(s.player), holes: field.views(),
      log: match ? this.recentLog().filter((e) => e.kind !== 'find') : this.recentLog(), sky: this.sky(), x: s.view.x, z: s.view.z,
    });
    s.send(this.left(s.area));
    if (!match) { s.send({ t: 'caddies', list: this.caddies.views(), all: true }); s.send({ t: 'markers', list: this.markers(), all: true }); s.send({ t: 'litter', list: this.litter.views(), all: true }); }
    s.send({ t: 'match', match: match ? this.dungeon.view(match, s.player) : null });
    this.treasures.tell(s);
    if (s.god) this.showGod(s);
  }
  /** Teletrasporto fra la mappa del mese e un'arena. */
  enter(s: Session, area: Area, at: Vec2): void {
    this.getOff(s); this.reelIn(s);
    s.area = area;
    s.view.x = at.x; s.view.z = at.z; s.view.coil = null; s.instrument.reset(); s.lastMove = this.now();
    if (area.match) {
      // al ritorno, o dopo un guasto, ci si ritrova davanti al portone
      const d = this.doorstep(s.player);
      this.db.run('UPDATE players SET x = ?, z = ?, torch = 0 WHERE id = ?', d.x, d.z, s.player);
      s.view.torch = false; s.view.detector = ARENA_KIT.detector; s.view.side = area.match.mates.get(s.player)!.side;
    } else { s.view.detector = this.row(s.player).detector; delete s.view.side; }
    this.badge(s);
    this.welcome(s, false);
  }
  home(s: Session): void { this.enter(s, this.main, this.doorstep(s.player)); }
  private doorstep(player: number): Vec2 { return { x: PLACES.dungeon.x + 1.4 + (player % 3) * 0.9, z: PLACES.dungeon.z - 1.6 + (player % 4) * 1.1 }; }

  /** Rango mostrato sopra il nome: quello della gara in corso, altrimenti quello scelto dal giocatore. */
  badge(s: Session): void {
    const mode = s.area.match?.mode, v = s.view;
    delete v.clubRank;
    if (mode === 'war') { v.badge = null; const c = this.clubOf(s.player); if (c) v.clubRank = rankOf(c.rating); return; }
    const show: Ranked = mode ?? this.row(s.player).shown, st = this.dungeon.standing(s.player, show);
    v.badge = mode || st.games ? { mode: show, rank: st.rank } : null;
  }

  leave(s: Session): void {
    if (!this.sessions.delete(s)) return;
    this.social.leave(s.player);
    if (this.byPlayer.get(s.player) === s) this.byPlayer.delete(s.player);
    this.getOff(s); this.reelIn(s);
    const mine = this.caddies.called(s.player); if (mine) this.puff(mine.id);
    this.db.tx(() => {
      if (!s.area.match) this.db.run('UPDATE players SET x = ?, z = ? WHERE id = ?', s.view.x, s.view.z, s.player);
      this.db.run('UPDATE players SET torch = 0 WHERE id = ?', s.player);
      this.log('leave', s.player, { x: s.view.x, z: s.view.z, area: s.area.key });
    });
    // chi guarda una sfida vede subito chi non c'è più
    this.dungeon.changed();
  }

  /** Quanti pezzi restano da trovare in un'area. */
  private left(area: Area): Extract<ServerMessage, { t: 'left' }> {
    let n = this.leftIn.get(area);
    if (!n) { this.leftIn.set(area, (n = RARITIES.map(() => 0))); for (const i of area.field.items.values()) n[RARITIES.indexOf(findType(i.type).rarity)]++; }
    return { t: 'left', n: [...n] };
  }
  /** Pezzi aggiunti o tolti dal terreno: si rifà il conteggio. */
  private recount(): void {
    this.leftIn.delete(this.main);
    this.say(this.main, this.left(this.main));
    for (const s of this.sessions) if (s.god && s.area === this.main) this.showGod(s);
  }
  /** Seppellisce pezzi in più sulla mappa del mese, riconoscibili da `src`. Va chiamata dentro una transazione. */
  plant(at: Vec2, r: number, stock: Stock, src: string, after: (() => void)[]): Buried[] {
    const f = this.main.field, month = this.month, list = scatter(f.world, f.trees, at, r, stock, `${month}-${src}`, (x, z) => f.around(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < 1));
    for (const t of list) this.db.run('INSERT INTO items (id, month, type, x, z, depth, depth0, angle, salt, src) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', t.id, month, t.type, t.x, t.z, t.depth, t.depth, t.angle, t.salt, src);
    after.push(() => { for (const t of list) this.main.field.addItem({ ...t, state: 'buried', hole: null }); this.recount(); });
    return list;
  }
  /** Toglie ciò che di quei pezzi è ancora sotto terra. */
  unplant(src: string, after: (() => void)[]): void {
    const ids = this.db.all("SELECT id FROM items WHERE src = ? AND month = ? AND state = 'buried'", src, this.month).map((r) => r.id as string);
    if (!ids.length) return;
    this.db.run("DELETE FROM items WHERE src = ? AND month = ? AND state = 'buried'", src, this.month);
    after.push(() => { for (const id of ids) this.main.field.drop(id); this.recount(); });
  }
  /** Monete ed esperienza che non vengono da un ritrovamento. */
  give(player: number, coins: number, xp: number, after: (() => void)[]): void {
    if (coins || xp) this.db.run('UPDATE players SET money = money + ?, xp = xp + ? WHERE id = ?', coins, xp, player);
    after.push(() => { const s = this.byPlayer.get(player); if (s) { const p = this.profile(player); s.view.level = levelOf(p.xp); s.send({ t: 'profile', profile: p }); } });
  }
  /** Pezzi tornati sottoterra a fine prova: tutti rivedono il conteggio e i Club. */
  refreshed(): void {
    this.recount();
    const after: (() => void)[] = [];
    this.clubsChanged(after);
    for (const f of after) f();
    this.dungeon.changed();
  }

  // ------------------------------------------------------------ caddy

  private ride(s: Session, id: number, after: (() => void)[]): void {
    if (s.area.match) refuse('bad');
    if (s.view.ride !== undefined) refuse('riding');
    this.caddies.free(id, s.view, s.player);
    if (s.view.torch) this.setTorch(s, false);
    after.push(() => {
      const c = this.caddies.view(id), v = s.view;
      const seat = this.caddies.free(id, v, s.player);
      if (seat) { this.caddies.sit(id, seat, s.player); v.seat = seat; } else this.caddies.take(id, s.player);
      v.ride = id; v.x = c.x; v.z = c.z; v.yaw = c.yaw; v.coil = null; s.instrument.reset();
      this.say(this.main, { t: 'caddies', list: [this.caddies.view(id)] });
    });
  }
  private park(s: Session, after: (() => void)[]): void {
    if (s.view.ride === undefined) return refuse('bad');
    if (!s.view.seat && this.caddies.onBridge(s.view.ride)) refuse('parkBridge');
    after.push(() => { this.getOff(s); s.send({ t: 'place', x: s.view.x, z: s.view.z }); });
  }
  /** Scende dal caddy, anche quando ci si scollega o si viene chiamati a una gara. */
  private getOff(s: Session): void {
    const id = s.view.ride;
    if (id === undefined) return;
    const seat = s.view.seat;
    // da un ponte il caddy torna al parcheggio: nessuno deve restarci sopra
    if (!seat && this.caddies.onBridge(id)) this.unload(id);
    delete s.view.ride; delete s.view.seat;
    this.db.tx(() => {
      if (seat) this.caddies.sit(id, seat, null);
      const p = seat ? this.caddies.exit(id) : this.caddies.park(id, this.now());
      s.view.x = p.x; s.view.z = p.z; s.lastMove = this.now();
      this.db.run('UPDATE players SET x = ?, z = ? WHERE id = ?', p.x, p.z, s.player);
    });
    this.say(this.main, { t: 'caddies', list: [this.caddies.view(id)] });
  }

  /** Fa scendere i passeggeri. */
  private unload(id: number): void { for (const p of this.caddies.aboard(id)) { const o = this.byPlayer.get(p); if (o?.view.ride === id) { this.getOff(o); o.send({ t: 'place', x: o.view.x, z: o.view.z }); } } }
  /** Il caddy sparisce in una nuvoletta; chi era a bordo si ritrova a piedi. */
  private puff(id: number, town?: 'own' | 'rent' | 'free'): void {
    this.unload(id);
    const { x, z, by } = this.caddies.view(id), s = by === null ? undefined : this.byPlayer.get(by);
    if (s && s.view.ride === id) { this.getOff(s); s.send({ t: 'place', x: s.view.x, z: s.view.z }); }
    if (town !== 'free') this.db.tx(() => this.caddies.vanish(id));
    this.say(this.main, { t: 'caddyGone', id, x, z, ...(town ? { town } : {}) });
  }
  /** In città non si entra in caddy: quello comprato si ripone, quello affittato torna al posteggio, quello della valle al suo posto. */
  private stopAtTown(id: number): void {
    const c = this.caddies.view(id), t = this.now(), kind = c.item ? 'own' : c.until ? 'rent' : 'free';
    this.puff(id, kind);
    if (kind === 'free') this.say(this.main, { t: 'caddies', list: [this.db.tx(() => this.caddies.sendHome(id, t))] });
    if (kind === 'rent') this.say(this.main, { t: 'caddies', list: [this.db.tx(() => this.caddies.deliver({ owner: c.owner!, name: c.name!, color: c.color!, until: c.until }, this.caddies.bay(), t))] });
  }
  private bring(s: Session, o: { color: number; item?: string; until?: number }, at: Pose): void {
    const c = this.db.tx(() => this.caddies.deliver({ owner: s.player, name: s.view.name, ...o }, at, this.now()));
    this.say(this.main, { t: 'caddies', list: [c] });
  }
  /** Caddy nello zaino, con quello scelto per primo. */
  private garage(player: number): Row[] {
    return this.db.all("SELECT i.id, i.type FROM items i JOIN players p ON p.id = i.owner WHERE i.owner = ? AND i.type GLOB 'caddy-*' AND i.place = 'bag' AND i.sold_at IS NULL ORDER BY i.id = p.caddy DESC, i.rowid DESC", player);
  }
  private atPark(s: Session): void {
    this.outside(s);
    if (s.view.ride !== undefined) refuse('riding');
    if (!atKiosk(s.view, 1)) refuse('notPark');
  }
  private buyCaddy(s: Session, color: number, after: (() => void)[]): void {
    this.atPark(s);
    if (!Number.isInteger(color) || !CADDY_COLORS[color]) refuse('bad');
    this.requireSpace(s.player);
    this.pay(s, CADDY_PRICE);
    const item = `c${randomBytes(12).toString('hex')}`;
    this.db.run("INSERT INTO items (id, month, type, x, z, depth, angle, salt, state, owner, src) VALUES (?, 'caddy', ?, 0, 0, 0, 0, 0, 'taken', ?, 'caddy')", item, caddyKey(color), s.player);
    this.db.run('UPDATE players SET caddy = ? WHERE id = ?', item, s.player);
    this.log('buyCaddy', s.player, { item, color, price: CADDY_PRICE });
    after.push(() => { const old = this.caddies.called(s.player); if (old) this.puff(old.id); this.bring(s, { color, item }, this.caddies.bay()); });
  }
  /** Ore vere, che passano anche a gioco chiuso; affittando di nuovo si allunga. */
  private rentCaddy(s: Session, hours: number, after: (() => void)[]): void {
    this.atPark(s);
    if (!Number.isInteger(hours) || hours < 1 || hours > CADDY_HOURS) refuse('bad');
    const t = this.now(), old = this.caddies.rental(s.player), until = Math.max(t, old?.until ?? 0) + hours * 60 * MINUTE;
    if (until - t > CADDY_HOURS * 60 * MINUTE) refuse('rentLong');
    this.pay(s, CADDY_RENT * hours);
    this.log('rentCaddy', s.player, { hours, until, price: CADDY_RENT * hours });
    after.push(() => {
      const c = this.caddies.rental(s.player);
      if (c) this.say(this.main, { t: 'caddies', list: [this.db.tx(() => this.caddies.extend(c, until))] }); else this.bring(s, { color: RENT_COLOR, until }, this.caddies.bay());
    });
  }
  /** Fa apparire accanto a sé il caddy comprato, oppure lo ripone. */
  private callCaddy(s: Session, want: unknown, after: (() => void)[]): { out: boolean } {
    this.outside(s);
    if (s.view.ride !== undefined) refuse('riding');
    const all = this.garage(s.player), out = this.caddies.called(s.player), pick = typeof want === 'string' ? all.find((i) => i.id === want) : all[0];
    if (out && (!pick || typeof want !== 'string' || out.item === pick.id)) { after.push(() => this.puff(out.id)); return { out: false }; }
    if (!pick) return refuse('noCaddy');
    if (inVillage(this.world, s.view.x, s.view.z)) refuse('caddyTown');
    const at = this.caddies.beside(s.view, [...this.sessions].filter((o) => o !== s && o.area === s.area).map((o) => o.view)) ?? refuse('noRoom');
    this.db.run('UPDATE players SET caddy = ? WHERE id = ?', pick.id, s.player);
    after.push(() => { if (out) this.puff(out.id); this.bring(s, { color: caddyColor(pick.type), item: pick.id }, at); });
    return { out: true };
  }
  /** Avvisa a 5 minuti e a 1 minuto dalla fine, poi il caddy affittato se ne va. Un caddy venduto o scambiato sparisce. */
  checkCaddies(t: number): void {
    for (const c of this.caddies.rentals()) {
      const left = c.until! - t, step = left <= MINUTE ? 1 : left <= 5 * MINUTE ? 5 : 0, s = this.byPlayer.get(c.owner!);
      if (left <= 0) { this.puff(c.id); s?.send({ t: 'rental', left: 0 }); } else if (step && s && c.warned !== step) { c.warned = step; s.send({ t: 'rental', left }); }
    }
    for (const c of this.caddies.owned()) if (!this.db.get("SELECT 1 FROM items WHERE id = ? AND owner = ? AND place = 'bag' AND sold_at IS NULL", c.item, c.owner)) this.puff(c.id);
  }

  sessionOf(player: number): Session | undefined { return this.byPlayer.get(player); }
  broadcast(m: ServerMessage): void { for (const s of this.sessions) s.send(m); }
  /** Solo a chi si trova in quell'area. */
  say(area: Area, m: ServerMessage): void { for (const s of this.sessions) if (s.area === area) s.send(m); }
  playersMessage(area = this.main): Extract<ServerMessage, { t: 'players' }> { return { t: 'players', all: true, list: [...this.sessions].filter((s) => s.area === area).map((s) => s.view) }; }
  /** Dieci volte al secondo chi è vicino, una volta al secondo tutti (la carta mostra ogni cercatore). */
  sendPlayers(): void {
    const full = this.turn++ % 10 === 0, by = new Map<Area, PlayerView[]>();
    for (const s of this.sessions) { const l = by.get(s.area); if (l) l.push(s.view); else by.set(s.area, [s.view]); }
    for (const s of this.sessions) {
      const all = by.get(s.area)!, list = full ? all : all.filter((v) => v !== s.view && Math.hypot(v.x - s.view.x, v.z - s.view.z) < NEARBY);
      if (full || list.length) s.send({ t: 'players', all: full, list });
    }
  }

  // ------------------------------------------------------------ messaggi continui

  handle(s: Session, m: ClientMessage): void {
    if (m.t === 'req') return this.request(s, m);
    try {
      if (m.t === 'move') this.move(s, m);
      else if (m.t === 'coil') this.coil(s, m);
      else if (m.t === 'probe') this.probe(s, m);
      else if (m.t === 'honk') this.honk(s);
      else if (m.t === 'shove') this.shove(s, Number(m.x), Number(m.z));
      else if (m.t === 'line') this.line(s, m);
      else if (m.t === 'ready' && m.area === s.area.key) this.dungeon.ready(s);
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
    }
  }

  /** Il clacson si sente solo nei dintorni; uno alla volta. */
  /** Chi travolge l'ubriacone lo fa cadere anche sullo schermo dei vicini. */
  private shove(s: Session, x: number, z: number): void {
    const t = this.now(), v = s.view, l = Math.hypot(x, z); if (!(l > 0 && l < 100) || t - s.shoved < 1500 || Math.hypot(v.x, v.z) > 60) return;
    s.shoved = t; for (const o of this.sessions) if (o !== s && o.area === s.area && Math.hypot(o.view.x - v.x, o.view.z - v.z) < NEARBY) o.send({ t: 'shove', x: x / l, z: z / l });
  }
  private honk(s: Session): void {
    const t = this.now(), v = s.view; if (v.ride === undefined || v.seat || t - s.honked < 400) return;
    s.honked = t; for (const o of this.sessions) if (o !== s && o.area === s.area && Math.hypot(o.view.x - v.x, o.view.z - v.z) < NEARBY) o.send({ t: 'honk', player: s.player, x: v.x, z: v.z });
  }
  private move(s: Session, m: Extract<ClientMessage, { t: 'move' }>): void {
    const t = this.now(), v = s.view;
    const x = num(m.x), z = num(m.z);
    const dt = Math.min(1000, t - s.lastMove);
    s.lastMove = t;
    v.yaw = num(m.yaw);
    if (m.tool === 'detector' || m.tool === 'digger' || m.tool === 'pinpointer' || m.tool === 'magnet' || m.tool === 'none') v.tool = m.tool satisfies Tool;
    if (v.tool !== 'detector') v.coil = null;
    // chi è passeggero va dove lo portano
    if (v.seat && v.ride !== undefined) { const c = this.caddies.view(v.ride); v.x = c.x; v.z = c.z; v.yaw = c.yaw; delete v.up; return; }
    if (s.line && v.tool !== 'magnet') this.reelIn(s);
    if (m.up === true && v.ride === undefined) v.up = true; else delete v.up;
    const f = s.area.field, match = s.area.match, top = v.ride === undefined ? MAX_SPEED : CADDY.top * 1.2;
    const ok = v.ride === undefined ? collide(f.world, f.trees, x, z) : rollCaddy(f.world, f.trees, x, z, v.yaw);
    if ((match && !this.dungeon.live(match) && match.state !== 'over') || Math.hypot(x - v.x, z - v.z) > (top * dt) / 1000 + 0.6 || Math.hypot(ok.x - x, ok.z - z) > 0.25) { if (x !== v.x || z !== v.z) s.send({ t: 'place', x: v.x, z: v.z }); return; }
    const arriving = v.ride !== undefined && !match && !inVillage(f.world, v.x, v.z) && inVillage(f.world, x, z);
    v.x = x; v.z = z;
    // di corsa il detector è in spalla: la piastra non resta indietro
    if (v.coil && Math.hypot(v.coil[0] - x, v.coil[1] - z) > REACH.coil) v.coil = null;
    if (s.line && (v.ride !== undefined || Math.hypot(s.line.x - x, s.line.z - z) > this.magnet(s).rope + 2)) this.reelIn(s);
    if (v.ride !== undefined) { this.caddies.drive(v.ride, v); for (const p of this.caddies.aboard(v.ride)) { const o = this.byPlayer.get(p)?.view; if (o) { o.x = x; o.z = z; o.yaw = v.yaw; } } }
    if (arriving) return this.stopAtTown(v.ride!);
    if (t - s.logged.at > 5000 && Math.hypot(x - s.logged.x, z - s.logged.z) > 3) {
      s.logged = { x, z, at: t };
      this.db.tx(() => {
        if (!match) this.db.run('UPDATE players SET x = ?, z = ? WHERE id = ?', x, z, s.player);
        this.log('move', s.player, { x: +x.toFixed(2), z: +z.toFixed(2), ...(match ? { match: match.id } : {}) });
      });
    }
  }

  private coil(s: Session, m: Extract<ClientMessage, { t: 'coil' }>): void {
    const t = this.now(), v = s.view;
    const span = Math.min(250, t - s.seenCoil);
    if (v.ride !== undefined || v.tool !== 'detector' || span < 15 || !Array.isArray(m.p) || !m.p.length || m.p.length > 12) return;
    s.seenCoil = t;
    const model = boosted(DETECTORS.find((d) => d.key === v.detector)!, v.boosts?.detector), f = s.area.field, match = s.area.match, quiet = !!match && !this.dungeon.live(match);
    m.p.forEach((p, i) => {
      const x = num(p?.[0]), z = num(p?.[1]), dir = num(p?.[2]);
      if (Math.hypot(x - v.x, z - v.z) > (m.manual?1.07:REACH.coil)) return;
      // sopra un oggetto la piastra non può stare: niente lettura
      v.coil = [+x.toFixed(3), +z.toFixed(3)];
      // in paese non c'è nulla da cercare: lo strumento tace
      const r = quiet || inVillage(f.world, x, z) || solidGap(f.world, f.trees, x, z) < COIL_R - 0.05 ? QUIET : respond(f.targetsAround(x, z), { x, z, dir }, model, mineralAt(f.world, x, z), match ? 'sun' : this.weather);
      s.instrument.push(t - span * (1 - (i + 1) / m.p.length), r);
    });
    const r = s.instrument.drain(t, model);
    if (!match && v.coil && !inVillage(f.world,v.coil[0],v.coil[1]) && (s.tutorial===1 || s.tutorial===2)) {
      const stage=s.tutorial;
      if (stage===1) this.careers.advance(s,1);
      if (r.some(q=>q.strength>0)) this.careers.advance(s,2);
      if (s.tutorial!==stage) s.send({t:'profile',profile:this.profile(s.player)});
    }
    if (r.length) s.send({ t: 'signal', r: r.map((q) => [q.id, +q.strength.toFixed(3), +q.good.toFixed(2)]) });
  }

  /** Strumento in uso: il proprio, oppure la dotazione uguale per tutti nelle gare. */
  private tool(s: Session, slot: ToolSlot): string { return s.area.match ? ARENA_KIT[slot] : this.row(s.player)[slot]; }

  private probe(s: Session, m: Extract<ClientMessage, { t: 'probe' }>): void {
    const v = s.view, x = num(m.x), y = num(m.y), z = num(m.z);
    if (v.ride !== undefined || v.tool !== 'pinpointer' || Math.hypot(x - v.x, z - v.z) > REACH.probe) return;
    const model = boosted(PINPOINTERS.find((p) => p.key === this.tool(s, 'pinpointer'))!, v.boosts?.pinpointer), d = s.area.field.distances(x, y, z);
    s.send({ t: 'pin', v: +pinpoint(d, model.range, model.focus).toFixed(3) });
  }

  // ------------------------------------------------------------ pesca con il magnete

  private magnet(s: Session) { return boosted(MAGNETS.find((m) => m.key === this.tool(s, 'magnet'))!, s.view.boosts?.magnet); }
  /** Magnete lanciato: cade in un punto d'acqua entro la corda. */
  private cast(s: Session, x: number, z: number): void {
    this.inPlay(s);
    if (s.view.tool !== 'magnet') refuse('bad');
    this.near(s, x, z, this.magnet(s).rope + 0.6);
    if (!fishable(s.area.field.world, x, z)) refuse('noWater');
    this.reelIn(s);
    s.line = { x, z, at: this.now(), item: null }; s.view.line = [+x.toFixed(2), +z.toFixed(2)];
  }
  /** La corda torna a riva: ciò che era agganciato resta sul fondo, dove è arrivato. */
  private reelIn(s: Session): void {
    const l = s.line;
    delete s.view.line; s.line = null;
    if (l?.item) this.db.tx(() => s.area.field.settleSunk(l.item!, l.x, l.z));
  }
  private line(s: Session, m: Extract<ClientMessage, { t: 'line' }>): void {
    const l = s.line, v = s.view, f = s.area.field, t = this.now();
    if (!l) return;
    if (m.off === 'in') return this.reelIn(s);
    const x = num(m.x), z = num(m.z), magnet = this.magnet(s), it = l.item ? f.items.get(l.item) : undefined, load = it ? findType(it.type).weight! : 0;
    if (l.item && !it) l.item = null;
    // si avvicina a chi tira, non più in fretta di quanto permette il peso
    const top = it ? haulSpeed(load, magnet.force) : DRAG_SPEED, dt = Math.min(500, t - l.at) / 1000;
    if (Math.hypot(x - l.x, z - l.z) > top * dt * 1.3 + 0.2 || Math.hypot(x - v.x, z - v.z) > magnet.rope + 1 || !(fishable(f.world, x, z) || Math.hypot(x - v.x, z - v.z) < 2.6)) return;
    l.x = x; l.z = z; l.at = t; v.line = [+x.toFixed(2), +z.toFixed(2)];
    if (it) {
      if (m.off === 'slip') { this.db.tx(() => f.settleSunk(it.id, x, z)); l.item = null; l.lost = { id: it.id, until: t + 1500 }; }
      return;
    }
    if (s.area.match && !this.dungeon.live(s.area.match)) return;
    const busy = new Set([...this.sessions].filter((o) => o !== s && o.area === s.area && o.line?.item).map((o) => o.line!.item!)), found = f.sunkNear(x, z, magnet.grip * 3).find((o) => !busy.has(o.it.id));
    if (!found) return s.send({ t: 'mag', v: 0 });
    const near = Math.min(1, 1 - (found.d - magnet.grip) / (magnet.grip * 2)), ratio = findType(found.it.type).weight! / magnet.force;
    if (found.d <= magnet.grip && !(l.lost?.id === found.it.id && t < l.lost.until)) { if (ratio <= 1) l.item = found.it.id; s.send({ t: 'mag', v: 1, load: +ratio.toFixed(3) }); } else s.send({ t: 'mag', v: +near.toFixed(3) });
  }
  /** Magnete tornato ai piedi del giocatore: se regge un pezzo, è suo. */
  private haul(s: Session, after: (() => void)[]): unknown {
    this.inPlay(s);
    const l = s.line ?? refuse('noLine');
    this.near(s, l.x, l.z, 2.8);
    const it = l.item ? s.area.field.items.get(l.item) : undefined, done = () => { s.line = null; delete s.view.line; };
    if (!it) { after.push(done); return { type: null }; }
    const lift = () => { done(); s.area.field.lift(it); };
    return s.area.match ? this.dungeon.gain(s, s.area.match, it, lift, after) : this.gain(s, it, { x: l.x, z: l.z }, lift, after);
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
        if (s.view.ride !== undefined && HANDS.has(m.op)) refuse('riding');
        const data = write(s, args, after);
        const r = { ok: true, data };
        this.db.run('INSERT INTO requests VALUES (?, ?, ?, ?)', s.player, id, JSON.stringify(r), this.now());
        return r;
      });
    } catch (e) {
      if (!(e instanceof Refusal)) { this.load(this.month); reply({ ok: false, err: 'bad' }); throw e; }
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
    cast: (s, a) => this.cast(s, num(a.x), num(a.z)),
    haul: (s, _a, after) => this.haul(s, after),
    take: (s, a, after) => this.take(s, str(a.item, 32), str(a.month, 7), after),
    sell: (s, a, after) => this.sell(s, a.items, after),
    buyTool: (s, a) => this.buyTool(s, str(a.key, 40)),
    buyBattery: (s) => this.buyBattery(s),
    buyMarker: (s) => {
      this.at(s, 'tools');
      this.pay(s, MARKER_PRICE);
      this.db.run('UPDATE players SET markers = markers + 1 WHERE id = ?', s.player);
      this.log('buy', s.player, { key: 'marker', price: MARKER_PRICE });
    },
    plant: (s, a, after) => this.placeMarker(s, num(a.x), num(a.z), after),
    moveMarker: (s, a, after) => this.placeMarker(s, num(a.x), num(a.z), after, num(a.id)),
    unplant: (s, a, after) => this.removeMarker(s, num(a.id), after),
    upgrade: (s, a) => {
      this.at(s, 'smith');
      const key = str(a.key, 40);
      if (!isArmour(key)) this.slotOf(key);
      if (!this.owns(s.player, key)) refuse('notYours');
      if (this.stored(s.player, key)) refuse('stored');
      const level = this.upgrades(s.player)[key] ?? 0;
      if (level >= 9 || a.level !== level) refuse('bad');
      this.pay(s, upgradePrice(level));
      const chance = UPGRADE_CHANCES[level];
      const success = chance === 100 || this.random() * 100 < chance;
      const result = { key, previous: level, level: level + (success ? 1 : -1), success, chance };
      this.db.run('INSERT OR REPLACE INTO upgrades VALUES (?,?,?)', s.player, key, result.level);
      if (isArmour(key)) s.view.outfit = this.wearing(s.player); else this.refreshBoosts(s);
      this.log('upgrade', s.player, {...result,price:upgradePrice(level)});
      return result;
    },
    transfer: (s, a) => {
      this.at(s, 'warehouse');
      if (a.to !== 'warehouse' && a.to !== 'bag') return refuse('bad');
      const deposit = a.to === 'warehouse';
      if (!deposit) this.requireSpace(s.player);
      if (a.tool !== undefined) {
        const key = str(a.tool, 40), slot = this.slotOf(key);
        if (!this.owns(s.player, key) || this.row(s.player)[slot] === key || this.stored(s.player, key) === deposit) refuse('notYours');
        this.db.run(deposit ? 'INSERT INTO stored_tools VALUES (?,?)' : 'DELETE FROM stored_tools WHERE player=? AND key=?', s.player, key);
      } else {
        const item = str(a.item, 32);
        if (!this.db.run('UPDATE items SET place=? WHERE id=? AND owner=? AND sold_at IS NULL AND place=?',
          a.to, item, s.player, deposit ? 'bag' : 'warehouse').changes) refuse('notYours');
      }
    },
    equip: (s, a) => this.equip(s, str(a.key, 40)),
    torch: (s, a) => this.setTorch(s, a.on === true),
    battery: (s) => this.changeBattery(s),
    buyWear: (s, a) => this.buyWear(s, a.keys, a.outfit),
    look: (s, a) => {
      this.at(s, 'wear');
      if (!a.body || typeof a.body !== 'object') return refuse('bad');
      const body = cleanBody(a.body as Partial<Record<keyof Body, unknown>>);
      this.db.run('UPDATE players SET body = ? WHERE id = ?', JSON.stringify(body), s.player);
      s.view.body = body;
    },
    dress: (s, a) => this.dress(s, a.outfit),
    ride: (s, a, after) => this.ride(s, num(a.caddy), after),
    park: (s, _a, after) => this.park(s, after),
    buyCaddy: (s, a, after) => this.buyCaddy(s, num(a.color), after),
    rentCaddy: (s, a, after) => this.rentCaddy(s, num(a.hours), after),
    callCaddy: (s, a, after) => this.callCaddy(s, a.item, after),
    chat: (s, a, after) => this.chat(s, str(a.text, 400), after, a.channel, a.target),
    tutorial: (s,a) => { this.at(s,'tools'); this.careers.tutorial(s,a.claim===true); },
    milestone: s => this.careers.claim(s),
    social: (s,a,after) => this.social.action(s,a.action,a.target,after),
    emote: (s,a,after) => this.social.emote(s,a.action,after),
    clubCreate: (s, a, after) => this.clubCreate(s, str(a.name, 60), a.open === true, after),
    clubJoin: (s, a, after) => this.clubJoin(s, num(a.club), after),
    clubWithdraw: (s, _a, after) => { this.db.run('DELETE FROM applications WHERE player = ?', s.player); this.log('clubWithdraw', s.player, {}); this.clubsChanged(after); },
    clubAnswer: (s, a, after) => this.clubAnswer(s, num(a.player), a.accept === true, after),
    clubLeave: (s, _a, after) => this.clubLeave(s.player, s.player, after),
    clubRemove: (s, a, after) => this.clubRemove(s, num(a.player), after),
    clubRole: (s, a, after) => this.clubRole(s, num(a.player), a.role, after),
    showRank: (s, a, after) => this.showRank(s, a.mode, after),
    queue: (s, a, after) => this.dungeon.enqueue(s, a.mode, after),
    unqueue: (s, _a, after) => this.dungeon.unqueue(s, after),
    matchQuit: (s, _a, after) => this.dungeon.quit(s, after),
    flag: (s, a, after) => this.dungeon.flag(s, num(a.x), num(a.z), after),
    warDeclare: (s, a, after) => this.dungeon.declare(s, num(a.club), after),
    warAnswer: (s, a, after) => this.dungeon.answer(s, num(a.war), a.accept === true, after),
    warWithdraw: (s, a, after) => this.dungeon.withdraw(s, num(a.war), after),
    warLine: (s, a, after) => this.dungeon.lineUp(s, num(a.war), a.players, after),
    warReady: (s, a, after) => this.dungeon.confirm(s, num(a.war), after),
    loreVote:(s,a)=>{this.at(s,'museum');this.lore.vote(s,a)},
    loreReport:(s,a)=>{this.outside(s);this.lore.report(s,a)},
    loreNote:(s,a)=>{this.outside(s);this.lore.write(s,a)},
    museumShow: (s, a, after) => { this.at(s, 'museum'); return this.museum.show(s, this.itemIds(a.items), after); },
    toss: (s, a, after) => { this.outside(s); if (s.view.ride !== undefined) refuse('riding'); this.litter.toss(s, a, after); },
    pick: (s, a, after) => { this.outside(s); if (s.view.ride !== undefined) refuse('riding'); return this.litter.pick(s, num(a.id), after); },
    museumBack: (s, a, after) => { this.at(s, 'museum'); const ids = this.itemIds(a.items); this.requireSpace(s.player, ids.length); this.museum.back(s, ids, after); },
    mapShare: (s, a, after) => this.treasures.share(s, num(a.map), after),
    mapDrop: (s, a, after) => this.treasures.drop(s, num(a.map), after),
    auction: (s, a, after) => this.market.sell(s, str(a.item, 32), num(a.min), a.buyout == null ? null : num(a.buyout), num(a.minutes), after),
    bid: (s, a, after) => this.market.bid(s, num(a.auction), num(a.amount), after),
    auctionOff: (s, a, after) => this.market.withdraw(s, num(a.auction), after),
    offer: (s, a, after) => this.market.offer(s, num(a.to), a.give, a.want, num(a.pay), num(a.ask), after),
    offerAnswer: (s, a, after) => this.market.answer(s, num(a.offer), !!a.accept, after),
    offerOff: (s, a, after) => this.market.cancel(s, num(a.offer), after),
  };
  private outside(s: Session): void { if (s.area.match) refuse('inMatch'); }
  private itemIds(v: unknown): string[] {
    if (!Array.isArray(v) || !v.length || v.length > 500 || new Set(v).size !== v.length) return refuse('bad');
    return v.map((id) => str(id, 32));
  }
  private findsAt(player: number, place: 'bag' | 'warehouse'): BagItem[] {
    return this.db.all("SELECT i.id, printf('#%06d', s.serial) AS serial, i.type, i.month, coalesce(f.at, 0) AS at FROM items i JOIN object_ids s ON s.ref='item:'||i.id LEFT JOIN finds f ON f.item = i.id WHERE i.owner = ? AND i.sold_at IS NULL AND i.place = ? ORDER BY f.at DESC", player, place).map(i=>({id:i.id,serial:i.serial,type:i.type,month:i.month,at:i.at,mark:this.lore.mark(i.id)}));
  }
  private readonly reads: Record<string, (s: Session, a: Record<string, unknown>) => unknown> = {
    // un pezzo avuto da un giocatore di prova può non avere più il suo ritrovamento
    lore:(s,a)=>this.lore.view(s,a.month),
    loreStones:s=>this.lore.nearby(s),
    loreWall:()=>this.lore.display(),
    hall: () => this.hall.view(),
    lorePrint:(s,a)=>this.lore.print(s.player,str(a.serial,18)),
    replicas:(s,a)=>this.db.all('SELECT month,n FROM copper WHERE player=? ORDER BY month DESC,n',a.player==null?s.player:num(a.player)),
    bag: s => this.findsAt(s.player, 'bag'),
    warehouse: s => { this.at(s, 'warehouse'); return this.findsAt(s.player, 'warehouse'); },
    myFinds: (s): FindEntry[] => this.findRows('WHERE f.player = ?', s.player),
    allFinds: (): FindEntry[] => this.findRows('WHERE f.month = ? AND f.points > 0', this.month),
    ledger: () => ({
      month: this.month,
      types: this.db.all("SELECT type, count(*) AS total, sum(state <> 'taken') AS left FROM items WHERE month = ? AND type <> 'copper-tablet' GROUP BY type", this.month),
    }),
    /** pezzi uno per uno di un tipo, prima i trovati; dove sta un pezzo si dice solo se è già stato trovato */
    ledgerItems: (_s, a): LedgerPage => {
      if (a.type === tablet) refuse('bad');
      const kinds = a.type === 'unique' ? FINDS.filter((f) => f.rarity === 'unique').map((f) => f.key) : [findType(str(a.type, 40)).key], any = kinds.map(() => '?').join(','), page = Math.max(0, Math.floor(num(a.page))), show = a.show === 'found' ? "AND i.state = 'taken'" : a.show === 'left' ? "AND i.state <> 'taken'" : '';
      const rows = this.db.all(`SELECT printf('#%06d', s.serial) AS serial, i.type, i.state = 'taken' AS found, i.x, i.z, f.at, p.name AS player FROM items i JOIN object_ids s ON s.ref = 'item:' || i.id
        LEFT JOIN finds f ON f.item = i.id LEFT JOIN players p ON p.id = f.player WHERE i.month = ? AND i.type IN (${any}) ${show} ORDER BY found DESC, f.at DESC, s.serial LIMIT ? OFFSET ?`, this.month, ...kinds, LEDGER_PAGE, page * LEDGER_PAGE) as { serial: string; type: string; found: number; x: number; z: number; at: number | null; player: string | null }[];
      const n = this.db.get(`SELECT count(*) AS n FROM items i WHERE i.month = ? AND i.type IN (${any}) ${show}`, this.month, ...kinds)!.n as number;
      return { n, pages: Math.max(1, Math.ceil(n / LEDGER_PAGE)), rows: rows.map((r) => (r.found ? { serial: r.serial, type: r.type, by: r.player ?? '', at: r.at ?? 0, x: +r.x.toFixed(1), z: +r.z.toFixed(1) } : { serial: r.serial, type: r.type })) };
    },
    contacts: s => this.social.view(s),
    inspect: (s,a) => this.social.inspect(s,num(a.target)),
    seasons: (_,a) => this.careers.history(a.month,a.podium===true),
    economy: () => this.careers.economy(),
    boards: (s) => ({ clubFinds:this.careers.clubs(this.month), month: this.month, total: this.board(s.player, null), monthly: this.board(s.player, this.month), clubs: this.clubBoard(s.player), wars: this.dungeon.warRows() }),
    dungeon: (s) => this.dungeon.dungeonView(s.player),
    achievements: (s): AchievementView[] => this.achievements(s.player),
    stats: (s): LifeStats => {
      const mine = this.db.all("SELECT f.type, f.at, f.points, printf('#%06d', o.serial) AS serial FROM finds f LEFT JOIN object_ids o ON o.ref = 'item:' || f.item WHERE f.player = ? ORDER BY f.points DESC, f.at", s.player).filter((f) => FIND.has(f.type));
      return { since: this.row(s.player).created_at, count: this.measure(s.player), holes: this.db.get('SELECT count(*) AS n FROM holes WHERE opened_by = ?', s.player)!.n,
        value: mine.reduce((a, f) => a + findType(f.type).value, 0), rank: this.board(s.player, this.month).find((r) => r.me)?.rank ?? 0, best: mine[0]?.points > 0 ? { type: mine[0].type, serial: mine[0].serial ?? '', at: mine[0].at } : null };
    },
    clubs: (s): ClubView[] => this.clubs(s.player),
    museum: (s, a) => this.museum.view(a.player == null ? s.player : num(a.player), s.player),
    museums: (s) => this.museum.list(s.player),
    quests: (s) => this.quests.view(s.player),
    market: (s) => this.market.view(s.player),
    /** con chi si può scambiare adesso, e che cosa ha nello zaino */
    traders: (s) => [...this.sessions].filter((o) => o !== s).map((o) => ({ id: o.player, name: o.view.name })).sort((a, b) => a.name.localeCompare(b.name)),
    bagOf: (_s, a) => this.market.bagOf(num(a.player)),
  };

  // ------------------------------------------------------------ scavo

  private near(s: Session, x: number, z: number, r: number): void { if (Math.hypot(x - s.view.x, z - s.view.z) > r) refuse('far'); }
  private openHole(s: Session, id: number): Hole {
    const h = s.area.field.openHole(id);
    this.near(s, h.x, h.z, REACH.hand);
    return h;
  }
  private inPlay(s: Session): void { if (s.area.match) this.dungeon.assertLive(s.area.match); }

  private dig(s: Session, x: number, z: number, after: (() => void)[]): unknown {
    const t = this.now();
    this.inPlay(s);
    this.near(s, x, z, REACH.dig);
    if (t - s.lastDig < DIG_PAUSE) refuse('slow');
    const tool = boosted(DIGGERS.find((d) => d.key === this.tool(s, 'digger'))!, s.view.boosts?.digger);
    const { hole, scoop, moved } = s.area.field.dig({ player: s.player, x: s.view.x, z: s.view.z }, x, z, tool, after);
    this.careers.advance(s,3);
    s.lastDig = t;
    this.log('dig', s.player, { area: s.area.key, hole: hole.id, ...scoop, moved: moved.map((i) => [i.id, i.state]) });
    return { hole: hole.id };
  }

  private sift(s: Session, id: number, after: (() => void)[]): unknown {
    this.inPlay(s);
    const seen = s.area.field.sift(this.openHole(s, id), after);
    this.log('sift', s.player, { area: s.area.key, hole: id, seen: seen.map((i) => i.id) });
    return { found: seen.length };
  }

  private cover(s: Session, id: number, after: (() => void)[]): void {
    this.inPlay(s);
    const { closed, back } = s.area.field.cover(this.openHole(s, id), this.fadeMs(), after);
    if (!this.careers.advance(s,5,6)) this.careers.advance(s,9,7);
    this.log('cover', s.player, { area: s.area.key, hole: id, until: closed.fadeUntil, back: back.map((i) => i.id) });
    if (!s.area.match) this.quests.hit(s.player, { cover: 1 }, after);
  }

  private take(s: Session, id: string, month: string, after: (() => void)[]): unknown {
    if (s.area.match) return this.dungeon.take(s, s.area.match, id, (x, z) => this.near(s, x, z, REACH.hand), after);
    if (month !== this.month) refuse('oldMonth');
    const { it, hole: h } = this.main.field.exposed(id);
    this.near(s, h.x, h.z, REACH.hand);
    if(it.type===tablet){
      const page=this.lore.claim(s,id);
      after.push(()=>{
        this.main.field.remove(it,h);
        this.say(this.main,{t:'copper',n:page.n,by:s.view.name,x:h.x,z:h.z});
      });
      return page;
    }
    return this.gain(s, it, h, () => this.main.field.remove(it, h), after);
  }
  /** Assegna un pezzo trovato in `h`, dallo scavo o dall'acqua; `lift` lo toglie dal terreno. */
  private gain(s: Session, it: Item, h: { id?: number; x: number; z: number }, lift: () => void, after: (() => void)[]): unknown {
    const id = it.id, month = this.month, t = this.now();
    const { src, depth0 } = this.db.get('SELECT src, depth0 FROM items WHERE id = ?', id) ?? refuse('taken'), map = typeof src === 'string' && src.startsWith('t') ? Number(src.slice(1)) : null;
    if (map !== null) this.treasures.check(s.player, map);
    this.requireSpace(s.player);
    // la verifica vale nella stessa transazione che assegna il pezzo
    if (!this.db.run("UPDATE items SET state = 'taken', owner = ? WHERE id = ? AND month = ? AND state <> 'taken'", s.player, id, month).changes) refuse('taken');
    const type = findType(it.type), gain = REWARD[type.rarity], hour = gameHour(t), night = hour < 5 || hour >= 21, depth: number = depth0 ?? it.depth;
    this.db.run('INSERT INTO finds (item, month, player, type, at, points, xp, night, depth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, month, s.player, it.type, t, gain.points, gain.xp, night ? 1 : 0, depth);
    this.db.run('UPDATE players SET xp = xp + ? WHERE id = ?', gain.xp, s.player);
    if (h.id !== undefined) this.careers.advance(s,4);
    this.db.run('INSERT OR REPLACE INTO find_clubs(item,club) VALUES (?,?)',id,this.clubOf(s.player)?.id ?? null);
    this.log('find', s.player, { item: id, type: it.type, rarity: type.rarity, x: it.x, z: it.z, hole: h.id ?? null, ...gain });
    const w = this.world, one = (yes: boolean): number => (yes ? 1 : 0), good = type.rarity !== 'junk', sunk = isSunk(type), coin = type.art === 'coin', water = shoreAt(w, h.x, h.z) < NEAR_WATER;
    this.quests.hit(s.player, {
      good: one(good), junk: one(!good), uncommon: one(isNotable(type.rarity)), rare: one(isCelebrated(type.rarity)), coin: one(coin), bell: one(type.art === 'plate'),
      water: one(good && water), coinWater: one(coin && water), night: one(good && night), deep: one(good && depth >= QUEST_DEEP), magnet: one(sunk), red: one(good && soilAt(w, h.x, h.z) === 'red'),
    }, after);
    if (map !== null) this.treasures.found(s, map, after); else this.treasures.luck(s, type.rarity, after);
    after.push(() => {
      lift();
      s.view.level = levelOf(this.row(s.player).xp);
      if (type.rarity === 'junk') return;
      // chi è in gara vede solo i ritrovamenti della sua gara
      this.say(this.main, { t: 'log', entry: { kind: 'find', serial:this.db.serial('item:'+id), at: t, name: s.view.name, type: it.type, rarity: type.rarity } });
      if (isCelebrated(type.rarity)) this.say(this.main, { t: 'beam', serial:this.db.serial('item:'+id), x: h.x, z: h.z, name: s.view.name, type: it.type, rarity: type.rarity });
    });
    this.award(s.player, after);
    return { serial: this.db.serial('item:' + id), type: it.type, mark:this.lore.record(id,it.type), ...gain };
  }

  // ------------------------------------------------------------ emporio

  private at(s: Session, ...places: PlaceId[]): void {
    if (s.area.match || !places.some((p) => atPlace(p, s.view, 0.5))) refuse('notHere');
  }
  pay(s: Session, price: number): void {
    if (!this.db.run('UPDATE players SET money = money - ? WHERE id = ? AND money >= ?', price, s.player, price).changes) refuse('money');
  }
  private owns(player: number, key: string): boolean { return !!this.db.get('SELECT 1 FROM owned WHERE player = ? AND key = ?', player, key); }

  private sell(s: Session, items: unknown, after: (() => void)[]): unknown {
    this.at(s, 'tools');
    if (!Array.isArray(items) || !items.length || items.length > 500) refuse('bad');
    const t = this.now();
    let total = 0, finds = 0;
    for (const id of items as unknown[]) {
      const r = this.db.get("SELECT type FROM items WHERE id = ? AND owner = ? AND sold_at IS NULL AND place = 'bag'", str(id, 32), s.player);
      if (!r) return refuse('notYours');
      this.db.run('UPDATE items SET sold_at = ? WHERE id = ?', t, id);
      total += findType(r.type).value; if (!isCaddy(r.type)) finds += findType(r.type).value;
    }
    this.db.run('UPDATE players SET money = money + ?, earned = earned + ? WHERE id = ?', total, finds, s.player);
    // rivendere un caddy non vale come vendere reperti
    if (finds && !this.careers.advance(s,6,7)) this.careers.advance(s,5,9);
    this.log('sell', s.player, { items, total });
    if (finds) this.quests.hit(s.player, { sell: finds }, after);
    this.award(s.player, after);
    return { total };
  }

  private stored(player: number, key: string): boolean {
    return !!this.db.get('SELECT 1 FROM stored_tools WHERE player=? AND key=?', player, key);
  }
  private capacity(player: number) {
    const reserved = this.db.get("SELECT count(*) AS n FROM auctions WHERE state='open' AND coalesce(bidder,seller)=?", player)!.n;
    const finds = this.db.get("SELECT count(*) AS n FROM items WHERE owner=? AND place='bag' AND sold_at IS NULL", player)!.n;
    const tools = this.db.all(`SELECT o.key FROM owned o JOIN players p ON p.id=o.player
      LEFT JOIN stored_tools st ON st.player=o.player AND st.key=o.key
      WHERE o.player=? AND st.key IS NULL AND o.key NOT IN (p.detector,p.digger,p.pinpointer,p.magnet)`, player);
    return { reserved, bagUsed: reserved + finds + tools.filter(o => !WEAR_BY_KEY.has(o.key)).length };
  }
  requireSpace(player: number, count = 1): void {
    if (count > 0 && this.capacity(player).bagUsed + count > BAG_CAPACITY) refuse('bagFull');
  }

  private slotOf(key: string): ToolSlot {
    for (const slot of Object.keys(TOOLS) as ToolSlot[]) if (TOOLS[slot].some((t) => t.key === key)) return slot;
    return refuse('bad');
  }
  private buyTool(s: Session, key: string): void {
    this.at(s, 'tools');
    const slot = this.slotOf(key), tool = TOOLS[slot].find((t) => t.key === key)!;
    if (this.owns(s.player, key)) refuse('owned');
    this.requireSpace(s.player);
    if (levelOf(this.row(s.player).xp)<toolLevel(key)) refuse('toolLevel');
    this.pay(s, tool.price);
    this.db.run('INSERT INTO owned VALUES (?, ?)', s.player, key);
    this.log('buy', s.player, { key, price: tool.price });
  }
  private upgrades(player: number): Record<string, number> {
    return Object.fromEntries(this.db.all('SELECT key,level FROM upgrades WHERE player = ?', player).map(r => [r.key, r.level]));
  }
  private refreshBoosts(s: Session): void {
    const r = this.row(s.player), u = this.upgrades(s.player);
    s.view.digger = s.area.match ? ARENA_KIT.digger : r.digger;
    s.view.pinpointer = s.area.match ? ARENA_KIT.pinpointer : r.pinpointer;
    s.view.magnet = s.area.match ? ARENA_KIT.magnet : r.magnet;
    s.view.boosts = s.area.match ? {} : { detector: u[r.detector], digger: u[r.digger], pinpointer: u[r.pinpointer], magnet: u[r.magnet] };
    s.instrument.reset();
  }
  /** Prove: strumenti nello zaino, anche se non comprati, al potenziamento voluto. */
  private gift(s: Session, keys: string[], level: number): void {
    this.requireSpace(s.player, keys.filter((k) => !this.owns(s.player, k) || this.stored(s.player, k)).length);
    for (const key of keys) {
      if (!this.owns(s.player, key)) this.db.run('INSERT INTO owned VALUES (?, ?)', s.player, key);
      this.db.run('DELETE FROM stored_tools WHERE player=? AND key=?', s.player, key);
      if (level) this.db.run('INSERT OR REPLACE INTO upgrades VALUES (?,?,?)', s.player, key, level); else this.db.run('DELETE FROM upgrades WHERE player=? AND key=?', s.player, key);
    }
    this.log('debugTools', s.player, { keys, level });
  }
  private equip(s: Session, key: string): void {
    const slot = this.slotOf(key);
    if (!this.owns(s.player, key)) refuse('notYours');
    if (this.stored(s.player, key)) refuse('stored');
    // il nome della colonna viene dall'elenco fisso degli strumenti
    this.db.run(`UPDATE players SET ${slot} = ? WHERE id = ?`, key, s.player);
    if (slot === 'detector' && !s.area.match) { s.view.detector = key; s.instrument.reset(); }
    this.refreshBoosts(s);
    this.log('equip', s.player, { key });
  }
  private buyBattery(s: Session): void {
    this.at(s, 'tools');
    this.pay(s, BATTERY_PRICE);
    this.db.run('UPDATE players SET batteries = batteries + 1 WHERE id = ?', s.player);
    this.log('buy', s.player, { key: 'battery', price: BATTERY_PRICE });
  }
  /** Marker piantati nella mappa del mese. */
  markers(id?: number): MarkerView[] {
    return this.db.all(`SELECT m.id, m.player, p.name, m.x, m.z, m.at + ${MARKER_LIFE} AS until FROM markers m JOIN players p ON p.id = m.player WHERE m.month = ? AND m.at > ? ${id === undefined ? '' : 'AND m.id = ?'} ORDER BY m.id`, this.month, this.now() - MARKER_LIFE, ...(id === undefined ? [] : [id])) as unknown as MarkerView[];
  }
  /** Toglie dal mondo e dalle carte i marker scaduti. */
  private expireMarkers(t: number): void {
    const old = this.db.all('SELECT id FROM markers WHERE at <= ?', t - MARKER_LIFE); if (!old.length) return;
    this.db.run('DELETE FROM markers WHERE at <= ?', t - MARKER_LIFE);
    for (const { id } of old) this.say(this.main, { t: 'markerGone', id });
  }
  private placeMarker(s: Session, x: number, z: number, after: (() => void)[], moving?: number): void {
    this.outside(s);
    if (s.view.ride !== undefined) refuse('riding');
    this.near(s, x, z, REACH.hand);
    const { world, trees } = this.main.field;
    if (inVillage(world, x, z)) refuse('markerTown');
    if (solidGap(world, trees, x, z) < 0) refuse('markerHere');
    if (moving !== undefined) {
      const [m] = this.markers(moving);
      if (!m) return refuse('bad');
      if (m.player !== s.player) refuse('notYours');
      this.near(s, m.x, m.z, REACH.hand);
      this.db.run('UPDATE markers SET x = ?, z = ? WHERE id = ?', +x.toFixed(2), +z.toFixed(2), m.id);
      this.log('moveMarker', s.player, { id: m.id, x, z });
      after.push(() => this.say(this.main, { t: 'markers', list: this.markers(m.id) }));
      return;
    }
    if (this.db.get('SELECT count(*) AS n FROM markers WHERE month = ? AND player = ? AND at > ?', this.month, s.player, this.now() - MARKER_LIFE)!.n >= MARKERS_MAX) refuse('manyMarkers');
    if (!this.db.run('UPDATE players SET markers = markers - 1 WHERE id = ? AND markers > 0', s.player).changes) refuse('noMarker');
    const { id } = this.db.run('INSERT INTO markers (month, player, x, z, at) VALUES (?,?,?,?,?)', this.month, s.player, +x.toFixed(2), +z.toFixed(2), this.now());
    this.log('plant', s.player, { id, x: +x.toFixed(2), z: +z.toFixed(2) });
    after.push(() => this.say(this.main, { t: 'markers', list: this.markers(id) }));
  }
  /** Solo chi l'ha piantato lo toglie; come una batteria usata, non torna nella scorta. */
  private removeMarker(s: Session, id: number, after: (() => void)[]): void {
    this.outside(s);
    const [m] = this.markers(id);
    if (!m) return refuse('bad');
    if (m.player !== s.player) refuse('notYours');
    this.near(s, m.x, m.z, REACH.hand);
    this.db.run('DELETE FROM markers WHERE id = ?', id);
    this.log('unplant', s.player, { id });
    after.push(() => this.say(this.main, { t: 'markerGone', id }));
  }
  private setTorch(s: Session, on: boolean): void {
    // nelle arene è sempre giorno: le batterie restano per la mappa del mese
    if (on && s.view.ride !== undefined) refuse('riding');
    if (on && s.area.match) refuse('daylight');
    if (on && this.row(s.player).charge <= 0) refuse('flat');
    this.db.run('UPDATE players SET torch = ? WHERE id = ?', on ? 1 : 0, s.player);
    s.view.torch = on;
    this.log('torch', s.player, { on, charge: this.row(s.player).charge });
  }
  private changeBattery(s: Session): void {
    if (this.row(s.player).charge > 0) refuse('charged');
    if (!this.db.run('UPDATE players SET batteries = batteries - 1, charge = 1 WHERE id = ? AND batteries > 0', s.player).changes) refuse('noBattery');
    this.log('battery', s.player, {});
  }

  private outfit(s: Session, v: unknown): Outfit {
    if (!v || typeof v !== 'object') return refuse('bad');
    const out: Outfit = {};
    for (const [slot, w] of Object.entries(v as Record<string, { key?: unknown; color?: unknown } | undefined>)) {
      if (!w) continue;
      const item = WEAR_BY_KEY.get(str(w.key, 40)), color = num(w.color);
      if (!item || slot === 'sticker' || item.slot !== wearKind(slot as WearSlot) || !Number.isInteger(color) || color < 0 || color >= WEAR_COLORS.length) return refuse('bad');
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
      if (!item || item.exclusive) return refuse('bad');
      if (this.owns(s.player, item.key)) refuse('owned');
      if ((item.level ?? 1) > levelOf(this.row(s.player).xp)) refuse('wearLevel');
      total += item.price;
    }
    this.pay(s, total);
    for (const k of keys) this.db.run('INSERT INTO owned VALUES (?, ?)', s.player, k);
    this.log('buyWear', s.player, { keys, total });
    this.dress(s, outfit);
    return { total };
  }
  /** Abito indossato, con i potenziamenti dei pezzi d'armatura. */
  private wearing(player: number): Outfit { return worn(JSON.parse(this.row(player).outfit), this.upgrades(player)); }
  /** Prove: un completo intero addosso, anche senza livello e monete. Senza nome si passa al successivo. */
  private armour(s: Session, said: string, plus: number | null, all: boolean): Gift {
    const now = this.wearing(s.player), at = ARMOURS.findIndex((a) => a.keys.top === now.top?.key), words = (a: (typeof ARMOURS)[number]) => `${a.name.it} ${a.name.en}`.toLowerCase().split(/[^a-zà-ù]+/).filter((w) => w.length > 2);
    const suit = all ? ARMOURS[ARMOURS.length - 1] : said ? ARMOURS.find((a) => words(a).includes(said)) ?? ARMOURS.find((a) => words(a).some((w) => w.startsWith(said))) : ARMOURS[(at + 1) % ARMOURS.length];
    if (!suit) return refuse('noItem');
    const level = plus ?? 9; if (level > 9) return refuse('level');
    for (const a of all ? ARMOURS : [suit]) for (const key of Object.values(a.keys)) {
      if (!this.owns(s.player, key)) this.db.run('INSERT INTO owned VALUES (?, ?)', s.player, key);
      if (level) this.db.run('INSERT OR REPLACE INTO upgrades VALUES (?,?,?)', s.player, key, level); else this.db.run('DELETE FROM upgrades WHERE player=? AND key=?', s.player, key);
    }
    const o: Outfit = JSON.parse(this.row(s.player).outfit), base = o.top?.color ?? 0;
    for (const k of ARMOUR_SLOTS) o[k] = { key: suit.keys[k], color: o[k]?.color ?? base };
    this.db.run('UPDATE players SET outfit = ? WHERE id = ?', JSON.stringify(o), s.player);
    s.view.outfit = this.wearing(s.player);
    this.log('debugArmour', s.player, { suit: suit.style, level, all });
    return { suit: suit.style, level };
  }
  private dress(s: Session, outfit: unknown): void {
    this.at(s, 'wear');
    const o = this.outfit(s, outfit);
    this.db.run('UPDATE players SET outfit = ? WHERE id = ?', JSON.stringify(o), s.player);
    s.view.outfit = this.wearing(s.player);
    this.log('dress', s.player, { outfit: o });
  }

  // ------------------------------------------------------------ comunità

  private chat(s: Session, raw: string, after: (() => void)[], channel:unknown='global', target?:unknown): void | 'help' | 'soldi' | Gift {
    const text = clean(raw).slice(0, 200), t = this.now();
    if (!text) refuse('bad');
    // comandi di prova: non finiscono mai in chat, neppure se sbagliati o non permessi
    if (text.startsWith('\\')) return this.command(s, text.toLowerCase(), after);
    if (t - s.lastChat < 700) refuse('slow');
    s.lastChat = t;
    if (channel!=='global') return this.social.send(s,text,channel,target,after);
    this.log('chat', s.player, { text });
    after.push(() => this.broadcast({ t: 'log', entry: { kind: 'chat', at: t, name: s.view.name, text } }));
  }

  /** \god mostra tutti i pezzi sepolti a chi è autorizzato, \gode torna alla vista normale. */
  private command(s: Session, text: string, after: (() => void)[]): void | 'help' | 'soldi' | Gift {
    if (!s.trusted) return refuse('command');
    if (text === '\\help') return 'help';
    if (text === '\\teleport') {
      this.outside(s);
      this.getOff(s);
      this.db.run('UPDATE players SET x=?, z=? WHERE id=?', SPAWN.x, SPAWN.z, s.player);
      after.push(() => {
        Object.assign(s.view, SPAWN, { coil: null });
        s.logged = { ...SPAWN, at: this.now() };
        s.lastMove = s.logged.at;
        s.instrument.reset();
        s.send({ t: 'place', ...SPAWN });
      });
      return;
    }
    if (text === '\\soldi') {
      this.db.run('UPDATE players SET money = min(money + 1000000000, 9000000000000) WHERE id = ?', s.player);
      this.log('debugCoins', s.player, { coins: 1_000_000_000 });
      return 'soldi';
    }
    // \item gufo 9 regala uno strumento già potenziato e lo equipaggia; \tutti 7 li dà tutti a quel livello
    const one = /^\\item(?:\s+(.*?))?(?:\s*\+?\s*(\d+))?$/.exec(text), all = /^\\tutti(?:\s*\+?\s*(\d+))?$/.exec(text);
    if (one) {
      const said = one[1]?.trim(); if (!said) return { list: true };
      const names = (o: { key: string; name: { it: string; en: string } }) => [o.key, o.name.it.toLowerCase(), o.name.en.toLowerCase()], every = Object.values(TOOLS).flat();
      const tool = every.find((o) => names(o).includes(said)) ?? every.find((o) => names(o).some((n) => n.startsWith(said)));
      if (!tool) return refuse('noItem');
      const level = one[2] ? Number(one[2]) : this.upgrades(s.player)[tool.key] ?? 0; if (level > 9) return refuse('level');
      this.gift(s, [tool.key], level); this.equip(s, tool.key);
      return { key: tool.key, level };
    }
    if (all) {
      // senza numero passa ogni volta al successivo: +7, +8, +9 e da capo
      const keys = Object.values(TOOLS).flat().map((o) => o.key), have = this.upgrades(s.player), now = Math.min(...keys.map((k) => have[k] ?? 0));
      const level = all[1] ? Number(all[1]) : now >= 7 && now < 9 ? now + 1 : 7; if (level > 9) return refuse('level');
      this.gift(s, keys, level); this.refreshBoosts(s);
      return { level };
    }
    // \tenuta minatore 7 veste un completo intero; da solo passa al successivo; \tenute li dà tutti
    const suit = /^\\(?:tenut|corazz)(a|e)(?:\s+([a-zà-ù]+))?(?:\s*\+?\s*(\d+))?$/.exec(text);
    if (suit) return this.armour(s, suit[2] ?? '', suit[3] ? Number(suit[3]) : null, suit[1] === 'e');
    // \scade porta i propri marker agli ultimi 15 secondi e il noleggio del caddy agli ultimi 20; ciò che è a terra sparisce fra 15
    if (text === '\\scade') {
      this.db.run('UPDATE markers SET at = ? WHERE player = ? AND month = ?', this.now() - MARKER_LIFE + 15_000, s.player, this.month);
      this.db.run('UPDATE ground SET at = ?', this.now() - TOSS_LIFE + 15_000);
      after.push(() => { this.litter.load(); this.say(this.main, { t: 'litter', list: this.litter.views(), all: true }); this.say(this.main, { t: 'markers', list: this.markers(), all: true }); const c = this.caddies.rental(s.player); if (c) this.say(this.main, { t: 'caddies', list: [this.db.tx(() => this.caddies.extend(c, this.now() + 20_000))] }); }); return;
    }
    // \ufo lo chiama subito su un pezzo qui vicino, solo per chi scrive e senza contare per il giorno
    if (text === '\\ufo') { this.outside(s); const it = this.ufoTarget(s.view) ?? refuse('noUfo'); after.push(() => s.send({ t: 'ufo', at: this.now(), x: it.x, z: it.z })); return; }
    // \reset rigenera la mappa senza cambiare stagione
    if (text === '\\reset') { after.push(() => this.regenerate(s)); return; }
    // \hreset azzera tutto: livelli, Club, guerre, zaini, monete, mappa. Restano solo i personaggi, con nome e aspetto
    if (text === '\\hreset') { after.push(() => this.wipe(s)); return; }
    // \bot elenca i giocatori simulati con carattere, abilità e ore al giorno
    if (text === '\\bot') return { bots: this.bots.roster() };
    // \testaserver riempie il server di giocatori simulati, \testaservere li toglie
    if (text === '\\testaserver') { after.push(() => this.bots.start(s)); return; }
    if (text === '\\testaservere') { after.push(() => this.bots.stop(s)); return; }
    // \mappa regala una mappa del tesoro
    if (text === '\\mappa') { this.outside(s); this.treasures.create(s, after); return; }
    if (text !== '\\god' && text !== '\\gode') return refuse('command');
    const on = text === '\\god';
    this.log('god', s.player, { on });
    after.push(() => { s.god = on; if (on) this.showGod(s); else s.send({ t: 'god', items: null }); });
  }
  private showGod(s: Session): void {
    const f = s.area.field;
    s.send({ t: 'god', items: [...f.items.values()].map((i) => { const c = i.state === 'clod' || i.state === 'seen' ? f.holes.get(i.hole!)!.clod : i; return [i.id, TYPE_INDEX.get(i.type)!, +c.x.toFixed(2), +c.z.toFixed(2), +i.depth.toFixed(2)]; }) });
  }
  /** Un pezzo raccolto o spostato aggiorna chi è in modalità god. */
  private godTell(area: Area, m: ServerMessage): void { for (const s of this.sessions) if (s.god && s.area === area) s.send(m); }

  clubOf(player: number): Row | undefined { return this.db.get('SELECT c.*, m.vice FROM members m JOIN clubs c ON c.id = m.club WHERE m.player = ?', player); }
  private clubsChanged(after: (() => void)[]): void {
    after.push(() => {
      for (const s of this.sessions) { s.view.club = this.clubOf(s.player)?.name ?? null; this.badge(s); s.send({ t: 'profile', profile: this.profile(s.player) }); }
      this.broadcast({ t: 'club' });
    });
  }
  private admit(player: number, club: number): void {
    this.db.run('DELETE FROM applications WHERE player = ?', player);
    this.db.run('INSERT INTO members (player, club) VALUES (?, ?)', player, club);
  }
  private clubCreate(s: Session, raw: string, open: boolean, after: (() => void)[]): void {
    this.at(s, 'club');
    const name = clean(raw);
    if (name.length < 3 || name.length > 24) refuse('clubName');
    if (this.clubOf(s.player)) refuse('hasClub');
    if (this.db.get('SELECT 1 FROM clubs WHERE name = ?', name)) refuse('nameTaken');
    const { id } = this.db.run('INSERT INTO clubs (name, open, leader) VALUES (?, ?, ?)', name, open ? 1 : 0, s.player);
    this.admit(s.player, id);
    this.log('clubCreate', s.player, { club: id, name, open });
    this.award(s.player, after);
    this.clubsChanged(after);
  }
  private clubJoin(s: Session, id: number, after: (() => void)[]): unknown {
    this.at(s, 'club');
    const c = this.db.get('SELECT * FROM clubs WHERE id = ?', id);
    if (!c) return refuse('bad');
    if (this.clubOf(s.player)) refuse('hasClub');
    if (c.open) { this.admit(s.player, id); this.award(s.player, after); }
    else this.db.run('INSERT INTO applications VALUES (?, ?, ?) ON CONFLICT (player) DO UPDATE SET club = excluded.club, at = excluded.at', s.player, id, this.now());
    this.log(c.open ? 'clubJoin' : 'clubApply', s.player, { club: id });
    this.clubsChanged(after);
    return { member: !!c.open };
  }
  private clubAnswer(s: Session, player: number, accept: boolean, after: (() => void)[]): void {
    const c = this.clubOf(s.player);
    if (!c || (c.leader !== s.player && !c.vice)) return refuse('notLeader');
    if (!this.db.run('DELETE FROM applications WHERE player = ? AND club = ?', player, c.id).changes) refuse('noRequest');
    if (accept) { this.admit(player, c.id); this.award(player, after); }
    this.log('clubAnswer', s.player, { club: c.id, player, accept });
    this.clubsChanged(after);
  }
  clubLeave(by: number, player: number, after: (() => void)[]): void {
    const c = this.clubOf(player);
    if (!c) return refuse('bad');
    this.db.run('DELETE FROM members WHERE player = ?', player);
    // il Club passa a un vice, altrimenti al membro più anziano
    const heir = this.db.get('SELECT player FROM members WHERE club = ? ORDER BY vice DESC, rowid LIMIT 1', c.id);
    if (!heir) { this.dungeon.clubGone(c.id); this.db.run('DELETE FROM applications WHERE club = ?', c.id); this.db.run('DELETE FROM clubs WHERE id = ?', c.id); }
    else if (c.leader === player) { this.db.run('UPDATE clubs SET leader = ? WHERE id = ?', heir.player, c.id); this.db.run('UPDATE members SET vice = 0 WHERE player = ?', heir.player); }
    this.treasures.clubLeft(player, c.id, !heir, after);
    this.log('clubLeave', player, { club: c.id, ...(player === by ? {} : { by }) });
    this.clubsChanged(after);
  }
  /** Membro del proprio Club su cui si ha autorità: il responsabile su tutti, un vice sui semplici membri. */
  private below(s: Session, player: number): Row {
    const c = this.clubOf(s.player), o = this.clubOf(player);
    if (!c || !o || o.id !== c.id || player === s.player || (c.leader !== s.player && (!c.vice || o.vice || o.leader === player))) return refuse('notLeader');
    return c;
  }
  private clubRemove(s: Session, player: number, after: (() => void)[]): void { this.below(s, player); this.clubLeave(s.player, player, after); }
  private clubRole(s: Session, player: number, role: unknown, after: (() => void)[]): void {
    const c = this.below(s, player);
    if (c.leader !== s.player) refuse('notLeader');
    if (role === 'leader') { this.db.run('UPDATE clubs SET leader = ? WHERE id = ?', player, c.id); this.db.run('UPDATE members SET vice = 0 WHERE player = ?', player); this.db.run('UPDATE members SET vice = 1 WHERE player = ?', s.player); }
    else if (role === 'vice' || role === 'member') this.db.run('UPDATE members SET vice = ? WHERE player = ?', role === 'vice' ? 1 : 0, player);
    else refuse('bad');
    this.log('clubRole', s.player, { club: c.id, player, role });
    this.clubsChanged(after);
  }
  private clubs(player: number): ClubView[] {
    const mine = this.clubOf(player);
    return this.db.all('SELECT c.*, p.name AS chief FROM clubs c JOIN players p ON p.id = c.leader ORDER BY c.name').map((c) => {
      const role = (m: Row): Role => (m.id === c.leader ? 'leader' : m.vice ? 'vice' : 'member'), order = ['leader', 'vice', 'member'];
      const members = this.db.all('SELECT p.id, p.name, m.vice FROM members m JOIN players p ON p.id = m.player WHERE m.club = ? ORDER BY p.name', c.id)
        .map((m) => ({ id: m.id as number, name: m.name as string, role: role(m), online: this.byPlayer.has(m.id) })).sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
      return {
        id: c.id, name: c.name, open: !!c.open, leader: c.chief, members, mine: mine?.id === c.id, rank: rankOf(c.rating), rating: Math.round(c.rating), wars: c.wars,
        pending: !!this.db.get('SELECT 1 FROM applications WHERE player = ? AND club = ?', player, c.id),
        ...(mine?.id === c.id && (mine!.leader === player || mine!.vice) ? { requests: this.db.all('SELECT p.id, p.name FROM applications a JOIN players p ON p.id = a.player WHERE a.club = ? ORDER BY a.at', c.id) as { id: number; name: string }[] } : {}),
      };
    });
  }
  /** Classifica delle guerre: solo i Club che ne hanno combattuta almeno una. */
  private clubBoard(player: number): { rank: number; name: string; tier: Rank; rating: number; wars: number; me: boolean }[] {
    const mine = this.clubOf(player)?.id;
    return this.db.all('SELECT id, name, rating, wars, rank() OVER (ORDER BY rating DESC) AS rank FROM clubs WHERE wars > 0 ORDER BY rank, name LIMIT 100')
      .map((c) => ({ rank: c.rank, name: c.name, tier: rankOf(c.rating), rating: Math.round(c.rating), wars: c.wars, me: c.id === mine }));
  }

  private showRank(s: Session, mode: unknown, after: (() => void)[]): void {
    if (mode !== 'r1' && mode !== 'r5') return refuse('bad');
    this.db.run('UPDATE players SET shown = ? WHERE id = ?', mode, s.player);
    after.push(() => this.badge(s));
  }

  // ------------------------------------------------------------ traguardi

  private measure(player: number): Record<Measure, number> {
    const n = (q: string): number => this.db.get(q, player)!.n;
    const kinds = this.db.all('SELECT type, count(*) AS n FROM finds WHERE player = ? GROUP BY type', player).filter((k) => FIND.has(k.type));
    const of = (rarity: string) => kinds.reduce((a, k) => a + (findType(k.type).rarity === rarity ? k.n : 0), 0), good = kinds.filter((k) => findType(k.type).rarity !== 'junk');
    return {
      good: good.reduce((a, k) => a + k.n, 0), junk: of('junk'), types: good.length, uncommon: of('uncommon'), rare: of('rare'), exceptional: of('exceptional'), unique: of('unique'),
      night: n('SELECT count(*) AS n FROM finds WHERE player = ? AND points > 0 AND night = 1'), deep: this.db.get('SELECT count(*) AS n FROM finds WHERE player = ? AND points > 0 AND depth >= ?', player, DEEP)!.n,
      months: n('SELECT count(DISTINCT month) AS n FROM finds WHERE player = ? AND points > 0'),
      level: levelOf(this.row(player).xp), earned: this.row(player).earned, club: this.clubOf(player) ? 1 : 0,
      ranked: n('SELECT coalesce(sum(games), 0) AS n FROM ratings WHERE player = ?'), rankedWon: n('SELECT coalesce(sum(wins), 0) AS n FROM ratings WHERE player = ?'),
      placed: n('SELECT count(*) AS n FROM ratings WHERE player = ? AND games >= 5'),
      warWon: n("SELECT count(*) AS n FROM match_players p JOIN matches m ON m.id = p.match WHERE p.player = ? AND m.mode = 'war' AND m.state = 'done' AND m.winner = p.side"),
      quests: n('SELECT count(*) AS n FROM quests WHERE player = ? AND done_at IS NOT NULL'), treasures: n("SELECT count(*) AS n FROM treasures WHERE finder = ? AND state = 'done'"),
    };
  }
  /** Assegna i traguardi appena raggiunti, una volta sola, nella transazione in corso. */
  award(player: number, after: (() => void)[]): void {
    const have = new Set(this.db.all('SELECT key FROM achievements WHERE player = ?', player).map((r) => r.key)), open = ACHIEVEMENTS.filter((a) => !have.has(a.key));
    if (!open.length) return;
    const m = this.measure(player);
    for (const a of open) {
      if (m[a.measure] < a.goal) continue;
      this.db.run('INSERT INTO achievements VALUES (?, ?, ?)', player, a.key, this.now());
      this.db.run('UPDATE players SET money = money + ? WHERE id = ?', a.coins, player);
      this.log('achievement', player, { key: a.key, coins: a.coins });
      after.push(() => { const s = this.byPlayer.get(player); if (s) { s.send({ t: 'achievement', key: a.key }); s.send({ t: 'profile', profile: this.profile(player) }); } });
    }
  }
  private achievements(player: number): AchievementView[] {
    const m = this.measure(player), got = new Map(this.db.all('SELECT key, at FROM achievements WHERE player = ?', player).map((r) => [r.key, r.at as number]));
    return ACHIEVEMENTS.map((a) => ({ key: a.key, have: Math.min(a.goal, m[a.measure]), at: got.get(a.key) ?? null }));
  }

  /** Prime 50 posizioni, più la riga di chi guarda. A pari punti, stessa posizione. */
  private board(player: number, month: string | null): BoardRow[] {
    if (month) return this.db.all(`SELECT p.id,p.name,c.name club,coalesce(sum(f.points),0) points FROM players p
      LEFT JOIN finds f ON f.player=p.id AND f.month=? AND f.points>0 LEFT JOIN members m ON m.player=p.id
      LEFT JOIN clubs c ON c.id=m.club WHERE p.bot=0 AND p.gone IS NULL GROUP BY p.id ORDER BY points DESC,max(f.at),p.id`,month)
      .map((r,i)=>({name:r.name,club:r.club,points:r.points,rank:i+1,me:r.id===player})).filter(r=>r.rank<=100||r.me);
    const rows = this.db.all(
      `SELECT p.id, p.name, c.name AS club, coalesce(sum(f.points), 0) AS points, rank() OVER (ORDER BY coalesce(sum(f.points), 0) DESC) AS rank
       FROM players p LEFT JOIN finds f ON f.player = p.id AND (? IS NULL OR f.month = ?)
       LEFT JOIN members m ON m.player = p.id LEFT JOIN clubs c ON c.id = m.club WHERE p.gone IS NULL GROUP BY p.id ORDER BY rank, p.name`, month, month);
    return rows.filter((r, i) => i < 50 || r.id === player).map((r) => ({ rank: r.rank, name: r.name, club: r.club, points: r.points, me: r.id === player }));
  }
  private lobbyAt = -Infinity;
  private lobbyView!: LobbyView;
  /** Ciò che si vede prima di entrare. Le classifiche si rifanno al massimo ogni 5 secondi, per tutti insieme. */
  lobby(): LobbyView {
    const t = this.now();
    if (t - this.lobbyAt >= 5000 || t < this.lobbyAt) {
      this.lobbyAt = t;
      const levels = this.db.all('SELECT p.name, p.xp, c.name AS club FROM players p LEFT JOIN members m ON m.player = p.id LEFT JOIN clubs c ON c.id = m.club WHERE p.gone IS NULL ORDER BY p.xp DESC, p.name LIMIT 10');
      // con max() SQLite prende `mode` dalla stessa riga del punteggio più alto
      const ranks = this.db.all(`SELECT p.name, c.name AS club, r.mode, max(r.mmr) AS best FROM ratings r JOIN players p ON p.id = r.player
        LEFT JOIN members m ON m.player = p.id LEFT JOIN clubs c ON c.id = m.club WHERE r.games >= ? AND p.gone IS NULL GROUP BY p.id ORDER BY best DESC, p.name LIMIT 10`, PLACEMENT);
      this.lobbyView = {
        online: 0, left: [], wars: this.dungeon.warRows().slice(0, 5),
        levels: levels.map((r, i) => ({ rank: i + 1, name: r.name, club: r.club, level: levelOf(r.xp) })),
        ranks: ranks.map((r, i) => ({ rank: i + 1, name: r.name, club: r.club, mode: r.mode, tier: rankOf(r.best) })),
        clubs: this.clubBoard(0).slice(0, 10).map(({ rank, name, tier, rating }) => ({ rank, name, tier, rating })),
      };
    }
    return { ...this.lobbyView, online: this.sessions.size, left: this.left(this.main).n };
  }
  private findRows(where: string, arg: unknown): FindEntry[] {
    return this.db.all(`SELECT f.item AS id, printf('#%06d', s.serial) AS serial, f.type, f.month, f.at, p.name AS player, i.sold_at IS NOT NULL AS sold, i.place, i.owner <> f.player AS traded FROM finds f JOIN players p ON p.id = f.player JOIN items i ON i.id = f.item JOIN object_ids s ON s.ref='item:'||i.id ${where} ORDER BY f.at DESC LIMIT 300`, arg)
      .map((r) => ({ id: r.id, mark:this.lore.mark(r.id), serial: r.serial, type: r.type, month: r.month, at: r.at, player: r.player, sold: !!r.sold, place: r.traded ? 'traded' : r.sold ? 'sold' : r.place }));
  }

  private row(player: number): Row { return this.db.get('SELECT * FROM players WHERE id = ?', player)!; }
  profile(player: number): Profile {
    const r = this.row(player), club = this.clubOf(player);
    const career = this.careers.view(player,r.xp), active = this.sessionOf(player);
    if (active) active.view.title = career.title;
    const gear = this.db.all(`SELECT o.key, printf('#%06d', s.serial) AS code FROM owned o
      JOIN object_ids s ON s.ref='owned:'||o.player||':'||o.key WHERE o.player=?`, player);
    const owned = gear.map(o => o.key as string);
    const serials = Object.fromEntries(gear.map(o => [o.key, o.code]));
    const batteryIds = this.db.all("SELECT printf('#%06d', serial) AS code FROM object_ids WHERE batteryOwner=? ORDER BY serial", player).map(r => r.code);
    return {
      id: r.id, name: r.name, account: !!r.uid, ranks: { r1: this.dungeon.standing(player, 'r1'), r5: this.dungeon.standing(player, 'r5') }, shown: r.shown, money: r.money, xp: r.xp, points: this.db.get('SELECT coalesce(sum(points), 0) AS n FROM finds WHERE player = ?', player)!.n,
      club: club ? { id: club.id, name: club.name, leader: club.leader === player, vice: !!club.vice } : null,
      career, ...this.capacity(player), storedTools: this.db.all('SELECT key FROM stored_tools WHERE player=?', player).map(o => o.key),
      serials, batteryIds, upgrades: this.upgrades(player), equipped: { detector: r.detector, digger: r.digger, pinpointer: r.pinpointer, magnet: r.magnet },
      tools: owned.filter((k) => !WEAR_BY_KEY.has(k)), wear: owned.filter((k) => WEAR_BY_KEY.has(k)),
      batteries: r.batteries, markers: r.markers, caddies: this.garage(player).length, charge: r.charge, torch: !!r.torch, outfit: this.wearing(player), body: JSON.parse(r.body),
    };
  }

  // ------------------------------------------------------------ registro

  log(kind: string, player: number | null, data: unknown, month = this.month): void {
    this.db.run('INSERT INTO events (at, month, player, kind, data) VALUES (?, ?, ?, ?, ?)', this.now(), month, player, kind, JSON.stringify(data));
  }
  private publish(entry: LogEntry, player: number): void { this.log(entry.kind, player, {}); this.broadcast({ t: 'log', entry }); }
  private recentLog(): LogEntry[] {
    const q = (kinds: string, n: number) => this.db.all(`SELECT e.*, p.name FROM events e JOIN players p ON p.id = e.player WHERE e.kind IN (${kinds}) ORDER BY e.seq DESC LIMIT ${n}`);
    // la chat ha la sua quota: molti ritrovamenti non la fanno sparire
    const wars = this.db.all("SELECT * FROM (SELECT * FROM wars WHERE state = 'accepted' ORDER BY at DESC LIMIT 10) UNION ALL SELECT * FROM (SELECT * FROM wars WHERE state = 'done' ORDER BY ended_at DESC LIMIT 10)")
      .map((w): LogEntry => ({ kind: 'war', at: w.state === 'done' ? w.ended_at : w.at, clubs: [w.name_a, w.name_b], ...(w.state === 'done' ? { end: { winner: w.winner, points: [w.points_a, w.points_b] } } : {}) }));
    const said = [...q("'chat'", 40), ...q("'join','find'", 40)].sort((a, b) => a.seq - b.seq).flatMap((e): LogEntry[] => {
      const d = JSON.parse(e.data);
      if (e.kind === 'chat') return [{ kind: 'chat', at: e.at, name: e.name, text: d.text }];
      if (e.kind === 'join') return [{ kind: 'join', at: e.at, name: e.name }];
      return d.rarity === 'junk' ? [] : [{ kind: 'find', at: e.at, name: e.name, type: d.type, rarity: d.rarity }];
    });
    return [...said, ...wars].sort((a, b) => a.at - b.at);
  }
}
