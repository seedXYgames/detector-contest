import { weekOf } from '../src/shared/clock';
import { questsOf, QUEST } from '../src/shared/quests';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { vi, afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { Accounts } from '../server/account';
import { arenaStock, bury } from '../server/bury';
import { BOTS } from '../server/bots';
import { Db } from '../server/db';
import { persona, timeLeft } from '../server/people';
import { Game, type Session } from '../server/game';
import { ACHIEVEMENTS } from '../src/shared/achievements';
import { BAG_CAPACITY, BATTERY_MINUTES, DETECTORS, findType, isSunk, FINDS, REWARD } from '../src/shared/catalog';
import { gameHour } from '../src/shared/clock';
import type { ServerMessage } from '../src/shared/protocol';
import { gatherTen, pairUp, rankOf, splitTeams, winnerOf } from '../src/shared/rank';
import { findGoodPass, reachOf } from '../src/shared/signal';
import { monthAfter, showcases, UNIQUES, type HallView } from '../src/shared/hall';
import { ARCH, BAYS, KIOSK, UNIQUE_CASES, WING, SPAWN, BURY_GAP, CADDY, caddyEnds, COIL_R, COLLIDERS, collide, diggable, floorAt, generateArena, generateWorld, fishable, heightAt, inVillage, mineralAt, PLACES, rollCaddy, slideCoil, solidGap, TreeIndex, VILLAGE_R } from '../src/shared/world';

const START = Date.UTC(2027, 0, 11, 10);
const MIN = 60000;
let path = '', clock = START, game: Game;
let n = 0;

class Player {
  inbox: ServerMessage[] = [];
  s!: Session;
  constructor(readonly name: string, readonly token = name.padEnd(40, '#')) { this.join(); }
  join(trusted = false): void { this.s = game.hello({ t: 'hello', token: this.token, name: this.name, body: { skin: 0, build: 1, hair: 0 } }, { send: (m) => { this.inbox.push(structuredClone(m)); }, close: () => {} }, null, trusted)!; }
  go(x: number, z: number): this { this.s.view.x = x; this.s.view.z = z; return this; }
  visit(p: keyof typeof PLACES): this { return this.go(PLACES[p].x, PLACES[p].z); }
  req(op: string, args: Record<string, unknown> = {}, id = `r${++n}`): { ok: boolean; err?: string; data?: any } {
    clock += 1000;
    game.handle(this.s, { t: 'req', id, op, args });
    return this.inbox.filter((m) => m.t === 'res').at(-1) as any;
  }
  got<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }>[] { return this.inbox.filter((m) => m.t === t) as any; }
  get profile() { return game.profile(this.s.player); }
  finds(type: string) { return this.got('log').filter((m) => m.entry.kind === 'find' && m.entry.type === type); }
}
const open = (fadeMs?: () => number) => new Game(new Db(path), { now: () => clock, timeZone: 'UTC', fadeMs, random: () => 0.5 });
const restart = (fadeMs?: () => number) => { game.db.close(); game = open(fadeMs); };
const item = (type: string, near = 0) => game.db.all("SELECT * FROM items WHERE type = ? AND month = ? AND state <> 'taken' ORDER BY id", type, game.month)[near];
/** Scava sul pezzo finché finisce nella zolla, poi la esamina. */
const unearth = (p: Player, it: any): number => {
  p.go(it.x + 1, it.z);
  let hole = 0;
  for (let k = 0; k < 8 && game.db.get('SELECT state FROM items WHERE id = ?', it.id)!.state === 'buried'; k++) {
    const r = p.req('dig', { x: it.x, z: it.z });
    expect(r.ok, r.err).toBe(true);
    hole = r.data.hole;
  }
  expect(p.req('sift', { hole }).data.found).toBeGreaterThan(0);
  return hole;
};
const weeklyRare=questsOf(weekOf('2027-01-11')).find(q=>q.key==='w-rare');
const AWARDS = (...keys: string[]) => ACHIEVEMENTS.filter((a) => keys.includes(a.key)).reduce((s, a) => s + a.coins, 0);
const dig = (p: Player, type: string) => { const it = item(type); const hole = unearth(p, it); return { it, hole, take: (id?: string) => p.req('take', { item: it.id, month: game.month }, id) }; };

// il mondo di gennaio si genera una volta; ogni prova parte da una sua copia
const template = join(mkdtempSync(join(tmpdir(), 'dc-')), 'world.db');
beforeAll(() => { path = template; game = open(); game.db.close(); });
beforeEach(() => { clock = START; path = join(mkdtempSync(join(tmpdir(), 'dc-')), 'world.db'); copyFileSync(template, path); game = open(); });
afterEach(async () => { await new Promise<void>(resolve=>setImmediate(resolve)); try { game.db.close(); } catch { /* già chiuso */ }
  if (path && path !== template) rmSync(dirname(path), { recursive: true, force: true });
});
afterAll(() => rmSync(dirname(template), { recursive: true, force: true }));

describe('mappa del mese', () => {
  it('due mesi hanno paesaggi diversi, villaggio identico e reperti sempre riconoscibili', () => {
    const a = generateWorld(1), b = generateWorld(2);
    expect(Buffer.from(generateWorld(1).heights.buffer).equals(Buffer.from(a.heights.buffer))).toBe(true);
    expect(a.paths).not.toEqual(b.paths);
    for (let z = -20; z <= 20; z++) for (let x = -20; x <= 20; x++) if (Math.hypot(x, z) < VILLAGE_R) expect(heightAt(a, x, z)).toBeCloseTo(heightAt(b, x, z), 9);
    expect(COLLIDERS.length).toBeGreaterThan(5);
    const all = game.db.all('SELECT * FROM items');
    for (const f of FINDS) expect(all.reduce((k, i) => k + (i.type === f.key ? 1 : 0), 0), f.key).toBe(f.count);
    const best = DETECTORS.at(-1)!;
    const w = game.world, trees = new TreeIndex(w);
    for (const [k, i] of all.entries()) {
      if(isSunk(findType(i.type))){expect(fishable(w,i.x,i.z)).toBe(true);continue}
      const m = mineralAt(w, i.x, i.z);
      if (!(i.depth < reachOf(i.type, best, m)) || !diggable(w, i.x, i.z, trees)) throw new Error(`fuori portata: ${i.id}`);
      if (k % 60 === 0 && findType(i.type).rarity !== 'junk') expect(findGoodPass(i as any, all as any, best, m), i.id).not.toBeNull();
    }
    // nessuna zona da 100 m resta vuota
    const zones = new Map<number, number>();
    for (const i of all) { const k = Math.floor((i.z + w.half) / (w.half/9)) * 18 + Math.floor((i.x + w.half) / (w.half/9)); zones.set(k, (zones.get(k) ?? 0) + 1); }
    expect(zones.size).toBe(18 * 18);
    expect(Math.min(...zones.values())).toBeGreaterThan(40);
  }, 30000);

  it('mappa intera: ruscelli con ponti, baite, campeggi, aree picnic, e da ogni sentiero si torna al villaggio', () => {
    for (const seed of [3, 11, 27]) {
      const w = generateWorld(seed);
      expect(w.half).toBe(933);
      expect(w.streams.length).toBeGreaterThan(3); expect(w.ponds.length).toBeGreaterThan(8); expect(w.bridges.length).toBeGreaterThan(0);
      for (const k of ['cabin', 'camp', 'picnic']) expect(w.sites.filter((s) => s.kind === k).length).toBeGreaterThan(5);
      const cells = w.walkable.reduce((a, v) => a + v, 0);
      expect(cells / (w.half*2+1) ** 2).toBeGreaterThan(0.95);
      const pts = w.paths.flat(), on = (x: number, z: number) => w.walkable[Math.round(z + w.grid) * w.n + Math.round(x + w.grid)];
      expect(pts.filter((p) => on(p.x, p.z)).length / pts.length).toBeGreaterThan(0.97);
      // sul ponte si cammina, accanto no
      const trees = new TreeIndex(w);
      for (const b of w.bridges) { expect(collide(w, trees, b.x, b.z)).toEqual({ x: b.x, z: b.z }); expect(floorAt(w, b.x, b.z)).toBeGreaterThan(heightAt(w, b.x, b.z) + 0.3); }
    }
  }, 30000);

  it('niente è sepolto sotto case, legna, tende o sassi, e la piastra non ci passa sopra', () => {
    const w = game.world, trees = new TreeIndex(w), all = game.db.all('SELECT * FROM items');
    for (const i of all) if (solidGap(w, trees, i.x, i.z) < BURY_GAP - 1e-6) throw new Error(`troppo vicino a un oggetto: ${i.id}`);
    for (const size of ['duel', 'team'] as const) {
      const a = generateArena(4, size), at = new TreeIndex(a);
      for (const i of bury(a, arenaStock(size), 'g2', 'prova')) expect(solidGap(a, at, i.x, i.z)).toBeGreaterThanOrEqual(BURY_GAP - 1e-6);
    }
    // il tronco su cui ci si siede nei campeggi è un oggetto come gli altri
    const camp = w.sites.find((s) => s.kind === 'camp')!, rock = w.rocks.find((r) => Math.hypot(r.x, r.z) > 60)!, tree = w.trees[0];
    const log = { x: camp.x + Math.sin((camp.turn * Math.PI) / 2) * 0.2, z: camp.z + Math.cos((camp.turn * Math.PI) / 2) * 0.2 };
    for (const o of [log, rock, tree, ...w.sites.filter((s) => s.kind === 'cabin').slice(0, 3)]) {
      expect(solidGap(w, trees, o.x, o.z)).toBeLessThan(0);
      for (let k = 0; k < 16; k++) {
        const c = Math.cos(k * 0.3927), s = Math.sin(k * 0.3927), from = { x: o.x + c * 5, z: o.z + s * 5 };
        if (solidGap(w, trees, from.x, from.z) < 0.2) continue;
        const p = slideCoil(w, trees, from, { x: o.x - c * 5, z: o.z - s * 5 });
        expect(solidGap(w, trees, p.x, p.z)).toBeGreaterThan(COIL_R - 0.02);
      }
    }
  }, 30000);

  it('un pezzo già sepolto sotto un sasso si sposta lì accanto alla riapertura, una volta sola', () => {
    const w = game.world, rock = w.rocks.find((r) => Math.hypot(r.x, r.z) > 60 && diggable(w, r.x + r.s + 1, r.z, new TreeIndex(w)))!, it = item('copper-coin'), before = game.db.all('SELECT * FROM items').length;
    game.db.run('UPDATE items SET x = ?, z = ?, depth = 0.05 WHERE id = ?', rock.x, rock.z, it.id);
    restart();
    const row = () => game.db.get('SELECT * FROM items WHERE id = ?', it.id)!, moved = row();
    expect(solidGap(w, new TreeIndex(w), moved.x, moved.z)).toBeGreaterThanOrEqual(BURY_GAP - 1e-6);
    expect(Math.hypot(moved.x - rock.x, moved.z - rock.z)).toBeLessThan(9);
    expect(game.db.all('SELECT * FROM items')).toHaveLength(before);
    restart();
    expect(row()).toEqual(moved);
    // la piastra tenuta sopra un sasso non legge nulla, nemmeno se sotto ci fosse un pezzo
    const p = new Player('Marta'), read = (x: number, z: number) => {
      p.go(x + 1, z);
      for (let k = 0; k < 60; k++) { if (k === 30) p.inbox = []; clock += 60; game.handle(p.s, { t: 'coil', p: [[x + Math.sin(k / 3) * 0.1, z, 0]] }); }
      return Math.max(...p.got('signal').flatMap((m) => m.r.map((r) => r[1])));
    };
    expect(read(moved.x, moved.z)).toBeGreaterThan(0.1);
    (game as any).main.field.addItem({ ...moved, id: 'sotto', x: rock.x, z: rock.z });
    expect(read(rock.x, rock.z)).toBe(0);
  }, 30000);

  it('le due metà di un’arena offrono lo stesso valore, senza pezzi unici', () => {
    for (const size of ['duel', 'team'] as const) {
      const w = generateArena(9, size), items = bury(w, arenaStock(size), 'g1', 'prova'), sum = (side: number) => items.filter((i) => Math.sign(i.z) === side).reduce((a, i) => a + REWARD[findType(i.type).rarity].points, 0);
      expect(sum(-1)).toBe(sum(1));
      expect(items.some((i) => findType(i.type).rarity === 'unique')).toBe(false);
      for (const [x, z] of [[10, 20], [-31, 44], [5, 50]]) expect(heightAt(w, x, z)).toBeCloseTo(heightAt(w, -x, -z), 4);
    }
  });

  it('al primo del mese cambia una volta sola, anche a server vuoto, e lo storico resta', () => {
    const p = new Player('Marta');
    const coin = dig(p, 'copper-coin');
    coin.take();
    const old = item('three-swallows');
    game.leave(p.s);
    clock = Date.UTC(2027, 0, 31, 23, 30); game.tick();
    expect(game.month).toBe('2027-01');
    expect(game.db.all('SELECT * FROM worlds')).toHaveLength(2);
    clock = Date.UTC(2027, 1, 1, 0, 0, 5); game.tick(); game.tick(); restart();
    expect(game.month).toBe('2027-02');
    expect(game.db.all("SELECT * FROM events WHERE kind = 'month' AND month = '2027-02'")).toHaveLength(1);
    expect(game.db.all('SELECT * FROM worlds WHERE closed_at IS NULL')).toHaveLength(1);
    p.join();
    const b = p.req('boards').data;
    expect(b.monthly[0].points).toBe(0);
    expect(b.total[0].points).toBe(REWARD.common.points);
    expect(p.req('take', { item: old.id, month: '2027-01' }).err).toBe('oldMonth');
    // venduto il mese dopo: denaro sì, punti no
    p.visit('tools');
    expect(p.req('sell', { items: [coin.it.id] }).ok).toBe(true);
    expect(p.req('boards').data.monthly[0].points).toBe(0);
    expect(p.req('boards').data.total[0].points).toBe(REWARD.common.points);
    expect(p.profile.money).toBe(6 + 10 + 1500);
    expect(p.profile.wear).toContain('gold');
    expect(p.req('seasons').data.winners[0]).toMatchObject({name:p.name,rank:1,month:'2027-01'});
  }, 30000);
});

describe('reset della mappa', () => {
  it('\\reset rifà la mappa senza cambiare stagione: piazza identica, personaggi intatti, niente premi', () => {
    const p = new Player('Marta'); p.join(true);
    const coin = dig(p, 'copper-coin'); coin.take();
    const before = p.profile, seed = game.world.seed, count = game.db.get('SELECT count(*) AS n FROM items')!.n, month = game.month;
    expect(p.req('chat', { text: '\\reset' }).ok).toBe(true);
    expect(game.month).toBe(month);
    expect(game.world.seed).not.toBe(seed);
    expect(p.got('reset').at(-1)).toMatchObject({ holes: 0, square: true, pieces: count });
    expect(p.profile).toMatchObject({ money: before.money, xp: before.xp, points: before.points });
    expect(game.db.get('SELECT owner, sold_at FROM items WHERE id = ?', coin.it.id)).toMatchObject({ owner: p.s.player, sold_at: null });
    expect(game.db.all('SELECT * FROM podium')).toHaveLength(0);
    dig(p, 'copper-coin').take(); expect(p.profile.points).toBe(before.points + REWARD.common.points);
    const now = game.world.seed; restart(); p.join();
    expect(game.world.seed).toBe(now); expect(game.month).toBe(month);
    p.join(true); expect(p.req('chat', { text: '\\reset' }).ok).toBe(true);
    const stranger = new Player('Ugo'); expect(stranger.req('chat', { text: '\\reset' }).err).toBe('command');
  }, 30000);
});

describe('azzeramento totale', () => {
  it('\\hreset riporta tutti al livello 1: via Club, guerre, monete, oggetti e bot; restano nome e aspetto', () => {
    const p = new Player('Marta'); p.join(true);
    const q = new Player('Ugo'), id = p.s.player, seed = game.world.seed;
    dig(p, 'copper-coin').take(); p.req('chat', { text: '\\soldi' }); p.req('chat', { text: '\\tutti 9' }); p.req('chat', { text: '\\tenuta minatore 7' });
    game.db.run('UPDATE players SET xp = 90000 WHERE id = ?', id);
    game.db.run('UPDATE players SET batteries = 3 WHERE id = ?', q.s.player);
    p.visit('club'); expect(p.req('clubCreate', { name: 'I Tassi', open: true }).ok).toBe(true);
    q.visit('club'); expect(q.req('clubCreate', { name: 'Le Talpe', open: true }).ok).toBe(true);
    expect(p.req('warDeclare', { club: game.clubOf(q.s.player)!.id }).ok).toBe(true);
    p.req('chat', { text: '\\testaserver' }); for (let i = 0; i < 8; i++) { clock += 300; game.bots.step(); }
    expect(game.db.get('SELECT count(*) AS n FROM players WHERE bot = 1')!.n).toBeGreaterThan(3);
    expect(q.req('chat', { text: '\\hreset' }).err).toBe('command');
    expect(p.req('chat', { text: '\\hreset' }).ok).toBe(true);
    expect(game.world.seed).not.toBe(seed);
    for (const o of [p, q]) {
      expect(o.got('wiped')).toHaveLength(1);
      expect(o.profile).toMatchObject({ name: o.name, money: 0, xp: 0, batteries: 0, club: null });
      expect(o.s.view).toMatchObject({ level: 1, club: null, detector: DETECTORS[0].key });
    }
    expect(game.db.all('SELECT name FROM players ORDER BY name').map((r) => r.name)).toEqual(['Marta', 'Ugo']);
    for (const t of ['clubs', 'members', 'wars', 'finds', 'upgrades', 'holes', 'ratings']) expect(game.db.get(`SELECT count(*) AS n FROM ${t}`)!.n, t).toBe(0);
    expect(game.bots.running).toBe(false);
    // si rigioca subito, anche dopo un riavvio
    dig(p, 'copper-coin').take(); expect(p.profile.xp).toBeGreaterThan(0);
    p.visit('club'); expect(p.req('clubCreate', { name: 'I Tassi', open: true }).ok).toBe(true);
    const now = game.world.seed; restart(); p.join(); expect(game.world.seed).toBe(now); expect(p.profile.xp).toBeGreaterThan(0);
  }, 30000);
  it('i giocatori di prova giocano da 2 a 12 ore al giorno, e a ogni ora c’è qualcuno', () => {
    const all = Array.from({ length: BOTS }, (_, i) => persona(i));
    for (const p of all) { expect(p.hours).toBeGreaterThanOrEqual(2); expect(p.hours).toBeLessThanOrEqual(12); }
    expect(new Set(all.map((p) => p.kind.key)).size).toBe(8);
    for (let h = 0; h < 24; h++) expect(all.filter((p) => timeLeft(p, h * 60) > 0).length).toBeGreaterThan(5);
  });
});

describe('scavo e recupero', () => {
  it('il pezzo finisce nella zolla: il pinpointer risponde lì e in un posto solo', () => {
    const p = new Player('Marta');
    const it0 = [...game.main.field.items.values()].find(i => i.type === 'copper-coin' &&
      game.main.field.around(i.x,i.z).every(o => i.id === o.id || Math.hypot(i.x-o.x,i.z-o.z) > 1))!;
    p.go(it0.x + 1, it0.z);
    let hole = 0;
    while (game.db.get('SELECT state FROM items WHERE id = ?', it0.id)!.state === 'buried') hole = p.req('dig', { x: it0.x, z: it0.z }).data.hole;
    const h = p.got('hole').at(-1)!.hole;
    p.s.view.tool = 'pinpointer';
    const probe = (x: number, z: number, y: number) => { game.handle(p.s, { t: 'probe', x, y, z }); return p.got('pin').at(-1)!.v; };
    expect(probe(h.clod.x, h.clod.z, 0.05)).toBeGreaterThan(0.8);
    expect(probe(it0.x, it0.z, -0.5)).toBe(0);
    expect(h.seen).toHaveLength(0);
    p.req('sift', { hole });
    expect(p.got('hole').at(-1)!.hole.seen.map((s) => s.id)).toEqual([it0.id]);
  });

  it('due richieste sulla stessa fibula: un solo pezzo, un solo annuncio, un solo fascio', () => {
    const a = new Player('Marta'), b = new Player('Ugo'), c = new Player('Osservatrice');
    const f = dig(a, 'three-swallows');
    b.go(f.it.x, f.it.z + 1);
    expect(f.take('same').ok).toBe(true);
    expect(b.req('take', { item: f.it.id, month: game.month }).err).toBe('taken');
    // la conferma si è persa e il server riparte: la stessa richiesta dà la stessa risposta
    restart(); a.join();
    expect(f.take('same')).toMatchObject({ ok: true, data: { type: 'three-swallows' } });
    for (const p of [a, b, c]) { expect(p.finds('three-swallows')).toHaveLength(1); expect(p.got('beam')).toHaveLength(1); }
    expect(a.profile.xp).toBe(REWARD.unique.xp + (weeklyRare?.xp??0));
    expect(b.profile.xp).toBe(0);
    expect(game.db.all('SELECT * FROM finds')).toHaveLength(1);
  });

  it('la moneta comune si annuncia senza fascio di luce; i rottami non si annunciano', () => {
    const a = new Player('Marta'), b = new Player('Ugo');
    dig(a, 'copper-coin').take();
    expect(b.finds('copper-coin')).toHaveLength(1);
    dig(a, 'iron-nail').take();
    expect(b.finds('iron-nail')).toHaveLength(0);
    expect(b.got('beam')).toHaveLength(0);
  });

  it('vendita, acquisto e riavvio: la fibula resta nello storico e non torna nel terreno', () => {
    const p = new Player('Marta'), f = dig(p, 'three-swallows');
    f.take();
    p.visit('tools');
    expect(p.req('sell', { items: [f.it.id] }, 'v').ok).toBe(true);
    p.req('sell', { items: [f.it.id] }, 'v');
    expect(p.req('sell', { items: [f.it.id] }).err).toBe('notYours');
    expect(p.req('buyTool', { key: 'gufo' }).ok).toBe(true);
    restart(); p.join();
    expect(p.profile.money).toBe(1500 - 650 + (weeklyRare?.coins??0) + AWARDS('first', 'unique', 'level5', 'earned'));
    expect(p.profile.equipped.detector).toBe('grillo');
    expect(p.profile.bagUsed).toBe(1);
    expect(p.req('equip', { key: 'gufo' }).ok).toBe(true);
    expect(p.profile.equipped.detector).toBe('gufo');
    expect(p.req('bag').data).toHaveLength(0);
    expect(p.req('myFinds').data[0]).toMatchObject({ type: 'three-swallows', sold: true });
    expect(game.db.all("SELECT id FROM items WHERE type='three-swallows' AND state <> 'taken'")).toHaveLength(0);
    expect(p.req('ledger').data.types.find((t: any) => t.type === 'three-swallows').total).toBe(1);
  });

  it('chi lascia la buca aperta la ritrova; un altro la ricopre e il pezzo torna sottoterra', () => {
    const a = new Player('Marta'), b = new Player('Ugo');
    const f = dig(a, 'silver-coin');
    game.leave(a.s); restart(); b.join();
    expect(b.got('welcome').at(-1)!.holes).toHaveLength(1);
    b.go(f.it.x + 1, f.it.z);
    expect(b.req('cover', { hole: f.hole }).ok).toBe(true);
    const again = game.db.get('SELECT * FROM items WHERE id = ?', f.it.id)!;
    expect(again.state).toBe('buried');
    expect(b.req('take', { item: f.it.id, month: game.month }).err).toBe('notSeen');
    unearth(b, again);
    expect(b.req('take', { item: f.it.id, month: game.month }).ok).toBe(true);
  });

  it('la chiazza dura quanto resta anche dopo un riavvio, e un nuovo scavo la sostituisce', () => {
    restart(() => 8 * MIN);
    const p = new Player('Marta'), a = dig(p, 'copper-coin'), first = a.hole;
    p.req('cover', { hole: first });
    clock += 3 * MIN; restart(() => 8 * MIN); p.join();
    const left = p.got('welcome').at(-1)!.holes[0].fade!.left;
    expect(left / MIN).toBeGreaterThan(4.8); expect(left / MIN).toBeLessThan(5.01);
    p.go(a.it.x + 1, a.it.z);
    const again = game.db.get('SELECT * FROM items WHERE id = ?', a.it.id)!;
    const second = p.req('dig', { x: again.x, z: again.z }).data.hole;
    expect(second).not.toBe(first);
    clock += 10 * MIN; game.tick();
    const g = new Player('Ugo');
    expect(g.got('welcome')[0].holes).toMatchObject([{ id: second, open: true }]);
  });

  it('non si scava nel villaggio né da lontano', () => {
    const p = new Player('Marta').go(0, -4);
    expect(p.req('dig', { x: 0, z: -5 }).err).toBe('noDigVillage');
    expect(p.req('dig', { x: 60, z: 60 }).err).toBe('far');
  });
});

describe('meteo e torcia', () => {
  it('chi entra vede ora e meteo degli altri, e il cambio arriva a tutti insieme', () => {
    const a = new Player('Marta'), b = new Player('Ugo');
    expect(b.got('welcome')[0].sky.weather).toBe(a.got('welcome')[0].sky.weather);
    expect(gameHour(b.got('welcome')[0].sky.now)).toBeCloseTo(gameHour(clock), 5);
    clock += 15 * MIN; game.tick();
    expect(a.got('sky')).toEqual(b.got('sky'));
    expect(a.got('sky').length).toBe(1);
    const w = game.currentWeather;
    restart(); a.join();
    expect(a.got('welcome').at(-1)!.sky.weather).toBe(w);
  });

  it('la batteria cala solo a torcia accesa e il cambio ne consuma una', () => {
    const p = new Player('Marta').visit('tools');
    expect(p.profile).toMatchObject({ charge: 1, batteries: 0 });
    clock += 5 * MIN; game.tick();
    expect(p.profile.charge).toBe(1);
    expect(p.req('buyBattery').err).toBe('money');
    game.db.run('UPDATE players SET money = 12');
    p.req('buyBattery'); p.req('buyBattery');
    expect(p.profile).toMatchObject({ money: 2, batteries: 2 });
    const cells = p.profile.batteryIds;
    expect(new Set(cells).size).toBe(3);
    p.req('torch', { on: true });
    clock += (BATTERY_MINUTES + 1) * MIN; game.tick();
    expect(p.req('battery').err).toBe('charged');
    game.db.run('UPDATE players SET charge=0.01 WHERE id=?', p.s.player);
    expect(p.req('battery').err).toBe('charged');
    expect(p.profile).toMatchObject({ charge: 0.01, batteries: 1 });
    game.db.run('UPDATE players SET charge=1 WHERE id=?', p.s.player);
    // la scorta entra da sola: la luce resta accesa finché ce n'è
    expect(p.profile).toMatchObject({ charge: 1, torch: true, batteries: 1 });
    expect(p.profile.batteryIds).toEqual(cells.slice(1));
    clock += (BATTERY_MINUTES + 1) * MIN; game.tick(); clock += (BATTERY_MINUTES + 1) * MIN; game.tick();
    expect(p.profile).toMatchObject({ charge: 0, torch: false, batteries: 0 });
    expect(p.req('torch', { on: true }).err).toBe('flat');
    game.db.run('UPDATE players SET batteries = 2');
    p.req('battery');
    expect(p.profile).toMatchObject({ charge: 1, batteries: 1 });
  });
});

describe('emporio e comunità', () => {
  it('il berretto si paga una volta, si indossa e lo vedono tutti', () => {
    const p = new Player('Marta').visit('wear');
    game.db.run('UPDATE players SET money = 30');
    const outfit = { ...p.profile.outfit, hat: { key: 'beanie', color: 2 } };
    expect(p.req('dress', { outfit }).err).toBe('notYours');
    expect(p.req('buyWear', { keys: ['field-jacket'], outfit }).err).toBe('money');
    expect(p.profile.money).toBe(30);
    p.req('buyWear', { keys: ['beanie'], outfit }, 'b'); p.req('buyWear', { keys: ['beanie'], outfit }, 'b');
    expect(p.profile.money).toBe(18);
    const seen = game.playersMessage() as any;
    expect(seen.list[0].outfit.hat).toEqual({ key: 'beanie', color: 2 });
    expect(p.go(60,60).req('dress', { outfit }).err).toBe('notHere');
    expect(p.visit('wear').req('dress', { outfit }).ok).toBe(true);
  });

  it('una tenuta chiede il livello, si potenzia dal fabbro e il suo grado lo vedono tutti', () => {
    const p = new Player('Brando').visit('wear'), key = 'armour-iron-top', outfit = { ...p.profile.outfit, top: { key, color: 3 } };
    game.db.run('UPDATE players SET money = 1000');
    expect(p.req('buyWear', { keys: [key], outfit }).err).toBe('wearLevel');
    game.db.run('UPDATE players SET xp = 160');
    expect(p.req('buyWear', { keys: [key], outfit }).ok).toBe(true);
    expect(p.visit('smith').req('upgrade', { key, level: 0 }).ok).toBe(true);
    expect((game.playersMessage() as any).list[0].outfit.top).toEqual({ key, color: 3, plus: 1 });
    expect(p.profile.outfit.top).toEqual({ key, color: 3, plus: 1 });
    expect(p.req('upgrade', { key: 'tee', level: 0 }).err).toBe('bad');
  });

  it('un adesivo si paga una volta e si attacca solo nei punti dello zaino', () => {
    const p = new Player('Marta').visit('wear');
    game.db.run('UPDATE players SET money = 100');
    const fox = { key: 'sticker-fox', color: 0 }, on = (o: object) => ({ ...p.profile.outfit, ...o });
    expect(p.req('buyWear', { keys: ['sticker-fox'], outfit: on({ backC: fox, lid: fox }) }).ok).toBe(true);
    expect(p.profile.money).toBe(30);
    expect(p.profile.outfit).toMatchObject({ backC: fox, lid: fox });
    for (const slot of ['hat', 'sticker', 'altrove']) expect(p.req('dress', { outfit: on({ [slot]: fox }) }).err).toBe('bad');
  });

  it('accessi, chat e Club aperti o con approvazione', () => {
    const a = new Player('Marta'), b = new Player('Ugo'), c = new Player('Pia');
    expect(a.got('log').some((m) => m.entry.kind === 'join' && m.entry.name === 'Ugo')).toBe(true);
    b.req('chat', { text: 'Ciao a tutti' });
    expect(a.got('log').some((m) => m.entry.kind === 'chat' && m.entry.text === 'Ciao a tutti')).toBe(true);
    for (const p of [a, b, c]) p.visit('club');
    expect(a.req('clubCreate', { name: 'Le Talpe', open: false }).ok).toBe(true);
    expect(b.req('clubCreate', { name: 'I Lombrichi', open: true }).ok).toBe(true);
    const id = (name: string) => c.req('clubs').data.find((x: any) => x.name === name).id;
    expect(c.req('clubJoin', { club: id('Le Talpe') }).data.member).toBe(false);
    expect(c.profile.club).toBeNull();
    expect(b.req('clubAnswer', { player: c.s.player, accept: true }).err).toBe('noRequest');
    expect(a.req('clubAnswer', { player: c.s.player, accept: true }).ok).toBe(true);
    expect(c.profile.club!.name).toBe('Le Talpe');
    c.req('clubLeave');
    expect(c.req('clubJoin', { club: id('I Lombrichi') }).data.member).toBe(true);
    expect(c.req('boards').data.total.find((r: any) => r.me).name).toBe('Pia');
  });

  it('nomi unici e nessun salto di posizione', () => {
    const a = new Player('Marta');
    const seen: ServerMessage[] = [];
    expect(game.hello({ t: 'hello', token: 'y'.repeat(40), name: 'marta', body: { skin: 0, build: 0, hair: 0 } }, { send: (m) => { seen.push(m); }, close: () => {} })).toBeNull();
    expect(seen[0]).toEqual({ t: 'needName', reason: 'nameTaken' });
    clock += 100;
    game.handle(a.s, { t: 'move', x: 40, z: 40, yaw: 0, tool: 'detector' });
    expect(a.got('place')).toHaveLength(1);
  });
});

describe('Dungeon', () => {
  const door = (p: Player) => p.go(PLACES.dungeon.x + 1, PLACES.dungeon.z);
  const team = (n: number, tag: string) => Array.from({ length: n }, (_, i) => door(new Player(`${tag}${i + 1}`)));
  const tick = (ms = 1000) => { clock += ms; game.tick(); };
  const match = (p: Player) => p.got('match').at(-1)!.match;
  const ready = (list: Player[]) => { for (const p of list) game.handle(p.s, { t: 'ready', area: p.s.area.key }); };
  const begin = (list: Player[]) => { ready(list); tick(5000); };
  const mmr = (p: Player, mode: string, v?: number, games = 9): number => {
    if (v !== undefined) game.db.run('INSERT INTO ratings VALUES (?, ?, ?, ?, 0, 0, 0) ON CONFLICT DO UPDATE SET mmr = excluded.mmr, games = excluded.games', p.s.player, mode, v, games);
    return game.db.get('SELECT mmr FROM ratings WHERE player = ? AND mode = ?', p.s.player, mode)?.mmr ?? NaN;
  };
  /** Recupera un pezzo buono dell'arena; `last` si ferma con il pezzo esposto. */
  const grab = (p: Player, stop = false, rarity = 'common'): string => {
    const f = p.s.area.field, it = [...f.items.values()].find((i) => i.state === 'buried' && findType(i.type).rarity === rarity)!;
    p.go(it.x + 1, it.z);
    let hole = 0;
    while (f.items.get(it.id)!.state === 'buried') { const r = p.req('dig', { x: it.x, z: it.z }); expect(r.ok, r.err).toBe(true); hole = r.data.hole; }
    p.req('sift', { hole });
    if (!stop) expect(p.req('take', { item: it.id, month: '' }).ok).toBe(true);
    return it.id;
  };
  const clubs = (size = 2) => {
    const a = team(size, 'Alfa'), b = team(size, 'Beta');
    for (const [l, name] of [[a, 'Le Talpe'], [b, 'I Lombrichi']] as const) {
      for (const p of l) p.visit('club');
      expect(l[0].req('clubCreate', { name, open: true }).ok).toBe(true);
      for (const p of l.slice(1)) expect(p.req('clubJoin', { club: l[0].profile.club!.id }).ok).toBe(true);
      for (const p of l) door(p);
    }
    return { a, b };
  };
  const wars = (p: Player) => p.req('dungeon').data.wars;
  const rating = (p: Player) => game.db.get('SELECT rating FROM clubs WHERE id = ?', p.profile.club!.id)!.rating;
  const war = (a: Player[], b: Player[]) => {
    expect(a[0].req('warDeclare', { club: b[0].profile.club!.id }).ok).toBe(true);
    const id = wars(b[0])[0].id;
    expect(b[0].req('warAnswer', { war: id, accept: true }).ok).toBe(true);
    for (const l of [a, b]) expect(l[0].req('warLine', { war: id, players: l.map((p) => p.s.player) }).ok).toBe(true);
    return id;
  };

  it('una sfida rifiutata si chiude senza vittoria né teletrasporto', () => {
    const { a, b } = clubs();
    expect(a[1].req('warDeclare', { club: b[0].profile.club!.id }).err).toBe('notLeader');
    a[0].req('warDeclare', { club: b[0].profile.club!.id });
    expect(b[0].got('dungeon').some((m) => m.note === 'warSent' && m.club === 'Le Talpe')).toBe(true);
    const [w] = wars(b[0]);
    expect(w).toMatchObject({ state: 'sent', mine: 1 });
    b[0].req('warAnswer', { war: w.id, accept: false });
    expect(wars(a[0])).toHaveLength(0);
    expect(rating(a[0])).toBe(1000);
    expect(a[0].s.area).toBe(game.main);
    expect(game.db.all('SELECT * FROM matches')).toHaveLength(0);
  });

  it('se manca un partecipante lo si vede, e il tempo parte solo quando tutti hanno caricato', () => {
    const { a, b } = clubs(), id = war(a, b);
    game.leave(b[1].s);
    expect(a[0].req('warReady', { war: id }).err).toBe('warMissing');
    expect(wars(a[0])[0].sides[1].line.map((p: any) => p.ready)).toEqual([true, false]);
    // basta essere collegati: al portone non serve andare
    b[1].join(); b[1].go(60, 60);
    expect(a[0].req('warReady', { war: id }).ok).toBe(true);
    expect(a[0].s.area).toBe(game.main);
    expect(b[0].req('warReady', { war: id }).ok).toBe(true);
    const all = [...a, ...b];
    expect(new Set(all.map((p) => p.s.area.key)).size).toBe(1);
    ready(all.slice(0, 3)); tick(20000);
    expect(match(a[0])).toMatchObject({ state: 'loading', endsAt: 0 });
    expect(match(a[0])!.mates.filter((m) => !m.ready).map((m) => m.name)).toEqual(['Beta2']);
    expect(a[0].req('dig', { x: a[0].s.view.x, z: a[0].s.view.z + 1 }).err).toBe('notStarted');
    ready([b[1]]);
    expect(match(a[0])).toMatchObject({ state: 'countdown' });
    tick(5000);
    expect(match(b[1])).toMatchObject({ state: 'playing' });
    expect(match(b[1])!.endsAt - match(b[1])!.startsAt).toBe(15 * MIN);
  });

  it('la guerra cambia solo il rango dei Club; la Ranked 5v5 solo quello personale', () => {
    const { a, b } = clubs(5), id = war(a, b), before = a[0].req('boards').data.total;
    a[0].req('warReady', { war: id }); b[0].req('warReady', { war: id });
    begin([...a, ...b]);
    const left = game.db.get("SELECT count(*) AS n FROM items WHERE state <> 'taken'")!.n;
    grab(a[1]);
    expect(match(b[0])!.score).toEqual([{ points: 5, count: 1 }, { points: 0, count: 0 }]);
    expect(a[2].s.view).toMatchObject({ badge: null, clubRank: { tier: 'silver', div: 4 } });
    tick(15 * MIN);
    expect(match(a[0])!.result).toMatchObject({ winner: 0, delta: [20, -20], best: { player: 'Alfa2', points: 5 } });
    expect([rating(a[0]), rating(b[0])]).toEqual([1020, 980]);
    expect(game.db.all('SELECT * FROM ratings')).toHaveLength(0);
    // nulla passa alla caccia del mese
    expect(a[1].req('bag').data).toHaveLength(0);
    expect(a[0].req('boards').data.total).toEqual(before);
    expect(game.db.get("SELECT count(*) AS n FROM items WHERE state <> 'taken'")!.n).toBe(left);
    tick(60000);
    expect(a[0].s.area).toBe(game.main);
    expect(Math.hypot(a[0].s.view.x - PLACES.dungeon.x, a[0].s.view.z - PLACES.dungeon.z)).toBeLessThan(4);

    // gli stessi cinque perdono una Ranked: il Club non si muove
    for (const p of [...a, ...b]) { door(p); expect(p.req('queue', { mode: 'r5' }).ok).toBe(true); }
    tick();
    const m = game.dungeon.matchOf(a[0].s.player)!;
    expect(m.mode).toBe('r5');
    begin([...a, ...b]); grab([...a, ...b].find((p) => m.mates.get(p.s.player)!.side === 1)!);
    tick(15 * MIN);
    expect(game.db.all("SELECT * FROM ratings WHERE mode = 'r5'")).toHaveLength(10);
    expect(game.db.all('SELECT * FROM ratings')).toHaveLength(10);
    expect([rating(a[0]), rating(b[0])]).toEqual([1020, 980]);
  });

  it('rivincere contro lo stesso Club in pochi giorni vale sempre meno', () => {
    const { a, b } = clubs(1), gains: number[] = [];
    for (let k = 0; k < 3; k++) {
      const was = rating(a[0]), id = war(a, b);
      a[0].req('warReady', { war: id }); b[0].req('warReady', { war: id });
      begin([a[0], b[0]]); grab(a[0]); tick(15 * MIN); gains.push(rating(a[0]) - was); tick(60000); door(a[0]); door(b[0]);
    }
    expect(gains[0]).toBeGreaterThan(gains[1]); expect(gains[1]).toBeGreaterThan(gains[2]); expect(gains[2]).toBeGreaterThan(0);
    expect(a[0].req('boards').data.clubs[0]).toMatchObject({ name: 'Le Talpe', wars: 3, rank: 1 });
  });

  it('senza Club si gioca in coda, e il risultato si conta una volta sola', () => {
    const [a, b] = team(2, 'Solo');
    expect(a.go(60, 60).req('queue', { mode: 'r1' }).err).toBe('notDungeon');
    door(a); a.req('queue', { mode: 'r1' }); tick();
    expect(a.s.area).toBe(game.main);
    b.req('queue', { mode: 'r1' }); tick();
    expect(a.s.area).toBe(b.s.area);
    expect(a.s.view.badge).toEqual({ mode: 'r1', rank: null });
    begin([a, b]); grab(a);
    tick(15 * MIN); tick(); tick();
    expect(mmr(a, 'r1')).toBeGreaterThan(1000); expect(mmr(b, 'r1')).toBeLessThan(1000);
    expect(a.profile.ranks.r1).toMatchObject({ games: 1, wins: 1, rank: null });
    expect(a.profile.ranks.r5.games).toBe(0);
    // la stima numerica non esce mai dal server
    expect(JSON.stringify(a.inbox)).not.toMatch(/mmr/i);
    expect(a.got('achievement').map((m) => m.key)).toContain('ranked');
    expect(a.req('dungeon').data.history[0]).toMatchObject({ result: 'won', points: [5, 0] });
  });

  it('chi esce dalla coda o si allontana dal portone non viene chiamato', () => {
    const [a, b, c] = team(3, 'Solo');
    a.req('queue', { mode: 'r1' }); a.go(40, 40); tick();
    expect(a.got('dungeon').some((m) => m.note === 'queueLeft')).toBe(true);
    b.req('queue', { mode: 'r1' }); b.req('unqueue'); c.req('queue', { mode: 'r1' }); tick();
    expect(game.dungeon.matches.size).toBe(0);
  });

  it('un’esperta dei duelli entra nel piazzamento a squadre e conserva il rango del duello', () => {
    const p = team(10, 'G');
    mmr(p[0], 'r1', 1850);
    for (const x of p) x.req('queue', { mode: 'r5' });
    tick();
    expect(p[0].s.view.badge).toEqual({ mode: 'r5', rank: null });
    begin(p); grab(p[0]); tick(15 * MIN);
    expect(p[0].profile.ranks.r5).toMatchObject({ rank: null, games: 1 });
    expect(p[0].profile.ranks.r1.rank).toEqual({ tier: 'diamond', div: 3 });
    expect(mmr(p[0], 'r1')).toBe(1850);
  });

  it('due esperti e otto principianti: un esperto per parte; nei duelli il più vicino, entro un limite', () => {
    const q = (list: number[], since = 0) => list.map((mmr, i) => ({ id: i, mmr, since }));
    for (const list of [[1900, 1850, 800, 820, 790, 810, 805, 795, 815, 800], [800, 1900, 805, 790, 1900, 800, 800, 795, 810, 820]]) {
      const [x, y] = splitTeams(gatherTen(q(list))!);
      expect(x).toHaveLength(5); expect(y).toHaveLength(5);
      expect(x.filter((p) => p.mmr > 1500)).toHaveLength(1); expect(y.filter((p) => p.mmr > 1500)).toHaveLength(1);
    }
    expect(gatherTen(q([1, 2, 3]))).toBeNull();
    expect(pairUp(q([1000, 1090, 1500, 1540]), 0)!.map((p) => p.mmr)).toEqual([1500, 1540]);
    expect(pairUp(q([1000, 1300]), 0)).toBeNull();
    expect(pairUp(q([1000, 1300]), 30000)).not.toBeNull();
    expect(pairUp(q([800, 1900]), 3600_000)).toBeNull();
  });

  it('allo scadere un pezzo conteso va a uno solo, e dopo lo zero a nessuno', () => {
    const [a, b] = team(2, 'Solo');
    for (const p of [a, b]) p.req('queue', { mode: 'r1' });
    tick(); begin([a, b]);
    const id = grab(a, true), late = grab(a, true), end = match(a)!.endsAt;
    const it1 = a.s.area.field.items.get(id)!;
    clock = end - 2500; a.go(it1.x + 1, it1.z); b.go(it1.x, it1.z + 1);
    expect(a.req('take', { item: id, month: '' }).ok).toBe(true);
    expect(b.req('take', { item: id, month: '' }).err).toBe('taken');
    clock = end - 1000; const it2 = a.s.area.field.items.get(late)!; a.go(it2.x + 1, it2.z);
    expect(a.req('take', { item: late, month: '' }).err).toBe('timeUp'); // la richiesta arriva esattamente allo zero
    game.tick();
    expect(match(a)!.score).toEqual([a, b].map((p) => ({ points: p === a ? 5 : 0, count: p === a ? 1 : 0 })).sort((x) => (match(a)!.mine === 0 ? (x.count ? -1 : 1) : x.count ? 1 : -1)));
    expect(game.db.all('SELECT * FROM match_finds')).toHaveLength(1);
    expect(game.db.all('SELECT * FROM finds')).toHaveLength(0);
  });

  it('vince il valore, poi il numero di pezzi', () => {
    expect(winnerOf({ points: 80, count: 4 }, { points: 75, count: 6 })).toBe(0);
    expect(winnerOf({ points: 80, count: 4 }, { points: 80, count: 6 })).toBe(1);
    expect(winnerOf({ points: 80, count: 4 }, { points: 80, count: 4 })).toBe(-1);
  });

  it('da Oro I a Platino IV: chi è in città vede subito il nuovo rango', () => {
    const [a, b] = team(2, 'Solo'), c = new Player('Osservatrice');
    mmr(a, 'r1', 1390); mmr(b, 'r1', 1390);
    expect(rankOf(1390)).toEqual({ tier: 'gold', div: 1 });
    for (const p of [a, b]) p.req('queue', { mode: 'r1' });
    tick(); begin([a, b]); grab(a); tick(15 * MIN);
    expect(match(a)!.result).toMatchObject({ before: { tier: 'gold', div: 1 }, after: { tier: 'platinum', div: 4 } });
    a.req('matchQuit'); b.req('matchQuit');
    game.sendPlayers();
    expect(c.got('players').at(-1)!.list.find((v) => v.name === 'Solo1')!.badge).toEqual({ mode: 'r1', rank: { tier: 'platinum', div: 4 } });
    a.req('showRank', { mode: 'r5' });
    expect(a.s.view.badge).toBeNull();
    expect(game.dungeon.matches.size).toBe(0);
  });

  it('chi cade rientra nella stessa gara; chi abbandona la perde; un riavvio la annulla', () => {
    const [a, b] = team(2, 'Solo');
    const both = () => { for (const p of [a, b]) { door(p); p.req('queue', { mode: 'r1' }); } tick(); begin([a, b]); };
    both();
    const area = a.s.area;
    game.leave(a.s); a.join();
    expect(a.s.area).toBe(area);
    a.req('matchQuit');
    expect(match(b)!.result!.winner).toBe(match(b)!.mine);
    b.req('matchQuit'); both();
    const was = mmr(b, 'r1');
    restart(); a.join(); b.join(); tick(20 * MIN);
    expect(a.s.area).toBe(game.main);
    expect(mmr(b, 'r1')).toBe(was);
    expect(game.db.get('SELECT state FROM matches ORDER BY id DESC LIMIT 1')!.state).toBe('cancelled');
  });

  it('gradi nel Club: il responsabile nomina un vice, che accoglie e allontana i membri', () => {
    const { a } = clubs(3), id = a[0].profile.club!.id;
    expect(a[1].req('clubRole', { player: a[2].s.player, role: 'vice' }).err).toBe('notLeader');
    expect(a[0].req('clubRole', { player: a[1].s.player, role: 'vice' }).ok).toBe(true);
    expect(a[1].req('clubRemove', { player: a[0].s.player }).err).toBe('notLeader');
    expect(a[1].req('clubRemove', { player: a[2].s.player }).ok).toBe(true);
    expect(a[2].profile.club).toBeNull();
    a[0].req('clubLeave');
    expect(a[1].profile.club).toMatchObject({ id, leader: true, vice: false });
  });
});

describe('traguardi, account e modalità god', () => {
  it('un traguardo si sblocca una volta sola e paga le sue monete', () => {
    const p = new Player('Marta');
    dig(p, 'copper-coin').take(); dig(p, 'copper-coin').take();
    expect(p.got('achievement').filter((m) => m.key === 'first')).toHaveLength(1);
    const list = p.req('achievements').data;
    expect(list.find((x: any) => x.key === 'good25')).toMatchObject({ have: 2, at: null });
    expect(p.profile.money).toBe(game.db.all('SELECT key FROM achievements').reduce((a, r) => a + AWARDS(r.key), 0));
  });

  it('il personaggio del browser passa all’account e prende il nome utente', () => {
    const hello = (token: string, account: any, name?: string) => { const seen: ServerMessage[] = []; const s = game.hello({ t: 'hello', token: token.padEnd(40, '#'), name, body: { skin: 1, build: 1, hair: 1 } }, { send: (m) => { seen.push(m); }, close: () => {} }, account); return { s, seen }; };
    const guest = new Player('Marta', 'a'.padEnd(40, '#')), rival = new Player('Marta_99');
    const id = guest.s.player;
    const linked = hello('a', { uid: 'U1', name: 'marta_99' });
    expect(linked.s!.player).toBe(id);
    expect(game.profile(id)).toMatchObject({ name: 'marta_99', account: true });
    expect(rival.profile.name).toBe('Marta_99 2');
    // da un altro computer basta l'account; senza account il personaggio resta chiuso
    expect(hello('altrove', { uid: 'U1', name: 'marta_99' }).s!.player).toBe(id);
    expect(hello('a', null).seen[0]).toMatchObject({ t: 'needName', reason: 'signIn' });
    // un secondo account sullo stesso browser ha un personaggio suo
    expect(hello('a', { uid: 'U2', name: 'Ugo_1' }).s!.player).not.toBe(id);
  });

  it('un profilo ha tre personaggi: si creano, si scelgono e si cancellano senza toccare gli altri', () => {
    const U = { uid: 'U3', name: 'Ivo_3' }, key = 'c'.padEnd(40, '#'), body = { skin: 1, build: 1, hair: 1 };
    const link = () => { const seen: any[] = []; return { seen, send: (m: ServerMessage) => { seen.push(structuredClone(m)); }, close: () => {} }; };
    const enter = (slot: number, name?: string, account: any = U) => { const l = link(); return { s: game.hello({ t: 'hello', token: key, slot, name, body: name ? body : undefined }, l, account), seen: l.seen }; };
    const slots = (account: any = U) => { const l = link(); game.slots({ token: key }, l, account); return l.seen.at(-1); };
    const erase = (slot: number, name: string, account: any = U) => { const l = link(); game.erase({ token: key, slot, name }, l, account); return l.seen.at(-1); };
    expect(slots()).toMatchObject({ list: [null, null, null], fixed: 'Ivo_3', account: true });
    const first = enter(0, 'altro').s!, second = enter(1, 'Zappa').s!;
    expect(game.profile(first.player).name).toBe('Ivo_3');
    expect(second.player).not.toBe(first.player);
    expect([...game.sessions].map((s) => s.player)).toEqual([second.player]);
    expect(enter(2, 'zappa').seen[0]).toMatchObject({ t: 'needName', reason: 'nameTaken' });
    expect(enter(3, 'Quarto').s).toBeNull();
    expect(enter(1, undefined, null).seen[0]).toMatchObject({ t: 'needName', reason: 'signIn' });
    game.db.run('INSERT INTO clubs (name, open, leader) VALUES (?, 1, ?)', 'Le Talpe', second.player);
    game.db.run('INSERT INTO members (player, club) SELECT ?, id FROM clubs', second.player);
    expect(slots().list).toMatchObject([{ name: 'Ivo_3', club: null }, { name: 'Zappa', level: 1, club: 'Le Talpe' }, null]);
    // nome sbagliato o profilo assente: non si cancella niente
    erase(1, 'Ivo_3'); erase(1, 'Zappa', null); erase(1, 'Zappa', { uid: 'U4', name: 'Eva_4' });
    expect(slots().list[1].name).toBe('Zappa');
    expect(erase(1, 'Zappa').list).toMatchObject([{ name: 'Ivo_3' }, null, null]);
    expect(game.sessions.size).toBe(0);
    expect(game.db.all('SELECT * FROM clubs')).toHaveLength(0);
    expect(game.lobby().levels.map((r) => r.name)).toEqual(['Ivo_3']);
    // posto e nome tornano liberi, con un personaggio nuovo
    expect(enter(1, 'Zappa').s!.player).not.toBe(second.player);
  });

  it('il gettone dell’account vale solo se firmato, del progetto giusto e non scaduto', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), other = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const now = 1_800_000_000_000, enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const token = (body: object = {}, key = privateKey, head: object = {}) => {
      const data = `${enc({ alg: 'RS256', kid: 'k1', ...head })}.${enc({ aud: 'seedxy-games', iss: 'https://securetoken.google.com/seedxy-games', sub: 'U1', iat: now / 1000 - 10, exp: now / 1000 + 600, ...body })}`;
      return `${data}.${sign('RSA-SHA256', Buffer.from(data), key).toString('base64url')}`;
    };
    const fetch = (async (url: string) => new Response(JSON.stringify(url.includes('/usernames/') ? { fields: { uid: { stringValue: 'U1' }, name: { stringValue: 'Marta_99' } } } : { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] }))) as typeof globalThis.fetch;
    const accounts = new Accounts({ fetch, now: () => now });
    expect(await accounts.check(token(), 'marta_99')).toEqual({ uid: 'U1', name: 'Marta_99' });
    expect(await accounts.check(token({ sub: 'U2' }), 'marta_99')).toEqual({ uid: 'U2', name: null });
    for (const bad of [token({}, other.privateKey), token({ aud: 'altro' }), token({ iss: 'altro' }), token({ exp: now / 1000 - 1 }), token({}, privateKey, { alg: 'none' }), token({}, privateKey, { kid: 'k9' }), 'x.y.z', '', null])
      expect(await accounts.check(bad, 'marta_99')).toBeNull();
  });

  it('mostra i comandi e accredita le monete solo al tester autorizzato', () => {
    const p = new Player('Marta'), q = new Player('Ugo');
    const balance = p.profile.money;
    for (const text of ['\\help', '\\soldi', '\\teleport']) expect(p.req('chat', { text }).err).toBe('command');
    expect(p.profile.money).toBe(balance);
    game.leave(p.s); p.join(true);
    expect(p.req('chat', { text: '\\help' }).data).toBe('help');
    for (const id of ['first', 'first', 'second']) expect(p.req('chat', { text: '\\soldi' }, id).data).toBe('soldi');
    expect(p.go(100, 100).req('chat', { text: '\\teleport' }).ok).toBe(true);
    expect(p.s.view).toMatchObject(SPAWN);
    expect(p.got('place').at(-1)).toMatchObject(SPAWN);
    expect(p.profile.money).toBe(balance + 2_000_000_000);
    expect(q.profile.money).toBe(balance);
    expect(q.got('log').some(m => m.entry.kind === 'chat')).toBe(false);
    restart(); p.join();
    expect(p.profile.money).toBe(balance + 2_000_000_000);
  });

  it('\\god mostra tutti i pezzi solo a chi è autorizzato e non passa dalla chat', () => {
    const p = new Player('Marta'), q = new Player('Ugo');
    expect(q.req('chat', { text: '\\god' }).err).toBe('command');
    expect(q.got('god')).toHaveLength(0);
    game.leave(p.s); p.join(true);
    expect(p.req('chat', { text: '\\god' }).ok).toBe(true);
    const all = p.got('god').at(-1)!.items!;
    expect(all).toHaveLength(FINDS.reduce((a, f) => a + f.count, 20));
    const f = dig(p, 'copper-coin'); f.take();
    expect(p.got('godGone').map((m) => m.id)).toContain(f.it.id);
    expect(q.got('godGone')).toHaveLength(0);
    p.req('chat', { text: '\\gode' });
    expect(p.got('god').at(-1)!.items).toBeNull();
    expect(q.got('log').some((m) => m.entry.kind === 'chat')).toBe(false);
  });
});

describe('pezzi rimasti', () => {
  it('tutti sanno quanti ne restano per rarità, mai dove, e il numero cala a ogni ritrovamento', () => {
    const a = new Player('Marta'), b = new Player('Nico'), last = (p: Player) => p.got('left').at(-1)!;
    expect(last(b).n).toEqual([30660, 16640, 3780, 410, 25, 6, 20]);
    const total = game.db.all('SELECT id FROM items').length;
    expect(last(b).n.reduce((x, y) => x + y, 0)).toBe(total);
    expect(dig(a, 'copper-coin').take().ok).toBe(true);
    expect(last(a).n).toEqual([30660, 16639, 3780, 410, 25, 6, 20]);
    expect(last(b)).toEqual(last(a));
    expect(Object.keys(last(b))).toEqual(['t', 'n']);
    const coin = FINDS.find((f) => f.key === 'copper-coin')!;
    expect(b.req('ledger').data.types.find((t: any) => t.type === 'copper-coin')).toEqual({ type: 'copper-coin', total: coin.count, left: coin.count - 1 });
  });
});

it('integra le vecchie scorte senza duplicare i reperti al riavvio', () => {
  const saved = item('three-swallows');
  game.db.run("DELETE FROM items WHERE type='wild-crown'");
  game.db.run("DELETE FROM items WHERE type='iron-nail' AND id NOT IN (SELECT id FROM items WHERE type='iron-nail' LIMIT 6500)");
  restart();
  restart();
  expect(game.db.get('SELECT * FROM items WHERE id=?', saved.id)).toEqual(saved);
  expect(game.db.get("SELECT count(*) n FROM items WHERE type IN ('three-swallows','wild-crown','eclipse-coin','oath-blade','heart-lake')")!.n).toBe(5);
  expect(game.db.get("SELECT count(*) n FROM items WHERE type='iron-nail'")!.n).toBe(15000);
});

describe('Magazzino e Hall of Fame', () => {
  it('lascia passare a piedi dalla piazza e tiene i caddy fuori dagli edifici', () => {
    const { world, trees } = game.main.field;
    for (const { x, z } of [PLACES.warehouse, PLACES.museum]) {
      for (let i=0; i<=42; i++) {
        const start = x===PLACES.museum.x ? -8 : -14;
        const pos = start + (z-start)*i/42;
        expect(collide(world, trees, x, pos)).toEqual({ x, z: pos });
      }
      const front=x===PLACES.museum.x ? -10.5 : -15.5;
      expect(rollCaddy(world, trees, x, front, Math.PI).z).toBeGreaterThan(front);
    }
  });

  it('ha due sale collegate, con pavimento piano e nessun albero o sasso addosso', () => {
    expect(UNIQUE_CASES).toHaveLength(UNIQUES.length);
    const { world, trees } = game.main.field, mid = (WING.x0 + WING.x1) / 2;
    for (let x = 15; x <= 18.6; x += 0.2) expect(collide(world, trees, x, ARCH.z)).toEqual({ x, z: ARCH.z });
    for (let z = -5; z >= -9; z -= 0.2) expect(collide(world, trees, mid, z)).toEqual({ x: mid, z });
    for (let seed = 1; seed < 5; seed++) {
      const w = generateWorld(seed);
      for (let x = WING.x0; x <= WING.x1; x += 0.5) for (let z = WING.z0; z <= WING.z1; z += 0.5) expect(heightAt(w, x, z)).toBeLessThan(0.05);
      for (const t of [...w.trees, ...w.rocks]) expect(t.x < WING.x0 || t.x > WING.x1 + 0.5 || t.z < WING.z0 - 0.5 || t.z > WING.z1).toBe(true);
    }
  }, 30000);

  it('tiene la season in corso e il passato in due viste, solo con dati veri', () => {
    const p = new Player('Marta'), bot = new Player('Finto'), hall = () => p.req('hall').data as HallView;
    game.db.run('UPDATE players SET bot=1 WHERE id=?', bot.s.player);
    expect(hall()).toMatchObject({ now: { n: 1, month: '2027-01', trophies: [], top: [], ends: Date.UTC(2027, 1, 1) }, last: null, past: [] });
    dig(bot, 'copper-coin').take();
    expect(hall().now.tally).toMatchObject({ seekers: 0, pieces: 0, holes: 0 });
    game.db.run('UPDATE players SET money=1000000, xp=1000000 WHERE id=?', p.s.player);
    const it = item('three-swallows'); game.db.run("UPDATE items SET depth=0.12 WHERE id=?", it.id);
    dig(p, 'three-swallows').take(); dig(p, 'copper-coin').take();
    const v = hall();
    expect(v.now.trophies).toMatchObject([{ type: 'three-swallows', by: 'Marta' }]);
    expect(v.now.tally).toMatchObject({ seekers: 1, pieces: 2, rare: 1 });
    expect(v.now.top).toMatchObject([{ rank: 1, name: 'Marta' }]);
    expect(showcases(v).map((c) => c.state)).toEqual(['now', 'next']);
    clock = Date.UTC(2027, 1, 1, 0, 0, 5); game.tick();
    const w = hall();
    expect(w.now).toMatchObject({ n: 2, month: '2027-02', trophies: [], top: [] });
    expect(w.last).toMatchObject({ n: 1, top: [{ rank: 1, name: 'Marta' }], tally: v.now.tally });
    expect(w.past).toMatchObject([{ n: 1, trophies: [{ type: 'three-swallows', by: 'Marta' }] }]);
    // dopo due anni le teche mostrano le season più vicine e l'elenco le conserva tutte
    const many = { ...w, past: Array.from({ length: 24 }, (_, i) => ({ n: i + 1, month: monthAfter('2027-01', i), trophies: [] })), now: { ...w.now, n: 25, month: '2029-01' } };
    expect(showcases(many).map((c) => c.n).at(-1)).toBe(26);
    expect(showcases(many)).toHaveLength(6);
  }, 30000);

  it('riserva il posto per le aste e respinge gli scambi senza spazio prima del pagamento', () => {
    const a = new Player('Sole'), b = new Player('Luna');
    const lot = dig(a, 'copper-coin'); const serial = lot.take().data.serial;
    dig(a, 'copper-coin').take();
    game.db.run('UPDATE players SET money=1000');
    game.db.run("UPDATE items SET state='taken', owner=? WHERE id IN (SELECT id FROM items WHERE owner IS NULL LIMIT ?)", b.s.player, BAG_CAPACITY-1);
    const auction = a.req('auction', { item: lot.it.id, min: 10, buyout: 50, minutes: 10 }).data.id;
    expect(a.profile.reserved).toBe(1);
    expect(b.req('bid', { auction, amount: 10 }).ok).toBe(true);
    expect(a.profile.reserved).toBe(0);
    expect(b.profile.bagUsed).toBe(BAG_CAPACITY);
    const offer = a.req('offer', { to: b.s.player, give: { 'copper-coin': 1 }, want: {}, pay: 0, ask: 10 }).data.id;
    expect(b.req('offerAnswer', { offer, accept: true }).err).toBe('bagFull');
    expect(b.profile.money).toBe(990);
    expect(b.req('bid', { auction, amount: 50 }).ok).toBe(true);
    expect(b.profile.reserved).toBe(0);
    expect(b.profile.bagUsed).toBe(BAG_CAPACITY);
    expect(b.req('bag').data).toContainEqual(expect.objectContaining({ serial }));
  });

  it('scambia gli strumenti a zaino pieno e vieta di usare quelli depositati', () => {
    const p = new Player('Luna').visit('tools');
    game.db.run('UPDATE players SET money=10000 WHERE id=?', p.s.player);
    game.db.run("UPDATE items SET state='taken', owner=? WHERE id IN (SELECT id FROM items LIMIT ?)", p.s.player, BAG_CAPACITY);
    expect(p.req('buyTool', { key: 'gufo' }).err).toBe('bagFull');
    expect(p.profile.money).toBe(10000);
    const item = p.req('bag').data[0].id;
    const move = (to: string, args: object) => p.req('transfer', { to, ...args });
    expect(move('warehouse', { item }).err).toBe('notHere');
    p.visit('warehouse');
    expect(move('warehouse', { item }).ok).toBe(true);
    expect(p.visit('tools').req('buyTool', {key:'gufo'}).err).toBe('toolLevel');
    game.db.run('UPDATE players SET xp=640 WHERE id=?',p.s.player);
    expect(p.visit('tools').req('buyTool', { key: 'gufo' }).ok).toBe(true);
    expect(p.req('equip', { key: 'gufo' }).ok).toBe(true);
    expect(p.profile.bagUsed).toBe(BAG_CAPACITY);
    p.visit('warehouse');
    expect(move('bag', { item }).err).toBe('bagFull');
    expect(move('warehouse', { tool: 'gufo' }).ok).toBe(false);
    expect(move('warehouse', { tool: 'grillo' }).ok).toBe(true);
    expect(p.req('equip', { key: 'grillo' }).err).toBe('stored');
    expect(move('bag', { item }).ok).toBe(true);
    restart(); p.join(); p.visit('warehouse');
    expect(p.profile.storedTools).toEqual(['grillo']);
    expect(move('bag', { tool: 'grillo' }).err).toBe('bagFull');
    expect(move('warehouse', { item }).ok).toBe(true);
    expect(move('bag', { tool: 'grillo' }).ok).toBe(true);
  });

  it('oggetti gettati a terra: chiunque li raccoglie, poi si perdono; gli unici vanno al museo', () => {
    const p = new Player('Luna'), q = new Player('Leo');
    const coin = dig(p, 'copper-coin'), serial = coin.take().data.serial, sole = item(game.db.get(`SELECT type FROM items WHERE type IN (${UNIQUES.map((u) => `'${u.key}'`).join(',')}) LIMIT 1`)!.type);
    unearth(p, sole); p.req('take', { item: sole.id, month: game.month });
    const id = () => game.litter.views()[0].id, place = (i: string) => game.db.get('SELECT place, owner FROM items WHERE id = ?', i)!;
    expect(q.req('toss', { item: coin.it.id }).err).toBe('notYours');
    expect(p.req('toss', { item: coin.it.id }).ok).toBe(true);
    restart(); p.join(); q.join();
    const [o] = game.litter.views();
    expect(q.go(o.x + 9, o.z).req('pick', { id: id() }).err).toBe('far');
    expect(q.go(o.x, o.z).req('pick', { id: id() }).data.serial).toBe(serial);
    expect(q.req('bag').data[0].serial).toBe(serial);
    // uno strumento porta con sé matricola e potenziamento
    game.db.run("INSERT INTO owned VALUES (?, 'riccio')", q.s.player); game.db.run("INSERT INTO upgrades VALUES (?, 'riccio', 4)", q.s.player);
    game.db.run('UPDATE players SET xp = 9000000 WHERE id = ?', p.s.player);
    const tag = game.profile(q.s.player).serials!.riccio;
    expect(q.req('toss', { tool: 'grillo' }).ok).toBe(false);
    expect(q.req('toss', { tool: 'riccio' }).ok).toBe(true);
    expect(p.go(o.x, o.z).req('pick', { id: id() }).ok).toBe(true);
    expect([game.profile(p.s.player).serials!.riccio, game.profile(p.s.player).upgrades.riccio, game.profile(q.s.player).tools.includes('riccio')]).toEqual([tag, 4, false]);
    expect(q.req('toss', { item: coin.it.id }).ok).toBe(true);
    expect(p.req('toss', { item: sole.id }).ok).toBe(true);
    clock += 5 * MIN; game.tick();
    expect(game.litter.views()).toEqual([]);
    expect(place(coin.it.id)).toEqual({ place: 'lost', owner: null });
    expect(place(sole.id)).toEqual({ place: 'hall', owner: null });
    expect(p.req('hall').data.now.trophies[0].kept).toBe(true);
  });

  it('i pezzi rari in mostra rendono monete, anche da scollegati', () => {
    const p = new Player('Luna'), it = item(FINDS.find((f) => f.rarity === 'rare' && item(f.key))!.key);
    unearth(p, it); p.req('take', { item: it.id, month: game.month });
    p.visit('museum').req('museumShow', { items: [it.id] });
    const from = p.profile.money; game.leave(p.s);
    clock += 60 * MIN; p.join();
    expect(p.profile.money - from).toBe(4);
    p.visit('museum').req('museumBack', { items: [it.id] });
    const now = p.profile.money; clock += 60 * MIN; game.tick();
    expect(p.profile.money).toBe(now);
  });

  it('mantiene privato il deposito e pubblica solo gli esemplari scelti dal proprietario', () => {
    const p = new Player('Luna'), q = new Player('Leo'), f = dig(p, 'copper-coin');
    const serial = f.take().data.serial, item = f.it.id, items = [item];
    expect(p.go(8,-15.9).req('warehouse').err).toBe('notHere');
    expect(p.visit('warehouse').req('transfer', { item, to: 'warehouse' }).ok).toBe(true);
    expect(p.req('warehouse').data[0].serial).toBe(serial);
    expect(q.visit('warehouse').req('warehouse').data).toEqual([]);
    expect(q.req('transfer', { item, to: 'bag' }).ok).toBe(false);
    expect(p.req('museumShow', { items }).err).toBe('notHere');
    expect(p.visit('museum').req('museumShow', { items }).ok).toBe(false);
    expect(p.visit('warehouse').req('transfer', { item, to: 'bag' }).ok).toBe(true);
    expect(p.visit('museum').req('museumShow', { items }).ok).toBe(true);
    expect(q.visit('museum').req('museum', { player: p.s.player }).data.items[0].serial).toBe(serial);
    expect(q.req('museumBack', { items }).ok).toBe(false);
    expect(p.req('museumBack', { items }).ok).toBe(true);
    expect(p.req('bag').data[0].serial).toBe(serial);
  });
});

describe('Aggiustatutto', () => {
  it('garantisce i primi tre livelli e scala di uno al fallimento, una volta per richiesta', () => {
    const p = new Player('Luna').visit('smith');
    const roll = vi.spyOn(game, 'random').mockReturnValue(0.99);
    game.db.run('UPDATE players SET money=10000 WHERE id=?', p.s.player);
    for (let level = 0; level < 3; level++)
      expect(p.req('upgrade', { key: 'grillo', level }).data).toMatchObject({ success: true, level: level+1, chance: 100 });
    roll.mockReturnValue(0);
    expect(p.req('upgrade', { key: 'grillo', level: 3 }).data.level).toBe(4);
    roll.mockReturnValue(0.99);
    const money = p.profile.money;
    for (let i=0; i<2; i++) expect(p.req('upgrade', { key: 'grillo', level: 4 }, 'failed-up').data)
      .toMatchObject({ success: false, level: 3, chance: 70 });
    expect(p.profile.money).toBe(money-625);
    expect(p.s.view.boosts?.detector).toBe(3);
  });

  it('conserva sesso e matricole individuali al riavvio', () => {
    const p = new Player('Luna'), q = new Player('Leo');
    expect(p.profile.body.sex).toBe('male');
    expect(p.visit('wear').req('look', { body: { ...p.profile.body, sex: 'female', cut: 4, beard: 99 } }).ok).toBe(true);
    expect(p.s.view.body).toMatchObject({ sex: 'female', cut: 4, beard: 0 });
    const ids = p.profile.serials;
    expect(ids.grillo).not.toBe(q.profile.serials.grillo);
    const a = dig(p,'copper-coin').take().data.serial, b = dig(p,'copper-coin').take().data.serial;
    const all = [...Object.values(ids), ...p.profile.batteryIds, a, b];
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(id).toMatch(/^#[0-9]{6}$/);
    restart(); p.join();
    expect(p.profile.body.sex).toBe('female');
    expect(p.profile.serials).toEqual(ids);
    expect(p.req('bag').data.map((i: any) => i.serial)).toEqual([b,a]);
  });
  it('richiede vicinanza, proprietà e monete, conserva i livelli fino a +9', () => {
    const p = new Player('Luna');
    vi.spyOn(game, 'random').mockReturnValue(0);
    const up = (level: number, key = 'grillo') => p.req('upgrade', { key, level });
    expect(up(0).err).toBe('notHere');
    p.visit('smith');
    expect(up(0,'gufo').err).toBe('notYours');
    game.db.run('UPDATE players SET money=0 WHERE id=?', p.s.player);
    expect(up(0).err).toBe('money');
    game.db.run('UPDATE players SET money=8000 WHERE id=?', p.s.player);
    expect(up(0).ok).toBe(true);
    expect(up(0).ok).toBe(false);
    expect(p.profile.money).toBe(7975);
    for (let n=1;n<9;n++) expect(up(n).ok).toBe(true);
    expect(up(9).ok).toBe(false);
    expect(up(0,'paletta').ok).toBe(true);
    expect(up(0,'spillo').ok).toBe(true);
    restart(); p.join();
    expect(p.s.view.boosts).toEqual({detector:9,digger:1,pinpointer:1});
  });
});

describe('ufo', () => {
  it('una volta per giorno di gioco, solo sopra pezzi sepolti non comuni, rari o eccezionali', () => {
    const p = new Player('Mira'); p.join(true); const seen = () => p.got('ufo').length;
    const it0 = item('silver-whistle'); p.go(it0.x + 25, it0.z);
    for (let i = 0; i < 40; i++) expect(p.req('chat', { text: '\\ufo' }).ok).toBe(true);
    for (const m of p.got('ufo')) {
      const hit = game.db.get('SELECT type, state FROM items WHERE month = ? AND x = ? AND z = ?', game.month, m.x, m.z)!;
      expect(['uncommon', 'rare', 'exceptional']).toContain(findType(hit.type).rarity); expect(hit.state).toBe('buried');
    }
    // il comando di prova non consuma il passaggio del giorno
    (game as any).random = () => 0.01; p.inbox = []; game.db.setMeta('ufo', '0');
    clock = Math.ceil(clock / (48 * MIN)) * 48 * MIN;
    for (let i = 0; i < 47; i++) { clock += MIN; game.tick(); }
    expect(seen()).toBe(1);
    for (let i = 0; i < 48; i++) { clock += MIN; game.tick(); }
    expect(seen()).toBe(2);
  });
});

describe('caddy', () => {
  it('spegne la torcia quando si sale e la blocca fino alla discesa', () => {
    const p = new Player('Luna');
    expect(p.req('torch',{on:true}).ok).toBe(true);
    expect(board(p,spots()[2].id).ok).toBe(true);
    expect(p.profile.torch).toBe(false);
    expect(p.req('torch',{on:true}).err).toBe('riding');
    expect(p.req('park').ok).toBe(true);
    expect(p.req('torch',{on:true}).ok).toBe(true);
  });
  const spots = () => game.caddies.views();
  const drive = (p: Player, x: number, z: number, yaw: number) => { clock += 1000; game.handle(p.s, { t: 'move', x, z, yaw, tool: 'detector' }); return p.s.view.x === x && p.s.view.z === z; };
  const board = (p: Player, id: number) => { const c = spots().find((k) => k.id === id)!; p.go(c.x + 1.4, c.z); return p.req('ride', { caddy: id }); };

  it('sono sparsi su tutta la mappa, in punti liberi e senza pezzi sotto', () => {
    const w = game.world, trees = new TreeIndex(w), l = spots(), items = game.db.all('SELECT x, z FROM items');
    expect(l.length).toBeGreaterThan(45);
    expect(l.filter((c) => Math.hypot(c.x, c.z) < VILLAGE_R).length).toBe(2);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) expect(l.filter((c) => c.x * sx > 60 && c.z * sz > 60).length).toBeGreaterThan(4);
    for (const c of l) for (const e of caddyEnds(c)) {
      expect(solidGap(w, trees, e.x, e.z)).toBeGreaterThan(CADDY.r);
      expect(items.some((i) => Math.hypot(i.x - e.x, i.z - e.z) < CADDY.r)).toBe(false);
    }
    restart();
    expect(spots()).toEqual(l);
  });

  it('uno solo guida, va più veloce che a piedi, e gli attrezzi restano fermi', () => {
    const a = new Player('Marta'), b = new Player('Nico'), id = spots()[2].id;
    b.go(60, 60);
    expect(b.req('ride', { caddy: id }).err).toBe('far');
    expect(board(a, id).ok).toBe(true);
    const c = spots()[2];
    expect(c.by).toBe(a.s.player);
    b.go(c.x + 1.4, c.z);
    // il secondo sale come passeggero, non alla guida
    expect(b.req('ride', { caddy: id }).ok).toBe(true); expect(b.s.view.seat).toBe(1); expect(b.req('park').ok).toBe(true);
    expect(a.req('ride', { caddy: spots()[3].id }).err).toBe('riding');
    // si parte verso sud, lungo la piazza libera
    a.go(30, -60); game.caddies.drive(id, { x: 30, z: -60, yaw: 0 });
    const w = game.world, trees = new TreeIndex(w), open = (() => { for (let x = 30; x < 400; x++) for (let z = -300; z < 300; z += 3) if (Array.from({ length: 13 }, (_, k) => rollCaddy(w, trees, x, z + k, 0)).every((q, k) => q.x === x && q.z === z + k)) return { x, z }; })()!;
    a.go(open.x, open.z);
    expect(drive(a, open.x, open.z + 11, 0)).toBe(true);
    expect(drive(a, open.x, open.z + 40, 0)).toBe(false);
    expect(a.got('place').at(-1)).toMatchObject({ z: open.z + 11 });
    expect(a.req('dig', { x: open.x + 1, z: open.z + 11 }).err).toBe('riding');
    // a piedi lo stesso tratto non è ammesso
    b.go(open.x, open.z);
    expect(drive(b, open.x, open.z + 11, 0)).toBe(false);
  });

  it('parcheggiato resta lì per tutti, fa da ostacolo e dopo un riavvio si ritrova', () => {
    const a = new Player('Marta'), id = spots()[10].id;
    board(a, id);
    const at = spots()[10];
    expect(a.req('park').ok).toBe(true);
    const c = spots()[10];
    expect(c).toMatchObject({ x: at.x, z: at.z, by: null });
    expect(Math.hypot(a.s.view.x - c.x, a.s.view.z - c.z)).toBeGreaterThan(CADDY.r + 0.3);
    const trees = game.main.field.trees;
    expect(solidGap(game.world, trees, c.x, c.z)).toBeLessThan(0);
    expect(diggable(game.world, c.x, c.z, trees)).toBe(false);
    expect(slideCoil(game.world, trees, { x: a.s.view.x, z: a.s.view.z }, c)).not.toMatchObject({ x: c.x, z: c.z });
    restart();
    expect(spots()[10]).toEqual(c);
  });

  it('chi si scollega lascia il caddy; dopo dieci minuti senza nessuno intorno torna al parcheggio; sui ponti non si lascia', () => {
    const a = new Player('Marta'), home = spots()[2], b = game.world.bridges[0];
    board(a, home.id);
    a.go(b.x, b.z); game.caddies.drive(home.id, { x: b.x, z: b.z, yaw: b.rot });
    expect(a.req('park').err).toBe('parkBridge');
    const far = spots()[20];
    a.go(far.x + 3, far.z); game.caddies.drive(home.id, { x: far.x + 3, z: far.z, yaw: 0 });
    game.leave(a.s);
    expect(spots()[2]).toMatchObject({ x: far.x + 3, by: null });
    clock += 9 * MIN; game.tick();
    expect(spots()[2].x).toBe(far.x + 3);
    const near = new Player('Nico').go(far.x + 20, far.z);
    clock += 2 * MIN; game.tick();
    expect(spots()[2].x).toBe(far.x + 3);
    near.go(-600, 600); game.tick();
    expect(spots()[2]).toEqual(home);
  });

  const park = (p: Player) => p.go(KIOSK.x1 + 1, 7.35), rich = (p: Player, money = 5000) => { game.db.run('UPDATE players SET money = ? WHERE id = ?', money, p.s.player); return p; };
  const of = (p: Player) => spots().filter((c) => c.owner === p.s.player);

  it('quelli in mostra non si guidano; il noleggio si paga a ore, è solo proprio, avvisa, fa scendere e sparisce', () => {
    const a = rich(new Player('Marta'), 50), b = new Player('Nico'), show = spots().find((c) => c.shop)!;
    a.go(show.x + 1.6, show.z); expect(a.req('ride', { caddy: show.id }).err).toBe('caddyShop');
    a.go(60, 60); expect(a.req('rentCaddy', { hours: 1 }).err).toBe('notPark');
    park(a); expect(a.req('rentCaddy', { hours: 3 }).err).toBe('money');
    expect(a.req('rentCaddy', { hours: 2 }).ok).toBe(true);
    expect(a.profile.money).toBe(10);
    const c = of(a)[0]; expect(BAYS.some((p) => p.x === c.x && p.z === c.z)).toBe(true);
    b.go(c.x + 1.6, c.z); expect(b.req('ride', { caddy: c.id }).err).toBe('caddyPrivate');
    a.go(c.x + 1.6, c.z); expect(a.req('ride', { caddy: c.id }).ok).toBe(true);
    const left = c.until! - clock; expect(left).toBeGreaterThan(119 * MIN);
    clock += left - 4 * MIN; game.tick(); game.tick(); expect(a.got('rental')).toHaveLength(1);
    clock += 3.5 * MIN; game.tick(); expect(a.got('rental')).toHaveLength(2);
    expect(a.s.view.ride).toBe(c.id);
    clock += MIN; game.tick();
    expect(a.got('rental').at(-1)!.left).toBe(0); expect(a.s.view.ride).toBeUndefined(); expect(of(a)).toEqual([]);
    expect(b.got('caddyGone').at(-1)).toMatchObject({ id: c.id });
    restart(); expect(spots().some((k) => k.until)).toBe(false);
  });
  it('il noleggio si allunga fino a 12 ore e sopravvive al riavvio', () => {
    const a = rich(new Player('Marta')); park(a);
    expect(a.req('rentCaddy', { hours: 8 }).ok).toBe(true);
    const { until, color } = of(a)[0];
    expect(a.req('rentCaddy', { hours: 5 }).err).toBe('rentLong');
    expect(a.req('rentCaddy', { hours: 4 }).ok).toBe(true); expect(of(a)).toHaveLength(1);
    expect(of(a)[0].until).toBe(until! + 240 * MIN);
    restart(); expect(spots().find((c) => c.until)).toMatchObject({ until: until! + 240 * MIN, color });
  });
  it('comprato va nello zaino, si chiama e si ripone, si rivende e si scambia', () => {
    const a = rich(new Player('Marta')), b = rich(new Player('Nico'));
    expect(a.req('callCaddy').err).toBe('noCaddy');
    park(a); expect(a.req('buyCaddy', { color: 99 }).err).toBe('bad');
    expect(a.req('buyCaddy', { color: 4 }).ok).toBe(true);
    expect(a.profile).toMatchObject({ money: 4100, caddies: 1, bagUsed: 1 }); expect(of(a)[0]).toMatchObject({ color: 4 });
    // un secondo tocco lo ripone, poi riappare accanto a chi lo chiama
    expect(a.req('callCaddy').data).toEqual({ out: false }); expect(of(a)).toEqual([]);
    const spot = spots()[20], far = collide(game.world, game.main.field.trees, spot.x + 4, spot.z); a.go(far.x, far.z); expect(a.req('callCaddy').data).toEqual({ out: true });
    const c = of(a)[0]; expect(Math.hypot(c.x - a.s.view.x, c.z - a.s.view.z)).toBeLessThan(5);
    a.go(c.x + 1.6, c.z); expect(a.req('ride', { caddy: c.id }).ok).toBe(true); expect(a.req('callCaddy').err).toBe('riding'); a.req('park');
    expect(a.visit('museum').req('museumShow', { items: [c.item!] }).err).toBe('notYours');
    // scambiato mentre è in giro: sparisce, e lo chiama il nuovo proprietario
    expect(a.req('offer', { to: b.s.player, give: { 'caddy-4': 1 }, want: {}, pay: 0, ask: 700 }).ok).toBe(true);
    expect(b.req('offerAnswer', { offer: 1, accept: true }).ok).toBe(true);
    game.tick(); expect(of(a)).toEqual([]); expect(a.profile).toMatchObject({ caddies: 0, money: 4800 }); expect(b.profile.caddies).toBe(1);
    b.go(far.x, far.z); expect(b.req('callCaddy').ok).toBe(true); expect(of(b)).toHaveLength(1);
    expect(b.visit('tools').req('sell', { items: [c.item!] }).data).toEqual({ total: 450 }); game.tick(); expect(of(b)).toEqual([]);
    // chi si scollega se lo porta via
    park(a); a.req('buyCaddy', { color: 0 }); expect(of(a)).toHaveLength(1); game.leave(a.s); expect(of(a)).toEqual([]);
  });
  it('in città non si entra in caddy né si chiama il proprio', () => {
    const a = rich(new Player('Marta')), edge = VILLAGE_R + 1, w = game.world;
    // un varco libero sul bordo della città
    const way = Array.from({ length: 72 }, (_, i) => (i / 72) * 6.283).map((q) => ({ out: { x: Math.cos(q) * (edge + 1), z: Math.sin(q) * (edge + 1) }, in: { x: Math.cos(q) * (edge - 1), z: Math.sin(q) * (edge - 1) }, yaw: Math.atan2(-Math.cos(q), -Math.sin(q)) }))
      .find((p) => [p.out, p.in].every((e) => { const r = rollCaddy(w, game.main.field.trees, e.x, e.z, p.yaw); return Math.hypot(r.x - e.x, r.z - e.z) < 0.01; }) && inVillage(w, p.in.x, p.in.z) && !inVillage(w, p.out.x, p.out.z))!;
    const enter = (id: number) => { const c = spots().find((k) => k.id === id)!; a.go(c.x + 1.4, c.z); expect(a.req('ride', { caddy: id }).ok).toBe(true); a.go(way.out.x, way.out.z); clock += 1000; game.handle(a.s, { t: 'move', ...way.in, yaw: way.yaw, tool: 'none' }); expect(a.s.view.ride).toBeUndefined(); };
    const wild = spots().find((c) => !c.shop && Math.hypot(c.x, c.z) > 90)!; enter(wild.id);
    expect(spots().find((c) => c.id === wild.id)).toMatchObject({ x: wild.x, z: wild.z, by: null }); expect(a.got('caddyGone').at(-1)).toMatchObject({ town: 'free' });
    park(a); a.req('rentCaddy', { hours: 1 }); const { until, id } = of(a)[0]; enter(id);
    expect(of(a)).toHaveLength(1); expect(of(a)[0].until).toBe(until); expect(BAYS.some((p) => p.x === of(a)[0].x && p.z === of(a)[0].z)).toBe(true);
    park(a); a.req('buyCaddy', { color: 2 }); enter(of(a).find((c) => c.item)!.id); expect(of(a).some((c) => c.item)).toBe(false);
    expect(a.req('callCaddy').err).toBe('caddyTown');
  });
});

describe('Ottone e progressione', () => {
  it('richiede il dialogo, una passata reale, scavo, ritrovamento, copertura e vendita', () => {
    const p=new Player('Anna');
    expect(p.req('tutorial').err).toBe('notHere');
    expect(p.visit('tools').req('tutorial').ok).toBe(true);
    expect(p.req('tutorial',{claim:true}).ok).toBe(false);
    const target=game.db.get("SELECT * FROM items WHERE type='copper-coin' AND depth<0.13 AND state='buried' LIMIT 1")!;
    p.go(target.x+1,target.z);
    for(let i=0;i<60;i++) {
      clock+=60;
      game.handle(p.s,{t:'coil',p:[[target.x+Math.sin(i/3)*0.1,target.z,0]]});
    }
    expect(p.profile.career.tutorial).toBe(3);
    const hole=unearth(p,target);
    expect(p.req('take',{item:target.id,month:game.month}).ok).toBe(true);
    expect(p.req('cover',{hole}).ok).toBe(true);
    restart(); p.join();
    expect(p.profile.career.tutorial).toBe(6);
    expect(p.visit('tools').req('sell',{items:[target.id]}).ok).toBe(true);
    expect(p.profile.career.tutorial).toBe(7);
    const before=p.profile.money;
    expect(p.req('tutorial',{claim:true}).ok).toBe(true);
    expect(p.req('tutorial',{claim:true}).ok).toBe(false);
    expect(p.profile.money).toBe(before+50);
    expect(p.profile.wear).toContain('first-signal');
  });
  it('assegna premi ogni cinque livelli e protegge le esclusive',()=>{
    const p=new Player('Mila').visit('wear');
    expect(p.req('milestone').ok).toBe(false);
    expect(p.req('buyWear',{keys:['gold'],outfit:p.profile.outfit}).ok).toBe(false);
    game.db.run('UPDATE players SET xp=3240 WHERE id=?',p.s.player);
    expect(p.req('milestone').data.level).toBe(5);
    expect(p.req('milestone').data.level).toBe(10);
    expect(p.req('milestone').ok).toBe(false);
    expect(p.profile.wear).toEqual(expect.arrayContaining(['trail','summit']));
    expect(p.profile.money).toBe(300);
  });
});

describe('Comunità',()=>{
  it('mantiene amici, scioglie i gruppi e separa i canali',()=>{
    const a=new Player('Luna'), b=new Player('Leo'), c=new Player('Nico').go(200,100);
    const send=(channel:string)=>a.req('chat',{channel,target:b.s.player,text:'ciao'}).ok;
    const chat=(p:Player)=>p.got('log').filter(x=>x.entry.kind==='chat').length;
    expect(send('private')).toBe(true);
    expect(send('local')).toBe(true);
    expect(send('party')).toBe(false);
    expect(chat(c)).toBe(0);
    expect(chat(b)).toBe(2);
    expect(a.req('social',{action:'friend',target:b.s.player}).ok).toBe(true);
    expect(b.req('social',{action:'accept',target:a.s.player}).ok).toBe(true);
    expect(a.req('social',{action:'invite',target:b.s.player}).ok).toBe(true);
    expect(c.req('social',{action:'join',target:a.s.player}).ok).toBe(false);
    expect(b.req('social',{action:'join',target:a.s.player}).ok).toBe(true);
    expect(send('party')).toBe(true);
    expect(chat(c)).toBe(0);
    expect(chat(b)).toBe(3);
    expect(a.req('inspect',{target:b.s.player}).data.tools).toHaveLength(4);
    expect(a.req('emote',{action:'wave'}).ok).toBe(true);
    expect(b.got('emote').at(-1)?.action).toBe('wave');
    game.leave(b.s);
    expect(a.req('contacts').data.party).toHaveLength(0);
    restart();a.join();
    expect(a.req('contacts').data.people[0]).toMatchObject({name:'Leo',friend:'friends',online:false});
    expect(a.got('welcome').at(-1)!.log.some(x=>x.kind==='chat')).toBe(false);
  });
  it('conta i reperti per il Club al momento dello scavo e separa la chat',()=>{
    const a=new Player('Luna').visit('club'), b=new Player('Leo').visit('club'), c=new Player('Nico');
    expect(a.req('clubCreate',{name:'Nord',open:true}).ok).toBe(true);
    expect(b.req('clubJoin',{club:a.profile.club!.id}).ok).toBe(true);
    expect(a.req('chat',{text:'ciao',channel:'club'}).ok).toBe(true);
    expect(b.got('log').at(-1)?.entry.kind).toBe('chat');
    expect(c.got('log').some(x=>x.entry.kind==='chat')).toBe(false);
    dig(b,'copper-coin').take();
    expect(a.req('boards').data.clubFinds[0]).toMatchObject({name:'Nord',points:5});
    expect(a.req('economy').data.income).toBeGreaterThan(0);
  });
});

it('rifornisce solo i comuni e non comuni a metà mese, una volta al giorno',()=>{
  const counts=game.main.field.items;
  for(const [id,it] of counts) if(['common','uncommon'].includes(findType(it.type).rarity)) counts.delete(id);
  const old=counts.size;
  clock+=5*24*60*MIN;
  game.tick();
  expect(counts.size-old).toBeGreaterThan(480);
  expect(counts.size-old).toBeLessThanOrEqual(500);
  const rows=game.db.all("SELECT type FROM items WHERE src LIKE 'stock-%'");
  expect(rows.every(x=>['common','uncommon'].includes(findType(x.type).rarity))).toBe(true);
  clock+=2*MIN;
  game.tick();
  expect(counts.size-old).toBe(rows.length);
});

it('calcola il tempo al primo +9 e distingue vendite e spese del mese',()=>{
  const p=new Player('Gilda');
  game.log('sell',p.s.player,{total:55});
  game.log('buy',p.s.player,{key:'gufo',price:650});
  clock+=30*MIN;
  game.log('upgrade',p.s.player,{level:9,price:2025});
  const result=p.req('economy').data;
  expect(result).toMatchObject({income:55,spent:2675,firstMax:30,times:[{tool:'gufo',minutes:0}]});
});

it('migra la mappa del mese conservando la matricola dei pezzi trovati senza duplicare gli unici',()=>{
  const p=new Player('Pietra'),piece=dig(p,'three-swallows'),result=piece.take();
  expect(result.ok).toBe(true);
  game.db.run('UPDATE worlds SET generator=2 WHERE month=?',game.month);
  restart();p.join();
  expect(p.req('bag').data).toContainEqual(expect.objectContaining({id:piece.it.id,serial:result.data.serial}));
  expect(game.db.get("SELECT count(*) n FROM items WHERE type='three-swallows'")!.n).toBe(1);
  expect(game.db.get("SELECT count(distinct type) n FROM items")!.n).toBe(FINDS.length+1);
},15000);

describe('Cronache della valle',()=>{
 const tabletAt=(n:number)=>game.db.get('SELECT i.* FROM copper c JOIN items i ON i.id=c.item WHERE c.n=? AND c.month=?',n,game.month)!;
 const collect=(p:Player,n:number)=>{
   const it=tabletAt(n);
   unearth(p,it);
   expect(p.req('take',{item:it.id,month:game.month})).toMatchObject({ok:true,data:{n,points:0}});
   return it;
 };
 it('venti originali, segnali raggiungibili, nessuno spoiler e ritiro atomico',()=>{
   const p=new Player('Anna'),q=new Player('Leo');
   const all=game.db.all("SELECT * FROM items WHERE type='copper-tablet'");
   expect(all).toHaveLength(20);
   for(const t of all){
     expect(diggable(game.world,t.x,t.z,game.main.field.trees,BURY_GAP)).toBe(true);
     expect(findGoodPass(t as any,game.main.field.around(t.x,t.z),DETECTORS[0],mineralAt(game.world,t.x,t.z),'snow')).not.toBeNull();
   }
   const initial=p.req('lore').data;
   expect(initial.pages).toEqual([]);expect(initial.solution).toBeUndefined();expect(initial.land).toBeUndefined();
   expect(q.req('ledgerItems',{type:'copper-tablet',page:0}).ok).toBe(false);
   const item=collect(p,10);
   expect(q.go(item.x,item.z).req('take',{month:game.month,item:item.id}).ok).toBe(false);
   expect(q.got('copper')).toHaveLength(1);
   expect(q.got('copper')[0]).toMatchObject({by:p.s.view.name,x:expect.any(Number),z:expect.any(Number)});
   expect(q.req('lore').data.pages[0]).toMatchObject({n:10,by:'Anna',mine:false});
   expect(p.req('bag').data).toHaveLength(0);
   expect(p.req('replicas').data).toHaveLength(1);
   expect(p.req('sell',{items:[item.id]}).ok).toBe(false);
   expect(q.req('museums').data[0].name).toBe('Anna');
 });
 it('reset e riavvio conservano storia e scopritori senza duplicare gli originali',()=>{
   const p=new Player('Anna'),before=p.req('lore').data;
   collect(p,18);
   const old=game.world.seed;
   game.regenerate();restart();p.join();
   expect(game.world.seed).not.toBe(old);
   const d=p.req('lore').data;
   expect(d.title).toEqual(before.title);expect(d.people).toEqual(before.people);
   expect(d.pages[0]).toMatchObject({n:18,mine:true});
   expect(game.db.all("SELECT * FROM items WHERE month=? AND type='copper-tablet'",game.month)).toHaveLength(19);
   expect(game.db.all('SELECT DISTINCT item FROM copper')).toHaveLength(20);
 },30000);
 it('voto privato modificabile, prova alternativa e chiusura del mese',()=>{
   const a=new Player('Anna'),b=new Player('Leo'),month=game.month;
   const d=a.req('lore').data,choice=d.answers.findIndex((x:any)=>x.it==='Guardia dei granai');
   expect(a.req('loreVote',{month,choice}).ok).toBe(false);
   a.visit('museum');
   expect(a.req('loreVote',{month,choice:(choice+1)%3}).ok).toBe(true);
   expect(a.req('loreVote',{month,choice}).ok).toBe(true);
   expect(b.req('lore').data.vote).toBeUndefined();
   collect(b,8);collect(b,16);
   expect(a.req('lore').data.solution).toBeUndefined();
   clock=Date.UTC(2027,1,1,10);game.tick();
   expect(a.req('lore',{month}).data).toMatchObject({closed:true,badge:true,solution:choice});
   expect(b.req('lore',{month}).data.badge).toBe(false);
   expect(a.req('lore').data.pages).toHaveLength(0);
   expect(a.req('lore').data.title).not.toEqual(d.title);
   expect(a.visit('museum').req('loreVote',{month,choice}).ok).toBe(false);
 },30000);
 it('archivia senza soluzione se le prove sono incomplete',()=>{
   const p=new Player('Anna').visit('museum'),month=game.month;
   p.req('loreVote',{month,choice:0});
   clock=Date.UTC(2027,1,1,10);game.tick();
   const d=p.req('lore',{month}).data;
   expect(d.closed).toBe(true);expect(d.solution).toBeUndefined();expect(d.badge).toBe(false);
 },30000);
 it('conserva il punzone dopo la vendita, separa note private, calchi e percorsi del Club',()=>{
   const a=new Player('Anna').visit('club'),b=new Player('Leo').visit('club'),c=new Player('Guido');
   a.req('clubCreate',{name:'Nord',open:true});b.req('clubJoin',{club:a.profile.club!.id});
   const piece=dig(a,'three-swallows'),serial=piece.take().data.serial;
   expect(a.req('lorePrint',{serial}).data.variant).toBe('seal');
   expect(b.req('lorePrint',{serial}).ok).toBe(false);
   const note={text:'Spighe',points:[{x:40,z:30}],month:game.month,seed:game.world.seed,serial};
   expect(a.req('loreNote',note).ok).toBe(true);
   expect(a.req('loreNote',{...note,share:true}).ok).toBe(true);
   expect(b.req('lore').data.notes).toHaveLength(1);
   expect(c.req('lore').data.notes).toHaveLength(0);
   const id=a.req('lore').data.notes[0].id;
   expect(b.req('loreReport',{id,month:game.month}).ok).toBe(false);
   expect(a.req('loreReport',{id,month:game.month}).ok).toBe(true);
   const report=c.req('lore').data.reports[0];
   expect(report.stamp.variant).toBe('seal');expect(report.points).toBeUndefined();
   a.visit('tools').req('sell',{items:[piece.it.id]});
   expect(a.req('lore').data.finds[0].variant).toBe('seal');
   expect(a.req('loreNote',{...note,points:[{x:5000,z:30}]}).ok).toBe(false);
 });
});

it('solo il proprietario vicino sposta un marker senza consumarlo o rinnovarlo', () => {
  const { x, z } = item('copper-coin');
  const a = new Player('Marta').go(x, z), b = new Player('Nico').go(x, z);
  expect(a.req('plant', { x, z }).ok).toBe(true);
  const [m] = game.markers(), count = a.profile.markers;
  const dest = { id: m.id, x: x + 0.1, z };
  expect(b.req('moveMarker', dest).err).toBe('notYours');
  expect(a.req('moveMarker', { ...dest, x: x + 10 }).ok).toBe(false);
  expect(a.go(x + 10, z).req('moveMarker', { ...dest, x: x + 10 }).ok).toBe(false);
  expect(a.go(x, z).req('moveMarker', dest).ok).toBe(true);
  expect(game.markers()).toEqual([{ ...m, x: +dest.x.toFixed(2) }]);
  expect(a.profile.markers).toBe(count);
  expect(b.got('markers').at(-1)?.list).toEqual(game.markers());
});
