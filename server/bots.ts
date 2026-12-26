// Prova dal vivo: giocatori senza grafica che vivono dentro il server e giocano mandando gli stessi comandi di un browser.
// Passano per le stesse regole di tutti (velocità, portata, denaro, presenza al portone). L'unico aiuto: quando il metal
// detector suona, sanno in che punto scavare invece di cercarlo con il pinpointer.
import { randomBytes } from 'node:crypto';
import { ARMOURS, ARMOUR_SLOTS, boosted, haulSpeed, isArmour, MAGNETS, upgradePrice, WEAR_BY_KEY, BATTERY_PRICE, DIG_COOLDOWN, MARKER_PRICE, FACE, findType, HAIRS, isCaddy, isCelebrated, RARITIES, SKINS, STICKER_SPOTS, toolLevel, TOOLS, WEAR, WEAR_COLORS, type Outfit, type ToolSlot } from '../src/shared/catalog';
import { gameHour, levelOf, localTime } from '../src/shared/clock';
import type { BagItem, ClubView, Counts, DungeonView, MarketView, MuseumView, Profile, QuestsView, Roster, ServerMessage, TestView, Tool, TreasureView, WarView } from '../src/shared/protocol';
import { NEAR_WATER, QUEST } from '../src/shared/quests';
import { WAR_MAX, type Ranked } from '../src/shared/rank';
import { arenaStart, collide, diggable, fishable, PLACES, shoreAt, SPAWN, type PlaceId, type Vec2 } from '../src/shared/world';
import type { Area, Game, Session } from './game';
import type { Item } from './field';
import { Nav } from './nav';
import { persona, timeLeft, type KindKey, type Persona } from './people';

export const BOTS = 100;
export const NAMES = `Ada Alba Aldo Alma Amos Anita Ariel Atos Bice Bianca Bruno Carlo Cecco Celeste Cino Clelia Corrado Dafne Dalia Dante Delia Diego Dora Edda Edo Egle Elio Elsa Emma Enea Ennio Ezio Fabio Fausto Febe Fedro Flora Fosca Furio Gaia Gemma Gino Giona Greta Guido Iago Ida Igor Ilda Ines Iole Irma Ivo Lara Lea Lelio Leo Lia Licia Lino Livia Lola Luce Lupo Maia Mara Marzio Mila Mina Mirko Moira Nadia Nando Nella Neri Nilde Nina Noemi Norma Olga Olmo Orio Oscar Otto Pia Piero Pina Primo Remo Rita Rocco Romeo Rosa Sante Siro Sofia Tea Teo Tosca Ugo`.split(' ');
const CLUBS = ['I Setacci', 'Terra Rossa', 'Quelli del Bip', 'Le Talpe', 'Vanga e Fango', 'Club del Tasso', 'Gli Zollatori', 'Metallo Gentile', 'Notte Fonda', 'I Grilli Parlanti'];
/** Un giocatore di prova su dieci fonda un Club. */
const FOUNDER_EVERY = CLUBS.length;
const CLUB_SIZE = 9;
const JOIN_MS = 250, WALK = 4.3, REST_MS = 120_000;
/** Minuti prima della fine del turno in cui un responsabile non dichiara più guerre. */
const LAST_WAR = 30;
/** Gare fra soli giocatori di prova aperte insieme, per lasciarne la maggior parte sulla mappa. */
const DUELS = 4, TEAMS = 1;
const MINUTE = 60_000;
/** Proposte di scambio in attesa davanti a una persona. */
const ASKS = 2;
const worth = (c: Counts): number => Object.entries(c).reduce((a, [type, n]) => a + findType(type).value * n, 0);

const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
const range = (a: number, b: number): number => a + Math.random() * (b - a);
type Step = Generator<number, boolean, void>;
type Res = { ok: boolean; err?: string; data?: any };
type Call = { kind: Ranked } | { kind: 'war'; war: number };

class Bot {
  readonly s: Session;
  /** prossimo istante in cui ha qualcosa da fare */
  wake = 0;
  call: Call | null = null;
  profile!: Profile;
  readonly since: number;
  private plan: Step | null = null;
  private area: Area | null = null;
  /** chinato su una buca o davanti a un banco: finisce prima di rispondere a una chiamata */
  private busy = false;
  private heard = 0;
  private res: Res = { ok: false };
  private seq = 0;
  private lastStep = 0;
  private skip = new Set<string>();
  private maps: TreasureView[] = [];
  private gaveUp = new Set<number>();
  /** passo e pazienza di ciascuno */
  private readonly pace = range(0.85, 1.12);
  private readonly stamp = Date.now().toString(36);
  readonly who: Persona;

  constructor(private g: Game, readonly n: number, token: string) {
    this.since = g.time(); this.who = persona(n);
    // se una persona usa già quel nome se ne prende uno simile
    const enter = (name: string) => g.hello({ t: 'hello', token, name, body: { sex: n % 2 ? 'female' : 'male', skin: n % SKINS.length, build: n % 3, hair: (n * 7) % HAIRS.length, cut: (n * 5 + (n >> 3)) % FACE.cut, beard: n % 2 ? 0 : (n >> 1) % FACE.beard, nose: (n >> 1) % FACE.nose, specs: n % 4 === 3 ? 1 + ((n >> 2) % 3) : 0 } }, { send: (m) => this.receive(m), close() {} });
    const s = enter(`Bot ${NAMES[n]}`) ?? enter(`Bot ${NAMES[n]} ${n}`);
    if (!s) throw new Error(`il giocatore di prova ${n + 1} non è entrato`);
    this.s = s;
    g.db.run('UPDATE players SET bot = 1 WHERE id = ?', s.player);
  }
  private receive(m: ServerMessage): void {
    if (m.t === 'welcome' || m.t === 'profile') this.profile = m.profile;
    else if (m.t === 'res') this.res = m;
    else if (m.t === 'maps') this.maps = m.list;
    else if (m.t === 'signal') for (const [, strength] of m.r) this.heard = Math.max(this.heard, strength);
  }
  get inMatch(): boolean { return !!this.s.area.match; }
  get level(): number { return levelOf(this.profile.xp); }
  private get wit(): number { return this.who.wit; }
  /** Chi è meno sveglio ci pensa di più. */
  private think(a: number, b: number): number { return range(a, b) * (1.7 - this.wit); }
  /** Può scollegarsi: non sta facendo niente che altri aspettano. */
  get idle(): boolean { return this.free && !this.busy && !this.waiting; }
  get free(): boolean { return !this.inMatch && !this.call; }
  private get founder(): boolean { return this.n % FOUNDER_EVERY === 0; }
  /** Prima di finire in una Ranked chi deve fondare un Club lo fonda. */
  get settled(): boolean { return !this.founder || !!this.profile.club; }

  /** Un comando come quelli del browser, con la risposta del server. */
  ask(op: string, args: Record<string, unknown> = {}): Res {
    this.res = { ok: false, err: 'silence' };
    this.g.handle(this.s, { t: 'req', id: `${this.stamp}-${++this.seq}`, op, args } as never);
    return this.res;
  }

  act(t: number): void {
    // arrivo in un'arena o ritorno da una gara
    if (this.s.area !== this.area) { this.area = this.s.area; this.busy = false; this.call = null; this.plan = this.inMatch ? this.match() : this.life(); }
    else if (this.call && this.call.kind !== 'war' && !this.busy && this.plan && !this.waiting) this.plan = this.gate(this.call, this.call.kind);
    if (t < this.wake) return;
    try {
      const r = this.plan!.next();
      this.wake = t + (r.done ? 500 : r.value);
      if (r.done) { this.busy = this.waiting = false; this.plan = this.inMatch ? this.match() : this.life(); }
    } catch (e) {
      console.error(`giocatore di prova ${this.s.view.name}:`, e);
      this.busy = this.waiting = false; this.plan = this.inMatch ? this.match() : this.life(); this.wake = t + 5000;
    }
  }
  private waiting = false;

  // ------------------------------------------------------------ passi

  private get nav(): Nav { const w = this.s.area.field.world; return Nav.of(w, w.arena ? arenaStart(w, 0) : SPAWN); }
  /** Muove di quanto il tempo trascorso permette, scivolando lungo gli ostacoli. */
  private walk(yaw: number, speed: number, tool: Tool, most = Infinity): void {
    const t = this.g.time(), dt = Math.min(0.4, (t - this.lastStep) / 1000), v = this.s.view, f = this.s.area.field;
    this.lastStep = t;
    const d = Math.min(speed * dt, most);
    let p: Vec2 = { x: v.x + Math.sin(yaw) * d, z: v.z + Math.cos(yaw) * d };
    for (let i = 0; i < 2; i++) p = collide(f.world, f.trees, p.x, p.z);
    this.g.handle(this.s, { t: 'move', x: p.x, z: p.z, yaw, tool });
  }
  private hold(tool: Tool, yaw = this.s.view.yaw): void { this.lastStep = this.g.time(); this.g.handle(this.s, { t: 'move', x: this.s.view.x, z: this.s.view.z, yaw, tool }); }

  private *go(to: Vec2, near: number): Step {
    const v = this.s.view, nav = this.nav;
    let path = nav.path(v, to), i = 0, tries = 0, side = 0, sideUntil = 0, from = { x: v.x, z: v.z }, check = this.g.time() + 1500;
    this.lastStep = this.g.time();
    while (path) {
      const left = Math.hypot(to.x - v.x, to.z - v.z), t = this.g.time();
      if (left <= near) return true;
      // si punta al tratto più lontano che si vede in linea retta
      for (let j = Math.min(path.length - 1, i + 14); j > i; j--) if (nav.clear(v, path[j])) { i = j; break; }
      const p = path[i], d = Math.hypot(p.x - v.x, p.z - v.z);
      if (d < 0.3 && i < path.length - 1) i++;
      if (t > check) {
        if (Math.hypot(v.x - from.x, v.z - from.z) < 0.8) {
          if (++tries > 7) return false;
          side = (tries % 2 ? 1 : -1) * range(0.9, 1.7); sideUntil = t + 900; path = nav.path(v, to); i = 0;
          if (!path) return false;
        }
        from = { x: v.x, z: v.z }; check = t + 1500;
      }
      this.walk(Math.atan2(p.x - v.x, p.z - v.z) + (t < sideUntil ? side : 0), WALK * this.pace, 'detector', t < sideUntil ? 1 : Math.max(d, 0.05));
      yield 150;
    }
    return false;
  }
  /** Fermarsi in un punto libero attorno a un luogo, senza ammassarsi. */
  private around(p: Vec2, r0: number, r1: number): Vec2 {
    for (let i = 0; i < 30; i++) { const a = range(0, 6.283), r = range(r0, r1), q = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }; if (this.nav.reachable(q.x, q.z)) return q; }
    return p;
  }

  // ------------------------------------------------------------ ricerca

  /** Batte il terreno con la piastra finché non scade il tempo o la borsa è piena. `home` = cerchio da cui non si allontana. */
  private *search(ms: number, bag: number, home?: { x: number; z: number; r: number }, done = () => false): Step {
    const v = this.s.view, end = this.g.time() + ms;
    // i più bravi battono il terreno a strisce affiancate, gli altri vagano
    const lanes = this.wit > 0.6, hears = 0.36 - this.wit * 0.18;
    let side = Math.random() < 0.5 ? 1 : -1, shift = 0;
    let yaw = range(0, 6.283), phase = range(0, 6.283), turn = this.g.time() + range(12_000, 25_000), taken = 0;
    this.hold('detector', yaw);
    while (this.g.time() < end && taken < bag && !done()) {
      const t = this.g.time();
      if (home && Math.hypot(home.x - v.x, home.z - v.z) > home.r) { const back = Math.atan2(home.x - v.x, home.z - v.z); if (Math.cos(back - yaw) < 0.3) { yaw = back + range(-0.7, 0.7); turn = t + range(8000, 16_000); } }
      if (shift) { if (t > turn) { yaw += (side * Math.PI) / 2; side = -side; shift = 0; turn = t + range(14_000, 26_000); } }
      else if (lanes && t > turn) { yaw += (side * Math.PI) / 2; shift = 1; turn = t + 1600; }
      if ((t > turn && !shift) || !this.nav.clear(v, { x: v.x + Math.sin(yaw) * 2.5, z: v.z + Math.cos(yaw) * 2.5 })) { yaw += t > turn ? range(-1, 1) : range(1.2, 2.6); shift = 0; turn = t + range(12_000, 25_000); }
      const x0 = v.x, z0 = v.z;
      this.walk(yaw, 1.15 * this.pace, 'detector');
      if (Math.hypot(v.x - x0, v.z - z0) < 0.03) yaw += range(-0.9, 0.9);
      const p: [number, number, number][] = [];
      for (let k = 0; k < 2; k++) { phase += 0.26; const s = Math.sin(phase) * 0.9; p.push([v.x + Math.sin(yaw) * 1.1 + Math.cos(yaw) * s, v.z + Math.cos(yaw) * 1.1 - Math.sin(yaw) * s, Math.cos(phase) > 0 ? yaw + Math.PI / 2 : yaw - Math.PI / 2]); }
      this.heard = 0;
      this.g.handle(this.s, { t: 'coil', p });
      if (this.heard > hears) {
        const it = this.under(p[1][0], p[1][1]);
        // chi ha orecchio riconosce il suono di un rottame e tira dritto
        if (it && findType(it.type).rarity === 'junk' && Math.random() < this.wit * 0.7) this.skip.add(it.id);
        else if (it && it.type !== 'copper-tablet') { if (yield* this.dig(it)) taken++; this.hold('detector', yaw); turn += 8000; }
      }
      yield 150;
    }
    return true;
  }
  /** Il pezzo che ha fatto suonare lo strumento. */
  private under(x: number, z: number): Item | null {
    const f = this.s.area.field;
    let best: Item | null = null, d = 0.95;
    for (const it of f.around(x, z)) { const k = Math.hypot(it.x - x, it.z - z); if (k < d && it.state === 'buried' && !this.skip.has(it.id) && diggable(f.world, it.x, it.z, f.trees)) { d = k; best = it; } }
    return best;
  }
  private *dig({ id, x, z }: Item): Step {
    const f = this.s.area.field, v = this.s.view, now = () => f.items.get(id), out = () => { const i = now(); return !i || i.state !== 'buried'; };
    if (this.skip.size > 300) this.skip.clear();
    this.skip.add(id);
    this.busy = true;
    let hole: number | null = null, got = false;
    if (yield* this.go({ x, z }, 1.2)) {
      const yaw = Math.atan2(x - v.x, z - v.z);
      this.hold('digger', yaw); yield this.think(500, 1100);
      const off = 0.02 + (1 - this.wit) * 0.13;
      for (let i = 0, bad = 0; i < 12 && bad < 3 && !out(); i++) {
        const r = this.ask('dig', { x: x + range(-off, off), z: z + range(-off, off) });
        if (r.ok) hole = r.data.hole; else bad++;
        yield DIG_COOLDOWN + this.think(0, 500);
      }
      if (now()?.state === 'clod') { this.ask('sift', { hole: now()!.hole }); yield range(500, 1000); }
      const it = now();
      if (it?.state === 'seen' || it?.state === 'wall') { got = this.ask('take', { item: id, month: this.g.month }).ok; yield range(400, 900); }
      // ogni tanto un marker per ricordarsi il posto, al massimo due a testa per non riempire la carta
      if (got && Math.random() < 0.2 && this.profile.markers > 0 && this.g.markers().filter((m) => m.player === this.profile.id).length < 2) { this.ask('plant', { x: v.x, z: v.z }); yield range(300, 700); }
      if (hole !== null && Math.random() < 0.7 + this.wit * 0.3) { this.ask('cover', { hole }); yield range(400, 800); }
    }
    this.busy = false;
    return got;
  }

  // ------------------------------------------------------------ giornata

  private *life(): Step {
    // chi arriva si veste a modo suo, poi si parte
    if (!this.profile.xp && (yield* this.visit('wear'))) { const o: Outfit = {}; for (const [slot, w] of Object.entries(this.profile.outfit)) if (w) o[slot as keyof Outfit] = { key: w.key, color: Math.floor(range(0, WEAR_COLORS.length)) }; this.ask('dress', { outfit: o }); }
    yield range(300, 4000);
    // per prima cosa il Club: chi lo fonda e chi si iscrive
    if (!this.profile.club && (this.founder || Math.random() < 0.7)) yield* this.joinClub();
    const k = this.who.kind;
    for (let trip = 0; ; ) {
      yield* this.town();
      this.light();
      if (Math.random() < k.rest) yield* this.hangOut();
      if (Math.random() < k.map && (yield* this.mapTrip())) { trip++; continue; }
      if (Math.random() < k.fish && (yield* this.fishing())) { trip++; continue; }
      const to = this.spot();
      if (!to) { yield 200; continue; }
      if (!(yield* this.go(to, 2)) && !(yield* this.go(SPAWN, 3))) this.g.home(this.s);
      yield* this.search(range(k.trip[0], k.trip[1]) * MINUTE * (trip ? 1 : 0.5), Math.round((trip ? 14 : 6) * Math.max(1, k.trip[1] / 8)));
      trip++;
    }
  }
  /** Due chiacchiere in piazza, senza fretta. */
  private *hangOut(): Step {
    if (yield* this.go(this.around(SPAWN, 2, 9), 0.6)) for (let i = 0; i < 4 && Math.random() < 0.75; i++) { this.hold('detector', range(0, 6.283)); yield range(8000, 25_000); }
    return true;
  }
  /** Pesca con il magnete dalla riva: lancia, trascina verso di sé e raccoglie. */
  private *fishing(): Step {
    const f = this.s.area.field, v = this.s.view, own = MAGNETS.find((m) => m.key === this.profile.equipped.magnet)!, magnet = boosted(own, v.boosts?.magnet);
    let bank = this.bank(this.s.view), next = 0;
    if (!bank || !(yield* this.go(bank, 0.6))) return false;
    for (const end = this.g.time() + range(8, 15) * MINUTE; this.g.time() < end && !this.call; ) {
      // dopo qualche minuto si prova un altro tratto di riva
      if (!next) next = this.g.time() + range(2, 4) * MINUTE;
      else if (this.g.time() > next) { next = 0; bank = this.bank(v); if (!bank || !(yield* this.go(bank, 0.6))) break; continue; }
      // chi conosce l'acqua lancia dove c'è qualcosa, gli altri a caso
      const reach = magnet.rope - 0.4, known = Math.random() < this.wit * 0.6 ? this.sunk(reach) : null;
      let to: Vec2 | null = known;
      for (let i = 0; i < 30 && !to; i++) { const a = range(0, 6.283), r = range(2.5, reach), p = { x: v.x + Math.sin(a) * r, z: v.z + Math.cos(a) * r }; if (fishable(f.world, p.x, p.z)) to = p; }
      if (!to) break;
      this.busy = true;
      this.hold('magnet', Math.atan2(to.x - v.x, to.z - v.z)); yield this.think(500, 1200);
      if (this.ask('cast', { ...to }).ok) {
        yield 900;
        for (let i = 0; i < 120 && this.s.line; i++) {
          const l = this.s.line, d = Math.hypot(l.x - v.x, l.z - v.z);
          if (d < 1.6) break;
          const it = l.item ? f.items.get(l.item) : undefined, step = Math.min(d, (it ? haulSpeed(findType(it.type).weight!, magnet.force) : 1.4) * 0.3 * 0.9);
          const p = { x: l.x + ((v.x - l.x) / d) * step, z: l.z + ((v.z - l.z) / d) * step };
          this.g.handle(this.s, { t: 'line', ...p }); yield 300;
          // un ponte o una secca in mezzo: la corda non passa
          if (this.s.line && Math.hypot(this.s.line.x - p.x, this.s.line.z - p.z) > 0.01 && i > 4) break;
        }
        if (this.s.line && !this.ask('haul').ok) this.g.handle(this.s, { t: 'line', x: v.x, z: v.z, off: 'in' });
      }
      this.busy = false; this.hold('magnet'); yield this.think(900, 2500);
    }
    this.hold('detector');
    return true;
  }
  /** Un punto della riva da cui si lancia: fra i tratti d'acqua più vicini. */
  private bank(from: Vec2): Vec2 | null {
    const w = this.s.area.field.world, d = (p: Vec2) => Math.hypot(p.x - from.x, p.z - from.z);
    const near = [...w.ponds, ...w.streams.flatMap((s) => s.pts)].filter((p) => d(p) > 8).sort((a, b) => d(a) - d(b)).slice(0, 40);
    for (let i = 0; i < 40 && near.length; i++) {
      const c = pick(near), a = range(0, 6.283);
      // dall'acqua si esce in una direzione a caso, fino all'asciutto
      for (let r = 0.5; r < 20; r += 0.5) { const p = { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r }, dry = shoreAt(w, p.x, p.z); if (dry > 0.5) { if (dry < 2 && this.nav.reachable(p.x, p.z)) return p; break; } }
    }
    return null;
  }
  /** Ferro sul fondo a portata di lancio. */
  private sunk(r: number): Vec2 | null {
    const f = this.s.area.field, v = this.s.view;
    for (let i = 0; i < 40; i++) { const a = range(0, 6.283), d = range(2, r), [hit] = f.sunkNear(v.x + Math.sin(a) * d, v.z + Math.cos(a) * d, 1); if (hit && Math.hypot(hit.it.x - v.x, hit.it.z - v.z) < r && fishable(f.world, hit.it.x, hit.it.z)) return { x: hit.it.x, z: hit.it.z }; }
    return null;
  }
  /** Dove cercare: più lontano con l'esperienza, vicino all'acqua se lo chiede una missione. */
  private spot(): Vec2 | null {
    const far = Math.min(this.who.kind.most, (55 + this.level * 25) * this.who.kind.far), w = this.s.area.field.world, q = this.ask('quests').data as QuestsView | undefined;
    const wet = !!q && [...q.day, ...q.week].some((x) => !x.done && ['water', 'coinWater'].includes(QUEST.get(x.key)!.what)) && Math.random() < 0.6;
    for (let i = 0; i < 60; i++) {
      const a = range(0, 6.283), r = range(35, far), p = { x: Math.sin(a) * r, z: Math.cos(a) * r };
      if (this.nav.reachable(p.x, p.z) && (!wet || i > 50 || shoreAt(w, p.x, p.z) < NEAR_WATER)) return p;
    }
    return null;
  }
  /** Segue una mappa del tesoro, propria o del Club, di cerchio in cerchio fino allo scavo. */
  private *mapTrip(): Step {
    const m = this.maps.find((x) => x.mine && !this.gaveUp.has(x.id)) ?? this.maps.find((x) => !this.gaveUp.has(x.id)), now = () => this.maps.find((x) => x.id === m?.id);
    if (!m) return false;
    if (m.mine && !m.shared && this.profile.club && Math.random() < 0.6) this.ask('mapShare', { map: m.id });
    for (let c = now(), i = 0; c && i < 4; c = now(), i++) {
      if (!(yield* this.go(this.around(c, 0, c.r * 0.6), 1.5))) break;
      this.hold('detector');
      yield range(1500, 3000);
      // il cerchio non si stringe più: il tesoro è qui sotto
      if (now()?.step === c.step) { yield* this.search(5 * MINUTE, 99, { x: c.x, z: c.z, r: c.r + 1 }, () => !now()); break; }
    }
    if (now()) { this.gaveUp.add(m.id); if (m.mine) this.ask('mapDrop', { map: m.id }); }
    return true;
  }
  /** Torcia accesa dal tramonto all'alba. */
  private light(): void {
    const h = gameHour(this.g.time()), dark = h < 6 || h >= 19.5;
    if (dark !== this.profile.torch && (!dark || this.profile.charge > 0)) this.ask('torch', { on: dark });
  }
  private *visit(p: PlaceId): Step { const ok = (yield* this.go(this.around(PLACES[p], 0, 1.4), 0.4)) || Math.hypot(this.s.view.x - PLACES[p].x, this.s.view.z - PLACES[p].z) < 2.2; if (ok) { this.busy = true; this.hold('detector'); yield range(1200, 3500); } return ok; }

  /** In paese: vendere, comprare strumenti migliori e vestiti, occuparsi del Club. */
  private *town(): Step {
    const finds = (this.ask('bag').data as BagItem[] | undefined) ?? [];
    if (finds.length) { yield* this.go({ x: -8, z: -14 }, 0.5); yield* this.visit('museum'); this.busy = false; }
    const bag = this.deals(finds);
    if (bag.length && (yield* this.visit('tools'))) {
      this.ask('sell', { items: bag.slice(0, 500).map((i) => i.id) });
      yield 700;
      // i più svegli mettono da parte e comprano il migliore, gli altri il primo che possono; il pescatore pensa al magnete
      for (const slot of (this.who.kind.fish > 0.5 ? ['magnet', 'detector', 'digger'] : ['detector', 'digger', 'pinpointer']) as ToolSlot[]) {
        const next = (this.wit > 0.6 ? [...TOOLS[slot]].reverse() : TOOLS[slot]).find((x) => !this.profile.tools.includes(x.key) && x.price <= this.profile.money && toolLevel(x.key) <= levelOf(this.profile.xp));
        if (next && this.ask('buyTool', { key: next.key }).ok) { this.ask('equip', { key: next.key }); yield 700; }
      }
      if (this.profile.batteries < 1 && this.profile.money > BATTERY_PRICE * 2) this.ask('buyBattery');
      if (this.profile.markers < 1 && this.profile.money > MARKER_PRICE * 4) this.ask('buyMarker');
      this.busy = false; yield 100;
    }
    const wear = WEAR.filter((w) => !w.exclusive && !this.profile.wear.includes(w.key) && (w.level ?? 1) <= levelOf(this.profile.xp) && !isArmour(w.key) && w.price <= this.profile.money * 0.4);
    // il completo migliore che livello e monete permettono, comprato tutto insieme
    const suit = [...ARMOURS].reverse().find((a) => a.level <= levelOf(this.profile.xp) && Object.values(a.keys).reduce((n, k) => n + WEAR_BY_KEY.get(k)!.price, 0) <= this.profile.money * 0.6);
    if (suit && !this.profile.wear.includes(suit.keys.top) && !(ARMOURS.findIndex((a) => a.keys.top === this.profile.outfit.top?.key) > ARMOURS.indexOf(suit)) && (yield* this.visit('wear'))) {
      const dye = Math.floor(range(0, WEAR_COLORS.length)), o: Outfit = { ...this.profile.outfit }; for (const k of ARMOUR_SLOTS) o[k] = { key: suit.keys[k], color: dye };
      this.ask('buyWear', { keys: Object.values(suit.keys).filter((k) => !this.profile.wear.includes(k)), outfit: o });
      this.busy = false; yield 100;
    }
    // e ogni tanto lo si porta dal fabbro
    const piece = pick(ARMOUR_SLOTS.map((k) => this.profile.outfit[k]).filter((w) => w && isArmour(w.key))), plus = piece?.plus ?? 0;
    if (piece && plus < 9 && upgradePrice(plus) <= this.profile.money * 0.3 && (yield* this.visit('smith'))) {
      this.ask('upgrade', { key: piece.key, level: plus }); this.busy = false; yield 700;
    }
    if (wear.length && Math.random() < this.who.kind.wear && (yield* this.visit('wear'))) {
      const w = pick(wear), slot = w.slot === 'sticker' ? pick([...STICKER_SPOTS]) : w.slot;
      this.ask('buyWear', { keys: [w.key], outfit: { ...this.profile.outfit, [slot]: { key: w.key, color: w.color ?? Math.floor(range(0, WEAR_COLORS.length)) } } });
      this.busy = false; yield 100;
    }
    if (!this.profile.club) yield* this.joinClub();
    return true;
  }
  /** Collezione, aste e scambi, da fare ovunque. Restituisce ciò che resta da vendere all'emporio. */
  private deals(bag: BagItem[]): BagItem[] {
    const shown = new Set<string>(), missing = (type: string) => !shown.has(type);
    for (const i of (this.ask('museum').data as MuseumView).items) shown.add(i.type);
    // in collezione va un pezzo per tipo; i doppioni si vendono
    const show = bag.filter((i) => missing(i.type) && shown.add(i.type));
    if (show.length && !this.ask('museumShow', { items: show.map((i) => i.id) }).ok) show.length = 0;
    let rest = bag.filter((i) => !show.includes(i));

    // chi è meno sveglio sbaglia i prezzi, in vendita e in acquisto
    const k = this.who.kind, slip = (1 - this.wit) * 0.45, m = this.ask('market').data as MarketView, t = this.g.time();
    let lots = m.auctions.filter((a) => a.mine).length;
    for (const i of rest.filter((x) => findType(x.type).value >= 20)) {
      const { value, rarity } = findType(i.type);
      if (lots >= k.lots || !(isCelebrated(rarity) || Math.random() < (k.lots > 2 ? 0.9 : 0.35))) continue;
      const min = Math.max(1, Math.round(value * range(0.8, 1.1) * (1 + range(-slip, slip))));
      if (this.ask('auction', { item: i.id, min, buyout: Math.random() < 0.5 ? Math.round(value * range(1.5, 2.2)) : null, minutes: 10 }).ok) { lots++; rest = rest.filter((x) => x !== i); }
    }
    let bids = 0;
    for (const a of m.auctions) {
      if (a.mine || a.leading || bids >= k.bids) continue;
      const need = missing(a.type), most = Math.floor(Math.min(this.profile.money * 0.5, findType(a.type).value * (need ? (k.key === 'collector' ? 1.9 : 1.4) : k.key === 'trader' ? 0.8 : 0.95) * (1 + range(0, slip))));
      if (a.next > most || Math.random() > (need || k.key === 'trader' ? 0.8 : 0.15)) continue;
      if (this.ask('bid', { auction: a.id, amount: a.buyout !== null && a.buyout <= most ? a.buyout : Math.min(most, a.next + Math.floor(range(0, 4))) }).ok) { bids++; shown.add(a.type); }
    }
    for (const o of m.offers) if (o.mine && t - o.at > 6 * MINUTE) this.ask('offerOff', { offer: o.id });
    if (Math.random() < k.trade) this.propose(rest, missing);
    // un pezzo Non comune resta nello zaino: può interessare a qualcuno
    const spare = rest.find((i) => findType(i.type).rarity === 'uncommon');
    return spare && Math.random() < 0.7 ? rest.filter((i) => i !== spare) : rest;
  }
  /** Propone a qualcuno uno scambio per un pezzo che gli manca. */
  private propose(rest: BagItem[], missing: (type: string) => boolean): void {
    const all = this.ask('traders').data as { id: number; name: string }[], people = all.filter((p) => !p.name.startsWith('Bot ') && this.g.db.get("SELECT count(*) AS n FROM offers WHERE b = ? AND state = 'open'", p.id)!.n < ASKS), own = all.filter((p) => p.name.startsWith('Bot '));
    const to = people.length && (!own.length || Math.random() < 0.2) ? pick(people) : own.length ? pick(own) : null;
    if (!to) return;
    const has = this.ask('bagOf', { player: to.id }).data as Counts | undefined, types = Object.keys(has ?? {}).filter((k) => !isCaddy(k) && missing(k) && findType(k).value > 3);
    if (!types.length) return;
    const type = types.sort((a, b) => findType(b).value - findType(a).value)[0], { value } = findType(type);
    const mine = rest.find((i) => i.type !== type && findType(i.type).value >= value * 0.95 && findType(i.type).value <= value * 1.6), pay = Math.ceil(value * range(1, 1.3));
    if (mine) this.ask('offer', { to: to.id, give: { [mine.type]: 1 }, want: { [type]: 1 }, pay: 0, ask: 0 });
    else if (this.profile.money > pay * 2) this.ask('offer', { to: to.id, give: {}, want: { [type]: 1 }, pay, ask: 0 });
  }
  private *joinClub(): Step { const there = yield* this.visit('club'); if (there) { this.club(); this.busy = false; yield 100; } return there; }
  private club(): void {
    if (this.founder) {
      const name = CLUBS[this.n / FOUNDER_EVERY], open = Math.random() < 0.7;
      if (this.ask('clubCreate', { name, open }).ok) return;
      const r = this.ask('clubCreate', { name: `${name} ${this.n}`, open });
      if (!r.ok) console.warn(`${this.s.view.name} non ha fondato il Club: ${r.err}`);
      return;
    }
    const all = (this.ask('clubs').data as ClubView[]).filter((c) => c.members.length < CLUB_SIZE);
    // una domanda già inviata aspetta la risposta del responsabile
    if (all.some((c) => c.pending)) return;
    // di solito fra loro, nei Club con meno gente; ogni tanto in quello di una persona
    const own = all.filter((c) => c.leader.startsWith('Bot ')).sort((a, b) => a.members.length - b.members.length), pool = own.length && Math.random() < 0.95 ? own.slice(0, 3) : all;
    if (pool.length) this.ask('clubJoin', { club: pick(pool).id });
  }

  // ------------------------------------------------------------ Dungeon

  /** In coda per una Ranked davanti al portone. A una guerra tra Club si viene chiamati ovunque si sia. */
  private *gate(call: Call, mode: Ranked): Step {
    this.waiting = true;
    yield this.think(200, 2500);
    if (this.profile.torch) this.ask('torch', { on: false });
    const there = yield* this.go(this.around(PLACES.dungeon, 1.5, 5.5), 0.8);
    this.hold('detector', Math.atan2(PLACES.dungeon.x - this.s.view.x, PLACES.dungeon.z - this.s.view.z));
    if (there) this.ask('queue', { mode });
    // la partenza cambia area e interrompe l'attesa; il direttore può ritirare la chiamata
    for (const end = this.g.time() + 8 * 60_000; there && this.g.time() < end && this.call === call; ) yield 1000;
    this.ask('unqueue');
    if (this.call === call) this.call = null;
    this.waiting = false;
    return true;
  }
  private *match(): Step {
    const area = this.s.area, m = area.match!, w = area.field.world;
    this.waiting = false;
    yield range(1200, 3500);
    this.g.handle(this.s, { t: 'ready', area: area.key });
    while (m.state === 'loading' || this.g.time() < m.startsAt) yield 400;
    while (this.g.time() < m.endsAt && m.state !== 'over') {
      const to = { x: range(-w.half + 6, w.half - 6), z: range(-w.half + 6, w.half - 6) };
      if (this.nav.reachable(to.x, to.z) && (yield* this.go(to, 2))) yield* this.search(Math.min(range(50_000, 120_000), m.endsAt - this.g.time()), 99); else yield 300;
    }
    yield range(8000, 18_000);
    if (m.state === 'over') this.ask('matchQuit');
    return true;
  }
}

export class Bots {
  /** chi è collegato adesso, e tutti quelli che si alternano */
  private readonly bots: Bot[] = [];
  private readonly cast = Array.from({ length: BOTS }, (_, n) => persona(n));
  private secret = '';
  private joinAt = 0;
  private meetAt = 0;
  private duelAt = 0;
  private teamAt = 0;
  private startedAt = 0;
  private reportAt = 0;
  private nextWar = new Map<number, number>();
  /** chi ha avviato la prova ne vede il riepilogo */
  private readonly watchers = new Set<number>();
  private spent = 0;
  private steps = 0;
  private late = 0;
  private last = 0;

  constructor(private g: Game) {}
  get running(): boolean { return !!this.secret; }
  private get existing(): boolean { return !!this.g.db.get('SELECT 1 FROM players WHERE bot = 1'); }

  /** Avvia la prova, oppure la riprende con gli stessi giocatori dopo un riavvio del server. */
  start(by: Session): void {
    this.watchers.add(by.player);
    if (this.running) return this.report();
    this.secret = this.g.db.meta('testaserver') ?? randomBytes(24).toString('hex');
    this.g.db.setMeta('testaserver', this.secret);
    const t = this.g.time();
    this.startedAt = t; this.joinAt = t; this.duelAt = t + REST_MS; this.teamAt = t + REST_MS * 2; this.last = 0;
    this.report();
  }

  /** Chiamata venti volte al secondo: ogni giocatore di prova fa qualcosa solo quando è il suo momento. */
  step(): void {
    if (!this.running) return;
    const t = this.g.time(), t0 = performance.now();
    if (this.last) this.late = Math.max(this.late, t0 - this.last - 50);
    this.last = t0;
    if (t >= this.joinAt) {
      this.joinAt = t + JOIN_MS;
      // entra il prossimo di quelli in orario; quando ci sono tutti si riguarda fra qualche secondo
      const minute = this.minute(), here = new Set(this.bots.map((b) => b.n)), n = this.cast.findIndex((p, i) => !here.has(i) && timeLeft(p, minute) > 0);
      if (n < 0) this.joinAt = t + 5000; else this.bots.push(new Bot(this.g, n, `${this.secret}:${n}`));
    }
    for (const b of this.bots) b.act(t);
    if (t >= this.meetAt) { this.meetAt = t + 4000; this.direct(t); }
    this.spent += performance.now() - t0; this.steps++;
    if (t >= this.reportAt) this.report();
  }

  // ------------------------------------------------------------ appuntamenti

  /** Mette d'accordo i giocatori di prova: chi va in coda per la Ranked e chi combatte per il proprio Club. */
  private direct(t: number): void {
    const byId = new Map(this.bots.map((b) => [b.s.player, b])), matches = [...this.g.dungeon.matches.values()].filter((m) => m.state !== 'over');
    // chi ha finito le sue ore si scollega, dopo la gara o la guerra in corso
    const minute = this.minute();
    for (const b of this.bots.filter((x) => x.idle && !timeLeft(x.who, minute) && !this.awaited(x))) { this.g.leave(b.s); this.bots.splice(this.bots.indexOf(b), 1); byId.delete(b.s.player); }
    this.wars(t, byId);
    this.answers(t, byId);
    const near = () => this.bots.filter((b) => b.free && b.settled && t - b.since > 60_000).sort((a, b) => dist(a) - dist(b)), dist = (b: Bot) => Math.hypot(b.s.view.x - PLACES.dungeon.x, b.s.view.z - PLACES.dungeon.z);
    for (const mode of ['r1', 'r5'] as const) {
      const queue = this.g.dungeon.waiting(mode), called = this.bots.filter((b) => b.call?.kind === mode).length;
      const people = queue.filter((p) => !byId.has(p)).length, due = mode === 'r1' ? t >= this.duelAt : t >= this.teamAt;
      const size = mode === 'r1' ? 2 : 10, open = matches.filter((m) => m.mode === mode).length < (mode === 'r1' ? DUELS : TEAMS);
      // una persona in coda trova subito avversari; altrimenti si gioca a turni
      const want = people ? Math.ceil(people / size) * size - people : due && open ? size : 0;
      if (want <= called) continue;
      // una persona non aspetta: rispondono i più vicini. Fra loro si presenta più spesso chi ama gareggiare
      const pool = near(), draw = (b: Bot) => -Math.log(1 - Math.random()) / b.who.kind.ranked, chosen = (people ? pool : pool.map((b) => ({ b, k: draw(b) })).sort((a, b) => a.k - b.k).map((x) => x.b)).slice(0, want - called);
      if (chosen.length < want - called) continue;
      for (const b of chosen) b.call = { kind: mode };
      if (mode === 'r1') this.duelAt = t + range(40_000, 90_000); else this.teamAt = t + range(480_000, 900_000);
    }
  }

  /** Dopo qualche secondo ogni giocatore di prova risponde alle proposte: accetta quelle alla pari o vantaggiose. */
  private answers(t: number, byId: Map<number, Bot>): void {
    for (const o of this.g.db.all("SELECT * FROM offers WHERE state = 'open' AND at < ?", t - 5000)) {
      const b = byId.get(o.b);
      if (!b || b.inMatch) continue;
      const accept = worth(JSON.parse(o.give)) + o.pay >= (worth(JSON.parse(o.want)) + o.ask) * (b.who.kind.key === 'trader' ? 1.1 : 0.6 + b.who.wit * 0.4);
      if (!b.ask('offerAnswer', { offer: o.id, accept }).ok && accept) b.ask('offerAnswer', { offer: o.id, accept: false });
    }
  }
  private wars(t: number, byId: Map<number, Bot>): void {
    const db = this.g.db, wanted = new Set<number>();
    const able = (club: number) => db.all('SELECT player FROM members WHERE club = ?', club).map((r) => byId.get(r.player)).filter((b): b is Bot => !!b);
    for (const lead of this.bots) {
      const club = lead.profile.club;
      if (!club?.leader) continue;
      // il responsabile risponde a chi chiede di entrare
      for (const r of db.all('SELECT player FROM applications WHERE club = ?', club.id)) lead.ask('clubAnswer', { player: r.player, accept: true });
      const list = (lead.ask('dungeon').data as DungeonView).wars, mine = able(club.id);
      for (const w of list) this.war(lead, w, mine, byId, wanted);
      const at = this.nextWar.get(club.id);
      // una sfida lasciata senza risposta si ritira, per poterne lanciare altre
      if (at !== undefined && t > at) for (const w of list) if (w.state === 'sent' && w.mine === 0) lead.ask('warWithdraw', { war: w.id });
      if (list.length || mine.length < 2 || timeLeft(lead.who, this.minute()) < LAST_WAR) continue;
      if (at === undefined) { this.nextWar.set(club.id, t + range(20_000, 90_000)); continue; }
      if (t < at) continue;
      const rivals = db.all("SELECT c.id, c.leader FROM clubs c WHERE c.id <> ? AND NOT EXISTS (SELECT 1 FROM wars w WHERE w.state IN ('sent','accepted','playing') AND (w.a = c.id OR w.b = c.id))", club.id)
        .filter((c) => (byId.has(c.leader) ? able(c.id).length >= 2 : !!this.g.sessionOf(c.leader)));
      this.nextWar.set(club.id, t + range(1_200_000, 2_700_000));
      if (rivals.length) lead.ask('warDeclare', { club: pick(rivals).id });
    }
    for (const b of this.bots) if (b.call?.kind === 'war' && !wanted.has(b.call.war)) b.call = null;
  }
  /** Minuto del giorno, nel fuso orario del mondo. */
  private minute(): number { const { hour, minute } = localTime(this.g.time(), this.g.tz); return hour * 60 + minute; }
  /** Il responsabile resta finché il suo Club ha una guerra in ballo. */
  private awaited(b: Bot): boolean {
    const club = b.profile.club;
    return !!club?.leader && !!this.g.db.get("SELECT 1 FROM wars WHERE state IN ('sent','accepted','playing') AND (a = ? OR b = ?)", club.id, club.id);
  }
  /** Chi sono, per carattere: abilità, ore al giorno e chi è collegato adesso. */
  roster(): Roster {
    const on = new Set(this.bots.map((b) => b.n)), kinds = new Map<KindKey, Roster[number]>();
    this.cast.forEach((p, n) => {
      const row = kinds.get(p.kind.key) ?? { it: p.kind.it, en: p.kind.en, who: [] };
      row.who.push({ name: NAMES[n], hours: p.hours, wit: Math.round(p.wit * 10), on: on.has(n) });
      kinds.set(p.kind.key, row);
    });
    return [...kinds.values()];
  }
  private war(lead: Bot, w: WarView, mine: Bot[], byId: Map<number, Bot>, wanted: Set<number>): void {
    const us = w.sides[w.mine], them = w.sides[1 - w.mine], human = !byId.has(this.g.db.get('SELECT leader FROM clubs WHERE id = ?', them.club)!.leader);
    if (w.state === 'sent') { if (w.mine === 1) lead.ask('warAnswer', { war: w.id, accept: true }); return; }
    wanted.add(w.id);
    const can = (b: Bot | undefined): boolean => !!b && (b.free || (b.call?.kind === 'war' && b.call.war === w.id)), ready = mine.filter(can), most = Math.min(WAR_MAX, ready.length);
    // lo sfidante propone il numero, l'altro si adegua; con un Club di persone decide sempre la loro formazione
    const rivals = human ? most : this.g.db.all('SELECT player FROM members WHERE club = ?', them.club).filter((r) => can(byId.get(r.player))).length;
    const size = Math.min(most, them.line.length && (human || w.mine === 1 || them.line.length < us.line.length) ? them.line.length : rivals);
    const stays = us.line.length > 0 && us.line.every((p) => can(byId.get(p.id))) && (us.line.length === size || us.line.length === them.line.length);
    if (!stays && (!size || (w.mine === 1 && !human && !them.line.length))) return;
    if (!stays) { lead.ask('warLine', { war: w.id, players: ready.sort((a, b) => b.level - a.level).slice(0, size).map((b) => b.s.player) }); return; }
    for (const p of us.line) { const b = byId.get(p.id)!; if (!b.call) b.call = { kind: 'war', war: w.id }; }
    if (!us.ok && us.line.length === them.line.length && [...us.line, ...them.line].every((p) => p.ready)) lead.ask('warReady', { war: w.id });
  }

  // ------------------------------------------------------------ riepilogo e uscita

  private view(): TestView {
    const q = (s: string): number => this.g.db.get(s)!.n, live = [...this.g.dungeon.matches.values()].filter((m) => m.state !== 'over'), xp = this.bots.map((b) => b.level);
    return {
      players: this.bots.length, of: BOTS, minutes: Math.floor((this.g.time() - this.startedAt) / 60_000), level: xp.length ? xp.reduce((a, l) => a + l, 0) / xp.length : 1, top: Math.max(1, ...xp),
      finds: q('SELECT count(*) AS n FROM finds f JOIN players p ON p.id = f.player WHERE p.bot = 1'), clubs: q('SELECT count(*) AS n FROM clubs'),
      quests: q('SELECT count(*) AS n FROM quests x JOIN players p ON p.id = x.player WHERE p.bot = 1 AND x.done_at IS NOT NULL'),
      maps: q("SELECT count(*) AS n FROM treasures x JOIN players p ON p.id = x.finder WHERE p.bot = 1 AND x.state = 'done'"), auctions: q("SELECT count(*) AS n FROM auctions x JOIN players p ON p.id = x.seller WHERE p.bot = 1 AND x.state = 'sold'"),
      trades: q("SELECT count(*) AS n FROM offers x JOIN players p ON p.id = x.a JOIN players o ON o.id = x.b WHERE (p.bot = 1 OR o.bot = 1) AND x.state = 'done'"),
      ranked: live.filter((m) => m.mode !== 'war').length, wars: live.filter((m) => m.mode === 'war').length,
      ms: this.steps ? this.spent / this.steps : 0, late: this.late,
    };
  }
  private report(): void {
    this.reportAt = this.g.time() + 2000;
    const test = this.view();
    this.spent = this.steps = this.late = 0;
    for (const p of this.watchers) this.g.sessionOf(p)?.send({ t: 'test', test });
  }

  /** Prima di azzerare tutto: la prova finisce senza riordinare niente. */
  halt(): void { this.secret = ''; this.bots.length = 0; this.nextWar.clear(); for (const p of this.watchers) this.g.sessionOf(p)?.send({ t: 'test', test: null, erased: 0 }); this.watchers.clear(); }
  /** Chiude la prova e toglie dal mondo ciò che i giocatori di prova hanno fatto. Chi gioca davvero conserva il suo. */
  stop(by: Session): void {
    if (!this.running && !this.existing) { by.send({ t: 'test', test: null }); return; }
    const g = this.g, db = g.db, f = g.main.field, ALL = '(SELECT id FROM players WHERE bot = 1)';
    const ids = new Set(db.all('SELECT id FROM players WHERE bot = 1').map((r) => r.id as number));
    this.secret = '';
    g.dungeon.dropPlayers(ids);
    for (const s of [...g.sessions]) if (ids.has(s.player)) g.leave(s);
    this.bots.length = 0; this.nextWar.clear();

    // le buche si richiudono e i pezzi rimasti nelle zolle tornano sottoterra
    const mine = db.all(`SELECT id FROM holes WHERE month = ? AND gone = 0 AND opened_by IN ${ALL}`, g.month).map((r) => f.holes.get(r.id)).filter((h) => !!h);
    for (const h of mine) {
      const after: (() => void)[] = [];
      db.tx(() => { if (h.closedAt === null) f.cover(h, 0, after); f.settle(h); });
      for (const x of after) x();
      f.forget(h.id);
    }
    const after: (() => void)[] = [];
    const back = db.tx(() => {
      // aste, proposte e mappe del tesoro: le persone riprendono monete e pezzi impegnati
      g.market.dropPlayers(ids, after);
      g.treasures.dropPlayers(ids, after);
      db.run(`UPDATE treasures SET finder = NULL WHERE finder IN ${ALL}`);
      // un pezzo trovato da una persona e poi ceduto resta fra i suoi ritrovamenti, come venduto
      db.run(`UPDATE items SET owner = (SELECT player FROM finds WHERE item = items.id), sold_at = ?, place = 'bag' WHERE owner IN ${ALL} AND EXISTS (SELECT 1 FROM finds f WHERE f.item = items.id AND f.player NOT IN ${ALL})`, g.time());
      // i tesori delle mappe non facevano parte dei sepolti del mese
      db.run(`DELETE FROM items WHERE owner IN ${ALL} AND src IS NOT NULL`);
      const list = db.all(`SELECT * FROM items WHERE month = ? AND state = 'taken' AND owner IN ${ALL}`, g.month);
      db.run(`UPDATE items SET state = 'buried', hole = NULL, owner = NULL, sold_at = NULL, place = 'bag', depth = coalesce(depth0, depth) WHERE owner IN ${ALL}`);
      // i Club passano a chi resta; quelli di soli giocatori di prova si sciolgono, con le loro sfide
      const before = db.all('SELECT id FROM clubs').map((c) => c.id as number);
      for (const id of ids) if (g.clubOf(id)) g.clubLeave(id, id, []);
      const alive = new Set(db.all('SELECT id FROM clubs').map((c) => c.id as number)), gone = JSON.stringify(before.filter((c) => !alive.has(c)));
      db.run('DELETE FROM wars WHERE a IN (SELECT value FROM json_each(?)) AND b IN (SELECT value FROM json_each(?))', gone, gone);
      // le gare con almeno una persona restano nel suo storico
      db.run(`DELETE FROM matches WHERE id IN (SELECT match FROM match_players WHERE player IN ${ALL}) AND id NOT IN (SELECT match FROM match_players WHERE player NOT IN ${ALL})`);
      for (const table of ['match_players', 'match_finds']) db.run(`DELETE FROM ${table} WHERE player IN ${ALL} AND match NOT IN (SELECT id FROM matches)`);
      for (const table of ['finds', 'quests', 'series', 'stored_tools', 'owned', 'ratings', 'achievements', 'applications', 'members', 'requests', 'events', 'markers']) db.run(`DELETE FROM ${table} WHERE player IN ${ALL}`);
      db.run('DELETE FROM players WHERE bot = 1');
      db.run("DELETE FROM meta WHERE key = 'testaserver'");
      g.log('testOff', by.player, { players: ids.size, items: list.length });
      return list;
    });
    for (const x of after) x();
    for (const r of back) f.addItem({ id: r.id, type: r.type, x: r.x, z: r.z, depth: r.depth0 ?? r.depth, angle: r.angle, salt: r.salt, state: 'buried', hole: null });
    g.refreshed();
    g.say(g.main, { t: 'markers', list: g.markers(), all: true });
    this.watchers.add(by.player);
    for (const p of this.watchers) g.sessionOf(p)?.send({ t: 'test', test: null, erased: ids.size });
    this.watchers.clear();
  }
}
