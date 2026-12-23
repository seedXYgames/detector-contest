import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Db } from '../server/db';
import { Game, type Session } from '../server/game';
import { DETECTORS, FINDS, REWARD } from '../src/shared/catalog';
import { gameHour } from '../src/shared/clock';
import type { ServerMessage } from '../src/shared/protocol';
import { findGoodPass, reachOf } from '../src/shared/signal';
import { COLLIDERS, generateWorld, mineralAt, PLACES, VILLAGE_R } from '../src/shared/world';

const START = Date.UTC(2027, 0, 11, 10);
const MIN = 60000;
let path = '', clock = START, game: Game;
let n = 0;

class Player {
  inbox: ServerMessage[] = [];
  s!: Session;
  constructor(readonly name: string, readonly token = name.padEnd(40, '#')) { this.join(); }
  join(): void { this.s = game.hello({ t: 'hello', token: this.token, name: this.name }, { send: (m) => { this.inbox.push(structuredClone(m)); }, close: () => {} })!; }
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
const dig = (p: Player, type: string) => { const it = item(type); const hole = unearth(p, it); return { it, hole, take: (id?: string) => p.req('take', { item: it.id, month: game.month }, id) }; };

// il mondo di gennaio si genera una volta; ogni prova parte da una sua copia
const template = join(mkdtempSync(join(tmpdir(), 'dc-')), 'world.db');
beforeAll(() => { path = template; game = open(); game.db.close(); });
beforeEach(() => { clock = START; path = join(mkdtempSync(join(tmpdir(), 'dc-')), 'world.db'); copyFileSync(template, path); game = open(); });
afterEach(() => { try { game.db.close(); } catch { /* già chiuso */ } });

describe('mappa del mese', () => {
  it('due mesi hanno paesaggi diversi, villaggio identico e reperti sempre riconoscibili', () => {
    const a = generateWorld(1), b = generateWorld(2);
    expect(generateWorld(1).heights).toEqual(a.heights);
    expect(a.paths).not.toEqual(b.paths);
    for (let z = -20; z <= 20; z++) for (let x = -20; x <= 20; x++) if (Math.hypot(x, z) < VILLAGE_R) expect(a.heights[(z + 160) * 321 + x + 160]).toBeCloseTo(b.heights[(z + 160) * 321 + x + 160], 9);
    expect(COLLIDERS.length).toBeGreaterThan(5);
    const all = game.db.all('SELECT * FROM items');
    for (const f of FINDS) expect(all.filter((i) => i.type === f.key)).toHaveLength(f.count);
    const best = DETECTORS.at(-1)!;
    for (const i of all) {
      const m = mineralAt(game.world, i.x, i.z);
      expect(i.depth).toBeLessThan(reachOf(i.type, best, m));
      if (!['junk'].includes(FINDS.find((f) => f.key === i.type)!.rarity)) expect(findGoodPass(i as any, all as any, best, m), i.id).not.toBeNull();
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
    expect(p.profile.money).toBe(6);
  });
});

describe('scavo e recupero', () => {
  it('il pezzo finisce nella zolla: il pinpointer risponde lì e in un posto solo', () => {
    const p = new Player('Marta'), it0 = item('copper-coin');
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
    expect(a.profile.xp).toBe(REWARD.unique.xp);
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
    expect(p.profile.money).toBe(1500 - 650);
    expect(p.profile.equipped.detector).toBe('gufo');
    expect(p.req('bag').data).toHaveLength(0);
    expect(p.req('myFinds').data[0]).toMatchObject({ type: 'three-swallows', sold: true });
    expect(item('three-swallows')).toBeUndefined();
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
    p.req('torch', { on: true });
    clock += 16 * MIN; game.tick();
    expect(p.profile).toMatchObject({ charge: 0, torch: false });
    expect(p.req('torch', { on: true }).err).toBe('flat');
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
    expect(game.hello({ t: 'hello', token: 'y'.repeat(40), name: 'marta' }, { send: (m) => { seen.push(m); }, close: () => {} })).toBeNull();
    expect(seen[0]).toEqual({ t: 'needName', reason: 'nameTaken' });
    clock += 100;
    game.handle(a.s, { t: 'move', x: 40, z: 40, yaw: 0, tool: 'detector' });
    expect(a.got('place')).toHaveLength(1);
  });
});
