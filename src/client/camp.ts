// Il campeggio: tende canadesi di tela con teli che cadono a pieghe, tiranti e picchetti; legna e sacchi a pelo.
import type { Geo, V3 } from './geo';
import { mixHex } from './geo';
import { lathe } from './masonry';

const POLE = 0x8a5f3c, ROPE = 0xd9c9a0, PEG = 0x4a3426, INNER = 0xf0e2c4, FLOOR = 0x5a4a3a;

/** Telo: griglia di punti morbida, visibile dai due lati, con il rovescio più scuro. */
function cloth(g: Geo, n: number, m: number, hex: number, inside: number, out: V3, at: (u: number, v: number) => V3): void {
  const jit = g.jit; g.jit = 0;
  for (const s of [1, -1]) {
    const mark = g.mark, q = (i: number, j: number): V3 => { const p = at(i / n, j / m); return s > 0 ? p : [p[0] - out[0] * 0.012, p[1] - out[1] * 0.012, p[2] - out[2] * 0.012]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) g.quad(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1), s > 0 ? hex : inside, [out[0] * s, out[1] * s, out[2] * s]);
    g.soften(mark, 0.3);
  }
  g.jit = jit;
}

/** Tenda canadese: colmo lungo z, ingresso verso −z. */
function tent(g: Geo, x: number, z: number, hex: number): void {
  const W = 1.12, L = 1.3, H = 1.62, dark = mixHex(hex, 0, 0.3), trim = mixHex(hex, 0xffffff, 0.28);
  // la tela si incurva fra i pali e scende concava fino a terra
  const ridge = (u: number) => H - 0.07 * Math.sin(u * Math.PI), wave = (u: number, v: number) => Math.sin(u * 19 + v * 3) * 0.014 * v + Math.sin(u * 7 + 1) * 0.012 * v;
  g.push().tr(x, 0, z);
  for (const s of [-1, 1]) {
    const side = (u: number, v: number): V3 => { const sag = Math.sin(v * Math.PI) * (0.05 + 0.05 * Math.sin(u * Math.PI)); return [s * (v * W - sag * 0.75 + wave(u, v)), Math.max(0.015, ridge(u) * (1 - v) - sag * 0.55), -L + u * L * 2]; };
    cloth(g, 18, 9, hex, dark, [s * 0.82, 0.57, 0], side);
    // orlo rinforzato in basso e lungo il colmo
    for (let i = 0; i < 18; i++) { const a = side(i / 18, 0.985), b = side((i + 1) / 18, 0.985); g.beam([a[0], 0.04, a[2]], [b[0], 0.04, b[2]], 0.035, trim, 0.05); const c = side(i / 18, 0), d = side((i + 1) / 18, 0); if (s > 0) g.beam([0, c[1] + 0.012, c[2]], [0, d[1] + 0.012, d[2]], 0.06, trim, 0.03); }
    // fondo chiuso e lembi dell'ingresso raccolti ai lati
    cloth(g, 6, 8, INNER, mixHex(INNER, 0, 0.2), [0, 0, 1], (u, v) => [s * u * v * W * 0.98, H * (1 - v), L - 0.03 - Math.sin(v * Math.PI) * 0.03]);
    cloth(g, 8, 10, hex, INNER, [s * 0.3, 0, -1], (u, v) => { const open = Math.sin(Math.min(1, v * 1.15) * Math.PI) ** 0.7 * 0.34 * v ** 0.4 + 0.42 * v, a = s * v * W, b = a - s * (v * W - Math.min(v * W, open)); return [b + (a - b) * u, H * (1 - v), -L - 0.02 - Math.sin(u * Math.PI * 2.5) * 0.045 * v]; });
    g.beam([s * 0.62, 0.72, -L - 0.05], [s * 0.74, 0.66, -L - 0.02], 0.05, trim, 0.03);
    // tiranti e picchetti
    for (const u of [0.06, 0.5, 0.94]) { const a = side(u, 0.52), e: V3 = [s * (W + 0.42), 0.05, a[2] * 1.06]; g.beam(a, e, 0.013, ROPE); g.beam([e[0] - s * 0.03, 0.13, e[2]], [e[0] + s * 0.03, -0.06, e[2]], 0.03, PEG); }
    // pali incrociati davanti e dietro
    for (const e of [-1, 1]) g.beam([s * 0.5, 0, e * (L + 0.05)], [-s * 0.07, H + 0.2, e * (L + 0.05)], 0.045, POLE);
  }
  for (const e of [-1, 1]) { g.beam([0, H + 0.04, e * L], [0, 0.05, e * (L + 0.85)], 0.013, ROPE); g.beam([0, 0.13, e * (L + 0.82)], [0, -0.05, e * (L + 0.9)], 0.03, PEG); g.sphere(0, H + 0.05, e * (L + 0.05), 0.045, 0.06, 0.06, ROPE, 8, 6); }
  // dentro: telo a terra, sacco a pelo arrotolato a metà e cuscino
  g.box(0, 0.02, 0, W * 1.7, 0.03, L * 1.94, FLOOR);
  const m = g.mark; g.sphere(-0.36, 0.13, 0.1, 0.29, 0.11, 0.86, mixHex(hex, 0x2a4a7a, 0.55), 18, 10); g.sphere(-0.36, 0.17, 0.92, 0.25, 0.09, 0.15, INNER, 14, 8); g.soften(m);
  lathe(g, 0.46, 0.75, [[0, 0.04], [0.17, 0.05], [0.2, 0.12], [0.2, 0.3], [0.15, 0.4], [0.05, 0.42], [0, 0.42]], 0x7a4a2c, 16);
  g.pop();
}
export const TENTS: [number, number][] = [[-2.6, 0.6], [2.5, 0.9]];
/** Punto del fuoco nel campeggio, in coordinate locali. */
export const PIT = { x: 0, y: 0.1, z: -1.4 };
export function camp(g: Geo): void {
  tent(g, ...TENTS[0], 0xa8703f); tent(g, ...TENTS[1], 0x4a6f5e);
  // legna in piramide dentro il braciere, treppiede con il gancio
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; g.push().tr(PIT.x, 0, PIT.z); g.beam([Math.cos(a) * 0.27, 0.12, Math.sin(a) * 0.27], [-Math.cos(a) * 0.03, 0.42, -Math.sin(a) * 0.03], 0.075, i % 2 ? 0x3a2a20 : POLE); g.pop(); }
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.beam([PIT.x + Math.cos(a) * 0.62, 0, PIT.z + Math.sin(a) * 0.62], [PIT.x - Math.cos(a) * 0.05, 1.32, PIT.z - Math.sin(a) * 0.05], 0.035, PEG); }
  g.beam([PIT.x, 1.27, PIT.z], [PIT.x, 0.93, PIT.z], 0.012, 0x2b2b2e);
  // catasta
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) g.cyl(-0.95, 0.08 + j * 0.13, 0.55 + i * 0.16 + j * 0.08, 0.075, 0.07, 0.62, (i + j) % 2 ? POLE : 0xb98d5e, 'x', 9);
}
