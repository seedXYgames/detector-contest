// I caddy della mappa del mese: chiunque può salire su uno libero e lasciarlo dove vuole. Quelli abbandonati tornano al loro posto.
import type { CaddyView } from '../src/shared/protocol';
import { bridgeAt, VILLAGE_CADDIES, VILLAGE_R, CADDY, caddyEnds, caddyHomes, solidGap, stepOff, type Pose, type Vec2 } from '../src/shared/world';
import type { Db } from './db';
import { refuse, type Field } from './field';

interface Caddy extends CaddyView { home: Pose; /** ora in cui è stato lasciato */ left: number }
/** Un caddy lasciato lontano torna al parcheggio dopo questo tempo, se nessuno è nei paraggi. */
const HOMING = { after: 10 * 60000, far: 25, seen: 90 };

export class Caddies {
  private list = new Map<number, Caddy>();
  constructor(private db: Db, private month: string, private field: Field, now: number) {
    let rows = db.all('SELECT * FROM caddies WHERE month = ?', month);
    if (!rows.length) {
      const homes = caddyHomes(field.world, field.trees, (c) => caddyEnds(c).every((e) => !field.targetsAround(e.x, e.z).some((i) => Math.hypot(i.x - e.x, i.z - e.z) < CADDY.r + 0.2)));
      db.tx(() => {
        db.run('DELETE FROM caddies');
        homes.forEach((h, i) => db.run('INSERT INTO caddies VALUES (?, ?, ?, ?, ?, ?, ?, ?)', month, i + 1, h.x, h.z, h.yaw, h.x, h.z, h.yaw));
      });
      rows = db.all('SELECT * FROM caddies WHERE month = ?', month);
    }
    // il posteggio del villaggio è stato spostato: chi ha ancora la casa vecchia trasloca, e se era fermo lì ci va subito
    const same = (a: { x: number; z: number }, b: Pose) => Math.hypot(a.x - b.x, a.z - b.z) < 0.05;
    const free = VILLAGE_CADDIES.filter((p) => !rows.some((r) => same({ x: r.home_x, z: r.home_z }, p)));
    for (const r of rows) {
      if (Math.hypot(r.home_x, r.home_z) > VILLAGE_R || VILLAGE_CADDIES.some((p) => same({ x: r.home_x, z: r.home_z }, p))) continue;
      const p = free.shift(); if (!p) break;
      const parked = Math.hypot(r.x - r.home_x, r.z - r.home_z) < 3;
      r.home_x = p.x; r.home_z = p.z; r.home_yaw = p.yaw;
      if (parked && !rows.some((o) => o !== r && Math.hypot(o.x - p.x, o.z - p.z) < 2)) { r.x = p.x; r.z = p.z; r.yaw = p.yaw; }
      db.run('UPDATE caddies SET x = ?, z = ?, yaw = ?, home_x = ?, home_z = ?, home_yaw = ? WHERE month = ? AND id = ?', r.x, r.z, r.yaw, p.x, p.z, p.yaw, month, r.id);
    }
    // il villaggio può cambiare con un aggiornamento: chi finirebbe dentro un muro torna al parcheggio
    const stuck = (p: Pose) => caddyEnds(p).some((e) => solidGap(field.world, field.trees, e.x, e.z) < 0.1);
    for (const r of rows) if (stuck({ x: r.x, z: r.z, yaw: r.yaw })) { r.x = r.home_x; r.z = r.home_z; r.yaw = r.home_yaw; }
    for (const r of rows) this.put({ id: r.id, serial: db.serial(`caddy:${month}:${r.id}`), x: r.x, z: r.z, yaw: r.yaw, by: null, home: { x: r.home_x, z: r.home_z, yaw: r.home_yaw }, left: now });
  }
  /** Parcheggiato diventa un ostacolo; in movimento no. */
  private put(c: Caddy): void { this.list.set(c.id, c); if (c.by === null) this.field.trees.caddies.set(c.id, c); else this.field.trees.caddies.delete(c.id); }
  private see = (c: Caddy): CaddyView => ({ id: c.id, serial: c.serial, x: +c.x.toFixed(3), z: +c.z.toFixed(3), yaw: +c.yaw.toFixed(3), by: c.by });
  views(): CaddyView[] { return [...this.list.values()].map(this.see); }
  view(id: number): CaddyView { return this.see(this.list.get(id)!); }

  /** Caddy libero a portata di mano. */
  free(id: number, who: Vec2): Pose {
    const c = this.list.get(id);
    if (!c || Math.hypot(c.x - who.x, c.z - who.z) > CADDY.reach + 0.4) return refuse('far');
    if (c.by !== null) refuse('caddyTaken');
    return c;
  }
  take(id: number, player: number): void { this.put({ ...this.list.get(id)!, by: player }); }
  drive(id: number, at: Pose): void { const c = this.list.get(id)!; c.x = at.x; c.z = at.z; c.yaw = at.yaw; }

  /** Lascia il caddy dove si trova e dice dove scende chi guidava. Un ponte non si può ostruire: da lì il caddy torna al parcheggio. */
  park(id: number, now: number): Vec2 {
    const c = this.list.get(id)!, onBridge = this.onBridge(id), at = { x: c.x, z: c.z };
    this.settle({ ...c, by: null, left: now, ...(onBridge ? c.home : {}) });
    return onBridge ? at : stepOff(this.field.world, this.field.trees, this.list.get(id)!);
  }
  onBridge(id: number): boolean { const c = this.list.get(id)!; return [c, ...caddyEnds(c)].some((e) => bridgeAt(this.field.world, e.x, e.z, 0.6)); }
  private settle(c: Caddy): void {
    this.db.run('UPDATE caddies SET x = ?, z = ?, yaw = ? WHERE month = ? AND id = ?', c.x, c.z, c.yaw, this.month, c.id);
    this.put(c);
  }
  /** Riporta al loro posto i caddy abbandonati, solo se nessuno può vederli sparire o comparire. */
  tidy(now: number, players: Vec2[]): CaddyView[] {
    const back: CaddyView[] = [], alone = (p: Vec2) => players.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > HOMING.seen);
    for (const c of [...this.list.values()]) {
      if (c.by !== null || now - c.left < HOMING.after || Math.hypot(c.x - c.home.x, c.z - c.home.z) < HOMING.far || !alone(c) || !alone(c.home)) continue;
      if (caddyEnds(c.home).some((e) => solidGap(this.field.world, this.field.trees, e.x, e.z) < CADDY.r)) continue;
      this.settle({ ...c, ...c.home, left: now });
      back.push(this.view(c.id));
    }
    return back;
  }
}
