// Mappe del tesoro: alcuni ritrovamenti ne nascondono una. Porta a un pezzo raro in tre tappe, da soli o con il Club.
import { FINDS, findType, isSunk, type Rarity } from '../src/shared/catalog';
import type { Clue, MapNote, TreasureView } from '../src/shared/protocol';
import { BURY_GAP, diggable, shoreAt, soilAt, type Vec2 } from '../src/shared/world';
import { refuse } from './field';
import type { Game, Session } from './game';

type Later = (() => void)[];
/** Raggio (m) del cerchio di ricerca a ogni tappa. Il tesoro si seppellisce solo all'ultima. */
const RINGS = [90, 35, 12];
/** Probabilità di trovare una mappa insieme a un pezzo. */
const CHANCE: Record<Rarity, number> = { junk: 0, common: 0.05, uncommon: 0.12, rare: 0.5, exceptional: 0.5, unique: 0.5, lore: 0 };
const MOST = 3;
/** Premio a chi del Club è nei paraggi (m) quando il tesoro condiviso viene alla luce. */
const HELP = { coins: 60, xp: 50, near: 60 };
const NEAR = 80, FAR = 420;

interface Treasure { id: number; owner: number; name: string; club: number | null; x: number; z: number; rings: [number, number][]; clue: Clue; type: string; step: number }

export class Treasures {
  private open: Treasure[] = [];
  private sent = new WeakMap<Session, string>();
  constructor(private g: Game) { this.load(); }
  private load(): void {
    this.open = this.g.db.all("SELECT t.*, p.name FROM treasures t JOIN players p ON p.id = t.owner WHERE t.state = 'open' AND t.month = ? ORDER BY t.id", this.g.month)
      .map((r) => ({ id: r.id, owner: r.owner, name: r.name, club: r.club, x: r.x, z: r.z, rings: JSON.parse(r.rings), clue: JSON.parse(r.clue), type: r.type, step: r.step }));
  }

  /** Forse insieme al pezzo c'è una mappa. */
  luck(s: Session, rarity: Rarity, after: Later): void { if (this.g.random() < CHANCE[rarity] && this.open.filter((t) => t.owner === s.player).length < MOST) this.create(s, after); }
  create(s: Session, after: Later): void {
    const { world: w, trees } = this.g.main.field;
    let at: Vec2 | null = null;
    for (let k = 0; k < 400 && !at; k++) {
      const a = Math.random() * Math.PI * 2, d = NEAR + Math.random() * (FAR - NEAR), p = { x: Math.sin(a) * d, z: Math.cos(a) * d };
      if (diggable(w, p.x, p.z, trees, BURY_GAP)) at = p;
    }
    if (!at) return;
    const { x, z } = at, pool = FINDS.filter((f) => !isSunk(f) && f.rarity === (Math.random() < 0.1 ? 'exceptional' : 'rare')), type = pool[Math.floor(Math.random() * pool.length)].key;
    const rings = RINGS.map((r): [number, number] => { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.7; return [Math.round(x + Math.cos(a) * d), Math.round(z + Math.sin(a) * d)]; });
    const site = w.sites.filter((q) => Math.hypot(q.x - x, q.z - z) < 40).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    const clue: Clue = {
      dir: (Math.round(Math.atan2(x, z) / (Math.PI / 4)) + 8) % 8, dist: Math.round(Math.hypot(x, z) / 10) * 10, water: shoreAt(w, x, z) < 7,
      wood: trees.near(x, z, 9).filter((t) => !t.rock && Math.hypot(t.x - x, t.z - z) < 9).length >= 4, red: soilAt(w, x, z) === 'red', site: site?.kind ?? null,
    };
    const { id } = this.g.db.run('INSERT INTO treasures (month, owner, x, z, rings, clue, type, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', this.g.month, s.player, x, z, JSON.stringify(rings), JSON.stringify(clue), type, this.g.time());
    this.g.log('mapFound', s.player, { map: id });
    after.push(() => { this.open.push({ id, owner: s.player, name: s.view.name, club: null, x, z, rings, clue, type, step: 0 }); this.tell(s, 'new'); });
  }

  private can(t: Treasure, player: number, club = this.g.clubOf(player)?.id): boolean { return t.owner === player || (t.club !== null && t.club === club); }
  /** Il tesoro di una mappa ancora aperta lo raccoglie solo chi ha la mappa. */
  check(player: number, id: number): void { const t = this.open.find((q) => q.id === id); if (t && !this.can(t, player)) refuse('otherMap'); }

  /** Chi entra nel cerchio di una sua mappa la fa avanzare di una tappa. */
  tick(): void {
    if (!this.open.length) return;
    const shared = this.open.some((t) => t.club !== null);
    for (const s of this.g.sessions) {
      if (s.area !== this.g.main) continue;
      const club = shared ? this.g.clubOf(s.player)?.id : undefined;
      for (const t of this.open) {
        const c = t.rings[t.step];
        if (t.step >= RINGS.length - 1 || Math.hypot(s.view.x - c[0], s.view.z - c[1]) > RINGS[t.step] || !this.can(t, s.player, club)) continue;
        const step = t.step + 1, last = step === RINGS.length - 1, after: Later = [];
        this.g.db.tx(() => {
          this.g.db.run('UPDATE treasures SET step = ? WHERE id = ?', step, t.id);
          if (last && !this.g.plant(t, 0.5, [[findType(t.type), 1]], `t${t.id}`, after).length) this.g.plant(t, 8, [[findType(t.type), 1]], `t${t.id}`, after);
          this.g.log('mapStep', s.player, { map: t.id, step });
        });
        t.step = step;
        for (const f of after) f();
        this.changed();
        this.tell(s, last ? 'last' : 'step');
      }
    }
  }

  share(s: Session, id: number, after: Later): void {
    const t = this.mine(s, id), club = this.g.clubOf(s.player)?.id ?? refuse('noClub');
    this.g.db.run('UPDATE treasures SET club = ? WHERE id = ?', club, id);
    this.g.log('mapShare', s.player, { map: id, club });
    after.push(() => {
      t.club = club;
      for (const o of this.g.sessions) if (o !== s && this.g.clubOf(o.player)?.id === club) this.tell(o, 'shared', s.view.name);
      this.changed();
    });
  }
  drop(s: Session, id: number, after: Later): void {
    this.mine(s, id);
    this.g.db.run("UPDATE treasures SET state = 'lost' WHERE id = ?", id);
    this.g.unplant(`t${id}`, after);
    this.g.log('mapDrop', s.player, { map: id });
    after.push(() => { this.open = this.open.filter((t) => t.id !== id); this.changed(); });
  }
  private mine(s: Session, id: number): Treasure { return this.open.find((t) => t.id === id && t.owner === s.player) ?? refuse('noMap'); }

  /** Il pezzo della mappa è stato raccolto. */
  found(s: Session, id: number, after: Later): void {
    const t = this.open.find((q) => q.id === id), g = this.g;
    if (!t) return;
    g.db.run("UPDATE treasures SET state = 'done', finder = ? WHERE id = ?", s.player, id);
    const team = t.club === null ? [] : [...g.sessions].filter((o) => o.area === g.main && Math.hypot(o.view.x - t.x, o.view.z - t.z) < HELP.near && g.clubOf(o.player)?.id === t.club);
    const party = team.length > 1;
    for (const o of party ? team : [s]) { if (party) g.give(o.player, HELP.coins, HELP.xp, after); g.quests.hit(o.player, { treasure: 1 }, after); }
    g.log('mapDone', s.player, { map: id, team: team.map((o) => o.player) });
    after.push(() => {
      this.open = this.open.filter((q) => q.id !== id);
      this.changed();
      for (const o of g.sessions) if (o.area === g.main && (o === s || o.player === t.owner || team.includes(o))) this.tell(o, o === s ? 'done' : 'helped', s.view.name, party && team.includes(o) ? HELP.coins : 0);
    });
  }

  /** Chi lascia il Club si riprende le sue mappe; un Club sciolto non ne ha più. */
  clubLeft(player: number, club: number, gone: boolean, after: Later): void {
    this.g.db.run("UPDATE treasures SET club = NULL WHERE state = 'open' AND club = ? AND (owner = ? OR ?)", club, player, gone ? 1 : 0);
    after.push(() => { for (const t of this.open) if (t.club === club && (gone || t.owner === player)) t.club = null; this.changed(); });
  }
  monthChanged(): void { this.g.db.run("UPDATE treasures SET state = 'lost' WHERE state = 'open'"); this.open = []; }
  /** Fine della prova: le mappe dei giocatori di prova spariscono. */
  dropPlayers(ids: Set<number>, after: Later): void {
    for (const t of this.open) if (ids.has(t.owner)) this.g.unplant(`t${t.id}`, after);
    for (const id of ids) this.g.db.run('DELETE FROM treasures WHERE owner = ?', id);
    after.push(() => { this.open = this.open.filter((t) => !ids.has(t.owner)); this.changed(); });
  }

  list(s: Session): TreasureView[] {
    if (s.area !== this.g.main || !this.open.length) return [];
    const club = this.g.clubOf(s.player)?.id;
    return this.open.filter((t) => this.can(t, s.player, club)).map((t) => ({ id: t.id, serial: this.g.db.serial('map:' + t.id), owner: t.name, mine: t.owner === s.player, shared: t.club !== null, step: t.step, x: t.rings[t.step][0], z: t.rings[t.step][1], r: RINGS[t.step], clue: t.clue }));
  }
  tell(s: Session, note?: MapNote, name?: string, coins?: number): void {
    const list = this.list(s);
    this.sent.set(s, JSON.stringify(list));
    s.send({ t: 'maps', list, ...(note ? { note } : {}), ...(name ? { name } : {}), ...(coins ? { coins } : {}) });
  }
  /** Rimanda l'elenco solo a chi lo vede cambiare. */
  private changed(): void { for (const s of this.g.sessions) if (s.area === this.g.main && JSON.stringify(this.list(s)) !== (this.sent.get(s) ?? '[]')) this.tell(s); }
}
