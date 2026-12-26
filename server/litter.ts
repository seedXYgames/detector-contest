// Oggetti gettati a terra: chiunque li può raccogliere. Dopo cinque minuti si perdono; i pezzi unici passano al museo.
import { findType, isCaddy, toolLevel, TOOLS, TOSS_LIFE } from '../src/shared/catalog';
import { levelOf } from '../src/shared/clock';
import type { LitterView } from '../src/shared/protocol';
import { collide, shoreAt, type Vec2 } from '../src/shared/world';
import type { Row } from './db';
import { refuse } from './field';
import type { Game, Session } from './game';

type Later = (() => void)[];
const REACH = 2.2;

export class Litter {
  private all = new Map<number, LitterView & { item: string | null }>();
  constructor(private g: Game) { this.load(); }
  private get db() { return this.g.db; }

  load(): void { this.all = new Map(this.db.all('SELECT * FROM ground').map((r) => [r.id, this.read(r)])); }
  private read(r: Row): LitterView & { item: string | null } {
    const mark = r.item ? this.g.lore.mark(r.item) : undefined;
    return { id: r.id, item: r.item, type: r.key, serial: this.db.serial(r.item ? `item:${r.item}` : `ground:${r.id}`), level: r.item ? undefined : r.level, x: r.x, z: r.z, until: r.at + TOSS_LIFE, ...(mark ? { mark } : {}) };
  }
  views(): LitterView[] { return [...this.all.values()].map(({ item: _, ...v }) => v); }

  /** Getta un reperto, un caddy o uno strumento di riserva dello zaino. */
  toss(s: Session, a: Record<string, unknown>, after: Later): void {
    const { db } = this, at = this.spot(s), t = this.g.time();
    let id: number, key: string;
    if (typeof a.tool === 'string') {
      key = a.tool;
      const model = Object.values(TOOLS).flat().find((o) => o.key === key) ?? refuse('bad'), r = db.get('SELECT detector, digger, pinpointer, magnet FROM players WHERE id = ?', s.player)!;
      if (Object.values(r).includes(key) || db.get('SELECT 1 FROM stored_tools WHERE player = ? AND key = ?', s.player, key)) refuse('notYours');
      // gli strumenti di partenza restano a chi li ha ricevuti
      if (!model.price) refuse('starter');
      if (!db.run('DELETE FROM owned WHERE player = ? AND key = ?', s.player, key).changes) refuse('notYours');
      const level = db.get('SELECT level FROM upgrades WHERE player = ? AND key = ?', s.player, key)?.level ?? 0;
      db.run('DELETE FROM upgrades WHERE player = ? AND key = ?', s.player, key);
      id = db.run('INSERT INTO ground (item, key, level, x, z, at, by) VALUES (NULL, ?, ?, ?, ?, ?, ?)', key, level, at.x, at.z, t, s.player).id;
      db.run('UPDATE object_ids SET ref = ? WHERE ref = ?', `ground:${id}`, `owned:${s.player}:${key}`);
    } else {
      const item = typeof a.item === 'string' ? a.item : refuse('bad');
      const r = db.get("SELECT type FROM items WHERE id = ? AND owner = ? AND sold_at IS NULL AND place = 'bag'", item, s.player) ?? refuse('notYours');
      key = r.type;
      db.run("UPDATE items SET place = 'ground', owner = NULL WHERE id = ?", item);
      id = db.run('INSERT INTO ground (item, key, level, x, z, at, by) VALUES (?, ?, 0, ?, ?, ?, ?)', item, key, at.x, at.z, t, s.player).id;
    }
    this.g.log('toss', s.player, { id, key });
    after.push(() => {
      const v = this.read(db.get('SELECT * FROM ground WHERE id = ?', id)!);
      this.all.set(id, v);
      const { item: _, ...view } = v;
      this.g.say(this.g.main, { t: 'litter', list: [view] });
      // un caddy gettato non resta anche in strada
      if (isCaddy(key)) this.g.checkCaddies(this.g.time());
    });
  }
  /** Un passo avanti a chi getta; ai suoi piedi se lì non si può. */
  private spot(s: Session): Vec2 {
    const v = s.view, f = this.g.main.field, a = v.yaw + (Math.random() - 0.5) * 0.9, r = 0.7 + Math.random() * 0.4;
    const p = collide(f.world, f.trees, v.x + Math.sin(a) * r, v.z + Math.cos(a) * r);
    const ok = shoreAt(f.world, p.x, p.z) > 0.15 && Math.hypot(p.x - v.x, p.z - v.z) < 1.6;
    return { x: +(ok ? p.x : v.x).toFixed(2), z: +(ok ? p.z : v.z).toFixed(2) };
  }

  pick(s: Session, id: number, after: Later): { type: string; serial: string } {
    const { db } = this, v = this.all.get(id) ?? refuse('gone');
    if (Math.hypot(v.x - s.view.x, v.z - s.view.z) > REACH) refuse('far');
    this.g.requireSpace(s.player);
    if (v.item) db.run("UPDATE items SET place = 'bag', owner = ? WHERE id = ?", s.player, v.item);
    else {
      if (db.get('SELECT 1 FROM owned WHERE player = ? AND key = ?', s.player, v.type)) refuse('owned');
      if (levelOf(db.get('SELECT xp FROM players WHERE id = ?', s.player)!.xp) < toolLevel(v.type)) refuse('toolLevel');
      db.run('INSERT INTO owned VALUES (?, ?)', s.player, v.type);
      if (v.level) db.run('INSERT OR REPLACE INTO upgrades VALUES (?, ?, ?)', s.player, v.type, v.level);
      // la matricola segue l'oggetto
      const ref = `owned:${s.player}:${v.type}`;
      db.run('DELETE FROM object_ids WHERE ref = ?', ref);
      db.run('UPDATE object_ids SET ref = ? WHERE ref = ?', ref, `ground:${id}`);
    }
    db.run('DELETE FROM ground WHERE id = ?', id);
    this.g.log('pick', s.player, { id, key: v.type });
    after.push(() => this.gone(id));
    return { type: v.type, serial: v.serial };
  }
  private gone(id: number): void { this.all.delete(id); this.g.say(this.g.main, { t: 'litterGone', id }); }

  /** Tempo scaduto: perso per sempre, tranne gli unici, che da quel momento sono del museo. */
  tick(t: number): void {
    for (const v of [...this.all.values()]) if (t >= v.until) {
      const saved = !!v.item && findType(v.type).rarity === 'unique';
      this.db.tx(() => {
        if (v.item) this.db.run('UPDATE items SET place = ?, owner = NULL WHERE id = ?', saved ? 'hall' : 'lost', v.item);
        else this.db.run('DELETE FROM object_ids WHERE ref = ?', `ground:${v.id}`);
        this.db.run('DELETE FROM ground WHERE id = ?', v.id);
        this.g.log(saved ? 'toMuseum' : 'lost', null, { key: v.type, item: v.item });
      });
      this.gone(v.id);
      if (saved) this.g.broadcast({ t: 'rescued', type: v.type, serial: v.serial });
    }
  }
}
