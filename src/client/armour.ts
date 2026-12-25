// Tenute da cercatore a fasce di livello: ognuna è un mestiere della ricerca, con gli attrezzi suoi. Il colore scelto dal giocatore va sulle stoffe.
import type { ArmourStyle } from '../shared/catalog';
import { Clay, type Soft, Stuff, type Surface } from './clay';
import { mixHex, type V3 } from './geo';

interface Suit { /** metallo o parte dura */ plate: number; /** bordi e finiture */ trim: number; /** lampade, lenti e cristalli */ gem: number; /** cuoio o tela del gilet */ body: number }
const SUITS: Record<ArmourStyle, Suit> = {
  hide: { plate: 0x9a6a3a, trim: 0xc9a562, gem: 0, body: 0x7b4a28 },
  iron: { plate: 0x97a2aa, trim: 0xf0b32c, gem: 0xfff0a8, body: 0x4d565e },
  bronze: { plate: 0xc07c3a, trim: 0xe9c274, gem: 0x4fd6b8, body: 0x643c25 },
  tiger: { plate: 0x8a5a2f, trim: 0x6b4327, gem: 0, body: 0xc09a5c },
  dragon: { plate: 0xc27a42, trim: 0xe3b066, gem: 0xffc45a, body: 0x1d6a63 },
  night: { plate: 0x353843, trim: 0x9c2634, gem: 0xff2b3d, body: 0x22242c },
  lion: { plate: 0xe2ab3c, trim: 0xfff0cf, gem: 0xe0303a, body: 0x8a2f2a },
  aurora: { plate: 0x9fc4dd, trim: 0xf0fbff, gem: 0x59e6ff, body: 0x55708f },
  grail: { plate: 0xf3efe4, trim: 0xe9b53f, gem: 0xffe07a, body: 0xece4d2 },
};
export const suitOf = (style: string): ArmourStyle | null => (style in SUITS ? (style as ArmourStyle) : null);
const dark = (c: number, k = 0.3) => mixHex(c, 0x120d10, k), light = (c: number, k = 0.3) => mixHex(c, 0xffffff, k);
const SIDES = [-1, 1] as const;

/** Lastra curva attorno all'asse y: raggi, altezze e arco (0 = davanti, + = verso `s`). `teeth` = orlo a scaglie. */
function panel(r: number, y0: number, y1: number, from: number, to: number, s = 1, flare = 0, thick = 0.012, point = 0, teeth = 0): Surface {
  const out: Surface = { pos: [], nor: [], idx: [] }, A = 20, H = 6;
  const at = (u: number, v: number, d: number): V3 => { const a = from + (to - from) * u, edge = Math.abs(u * 2 - 1), low = y0 + point * edge + (teeth ? 0.014 * (1 - Math.abs(Math.sin(u * teeth * Math.PI))) : 0), R = r + flare * (1 - v) + d - 0.006 * edge ** 6; return [s * Math.sin(a) * R, low + (y1 - low) * v, Math.cos(a) * R]; };
  const face = (n: number, m: number, f: (i: number, j: number) => V3, way: (i: number, j: number) => V3) => {
    const base = out.pos.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { out.pos.push(...f(i, j)); out.nor.push(...way(i, j)); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; out.idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); }
  };
  const side = (k: number) => (i: number): V3 => { const a = from + ((to - from) * i) / A, t = flare / (y1 - y0), l = Math.hypot(1, t); return [(k * s * Math.sin(a)) / l, (k * t) / l, (k * Math.cos(a)) / l]; };
  face(A, H, (i, j) => at(i / A, j / H, thick), side(1)); face(A, H, (i, j) => at(i / A, j / H, 0), side(-1));
  for (const v of [0, 1]) face(A, 1, (i, j) => at(i / A, v, j * thick), () => [0, v ? 1 : -1, 0]);
  for (const u of [0, 1]) { const a = u ? to : from, k = u ? 1 : -1; face(H, 1, (i, j) => at(u, i / H, j * thick), () => [k * s * Math.cos(a), 0, -k * Math.sin(a)]); }
  return out;
}
/** Cristallo sfaccettato, da `a` alla punta `b`. */
function shard(g: Soft, a: V3, b: V3, r: number, hex: number, sides = 5): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((v) => v / l), t = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]]; const k = Math.hypot(...u); u = u.map((v) => v / k);
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], s: Surface = { pos: [], nor: [], idx: [] };
  const at = (i: number, q: number, h: number): V3 => { const n = (i / sides) * Math.PI * 2, x = Math.cos(n) * q, y = Math.sin(n) * q; return [0, 1, 2].map((j) => a[j] + u[j] * x + v[j] * y + d[j] * h) as V3; };
  const face = (...p: V3[]) => {
    const [o, m, n] = p, e = [m[0] - o[0], m[1] - o[1], m[2] - o[2]], f = [n[0] - o[0], n[1] - o[1], n[2] - o[2]]; let N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const q = Math.hypot(...N) || 1, mid = p.reduce((z, c) => [z[0] + c[0] / p.length, z[1] + c[1] / p.length, z[2] + c[2] / p.length], [0, 0, 0]);
    const h = (mid[0] - a[0]) * w[0] + (mid[1] - a[1]) * w[1] + (mid[2] - a[2]) * w[2], out = N.reduce((z, c, j) => z + c * (mid[j] - a[j] - w[j] * h), 0) < 0 ? -1 : 1; N = N.map((c) => (c / q) * out);
    const base = s.pos.length / 3; for (const c of p) { s.pos.push(...c); s.nor.push(...N); } s.idx.push(base, base + 1, base + 2); if (p.length > 3) s.idx.push(base, base + 2, base + 3);
  };
  for (let i = 0; i < sides; i++) { face(at(i, r * 0.72, 0), at(i + 1, r * 0.72, 0), at(i + 1, r, 0.62), at(i, r, 0.62)); face(at(i, r, 0.62), at(i + 1, r, 0.62), at(0, 0, 1)); }
  g.sheet(s, hex);
}
// ---------------------------------------------------------------- attrezzatura
/** Lente o lampada: accesa se `on`, altrimenti vetro. */
const lens = (g: Soft, x: number, y: number, z: number, r: number, hex: number, on = true): void => { g.of(on ? Stuff.Gem : Stuff.Gloss).sphere(x, y, z, r, r, r * 0.42, hex, 14, 8); };
/** Lampada frontale, rivolta in avanti. */
function lamp(g: Soft, x: number, y: number, z: number, r: number, rim: number, light: number): void {
  g.of(Stuff.Metal).cyl(x, y, z, r * 0.8, r, r * 1.1, dark(rim, 0.25), 'z', 18).ring(x, y, z + r * 0.55, r * 0.95, r * 0.24, rim, 16); lens(g, x, y, z + r * 0.5, r * 0.82, light);
}
/** Quadrante con lancetta: bussola, manometro od orologio. */
function dial(g: Soft, x: number, y: number, z: number, r: number, rim: number, needle: number, turn = 0.6, face = 0xf7edd2): void {
  g.push().tr(x, y, z).of(Stuff.Metal).cyl(0, 0, 0, r, r, r * 0.5, rim, 'z', 20).of(Stuff.Gloss).cyl(0, 0, r * 0.16, r * 0.8, r * 0.8, r * 0.3, face, 'z', 18).rz(turn);
  g.of(Stuff.Plain).box(0, r * 0.3, r * 0.33, r * 0.17, r * 0.62, r * 0.08, needle).box(0, -r * 0.24, r * 0.33, r * 0.13, r * 0.46, r * 0.08, 0x2b3a44).of(Stuff.Metal).sphere(0, 0, r * 0.35, r * 0.13, r * 0.13, r * 0.08, rim, 8, 5).pop();
}
/** Tasca con patta e bottone; `ry` la gira attorno al corpo. */
function pouch(g: Soft, x: number, y: number, z: number, ry: number, w: number, h: number, d: number, hex: number, trim: number): void {
  g.push().tr(x, y, z).ry(ry).of(Stuff.Leather).box(0, 0, 0, w, h, d, hex).box(0, h * 0.3, d * 0.16, w * 1.08, h * 0.45, d, dark(hex, 0.28)).of(Stuff.Metal).sphere(0, h * 0.14, d * 0.68, w * 0.09, h * 0.09, d * 0.16, trim, 8, 5).pop();
}
/** Mappa arrotolata, legata con due spaghi. */
function scroll(g: Soft, a: V3, b: V3, r: number): void {
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  g.of(Stuff.Cloth).tube([a, at(0.5), b], r, 0xeedcae).of(Stuff.Leather); for (const t of [0.25, 0.75]) g.tube([at(t - 0.035), at(t + 0.035)], r * 1.18, 0xa23a2c);
}
/** Piastra da ricerca: anello, tre razze e mozzo. `flat` = distesa, altrimenti di fronte. */
function plateau(g: Soft, at: V3, r: number, tube: number, hex: number, tilt: number, glow: boolean): void {
  g.push().tr(...at).rx(tilt).of(glow ? Stuff.Gem : Stuff.Metal).ring(0, 0, 0, r, tube, hex, 22).ring(0, 0, 0, r * 0.42, tube * 0.6, hex, 14);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5236; g.tube([[Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, 0], [Math.cos(a) * r, Math.sin(a) * r, 0]], tube * 0.42, hex); }
  g.pop();
}
/** Onde di segnale: archi concentrici. */
function waves(g: Soft, at: (x: number, y: number) => V3, y: number, hex: number, n: number, step: number, r: number): void {
  g.of(Stuff.Gem); for (const d of SIDES) for (let i = 1; i <= n; i++) g.tube(Array.from({ length: 7 }, (_, k): V3 => { const a = -0.62 + k * 0.207; return at(d * Math.cos(a) * step * (i + 0.6), y + Math.sin(a) * step * (i + 0.6)); }), r, hex);
}
/** Ingranaggio visto di fronte. */
const cog = (g: Soft, x: number, y: number, z: number, r: number, hex: number): void => { g.push().tr(x, y, z).of(Stuff.Metal).ring(0, 0, 0, r * 0.7, r * 0.36, hex, 12); for (let i = 0; i < 8; i++) g.push().rz(i * 0.785).box(0, r * 0.92, 0, r * 0.3, r * 0.3, r * 0.34, hex).pop(); g.cyl(0, 0, 0, r * 0.22, r * 0.22, r * 0.4, dark(hex, 0.3), 'z', 12).pop(); };
const coin = (g: Soft, x: number, y: number, z: number, r: number, hex: number): void => { g.of(Stuff.Metal).cyl(x, y, z, r, r, r * 0.34, hex, 'z', 18).ring(x, y, z + r * 0.17, r * 0.72, r * 0.14, dark(hex, 0.22), 12); };

// ---------------------------------------------------------------- busto
/** Gilet da lavoro aperto davanti, con sopra gli attrezzi del mestiere. */
export function vest(g: Soft, style: ArmourStyle, cloth: number): void {
  const { plate, trim, gem, body } = SUITS[style], band = (y: number, r: number, h: number, hex: number) => g.push().sc(1, 1, 0.85).lathe([[r - 0.02, y - h], [r + 0.004, y - h * 0.7], [r + 0.006, y + h * 0.7], [r - 0.02, y + h]], hex).pop();
  const closed = style === 'dragon' || style === 'night', fat = 0.013, c = new Clay().ell(0, 0.6, 0, 0.214 + fat, 0.205, 0.18 + fat).ell(0, 0.5, 0, 0.211 + fat, 0.1, 0.176 + fat, 0.04);
  for (const d of SIDES) c.carve(d * 0.255, 0.7, 0, 0.07, 0.1, 0.12, 0.012);
  c.carve(0, 0.79, 0.1, 0.11, 0.085, 0.16, 0.012).above(0.474, 0.008).below(0.738, 0.01);
  const on = (x: number, y: number, up = 0.004): V3 => [x, y, c.front(x, y) + up];
  const line = (pts: [number, number][], r: number, hex: number, up = 0.002) => { const l = pts.map(([x, y]) => on(x, y, up)).filter((p) => p[2] > 0); return l.length > 1 ? g.tube(l, r, hex) : g; };
  const open = closed ? c : new Clay().ell(0, 0.6, 0, 0.214 + fat, 0.205, 0.18 + fat).ell(0, 0.5, 0, 0.211 + fat, 0.1, 0.176 + fat, 0.04);
  if (!closed) { for (const d of SIDES) open.carve(d * 0.255, 0.7, 0, 0.07, 0.1, 0.12, 0.012); open.carve(0, 0.79, 0.1, 0.11, 0.085, 0.16, 0.012).slice((x, y, z) => (z > 0 ? Math.abs(x) - 0.019 - Math.max(0, y - 0.6) * 0.22 : 1), 0.006).above(0.474, 0.008).below(0.738, 0.01); }
  g.of(Stuff.Leather).clay(open, body, 0.0112);
  // bordi del gilet e colletto
  if (!closed) for (const d of SIDES) { g.of(Stuff.Leather); line([[d * 0.03, 0.482], [d * 0.031, 0.54], [d * 0.032, 0.6], [d * 0.046, 0.65], [d * 0.062, 0.695]], 0.0058, trim); }
  const collar = (hex: number, r = 0.019) => { const k = new Clay(); for (const d of SIDES) k.path([[d * 0.05, 0.715, 0.148], [d * 0.095, 0.752, 0.102], [d * 0.128, 0.782, 0], [d * 0.075, 0.794, -0.095], [0, 0.796, -0.112]], r, r, 0.016); g.clay(k, hex, 0.01); };
  const pocket = (x: number, y: number, w: number, h: number, hex = dark(body, 0.12)) => { const p = on(x, y, -0.002); pouch(g, p[0], p[1], p[2], x * 3.4, w, h, 0.026, hex, trim); };
  g.of(Stuff.Leather);
  if (style === 'hide') {
    collar(dark(body, 0.25)); for (const d of SIDES) pocket(d * 0.095, 0.53, 0.082, 0.07); pocket(0.085, 0.645, 0.062, 0.05);
    const p = on(-0.085, 0.64, 0.016); scroll(g, [p[0] - 0.03, p[1] + 0.045, p[2] - 0.022], [p[0] + 0.022, p[1] - 0.045, p[2] + 0.004], 0.0135);
  } else if (style === 'iron') {
    collar(dark(body, 0.2)); for (const d of SIDES) { pocket(d * 0.092, 0.52, 0.078, 0.06); g.of(Stuff.Metal); line([[d * 0.05, 0.6], [d * 0.1, 0.6], [d * 0.15, 0.605]], 0.011, trim); line([[d * 0.052, 0.622], [d * 0.1, 0.622], [d * 0.148, 0.627]], 0.0055, 0xe8edf0); }
    // moschettone e martelletto da geologo
    const p = on(-0.088, 0.672, 0.01), q = on(0.09, 0.665, 0.012); g.of(Stuff.Metal).ring(p[0], p[1], p[2], 0.017, 0.007, plate, 14).tube([[q[0], q[1] + 0.02, q[2]], [q[0], q[1] - 0.045, q[2] + 0.01]], 0.006, 0x9a6a3a).box(q[0], q[1] + 0.022, q[2] + 0.002, 0.05, 0.014, 0.014, plate);
  } else if (style === 'bronze') {
    collar(trim, 0.017); const p = on(-0.082, 0.63, 0.012), q = on(0.088, 0.655, 0.01), r = on(0.066, 0.605, 0.008);
    dial(g, p[0], p[1], p[2], 0.038, plate, 0xb5321f, -0.8); g.of(Stuff.Metal).tube([[p[0], p[1] - 0.036, p[2]], [p[0] - 0.012, 0.565, p[2] + 0.004], [p[0] + 0.02, 0.535, p[2] + 0.004], [p[0] + 0.03, 0.49, p[2]]], 0.0085, plate);
    cog(g, q[0], q[1], q[2], 0.026, trim); cog(g, r[0], r[1], r[2], 0.019, plate); pocket(0.092, 0.53, 0.078, 0.062);
  } else if (style === 'tiger') {
    for (const d of SIDES) { pocket(d * 0.095, 0.525, 0.084, 0.066); pocket(d * 0.095, 0.655, 0.066, 0.05); }
    // fazzoletto al collo e binocolo appeso
    const k = new Clay(); for (const d of SIDES) k.path([[0, 0.7, 0.172], [d * 0.075, 0.742, 0.128], [d * 0.13, 0.782, 0.01], [d * 0.075, 0.796, -0.095], [0, 0.798, -0.112]], 0.021, 0.021, 0.016); k.ell(0, 0.672, 0.182, 0.03, 0.036, 0.014, 0.02); g.of(Stuff.Cloth).clay(k, cloth, 0.0098);
    const z = on(0, 0.59)[2] + 0.018; g.of(Stuff.Leather); for (const d of SIDES) g.tube([[d * 0.085, 0.735, 0.14], [d * 0.05, 0.66, z - 0.008], [d * 0.03, 0.612, z]], 0.0042, dark(trim, 0.3));
    for (const d of SIDES) { g.of(Stuff.Metal).cyl(d * 0.026, 0.586, z, 0.018, 0.023, 0.052, 0x2f332e, 'y', 16).cyl(d * 0.026, 0.556, z, 0.025, 0.025, 0.01, 0xd8b25a, 'y', 16); } g.box(0, 0.592, z, 0.022, 0.024, 0.016, 0x2f332e);
  } else if (style === 'dragon') {
    // muta da palombaro: collare di rame imbullonato, manometro e tubo dell'aria
    g.of(Stuff.Metal).push().sc(1, 1, 0.86).lathe([[0.128, 0.742], [0.19, 0.722], [0.198, 0.734], [0.185, 0.752], [0.142, 0.79], [0.122, 0.79]], plate).pop();
    for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.26; g.sphere(Math.sin(a) * 0.182, 0.753, Math.cos(a) * 0.157, 0.0105, 0.0085, 0.0105, trim, 8, 5); }
    const p = on(-0.07, 0.625, 0.012); dial(g, p[0], p[1], p[2], 0.034, trim, gem, 0.9); g.of(Stuff.Gloss);
    const h = [[0.075, 0.735], [0.088, 0.68], [0.06, 0.635], [0.066, 0.58], [0.11, 0.545]].map(([x, y]) => on(x, y, 0.014)); g.tube(h, 0.0125, 0x20282b); for (let i = 0; i < h.length - 1; i++) for (const t of [0.25, 0.6]) { const q = [0, 1, 2].map((j) => h[i][j] + (h[i + 1][j] - h[i][j]) * t) as V3; g.of(Stuff.Metal).sphere(...q, 0.0155, 0.006, 0.0155, trim, 10, 5); }
    for (const d of SIDES) { const q = on(d * 0.075, 0.51, 0.006); g.of(Stuff.Metal).box(q[0], q[1], q[2], 0.05, 0.038, 0.022, 0x5c666b); }
  } else if (style === 'night') {
    // schermo del segnale, radio con antenna e profili luminosi
    collar(dark(body, 0.1), 0.024); const p = on(0, 0.625, 0.008); g.of(Stuff.Metal).box(p[0], p[1], p[2], 0.098, 0.07, 0.022, plate).of(Stuff.Gloss).box(p[0], p[1], p[2] + 0.008, 0.082, 0.054, 0.012, 0x16070a);
    g.of(Stuff.Gem).tube([-0.034, -0.022, -0.015, -0.007, 0.002, 0.01, 0.018, 0.034].map((x, i): V3 => [x, p[1] + [0, 0, 0.008, -0.013, 0.021, -0.008, 0, 0][i], p[2] + 0.016]), 0.0026, gem);
    const q = on(0.105, 0.655, 0.008); g.of(Stuff.Metal).box(q[0], q[1], q[2], 0.036, 0.062, 0.024, dark(plate, 0.3)).cyl(q[0] + 0.01, q[1] + 0.066, q[2], 0.0035, 0.0025, 0.075, dark(plate, 0.4), 'y', 8); lens(g, q[0] - 0.007, q[1] + 0.018, q[2] + 0.013, 0.006, gem);
    g.of(Stuff.Gem); for (const d of SIDES) line([[d * 0.05, 0.71], [d * 0.115, 0.6], [d * 0.12, 0.54], [d * 0.1, 0.49]], 0.0036, gem, 0.003); for (const d of SIDES) pocket(d * 0.065, 0.525, 0.07, 0.056, plate);
  } else if (style === 'lion') {
    // cercatore d'oro: monete al collo, setaccio e catena dell'orologio
    collar(trim, 0.02); for (let i = 0; i < 7; i++) { const a = -0.96 + i * 0.32, x = Math.sin(a) * 0.112, y = 0.72 - Math.cos(a) * 0.085, p = on(x, y, 0.012); coin(g, p[0], p[1], p[2], i === 3 ? 0.026 : 0.018, i % 2 ? 0xf6d774 : plate); }
    const w = on(0.09, 0.545, 0.012); dial(g, w[0], w[1], w[2], 0.026, plate, gem, 0.4); g.of(Stuff.Metal); line([[0.036, 0.575], [0.055, 0.548], [0.075, 0.553], [0.086, 0.565]], 0.0045, plate, 0.007); pocket(-0.092, 0.535, 0.08, 0.062);
    for (const d of SIDES) for (const y of [0.5, 0.54, 0.58]) g.of(Stuff.Metal).sphere(...on(d * 0.04, y, 0.004), 0.008, 0.008, 0.006, plate, 8, 5); band(0.482, 0.226, 0.01, plate);
  } else if (style === 'aurora') {
    // bandoliera di fiale con i campioni, e la lente appesa
    collar(trim, 0.02); for (let i = 0; i < 5; i++) { const t = i / 4, p = on(-0.112 + t * 0.215, 0.665 - t * 0.135, 0.013), tone = i % 2 ? mixHex(gem, 0xb06bff, 0.6) : gem; g.push().tr(...p).rz(-0.35).of(Stuff.Gem).cyl(0, -0.004, 0, 0.0115, 0.0115, 0.044, tone, 'y', 12).of(Stuff.Metal).cyl(0, 0.023, 0, 0.0135, 0.0135, 0.012, trim, 'y', 12).pop(); }
    g.of(Stuff.Leather); line([[-0.135, 0.665], [-0.06, 0.62], [0, 0.585], [0.06, 0.545], [0.125, 0.51]], 0.0105, dark(body, 0.35), 0.001);
    const p = on(0.088, 0.655, 0.012); g.of(Stuff.Metal).ring(p[0], p[1], p[2], 0.026, 0.008, trim, 18).tube([[p[0] + 0.018, p[1] - 0.02, p[2]], [p[0] + 0.036, p[1] - 0.044, p[2] - 0.006]], 0.005, plate); g.of(Stuff.Gloss).sphere(p[0], p[1], p[2], 0.022, 0.022, 0.006, 0xd9f6ff, 14, 7);
    band(0.482, 0.225, 0.009, trim);
  } else {
    // il calice trovato, al centro delle onde del segnale
    collar(trim, 0.024); band(0.484, 0.227, 0.012, trim); const z = on(0, 0.62)[2] + 0.012; g.of(Stuff.Metal);
    g.push().tr(0, 0.602, z).lathe([[0, -0.038], [0.024, -0.038], [0.022, -0.031], [0.0065, -0.025], [0.0065, -0.006], [0.022, 0.004], [0.03, 0.032], [0.026, 0.034], [0, 0.03]], trim).pop();
    lens(g, 0, 0.642, z + 0.002, 0.016, gem); waves(g, (x, y) => on(x, y, 0.005), 0.61, gem, 3, 0.031, 0.0036);
    const p = on(-0.095, 0.525, 0.01); dial(g, p[0], p[1], p[2], 0.027, trim, 0xc8322c, 0.7); pocket(0.095, 0.53, 0.076, 0.058, dark(body, 0.06));
  }
  // fibbia: una piccola piastra da ricerca
  if (style !== 'hide' && style !== 'iron') plateau(g, [0, 0.447, 0.2], 0.03, 0.0095, trim, 0, false);
}

// ---------------------------------------------------------------- braccia: z corre verso la mano, y è avanti, `s`·x è fuori
export function shoulder(g: Soft, style: ArmourStyle, s: number, cloth: number): void {
  const { plate, trim, gem, body } = SUITS[style], r = 0.066, metal = style === 'bronze' || style === 'dragon' || style === 'lion' || style === 'grail';
  const out = (z: number, a: number, q: number): V3 => [s * (0.008 + Math.cos(a) * q), Math.sin(a) * q, z];
  // toppa imbottita sulla spalla, con la cucitura
  g.of(metal ? Stuff.Metal : Stuff.Leather).clay(new Clay().ell(s * 0.008, 0, -0.008, r, r * 1.02, 0.05).slice((_x, _y, z) => 0.03 - z, 0.006).slice((x) => s * x + 0.03, 0.012), metal ? plate : dark(body, 0.12), 0.0092);
  g.of(Stuff.Leather).tube(Array.from({ length: 13 }, (_, k): V3 => out(0.027, -1.7 + (k / 12) * 3.4, r * 0.86)), 0.0048, trim);
  const rope = (hex: number, n: number, z0: number) => { for (let i = 0; i < n; i++) g.of(Stuff.Hair).tube(Array.from({ length: 21 }, (_, k): V3 => { const a = (k / 20) * 6.283; return [Math.cos(a) * 0.0635, Math.sin(a) * 0.0635, z0 + i * 0.0135 + 0.004 * Math.sin(a + i)]; }), 0.0072, hex); };
  if (style === 'hide' && s > 0) g.of(Stuff.Metal).sphere(...out(-0.005, 0, r), 0.009, 0.009, 0.009, trim, 8, 5);
  if (style === 'iron' && s > 0) rope(0xe08a2e, 4, 0.052);
  if (style === 'tiger') { if (s < 0) rope(0xd9b877, 4, 0.052); else g.of(Stuff.Leather).box(...out(-0.012, 0, r * 0.98), 0.012, 0.05, 0.05, trim); }
  const badge = (draw: () => void) => { g.push().tr(...out(-0.006, 0, r * 0.98)).ry(s * Math.PI / 2); draw(); g.pop(); };
  if (style === 'bronze') badge(() => cog(g, 0, 0, 0.004, 0.034, trim));
  if (style === 'dragon') { g.of(Stuff.Metal).push().rx(Math.PI / 2).lathe([[0.05, 0.036], [0.071, 0.038], [0.071, 0.054], [0.05, 0.056]], plate).pop(); for (const a of [-1.1, -0.35, 0.35, 1.1]) g.sphere(...out(0.046, a, 0.064), 0.008, 0.008, 0.008, trim, 8, 5); }
  if (style === 'night') { badge(() => { g.of(Stuff.Metal).cyl(0, 0, 0.004, 0.026, 0.03, 0.02, plate, 'z', 16); lens(g, 0, 0, 0.014, 0.02, gem); }); g.of(Stuff.Gem).tube(Array.from({ length: 11 }, (_, k): V3 => out(0.05, -1.4 + k * 0.28, 0.0525)), 0.0032, gem); }
  if (style === 'lion') { badge(() => coin(g, 0, 0, 0.004, 0.034, 0xf6d774)); for (const a of [-0.95, 0.95]) badge(() => g.of(Stuff.Metal).sphere(a * 0.05, 0.01, -0.008, 0.013, 0.011, 0.011, light(plate, 0.25), 8, 6)); }
  if (style === 'aurora') {
    // un geode aperto: guscio scuro e cristalli bassi
    g.of(Stuff.Metal).clay(new Clay().ell(...out(-0.014, 0, 0.056), 0.03, 0.042, 0.036).warp((x, y, z) => 0.0035 * Math.sin(x * 160) * Math.sin(y * 140) * Math.sin(z * 150)), 0x5c6678, 0.0088);
    g.of(Stuff.Gem); for (const [a, z, l, q] of [[0, -0.018, 0.052, 0.0135], [0.3, -0.034, 0.04, 0.011], [-0.32, -0.03, 0.042, 0.011], [0.24, 0.004, 0.034, 0.01], [-0.22, 0.006, 0.032, 0.0095]]) shard(g, out(z, a, 0.068), out(z * 1.5, a * 1.25, 0.072 + l), q, a > 0.1 ? mixHex(gem, 0xb06bff, 0.55) : gem, 6);
  }
  if (style === 'grail') badge(() => { g.of(Stuff.Metal); for (let i = 0; i < 8; i++) { const a = i * 0.785, l = i % 2 ? 0.026 : 0.046; g.tube([[0, 0, 0.004], [Math.sin(a) * l * 0.5, Math.cos(a) * l * 0.5, 0.006], [Math.sin(a) * l, Math.cos(a) * l, -0.004]], i % 2 ? 0.004 : 0.0062, trim); } lens(g, 0, 0, 0.01, 0.0135, gem); });
  void cloth;
}
/** Polsino con lo strumento da polso. */
export function cuff(g: Soft, style: ArmourStyle, s: number): void {
  const { plate, trim, gem, body } = SUITS[style], metal = style === 'bronze' || style === 'dragon' || style === 'lion' || style === 'grail';
  g.push().rx(Math.PI / 2).of(metal ? Stuff.Metal : Stuff.Leather).lathe([[0.04, 0.03], [0.0535, 0.032], [0.0545, 0.045], [0.051, 0.075], [0.0495, 0.104], [0.0525, 0.118], [0.034, 0.12]], metal ? plate : dark(body, 0.1));
  g.of(Stuff.Leather); for (const z of [0.052, 0.098]) g.lathe([[0.046, z - 0.007], [0.0565, z - 0.005], [0.0565, z + 0.005], [0.046, z + 0.007]], trim); g.pop();
  // sul dorso del polso sinistro lo strumento, sul destro le fibbie
  if (s > 0 && style !== 'lion' && style !== 'grail') { g.of(Stuff.Metal); for (const z of [0.052, 0.098]) g.box(0.056, 0, z, 0.01, 0.018, 0.015, metal ? trim : 0xe0b64a); return; }
  g.push().tr(s * 0.0555, 0, 0.075).ry(s * Math.PI / 2);
  if (style === 'night') { g.of(Stuff.Metal).box(0, 0, 0, 0.056, 0.048, 0.014, plate).of(Stuff.Gloss).box(0, 0, 0.005, 0.046, 0.038, 0.01, 0x16070a).of(Stuff.Gem); for (let i = 0; i < 5; i++) g.box(-0.016 + i * 0.008, -0.012 + (i + 1) * 0.0025, 0.011, 0.0045, (i + 1) * 0.0055, 0.003, gem); }
  else if (style === 'aurora') { g.of(Stuff.Metal).cyl(0, 0, 0, 0.024, 0.024, 0.012, trim, 'z', 16); lens(g, 0, 0, 0.006, 0.0185, gem); }
  else if (style === 'lion') coin(g, 0, 0, 0.002, 0.025, 0xf6d774);
  else dial(g, 0, 0, 0, style === 'hide' || style === 'iron' ? 0.021 : 0.026, trim, gem || 0xb5321f, 0.5);
  g.pop();
}

// ---------------------------------------------------------------- gambe
/** Tasche e attrezzi legati alla coscia: seguono la gamba. */
export function kit(g: Soft, style: ArmourStyle, s: number, cloth: number): void {
  const { plate, trim, gem, body } = SUITS[style], at = (a: number, y: number, r = 0.108) => [s * Math.sin(a) * r, y, Math.cos(a) * r] as V3;
  const bag = (a: number, y: number, w: number, h: number, hex = dark(body, 0.1)) => { const p = at(a, y); pouch(g, p[0], p[1], p[2], s * a, w, h, 0.034, hex, trim); };
  // cinghia attorno alla coscia
  const strap = (y: number, hex = dark(body, 0.4)) => g.of(Stuff.Leather).lathe([[0.09, y - 0.0055], [0.1035, y - 0.0045], [0.1035, y + 0.0045], [0.09, y + 0.0055]], hex);
  const tail = (low: number, hex: number) => { g.of(Stuff.Leather).sheet(panel(0.103, low, 0.004, 1.95, 3.35, s, 0.02, 0.008), hex).tube(Array.from({ length: 11 }, (_, i): V3 => at(1.98 + i * 0.134, low + 0.004, 0.1305)), 0.0046, trim); };
  if (style === 'night' || style === 'lion' || style === 'grail') tail(style === 'grail' ? -0.158 : -0.12, style === 'grail' ? plate : body);
  strap(-0.092);
  if (style === 'hide') { bag(0.62, -0.05, 0.078, 0.052); return; }
  if (style === 'iron') { bag(s > 0 ? 0.62 : 0.3, -0.05, 0.084, 0.05); const p = at(s > 0 ? 0 : 1.0, -0.058, 0.112); g.of(Stuff.Metal).cyl(p[0], p[1], p[2], 0.014, 0.014, 0.05, trim, 'y', 14); lens(g, p[0], p[1] + 0.02, p[2] + 0.012, 0.007, gem); return; }
  if (style === 'bronze') { bag(0.35, -0.05, 0.076, 0.048); const p = at(1.02, -0.055, 0.112); g.of(Stuff.Metal).cyl(p[0], p[1], p[2], 0.018, 0.018, 0.045, plate, 'y', 16).cyl(p[0], p[1] + 0.027, p[2], 0.012, 0.012, 0.012, trim, 'y', 12); return; }
  if (style === 'tiger') { bag(0.82, -0.055, 0.09, 0.062); bag(0.05, -0.046, 0.06, 0.04); return; }
  if (style === 'dragon') { for (const a of [0.1, 0.62, 1.12]) { const p = at(a, -0.05, 0.108); g.push().tr(...p).ry(s * a).of(Stuff.Metal).box(0, 0, 0, 0.05, 0.036, 0.026, 0x5c666b).box(0, 0.021, 0, 0.056, 0.006, 0.03, trim).pop(); } return; }
  bag(0.72, -0.05, 0.08, 0.05, style === 'night' ? plate : dark(body, 0.12));
  const p = at(0.12, -0.05, 0.112);
  if (style === 'night') { g.of(Stuff.Gem).tube(Array.from({ length: 9 }, (_, i): V3 => at(-0.6 + i * 0.19, -0.092, 0.107)), 0.0032, gem); g.of(Stuff.Metal).box(p[0], p[1], p[2], 0.034, 0.036, 0.02, plate); lens(g, p[0], p[1], p[2] + 0.01, 0.009, gem); }
  if (style === 'lion') { for (const [a, y] of [[0.02, -0.04], [0.22, -0.06], [0.0, -0.078]]) { const q = at(a, y, 0.114); g.push().tr(...q).ry(s * a).sc(1, 0.52, 1); coin(g, 0, 0, 0, 0.022, 0xf6d774); g.pop(); } }
  if (style === 'aurora') { g.of(Stuff.Gem); for (const a of [0.0, 0.22]) { const q = at(a, -0.05, 0.112); shard(g, [q[0], -0.066, q[2]], [q[0] * 1.08, -0.026, q[2] * 1.08], 0.013, a ? mixHex(gem, 0xb06bff, 0.55) : gem, 6); } }
  if (style === 'grail') { g.push().tr(...p).sc(1, 0.52, 1); dial(g, 0, 0, 0, 0.03, trim, 0xc8322c, 0.4); g.pop(); }
  void cloth;
}
const JOINT = 0.17;
/** Ginocchiera imbottita: in ginocchio ci si sta spesso. */
export function kneepad(g: Soft, style: ArmourStyle): void {
  const { plate, trim, gem, body } = SUITS[style], y = -JOINT, hard = style !== 'hide' && style !== 'tiger';
  g.of(Stuff.Leather).clay(new Clay().ell(0, y, 0.046, 0.064, 0.041, 0.046), dark(body, 0.25), 0.0088);
  g.of(hard ? Stuff.Metal : Stuff.Leather).clay(new Clay().ell(0, y, 0.079, 0.044, 0.026, 0.021), hard ? plate : light(body, 0.12), 0.0078);
  if (['night', 'aurora', 'grail'].includes(style)) lens(g, 0, y, 0.099, 0.011, gem); else g.of(Stuff.Metal).sphere(0, y, 0.0995, 0.008, 0.006, 0.005, trim, 8, 5);
}
/** Ghette allacciate e punta rinforzata sopra lo scarpone. */
export function gaiter(g: Soft, style: ArmourStyle, s: number, foot: () => Clay): void {
  const { plate, trim, gem, body } = SUITS[style], hoop = (y: number, hex: number, r = 0.0965, w = 0.0058) => g.of(Stuff.Leather).tube(Array.from({ length: 21 }, (_, i): V3 => { const a = (i / 20) * 6.283; return [Math.sin(a) * r, y, Math.cos(a) * r - 0.004]; }), w, hex);
  g.of(Stuff.Leather).push().tr(0, 0, -0.004).sheet(panel(0.082, -0.312, -0.205, -1.6, 1.6, s, 0.006, 0.0095), body).pop();
  for (const y of style === 'hide' ? [-0.232, -0.262, -0.292] : [-0.238, -0.284]) { hoop(y, dark(body, 0.45)); g.of(Stuff.Metal).box(s * 0.066, y, 0.071, 0.017, 0.015, 0.012, trim); }
  if (style === 'hide') return;
  g.of(Stuff.Metal).clay(foot().warp(() => 0.0065).slice((_x, _y, z) => z - 0.112, 0.004).above(-0.362), plate, 0.009);
  if (style === 'dragon') { hoop(-0.21, plate, 0.094, 0.011); for (const d of SIDES) g.of(Stuff.Metal).sphere(d * 0.05, -0.322, 0.162, 0.009, 0.009, 0.009, trim, 8, 5); }
  else if (style === 'bronze') cog(g, 0, -0.262, 0.096, 0.021, trim);
  else if (style === 'lion') coin(g, 0, -0.262, 0.097, 0.02, 0xf6d774);
  else if (style === 'night') { g.of(Stuff.Gem).tube(Array.from({ length: 11 }, (_, i): V3 => { const a = -1.3 + i * 0.26; return [Math.sin(a) * 0.0955, -0.212, Math.cos(a) * 0.0955 - 0.004]; }), 0.0034, gem); lamp(g, 0, -0.3, 0.112, 0.013, plate, gem); }
  else if (style === 'aurora') { g.of(Stuff.Gem); shard(g, [0, -0.29, 0.092], [0, -0.232, 0.1], 0.014, gem, 6); }
  else if (style === 'grail') dial(g, 0, -0.262, 0.097, 0.021, trim, 0xc8322c, -0.5);
}

// ---------------------------------------------------------------- copricapi
export function headgear(g: Soft, style: ArmourStyle, cloth: number): void {
  const { plate, trim, gem, body } = SUITS[style], BROW = 0.287;
  const dome = (top: number, hex: number, stuff = Stuff.Leather, r = 0.282) => g.of(stuff).clay(new Clay().ell(0, 0.33, 0, r, top - 0.33, r).above(0.322, 0.006), hex, 0.0125);
  const band = (y: number, h: number, r: number, hex: number, stuff = Stuff.Leather) => g.of(stuff).lathe([[r - 0.02, y - h], [r + 0.004, y - h * 0.8], [r + 0.005, y + h * 0.7], [r - 0.014, y + h]], hex);
  /** Tesa larga, più alta ai lati. */
  const brim = (w: number, hex: number, lift: number, edge?: number) => {
    const bend = (x: number, y: number, z: number, r: number): V3 => { const k = Math.max(0, r - 0.27), a = Math.atan2(x, z); return [x, y + k * (lift * Math.cos(2 * a + Math.PI) - 0.08), z]; };
    g.of(Stuff.Leather).lathe([[0.25, 0.33], [0.34, 0.328], [w - 0.02, 0.332], [w, 0.34], [w, 0.35], [w - 0.03, 0.349], [0.34, 0.346], [0.265, 0.354]], hex, undefined, bend);
    if (edge !== undefined) g.of(Stuff.Metal).tube(Array.from({ length: 41 }, (_, i): V3 => { const a = (i / 40) * 6.283; return bend(Math.cos(a) * w, 0.345, Math.sin(a) * w, w); }), 0.0075, edge);
  };
  /** Cupola a pizzico, da cappello. */
  const crown = (hex: number, top = 0.56) => g.of(Stuff.Leather).clay(new Clay().ell(0, 0.345, 0, 0.268, top - 0.33, 0.268).above(0.335, 0.006).carve(0, top + 0.045, 0.02, 0.05, 0.075, 0.2, 0.05).carve(-0.19, top - 0.005, 0.17, 0.06, 0.06, 0.09, 0.05).carve(0.19, top - 0.005, 0.17, 0.06, 0.06, 0.09, 0.05), hex, 0.0125);
  /** Occhialoni alzati sulla fronte. */
  const goggles = (y: number, r: number, rim: number, glass: number, on: boolean) => {
    band(y, 0.016, BROW, dark(body, 0.5));
    for (const d of SIDES) g.push().ry(d * 0.33).tr(0, y, 0.302).rx(-0.12).of(Stuff.Leather).cyl(0, 0, -0.008, r * 1.12, r * 1.05, 0.03, dark(body, 0.4), 'z', 20).of(Stuff.Metal).cyl(0, 0, 0.014, r, r * 0.96, 0.026, rim, 'z', 20).pop();
    for (const d of SIDES) { g.push().ry(d * 0.33).tr(0, y, 0.302).rx(-0.12); lens(g, 0, 0, 0.026, r * 0.78, glass, on); g.pop(); } g.of(Stuff.Metal).tube([[-0.03, y, 0.318], [0, y + 0.006, 0.324], [0.03, y, 0.318]], 0.007, rim);
  };
  if (style === 'hide') { dome(0.55, body); for (const a of [0, Math.PI / 2]) g.of(Stuff.Leather).push().ry(a).tube(Array.from({ length: 13 }, (_, i): V3 => { const t = -1.45 + (i / 12) * 2.9; return [0, 0.33 + Math.cos(t) * 0.224, Math.sin(t) * 0.285]; }), 0.011, dark(body, 0.35), 8, 0.5).pop(); goggles(0.385, 0.062, trim, 0x7fc4d6, false); }
  else if (style === 'iron') {
    // casco da minatore con la lampada
    dome(0.565, plate, Stuff.Metal, 0.286); g.of(Stuff.Metal).lathe([[0.27, 0.34], [0.32, 0.334], [0.352, 0.324], [0.358, 0.331], [0.325, 0.347], [0.28, 0.362]], dark(plate, 0.1));
    for (const x of [-0.07, 0, 0.07]) g.tube(Array.from({ length: 13 }, (_, i): V3 => { const t = -1.1 + (i / 12) * 2.2, k = Math.sqrt(1 - (x / 0.286) ** 2); return [x, 0.33 + Math.cos(t) * 0.238 * k, Math.sin(t) * 0.288 * k]; }), 0.012, trim);
    band(0.372, 0.014, 0.284, dark(body, 0.2)); g.of(Stuff.Metal).box(0, 0.42, 0.282, 0.09, 0.07, 0.03, dark(plate, 0.35)); lamp(g, 0, 0.425, 0.315, 0.056, trim, gem);
  } else if (style === 'bronze') {
    dome(0.55, body); band(0.345, 0.018, BROW, plate, Stuff.Metal); goggles(0.4, 0.068, plate, gem, true);
    // lenti d'ingrandimento su un braccetto e ingranaggi di lato
    cog(g, 0.215, 0.44, 0.16, 0.034, trim); g.of(Stuff.Metal).tube([[0.215, 0.44, 0.17], [0.25, 0.5, 0.2], [0.2, 0.505, 0.29]], 0.0075, trim).ring(0.155, 0.49, 0.325, 0.036, 0.011, trim, 16); g.of(Stuff.Gloss).sphere(0.155, 0.49, 0.325, 0.031, 0.031, 0.007, 0xc9f1ea, 12, 6);
    g.push().tr(-0.27, 0.4, 0.03).rz(0.25).of(Stuff.Metal).cyl(0, 0.05, 0, 0.02, 0.02, 0.11, plate, 'y', 14).cyl(0, 0.115, 0, 0.026, 0.02, 0.022, trim, 'y', 14).pop();
  } else if (style === 'tiger') {
    // cappello da giungla: tesa larga, fascia maculata, piuma e bussola
    brim(0.45, body, 0.2, undefined); crown(body); band(0.375, 0.024, 0.272, 0xc98a3a, Stuff.Fur); for (let i = 0; i < 18; i++) { const a = i * 0.349; g.of(Stuff.Fur).sphere(Math.sin(a) * 0.275, 0.375 + (i % 2 ? 0.009 : -0.009), Math.cos(a) * 0.275, 0.013, 0.008, 0.013, 0x3a2416, 6, 4); }
    g.of(Stuff.Fur).push().tr(-0.27, 0.4, 0.06).rz(0.32).rx(-0.35).sphere(0, 0.085, 0, 0.012, 0.125, 0.034, cloth, 10, 8).pop(); dial(g, 0.1, 0.378, 0.268, 0.03, 0xd8b25a, 0xb5321f, 0.5);
  } else if (style === 'dragon') {
    // casco da palombaro con l'oblò alzato
    dome(0.575, plate, Stuff.Metal, 0.29); band(0.34, 0.022, 0.29, trim, Stuff.Metal); g.of(Stuff.Metal).sheet(panel(0.264, 0.13, 0.335, 2.25, 4.03, 1, 0.016, 0.013), plate); for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.26; g.sphere(Math.sin(a) * 0.297, 0.342, Math.cos(a) * 0.297, 0.0115, 0.0115, 0.0115, light(trim, 0.25), 8, 5); }
    g.push().tr(0, 0.448, 0.262).rx(-0.62).of(Stuff.Metal).cyl(0, 0, 0, 0.112, 0.105, 0.04, trim, 'z', 26).of(Stuff.Gloss).sphere(0, 0, 0.016, 0.084, 0.084, 0.024, 0x7fd6cf, 18, 9).of(Stuff.Metal); for (const x of [-0.035, 0.035]) g.tube([[x, -0.082, 0.03], [x, 0, 0.044], [x, 0.082, 0.03]], 0.007, trim); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; g.sphere(Math.cos(a) * 0.097, Math.sin(a) * 0.097, 0.022, 0.0095, 0.0095, 0.007, light(trim, 0.3), 8, 5); } g.pop();
    for (const d of SIDES) g.push().tr(d * 0.262, 0.435, 0.02).rz(d * -0.42).of(Stuff.Metal).cyl(0, 0, 0, 0.056, 0.056, 0.03, trim, 'x', 18).of(Stuff.Gloss).sphere(d * 0.012, 0, 0, 0.012, 0.042, 0.042, 0x7fd6cf, 14, 8).pop();
    lamp(g, 0, 0.6, 0.02, 0.036, trim, gem); g.of(Stuff.Metal).cyl(0, 0.572, -0.01, 0.03, 0.026, 0.03, trim, 'y', 14);
  } else if (style === 'night') {
    // visore notturno a quattro lenti, antenna e profili accesi
    dome(0.565, body, Stuff.Leather, 0.286); band(0.35, 0.02, 0.287, plate, Stuff.Metal); g.of(Stuff.Metal).box(0, 0.405, 0.288, 0.2, 0.07, 0.04, plate).box(0, 0.47, 0.25, 0.05, 0.09, 0.035, dark(plate, 0.2));
    for (const [x, r, y] of [[-0.112, 0.034, 0.402], [-0.041, 0.041, 0.402], [0.041, 0.041, 0.402], [0.112, 0.034, 0.402]]) { const z = 0.335 - Math.abs(x) * 0.32; g.push().tr(x, y, z).ry(x * 2.2).of(Stuff.Metal).cyl(0, 0, 0, r * 0.9, r, 0.075, dark(plate, 0.15), 'z', 20).ring(0, 0, 0.038, r * 0.94, 0.007, trim, 16); lens(g, 0, 0, 0.034, r * 0.8, gem); g.pop(); }
    g.of(Stuff.Metal).cyl(-0.262, 0.405, -0.03, 0.02, 0.016, 0.05, plate, 'y', 12).tube([[-0.262, 0.42, -0.03], [-0.268, 0.56, -0.045], [-0.27, 0.7, -0.075]], 0.0048, dark(plate, 0.3)); lens(g, -0.27, 0.704, -0.075, 0.0125, gem);
    g.of(Stuff.Gem); for (const d of SIDES) g.tube(Array.from({ length: 9 }, (_, i): V3 => { const t = 0.75 - i * 0.26, k = Math.sqrt(1 - (0.13 / 0.286) ** 2); return [d * 0.13, 0.332 + Math.cos(t) * 0.24 * k, Math.sin(t) * 0.29 * k]; }), 0.0042, gem);
  } else if (style === 'lion') {
    // cappello da cercatore d'oro: monete sulla fascia e una pepita
    brim(0.47, body, 0.3, plate); crown(body, 0.57); band(0.375, 0.026, 0.272, plate, Stuff.Metal); for (let i = 0; i < 11; i++) { const a = 0.55 + i * 0.518; g.push().ry(a).tr(0, 0.378, 0.281); coin(g, 0, 0, 0, 0.03, 0xf6d774); g.pop(); }
    g.of(Stuff.Metal).clay(new Clay().ell(0, 0.385, 0.29, 0.046, 0.036, 0.03).ell(0.026, 0.402, 0.292, 0.028, 0.026, 0.024, 0.01).ell(-0.024, 0.374, 0.3, 0.026, 0.022, 0.022, 0.01).ell(0.004, 0.41, 0.286, 0.022, 0.02, 0.02, 0.01), light(plate, 0.2), 0.0082); lens(g, 0.006, 0.388, 0.319, 0.012, gem);
  } else if (style === 'aurora') {
    // casco da grotta: la lampada è un cristallo, altri crescono di lato come in un geode
    dome(0.555, plate, Stuff.Metal, 0.286); band(0.35, 0.02, 0.287, trim, Stuff.Metal); g.of(Stuff.Metal).cyl(0, 0.425, 0.278, 0.07, 0.062, 0.04, trim, 'z', 22); g.of(Stuff.Gem); for (let i = 0; i < 6; i++) { const a = i * 1.047; shard(g, [Math.cos(a) * 0.028, 0.425 + Math.sin(a) * 0.028, 0.29], [Math.cos(a) * 0.05, 0.425 + Math.sin(a) * 0.05, 0.342], 0.016, i % 2 ? light(gem, 0.3) : gem, 6); } shard(g, [0, 0.425, 0.29], [0, 0.432, 0.372], 0.026, light(gem, 0.35), 6);
    g.of(Stuff.Metal).clay(new Clay().ell(0.2, 0.47, -0.02, 0.085, 0.07, 0.11).warp((x, y, z) => 0.007 * Math.sin(x * 80) * Math.sin(y * 75) * Math.sin(z * 78)), 0x5c6678, 0.0125); g.of(Stuff.Gem);
    for (const [x, y, z, u, v, w, r] of [[0.21, 0.49, 0, 0.27, 0.68, 0.02, 0.032], [0.24, 0.47, 0.045, 0.34, 0.6, 0.085, 0.026], [0.22, 0.49, -0.06, 0.29, 0.62, -0.12, 0.027], [0.17, 0.51, 0.03, 0.17, 0.645, 0.07, 0.024], [0.25, 0.45, -0.02, 0.38, 0.535, -0.03, 0.022]]) shard(g, [x, y, z], [u, v, w], r, y > 0.485 ? gem : mixHex(gem, 0xb06bff, 0.55), 6);
  } else {
    // il cercatore leggendario: cappello bianco e oro, e una piastra di luce che gli gira sopra
    brim(0.48, plate, 0.32, trim); crown(plate, 0.575); band(0.378, 0.028, 0.272, trim, Stuff.Metal);
    g.push().tr(0, 0.385, 0.288); g.of(Stuff.Metal); for (let i = 0; i < 8; i++) { const a = i * 0.785, l = i % 2 ? 0.042 : 0.074; g.tube([[0, 0, 0], [Math.sin(a) * l * 0.5, Math.cos(a) * l * 0.5, 0.006], [Math.sin(a) * l, Math.cos(a) * l, -0.006]], i % 2 ? 0.006 : 0.0095, trim); } lens(g, 0, 0, 0.012, 0.022, gem); g.pop();
    plateau(g, [0, 0.76, -0.03], 0.235, 0.024, gem, Math.PI / 2 - 0.1, true);
  }
}
