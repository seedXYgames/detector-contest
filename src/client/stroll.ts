// Il giro dell'ubriacone: mete a caso nel villaggio e nei dintorni, raggiunte a piedi aggirando case, alberi e acqua.
// Tutto deriva dall'ora del server e dalla mappa: ogni giocatore lo vede nello stesso punto, senza passare dal server.
import { LASTS, type Act } from './antics';
import { Rng } from '../shared/rng';
import { bridgeAt, DUNGEON, HALLS, PARKING, shoreAt, solidGap, STATION, TreeIndex, type Box, type Vec2, type World } from '../shared/world';

/** Fin dove si spinge dal centro della piazza. */
export const ROAM = 46;
const SPEED = 0.72, N = ROAM * 2 + 1;
/** Secondi di un giro: ognuno finisce dove comincia il successivo. */
const ROUND = 480;
/** Dove non entra: edifici, ronda del Guardiano, posteggio. */
const CLOSED: Box[] = [STATION, ...HALLS, { ...DUNGEON, x1: -11.4 }, { x0: STATION.x1, x1: PARKING.x + 2.4, z0: 8, z1: 18 }];

export interface Spree { x: number; z: number; yaw: number; walking: boolean; /** mossa in corso e da quanti secondi */ act: Act | null; q: number }
interface Leg { from: number; to: number; path: Vec2[]; /** lunghezza della strada; 0 = sta fermo */ len: number; yaw: number; act: Act | null }

/** Che cosa fa quando si ferma. */
const pick = (r: number): Act => (r < 0.32 ? 'sip' : r < 0.52 ? 'toast' : r < 0.72 ? 'jig' : r < 0.87 ? 'doze' : 'fallB');
/** Divide una strada in due dopo `d` metri. */
function cut(path: Vec2[], d: number): [Vec2[], Vec2[]] {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], m = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < m) { const p = { x: a.x + ((b.x - a.x) * d) / m, z: a.z + ((b.z - a.z) * d) / m }; return [[...path.slice(0, i), p], [p, ...path.slice(i)]]; }
    d -= m;
  }
  return [path, path.slice(-1)];
}

export class Stroll {
  private free = new Uint8Array(N * N); private spots: number[] = [];
  private round = NaN; private legs: Leg[] = [];
  /** giro chiesto dalla chat, visibile solo a chi lo chiede */
  private own: { start: number; legs: Leg[] } | null = null;
  constructor(private world: World) {
    const local = <T extends Vec2>(l: T[]) => l.filter((t) => Math.hypot(t.x, t.z) < ROAM + 8), w = { ...world, trees: local(world.trees), rocks: local(world.rocks) }, trees = new TreeIndex(w), g = world.grid;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i - ROAM, z = j - ROAM;
      if (Math.hypot(x, z) > ROAM || !world.walkable[(z + g) * world.n + x + g] || shoreAt(world, x, z) < 0.8 || bridgeAt(world, x, z, 0.5)) continue;
      if (CLOSED.some((b) => x > b.x0 - 0.5 && x < b.x1 + 0.5 && z > b.z0 - 0.5 && z < b.z1 + 0.5) || solidGap(w, trees, x, z) < 0.6) continue;
      this.free[j * N + i] = 1;
    }
    // restano solo le celle collegate alla piazza
    const reach = this.flood(this.cell({ x: 0, z: -4 }));
    for (let k = 0; k < reach.length; k++) if (reach[k] < 0) this.free[k] = 0; else this.spots.push(k);
  }
  private cell(p: Vec2): number { return (Math.round(p.z) + ROAM) * N + Math.round(p.x) + ROAM; }
  private spot(k: number): Vec2 { return { x: (k % N) - ROAM, z: Math.floor(k / N) - ROAM }; }
  private open(p: Vec2): boolean { return Math.abs(p.x) <= ROAM && Math.abs(p.z) <= ROAM && this.free[this.cell(p)] === 1; }
  /** Da ogni cella, quella precedente sulla strada più corta da `root`. */
  private flood(root: number): Int32Array {
    const from = new Int32Array(N * N).fill(-1), queue = [root]; from[root] = root;
    for (let h = 0; h < queue.length; h++) {
      const k = queue[h], i = k % N;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const o = k + dx + dz * N;
        if (i + dx < 0 || i + dx >= N || o < 0 || o >= N * N || !this.free[o] || from[o] >= 0 || (dx && dz && !(this.free[k + dx] && this.free[k + dz * N]))) continue;
        from[o] = k; queue.push(o);
      }
    }
    return from;
  }
  private clear(a: Vec2, b: Vec2): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let i = 1; i < n; i++) if (!this.open({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) return false;
    return true;
  }
  /** Strada da `a` a `b`, tirata dritta dove si può. */
  private way(a: Vec2, b: Vec2): Vec2[] {
    const from = this.flood(this.cell(b)), steps = [a]; let k = this.cell(a);
    while (from[k] >= 0 && from[k] !== k) steps.push(this.spot((k = from[k])));
    const out = [a];
    for (let i = 0; i < steps.length - 1;) { let j = steps.length - 1; while (j > i + 1 && !this.clear(steps[i], steps[j])) j--; out.push(steps[j]); i = j; }
    return out;
  }
  private plan(rng: Rng, start: Vec2, end: Vec2, show: Act[] = []): Leg[] {
    const legs: Leg[] = [], long = (p: Vec2[]) => p.reduce((s, q, i) => s + (i ? Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);
    let t = 0, at = start, yaw = 0;
    const walk = (path: Vec2[]) => { const len = long(path); if (len < 0.1) return; legs.push({ from: t, to: (t += len / SPEED), path, len, yaw, act: null }); const [p, q] = path.slice(-2); yaw = Math.atan2(q.x - p.x, q.z - p.z); at = q; };
    const rest = (s: number, act: Act | null = null) => { legs.push({ from: t, to: (t += s), path: [at], len: 0, yaw, act }); };
    const perform = (act: Act) => { rest(LASTS[act], act); rest(0.7); };
    for (const act of show) perform(act);
    for (let miss = 0, tries = 0; miss < 10 && tries < 500; tries++) {
      // più spesso fra le case che nei prati
      const near = rng.next() < 0.6 ? 20 : ROAM, to = this.spot(this.spots[Math.floor(rng.next() * this.spots.length)]), pause = 1 + rng.next() * 3, act = pick(rng.next()), slip = rng.next(), where = 0.3 + 0.4 * rng.next();
      if (Math.hypot(to.x, to.z) > near || Math.hypot(to.x - at.x, to.z - at.z) < 6) continue;
      const path = this.way(at, to);
      if (t + (long(path) + long(this.way(to, end))) / SPEED + pause + LASTS[act] + 9 > ROUND) { miss++; continue; }
      // sulle strade lunghe spesso inciampa e finisce lungo disteso
      if (long(path) > 8 && slip < 0.45) { const [a, b] = cut(path, long(path) * where); walk(a); perform('fallF'); walk(b); } else walk(path);
      rest(pause / 2); perform(act); rest(pause / 2);
    }
    walk(this.way(at, end)); rest(Math.max(0, ROUND - t));
    return legs;
  }
  private home(n: number): Vec2 { const near = this.spots.filter((k) => { const p = this.spot(k); return Math.hypot(p.x, p.z) < 18; }); return this.spot(near[Math.floor(new Rng(`${this.world.seed}/spree/home/${n}`).next() * near.length)]); }

  /** Lo fa comparire davanti a chi guarda; falso se lì non c'è posto. */
  call(ms: number, x: number, z: number, yaw: number): boolean {
    for (const d of [5, 4, 6, 3, 7, 8]) for (const a of [0, 0.4, -0.4, 0.8, -0.8]) {
      const p = { x: Math.round(x + Math.sin(yaw + a) * d), z: Math.round(z + Math.cos(yaw + a) * d) };
      if (this.open(p)) { this.own = { start: ms / 1000, legs: this.plan(new Rng(`spree/${ms}`), p, p, ['sip', 'fallF', 'jig', 'fallB', 'toast', 'doze']) }; return true; }
    }
    return false;
  }
  /** Si sta vedendo il giro chiesto dalla chat. */
  get mine(): boolean { return !!this.own; }
  /** Dov'è e che cosa fa in questo momento. */
  where(ms: number): Spree | null {
    if (!this.spots.length) return null;
    const s = ms / 1000;
    if (this.own && s - this.own.start < ROUND) return this.pose(this.own.legs, Math.max(0, s - this.own.start));
    this.own = null;
    const n = Math.floor(s / ROUND);
    if (n !== this.round) { this.round = n; this.legs = this.plan(new Rng(`${this.world.seed}/spree/${n}`), this.home(n), this.home(n + 1)); }
    return this.pose(this.legs, s - n * ROUND);
  }
  private pose(legs: Leg[], t: number): Spree {
    const l = legs.find((q) => t < q.to) ?? legs[legs.length - 1], q = t - l.from;
    if (!l.len) return { ...l.path[0], yaw: l.yaw, walking: false, act: l.act, q };
    let d = q * SPEED;
    for (let i = 0; i + 1 < l.path.length; i++) {
      const a = l.path[i], b = l.path[i + 1], dx = b.x - a.x, dz = b.z - a.z, m = Math.hypot(dx, dz);
      if (d > m && i + 2 < l.path.length) { d -= m; continue; }
      // barcolla ai lati della strada, senza allargarsi vicino alle svolte
      const e = Math.min(d, m), side = Math.min(1, e / 1.5, (m - e) / 1.5) * (0.2 * Math.sin(q * 0.9) + 0.1 * Math.sin(q * 2.1 + 1));
      return { x: a.x + (dx * e + dz * side) / m, z: a.z + (dz * e - dx * side) / m, yaw: Math.atan2(dx, dz) + 0.28 * Math.cos(q * 0.9) + 0.12 * Math.sin(q * 2.3), walking: true, act: null, q };
    }
    return { ...l.path[l.path.length - 1], yaw: l.yaw, walking: false, act: null, q };
  }
}
