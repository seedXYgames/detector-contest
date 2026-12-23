// Percorsi a piedi per i giocatori di prova: una sola visita del terreno, con la strada di ritorno da ogni cella.
import type { Vec2, World } from '../src/shared/world';

const made = new WeakMap<World, Nav>();

export class Nav {
  /** cella da cui si arriva a ciascuna cella partendo dalla radice; -1 = irraggiungibile */
  private readonly from: Int32Array;

  static of(w: World, root: Vec2): Nav {
    let n = made.get(w);
    if (!n) made.set(w, (n = new Nav(w, root)));
    return n;
  }
  private constructor(private readonly w: World, root: Vec2) {
    const { n, walkable } = w, from = (this.from = new Int32Array(n * n).fill(-1)), queue = new Int32Array(n * n);
    let head = 0, tail = 0;
    queue[tail++] = this.cell(root.x, root.z); from[queue[0]] = queue[0];
    while (head < tail) {
      const k = queue[head++];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const o = k + dx + dz * n;
        if (!walkable[o] || from[o] >= 0) continue;
        // in diagonale solo se non si taglia uno spigolo
        if (dx && dz && !(walkable[k + dx] && walkable[k + dz * n])) continue;
        from[o] = k; queue[tail++] = o;
      }
    }
  }
  private cell(x: number, z: number): number { return (Math.round(z) + this.w.grid) * this.w.n + Math.round(x) + this.w.grid; }
  private spot(k: number): Vec2 { return { x: (k % this.w.n) - this.w.grid, z: Math.floor(k / this.w.n) - this.w.grid }; }

  reachable(x: number, z: number): boolean { const g = this.w.half - 2; return Math.abs(x) < g && Math.abs(z) < g && this.from[this.cell(x, z)] >= 0; }
  /** Cella raggiungibile più vicina. */
  private snap(p: Vec2): number {
    for (let r = 0; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++)
      if (Math.max(Math.abs(i), Math.abs(j)) === r && this.reachable(p.x + i, p.z + j)) return this.cell(p.x + i, p.z + j);
    return -1;
  }
  /** In linea retta, senza acqua né muri. Tronchi e sassi si aggirano camminando. */
  clear(a: Vec2, b: Vec2): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(d / 0.5);
    for (let i = 1; i <= steps; i++) if (!this.reachable(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
    return true;
  }
  /** Punti da toccare per andare da `a` a `b`; null se non ci si arriva. */
  path(a: Vec2, b: Vec2): Vec2[] | null {
    if (this.clear(a, b)) return [b];
    const s = this.snap(a), e = this.snap(b);
    if (s < 0 || e < 0) return null;
    const trail = (k: number): number[] => { const out = [k]; while (this.from[k] !== k) out.push((k = this.from[k])); return out; };
    const up = trail(s), down = trail(e);
    // le due strade verso la radice si uniscono: il tratto comune non serve
    while (up.length > 1 && down.length > 1 && up.at(-2) === down.at(-2)) { up.pop(); down.pop(); }
    return [...up, ...down.reverse().slice(1)].map((k) => this.spot(k)).concat(b);
  }
}
