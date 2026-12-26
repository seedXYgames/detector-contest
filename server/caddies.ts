// I caddy della mappa del mese. In giro per la valle chiunque sale su uno libero, e quelli abbandonati tornano al loro posto.
// Al posteggio si affittano e si comprano: quelli li guida solo chi li ha presi, e se ne vanno in una nuvoletta.
import type { CaddyView, Passenger } from '../src/shared/protocol';
import { bridgeAt, BAYS, clearLine, PARKING, rollCaddy, shoreAt, VILLAGE_CADDIES, VILLAGE_R, CADDY, caddyEnds, caddyHomes, solidGap, stepOff, type Pose, type Vec2 } from '../src/shared/world';
import type { Db } from './db';
import { refuse, type Field } from './field';

interface Caddy extends CaddyView { home: Pose; /** ora in cui è stato lasciato */ left: number; /** ultimo avviso di scadenza, in minuti */ warned?: number }
/** I caddy affittati e comprati hanno numeri a parte, mai riusati finché il server è acceso. */
let nextId = 10_000;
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
    // al posteggio restano solo i caddy in mostra: gli altri del villaggio lasciano libere le piazzole
    const same = (a: { x: number; z: number }, b: Pose) => Math.hypot(a.x - b.x, a.z - b.z) < 0.05;
    const town = rows.filter((r) => Math.hypot(r.home_x, r.home_z) < VILLAGE_R);
    VILLAGE_CADDIES.forEach((p, i) => {
      const r = town.find((o) => same({ x: o.home_x, z: o.home_z }, p)) ?? town.filter((o) => !VILLAGE_CADDIES.some((q) => same({ x: o.home_x, z: o.home_z }, q)))[i]; if (!r) return;
      r.x = r.home_x = p.x; r.z = r.home_z = p.z; r.yaw = r.home_yaw = p.yaw; r.shop = true;
      db.run('UPDATE caddies SET x = ?, z = ?, yaw = ?, home_x = ?, home_z = ?, home_yaw = ? WHERE month = ? AND id = ?', p.x, p.z, p.yaw, p.x, p.z, p.yaw, month, r.id);
    });
    const spare = new Set(town.filter((r) => !r.shop).map((r) => r.id));
    for (const id of spare) db.run('DELETE FROM caddies WHERE month = ? AND id = ?', month, id);
    rows = rows.filter((r) => !spare.has(r.id));
    // il villaggio può cambiare con un aggiornamento: chi finirebbe dentro un muro torna al parcheggio
    const stuck = (p: Pose) => caddyEnds(p).some((e) => solidGap(field.world, field.trees, e.x, e.z) < 0.1);
    for (const r of rows) if (stuck({ x: r.x, z: r.z, yaw: r.yaw })) { r.x = r.home_x; r.z = r.home_z; r.yaw = r.home_yaw; }
    for (const r of rows) this.put({ id: r.id, serial: db.serial(`caddy:${month}:${r.id}`), x: r.x, z: r.z, yaw: r.yaw, by: null, home: { x: r.home_x, z: r.home_z, yaw: r.home_yaw }, left: now, ...(r.shop ? { shop: true } : {}) });
    // chi ha un noleggio in corso ritrova il suo caddy dove l'aveva lasciato, o al posteggio se la mappa è cambiata
    for (const r of db.all('SELECT r.*, p.name FROM rentals r JOIN players p ON p.id = r.player')) {
      const at = { x: r.x, z: r.z, yaw: r.yaw }, ok = r.month === month && caddyEnds(at).every((e) => solidGap(field.world, field.trees, e.x, e.z) > 0.1);
      this.deliver({ owner: r.player, name: r.name, color: r.color, until: r.until }, ok ? at : this.bay(), now);
    }
  }
  /** Parcheggiato diventa un ostacolo; in movimento no. */
  private put(c: Caddy): void { this.list.set(c.id, c); if (c.by === null) this.field.trees.caddies.set(c.id, c); else this.field.trees.caddies.delete(c.id); }
  private see = (c: Caddy): CaddyView => ({ id: c.id, serial: c.serial, x: +c.x.toFixed(3), z: +c.z.toFixed(3), yaw: +c.yaw.toFixed(3), by: c.by, ...(c.seats?.some((p) => p !== null) ? { seats: [...c.seats] as [number | null, number | null] } : {}), ...(c.shop ? { shop: true } : {}), ...(c.owner === undefined ? {} : { owner: c.owner, name: c.name, color: c.color, ...(c.item ? { item: c.item } : {}), ...(c.until ? { until: c.until } : {}) }) });
  views(): CaddyView[] { return [...this.list.values()].map(this.see); }
  view(id: number): CaddyView { return this.see(this.list.get(id)!); }

  /** Posto libero su un caddy a portata di mano: 0 = guida. Sui caddy privati guida solo il proprietario, ma quando è a bordo può portare altri. */
  free(id: number, who: Vec2, player: number): 0 | Passenger {
    const c = this.list.get(id);
    if (!c || Math.hypot(c.x - who.x, c.z - who.z) > CADDY.reach + 0.4) return refuse('far');
    if (c.shop) refuse('caddyShop');
    if (c.by === null) return c.owner !== undefined && c.owner !== player ? refuse('caddyPrivate') : 0;
    return c.seats?.[0] == null ? 1 : c.seats[1] === null ? 2 : refuse('caddyFull');
  }
  take(id: number, player: number): void { this.put({ ...this.list.get(id)!, by: player }); }
  sit(id: number, seat: Passenger, player: number | null): void { const c = this.list.get(id); if (c) (c.seats ??= [null, null])[seat - 1] = player; }
  /** Chi è a bordo oltre a chi guida. */
  aboard(id: number): number[] { return (this.list.get(id)?.seats ?? []).filter((p) => p !== null) as number[]; }
  /** Dove mette i piedi chi scende mentre il caddy resta dov'è, o prosegue. */
  exit(id: number): Vec2 { return stepOff(this.field.world, this.field.trees, this.list.get(id)!); }
  drive(id: number, at: Pose): void { const c = this.list.get(id)!; c.x = at.x; c.z = at.z; c.yaw = at.yaw; }

  /** Lascia il caddy dove si trova e dice dove scende chi guidava. Un ponte non si può ostruire: da lì il caddy torna al parcheggio. */
  park(id: number, now: number): Vec2 {
    const c = this.list.get(id)!, onBridge = this.onBridge(id), at = { x: c.x, z: c.z };
    this.settle({ ...c, by: null, left: now, ...(onBridge ? c.home : {}) });
    return onBridge ? at : stepOff(this.field.world, this.field.trees, this.list.get(id)!);
  }
  onBridge(id: number): boolean { const c = this.list.get(id)!; return [c, ...caddyEnds(c)].some((e) => bridgeAt(this.field.world, e.x, e.z, 0.6)); }
  private settle(c: Caddy): void {
    if (c.until) this.keep(c); else if (c.owner === undefined) this.db.run('UPDATE caddies SET x = ?, z = ?, yaw = ? WHERE month = ? AND id = ?', c.x, c.z, c.yaw, this.month, c.id);
    this.put(c);
  }

  // ------------------------------------------------------------ affittati e comprati

  private keep(c: Caddy): void { this.db.run('INSERT OR REPLACE INTO rentals VALUES (?, ?, ?, ?, ?, ?, ?)', c.owner, c.until, c.color, this.month, c.x, c.z, c.yaw); }
  deliver(o: { owner: number; name: string; color: number; item?: string; until?: number }, at: Pose, now: number): CaddyView {
    const id = nextId++, c: Caddy = { ...o, id, serial: '', x: at.x, z: at.z, yaw: at.yaw, by: null, home: { ...BAYS[0] }, left: now };
    this.put(c); if (c.until) this.keep(c);
    return this.see(c);
  }
  rental(player: number): Caddy | undefined { return [...this.list.values()].find((c) => c.owner === player && c.until); }
  called(player: number): Caddy | undefined { return [...this.list.values()].find((c) => c.owner === player && c.item); }
  rentals(): Caddy[] { return [...this.list.values()].filter((c) => c.until); }
  owned(): Caddy[] { return [...this.list.values()].filter((c) => c.item); }
  extend(c: Caddy, until: number): CaddyView { c.until = until; c.warned = undefined; this.keep(c); return this.see(c); }
  vanish(id: number): void {
    const c = this.list.get(id); if (!c) return;
    this.list.delete(id); this.field.trees.caddies.delete(id);
    if (c.until) this.db.run('DELETE FROM rentals WHERE player = ?', c.owner);
  }
  /** Un caddy della valle torna di colpo dove sta di solito. */
  sendHome(id: number, now: number): CaddyView { const c = this.list.get(id)!; this.settle({ ...c, ...c.home, by: null, left: now }); return this.view(id); }
  /** C'è posto per un caddy: fuori da muri, acqua, ponti e altri ostacoli. */
  private fits(p: Pose): boolean {
    const { world: w, trees } = this.field, q = rollCaddy(w, trees, p.x, p.z, p.yaw);
    return Math.hypot(q.x - p.x, q.z - p.z) < 0.01 && [p, ...caddyEnds(p)].every((e) => solidGap(w, trees, e.x, e.z) > CADDY.r && shoreAt(w, e.x, e.z) > 0.8 && !bridgeAt(w, e.x, e.z, 1));
  }
  /** Piazzola libera al posteggio; se sono occupate, lì attorno. */
  bay(): Pose {
    const row = (d: number) => [0, 2.2, -2.2, 4.4, -4.4, 6.6].map((z) => ({ x: PARKING.x + d, z: 13 + z, yaw: Math.PI / 2 }));
    return [...BAYS, ...[4.2, 7, 9.8].flatMap(row)].find((p) => this.fits(p)) ?? { ...BAYS[0] };
  }
  /** Accanto a chi lo chiama, girato come lui, senza finire addosso a nessuno. */
  beside(who: Vec2 & { yaw: number }, others: Vec2[]): Pose | null {
    const { world: w, trees } = this.field;
    for (const d of [2.1, 2.7, 3.5, 4.5]) for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, 0, Math.PI * 0.75, -Math.PI * 0.75, Math.PI]) {
      const p = { x: who.x + Math.sin(who.yaw + a) * d, z: who.z + Math.cos(who.yaw + a) * d, yaw: who.yaw };
      if (this.fits(p) && clearLine(w, trees, who, p) && [who, ...others].every((o) => caddyEnds(p).every((e) => Math.hypot(e.x - o.x, e.z - o.z) > CADDY.r + 0.4))) return p;
    }
    return null;
  }

  /** Riporta al loro posto i caddy abbandonati, solo se nessuno può vederli sparire o comparire. */
  tidy(now: number, players: Vec2[]): CaddyView[] {
    const back: CaddyView[] = [], alone = (p: Vec2) => players.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > HOMING.seen);
    for (const c of [...this.list.values()]) {
      if (c.owner !== undefined || c.shop || c.by !== null || now - c.left < HOMING.after || Math.hypot(c.x - c.home.x, c.z - c.home.z) < HOMING.far || !alone(c) || !alone(c.home)) continue;
      if (caddyEnds(c.home).some((e) => solidGap(this.field.world, this.field.trees, e.x, e.z) < CADDY.r)) continue;
      this.settle({ ...c, ...c.home, left: now });
      back.push(this.view(c.id));
    }
    return back;
  }
}
