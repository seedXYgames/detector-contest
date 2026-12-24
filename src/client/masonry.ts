// Pezzi da costruzione degli edifici: muri con aperture vere, finestre con telaio e vetro, falde piene, colonne tornite.
import type { Geo, V3 } from './geo';

/** Apertura in un muro: centro lungo il muro, larghezza, davanzale e architrave. */
export interface Hole { c: number; w: number; y0: number; y1: number }
/** Colori (e quindi materiali) di una finestra. */
export interface Sash { frame: number; sill: number; shutter?: number; curtain?: number }

/** Muro lungo x o z fra `from` e `to`, centrato in `at`: le aperture restano vuote per davvero. */
export function wall(g: Geo, along: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, thick: number, hex: number, holes: Hole[] = []): void {
  const put = (a: number, b: number, lo: number, hi: number): void => {
    if (b - a < 0.005 || hi - lo < 0.005) return;
    if (along === 'x') g.box((a + b) / 2, (lo + hi) / 2, at, b - a, hi - lo, thick, hex); else g.box(at, (lo + hi) / 2, (a + b) / 2, thick, hi - lo, b - a, hex);
  };
  let k = from;
  for (const h of [...holes].sort((a, b) => a.c - b.c)) {
    if (h.y0 >= y1 || h.y1 <= y0) continue;
    put(k, h.c - h.w / 2, y0, y1); put(h.c - h.w / 2, h.c + h.w / 2, y0, h.y0); put(h.c - h.w / 2, h.c + h.w / 2, h.y1, y1);
    k = h.c + h.w / 2;
  }
  put(k, to, y0, y1);
}

/** Finestra a più vetri in un'apertura. (x, z) = centro sul filo esterno, `turn` = verso dell'esterno (0 = +z). */
export function sash(g: Geo, glass: Geo, x: number, z: number, turn: number, h: Hole, thick: number, s: Sash, cols = 2, rows = 3): void {
  const w = h.w, H = h.y1 - h.y0, y = (h.y0 + h.y1) / 2, F = 0.09;
  g.push().tr(x, 0, z).ry(turn); glass.push().tr(x, 0, z).ry(turn);
  // cornice esterna, davanzale e cappello
  for (const e of [-1, 1]) g.box(e * (w / 2 + 0.055), y, 0.025, 0.13, H + 0.1, 0.09, s.frame);
  g.box(0, h.y1 + 0.075, 0.03, w + 0.32, 0.15, 0.12, s.frame); g.box(0, h.y1 + 0.17, 0.05, w + 0.42, 0.05, 0.18, s.sill);
  g.box(0, h.y0 - 0.04, 0.05, w + 0.34, 0.09, 0.24, s.sill);
  // telaio dentro lo spessore del muro
  const d = -thick * 0.45;
  for (const e of [-1, 1]) g.box(e * (w / 2 - F / 2), y, d, F, H, 0.1, s.frame);
  g.box(0, h.y1 - F / 2, d, w, F, 0.1, s.frame); g.box(0, h.y0 + F / 2, d, w, F, 0.1, s.frame);
  for (let i = 1; i < cols; i++) g.box(-w / 2 + (w * i) / cols, y, d, i * 2 === cols ? 0.075 : 0.035, H - F, 0.07, s.frame);
  for (let i = 1; i < rows; i++) g.box(0, h.y0 + (H * i) / rows, d, w - F, 0.035, 0.06, s.frame);
  glass.box(0, y, d, w - F, H - F, 0.02, 0xbfd8dc);
  // davanzale interno e tende raccolte
  g.box(0, h.y0 - 0.02, -thick - 0.05, w + 0.2, 0.05, 0.2, s.frame);
  if (s.curtain) for (const e of [-1, 1]) for (let i = 0; i < 4; i++) g.box(e * (w / 2 - 0.02 - i * 0.075), y + 0.03, -thick - 0.06 - (i % 2) * 0.025, 0.07, H + 0.2, 0.03, s.curtain);
  // persiane a stecche, aperte contro il muro
  if (s.shutter) for (const e of [-1, 1]) {
    const c = e * (w / 2 + 0.14 + w * 0.23), v = w * 0.44;
    for (const q of [-1, 1]) { g.box(c + (q * (v - 0.06)) / 2, y, 0.05, 0.06, H + 0.06, 0.05, s.shutter); g.box(c, y + (q * H) / 2, 0.05, v, 0.07, 0.05, s.shutter); }
    g.box(c, y, 0.05, v, 0.06, 0.05, s.shutter);
    const n = Math.round(H / 0.1);
    for (let i = 0; i < n; i++) { g.push().tr(c, h.y0 + ((i + 0.5) * H) / n, 0.045).rx(0.6); g.box(0, 0, 0, v - 0.1, 0.085, 0.014, s.shutter); g.pop(); }
  }
  g.pop(); glass.pop();
}

/** Falda piena: quattro punti della faccia superiore, spessore, colori di sopra, sotto e bordo. Nessun lato resta vuoto. */
export function slab(g: Geo, p: [V3, V3, V3, V3], t: number, top: number, under: number, edge: number): void {
  const u = p[1].map((v, i) => v - p[0][i]), w = p[3].map((v, i) => v - p[0][i]);
  let n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1); n = [n[0] / l, n[1] / l, n[2] / l];
  const q = p.map((v) => [v[0] - n[0] * t, v[1] - n[1] * t, v[2] - n[2] * t] as V3), mid = [0, 1, 2].map((i) => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4);
  g.quad(p[0], p[1], p[2], p[3], top, n); g.quad(q[0], q[1], q[2], q[3], under, [-n[0], -n[1], -n[2]]);
  for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; g.quad(a, b, q[(i + 1) % 4], q[i], edge, [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], (a[2] + b[2]) / 2 - mid[2]]); }
}

export interface RoofLook { top: number; under: number; edge: number; ridge: number }
/** Tetto a due falde sopra un rettangolo, con sporgenze, mantovane, colmo a coppi e travetti in vista. `ridge` = direzione del colmo. */
export function gable(g: Geo, x0: number, x1: number, z0: number, z1: number, eave: number, peak: number, over: number, end: number, ridge: 'x' | 'z', c: RoofLook, thick = 0.16): void {
  // si costruisce con il colmo lungo x e, se serve, si gira di un quarto
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = (ridge === 'x' ? x1 - x0 : z1 - z0) / 2 + end, W = (ridge === 'x' ? z1 - z0 : x1 - x0) / 2, k = (peak - eave) / W, R = W + over, low = eave - k * over;
  g.push().tr(cx, 0, cz); if (ridge === 'z') g.ry(Math.PI / 2);
  for (const s of [-1, 1]) {
    slab(g, [[-L, low, s * R], [L, low, s * R], [L, peak, 0], [-L, peak, 0]], thick, c.top, c.under, c.edge);
    g.box(0, low - 0.1, s * (R - 0.01), L * 2 + 0.04, 0.16, 0.05, c.edge);
    for (const e of [-1, 1]) g.beam([e * (L + 0.02), low - 0.06, s * (R + 0.02)], [e * (L + 0.02), peak - 0.04, 0], 0.07, c.edge, 0.26);
    const n = Math.max(3, Math.round(L * 2.2));
    for (let i = 0; i < n; i++) { const x = -L + 0.25 + ((L * 2 - 0.5) * i) / (n - 1); g.beam([x, low - 0.2, s * (R - 0.08)], [x, low - 0.2 + k * (over + 0.1), s * (W - 0.18)], 0.08, c.edge, 0.12); }
  }
  const n = Math.round((L * 2) / 0.34);
  for (let i = 0; i < n; i++) g.cyl(-L + ((i + 0.5) * L * 2) / n, peak + 0.01, 0, 0.13, 0.15, (L * 2) / n + 0.03, c.ridge, 'x', 8);
  g.pop();
}
/** Timpano pieno fra il muro e il tetto: chiude ogni fessura sotto la falda. (x, z) = mezzeria, `turn` 0 = guarda ±z. */
export function gableWall(g: Geo, x: number, z: number, turn: number, half: number, y0: number, eave: number, peak: number, thick: number, hex: number): void {
  g.push().tr(x, 0, z).ry(turn);
  for (const s of [-1, 1]) { const d = (s * thick) / 2; if (eave > y0) g.quad([-half, y0, d], [half, y0, d], [half, eave, d], [-half, eave, d], hex, [0, 0, s]); g.tri([-half, eave, d], [half, eave, d], [0, peak, d], hex, [0, 0, s]); }
  g.pop();
}

/** Solido tornito: profilo di coppie [raggio, quota] dal basso. */
export function lathe(g: Geo, x: number, z: number, profile: [number, number][], hex: number, segs = 32): void {
  const mark = g.mark, jit = g.jit; g.jit = 0;
  for (let j = 0; j + 1 < profile.length; j++) {
    const [r0, y0] = profile[j], [r1, y1] = profile[j + 1], dr = r1 - r0, dy = y1 - y0;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2, b = ((i + 1) / segs) * Math.PI * 2, m = (a + b) / 2, p = (r: number, t: number, y: number): V3 => [x + Math.cos(t) * r, y, z + Math.sin(t) * r], hint: V3 = [Math.cos(m) * dy, -dr, Math.sin(m) * dy];
      if (r0 < 1e-4) g.tri(p(0, 0, y0), p(r1, a, y1), p(r1, b, y1), hex, hint); else if (r1 < 1e-4) g.tri(p(r0, a, y0), p(r0, b, y0), p(0, 0, y1), hex, hint);
      else g.quad(p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), p(r1, a, y1), hex, hint);
    }
  }
  g.jit = jit; g.soften(mark);
}
/** Colonna con base, fusto scanalato appena rastremato e capitello. */
export function column(g: Geo, x: number, z: number, y0: number, y1: number, r: number, hex: number): void {
  const b = y0 + 0.14;
  g.box(x, y0 + 0.07, z, r * 2.5, 0.14, r * 2.5, hex);
  lathe(g, x, z, [[r * 1.2, b], [r * 1.24, b + 0.05], [r * 1.05, b + 0.11], [r * 1.12, b + 0.16], [r, b + 0.21]], hex, 24);
  const n = 20, lo = b + 0.21, hi = y1 - 0.34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = ((i + 0.5) / n) * Math.PI * 2, e = ((i + 1) / n) * Math.PI * 2;
    const p = (t: number, k: number, y: number): V3 => [x + Math.cos(t) * r * k, y, z + Math.sin(t) * r * k];
    g.quad(p(a, 1, lo), p(c, 0.92, lo), p(c, 0.8, hi), p(a, 0.87, hi), hex, [Math.cos(a), 0, Math.sin(a)]); g.quad(p(c, 0.92, lo), p(e, 1, lo), p(e, 0.87, hi), p(c, 0.8, hi), hex, [Math.cos(e), 0, Math.sin(e)]);
  }
  lathe(g, x, z, [[r * 0.87, hi], [r * 0.98, hi + 0.04], [r * 0.88, hi + 0.08], [r * 1.18, hi + 0.2]], hex, 24);
  g.box(x, y1 - 0.07, z, r * 2.6, 0.14, r * 2.6, hex);
}
