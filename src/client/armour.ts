// Corazze a fasce di livello: ogni completo ha forme, metalli e ornamenti suoi. Il colore scelto dal giocatore va su stoffe e pennacchi.
import type { ArmourStyle } from '../shared/catalog';
import { Clay, type Soft, Stuff, type Surface } from './clay';
import { mixHex, type V3 } from './geo';

interface Suit { /** piastre */ plate: number; /** bordi e ornamenti */ trim: number; gem: number; stuff: Stuff.Metal | Stuff.Leather; /** lame degli spallacci */ lames: number; /** larghezza degli spallacci */ span: number }
const SUITS: Record<ArmourStyle, Suit> = {
  hide: { plate: 0x7b4a28, trim: 0xc09a5e, gem: 0, stuff: Stuff.Leather, lames: 1, span: 0.068 },
  iron: { plate: 0x87929b, trim: 0x515b64, gem: 0, stuff: Stuff.Metal, lames: 2, span: 0.076 },
  bronze: { plate: 0xb9773a, trim: 0xe9c274, gem: 0x2fa58f, stuff: Stuff.Metal, lames: 3, span: 0.08 },
  tiger: { plate: 0xd9771f, trim: 0x2a1f1c, gem: 0xffd35a, stuff: Stuff.Metal, lames: 2, span: 0.086 },
  dragon: { plate: 0x2b7a58, trim: 0xd9b45a, gem: 0xff8a2b, stuff: Stuff.Metal, lames: 3, span: 0.088 },
  night: { plate: 0x2b2d38, trim: 0x9c2634, gem: 0xff2b3d, stuff: Stuff.Metal, lames: 3, span: 0.09 },
  lion: { plate: 0xe2ab3c, trim: 0xfff0cf, gem: 0xd3222f, stuff: Stuff.Metal, lames: 3, span: 0.092 },
  aurora: { plate: 0x9fc4dd, trim: 0xf0fbff, gem: 0x59e6ff, stuff: Stuff.Metal, lames: 2, span: 0.086 },
  grail: { plate: 0xf3efe4, trim: 0xe9b53f, gem: 0xffe07a, stuff: Stuff.Metal, lames: 4, span: 0.094 },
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
const horn = (pts: V3[], r: number, k = 0.012): Clay => new Clay().path(pts, r, 0.004, k);
/** Piume di metallo aperte a ventaglio: attacco, direzione di partenza e lunghezza. */
function wing(at: V3, s: number, size: number, n = 5): Clay {
  const c = new Clay();
  for (let i = 0; i < n; i++) { const a = 0.12 + i * 0.27, l = size * (1 - i * 0.13), x = at[0] + s * (0.008 + i * 0.006), y = at[1] - i * size * 0.075, z = at[2] - i * 0.006, dy = Math.cos(a) * l, dz = -Math.sin(a) * l; c.path([[x, y, z], [x + s * l * 0.12, y + dy * 0.5, z + dz * 0.42], [x + s * l * 0.1, y + dy, z + dz]], 0.024 * (size / 0.3), 0.007, 0.006); }
  return c;
}
/** Scaglie tonde a file sfalsate, come la pelle di un drago. */
const scales = (row: number, n: number, amp: number) => (x: number, y: number, z: number): number => {
  const a = (Math.atan2(x, z) / (Math.PI * 2)) * n, i = Math.floor(y / row); let h = 0;
  for (const j of [i, i + 1]) { const q = a + (j % 2 ? 0.5 : 0), u = (q - Math.round(q)) * 2, v = (y - j * row) / row; h = Math.max(h, 1 - u * u * 0.9 - (v < 0 ? 1.25 : 0.95) * v * v); }
  return amp * h;
};
const jewel = (g: Soft, x: number, y: number, z: number, r: number, hex: number, trim: number): void => { g.of(Stuff.Metal).sphere(x, y, z - r * 0.35, r * 1.4, r * 1.4, r * 0.6, trim, 14, 8).of(Stuff.Gem).sphere(x, y, z, r, r, r * 0.75, hex, 14, 9); };

// ---------------------------------------------------------------- busto
export function cuirass(g: Soft, style: ArmourStyle, cloth: number): void {
  const s = SUITS[style], { plate, trim, gem } = s, band = (y: number, r: number, h: number, hex: number, d = 0.85) => g.push().sc(1, 1, d).lathe([[r - 0.02, y - h], [r + 0.004, y - h * 0.7], [r + 0.006, y + h * 0.7], [r - 0.02, y + h]], hex).pop();
  const shell = (low: number, high: number, fat = 0.014) => {
    const c = new Clay().ell(0, 0.6, 0, 0.214 + fat, 0.205, 0.18 + fat).ell(0, 0.5, 0, 0.211 + fat, 0.1, 0.176 + fat, 0.04);
    for (const d of SIDES) c.ell(d * 0.078, 0.655, 0.105, 0.088, 0.052, 0.094, 0.03);
    // giro manica e scollo
    for (const d of SIDES) c.carve(d * 0.25, 0.7, 0, 0.075, 0.1, 0.12, 0.012);
    return c.carve(0, 0.79, 0.1, 0.11, 0.085, 0.16, 0.012).above(low, 0.008).below(high, 0.01);
  };
  const c = shell(0.478, 0.735), on = (x: number, y: number, up = 0.004): V3 => [x, y, c.front(x, y) + up];
  // nel giro manica non c'è lastra: quei punti si saltano
  const line = (pts: [number, number][], r: number, hex: number, up = 0.002) => { const l = pts.map(([x, y]) => on(x, y, up)).filter((p) => p[2] > 0); return l.length > 1 ? g.tube(l, r, hex) : g; };
  const collar = (hex: number, r = 0.022) => { const k = new Clay(); for (const d of SIDES) k.path([[d * 0.018, 0.722, 0.155], [d * 0.09, 0.755, 0.105], [d * 0.128, 0.783, 0], [d * 0.075, 0.796, -0.095], [0, 0.798, -0.112]], r, r, 0.018); g.clay(k, hex, 0.01); };
  g.of(s.stuff);
  if (style === 'hide') {
    c.warp((x, y) => 0.003 * Math.max(0, 1 - Math.abs(Math.abs(x) - 0.03) / 0.012) - 0.003 * Math.max(0, 1 - Math.abs(y - 0.585) / 0.01));
    g.clay(c, plate, 0.0115); collar(dark(plate, 0.25));
    for (const y of [0.51, 0.545, 0.62, 0.655, 0.69]) g.of(Stuff.Cloth).tube([on(-0.026, y), on(0, y - 0.008, 0.008), on(0.026, y)], 0.0045, 0xe6d2a4);
    g.of(Stuff.Metal); for (const d of SIDES) for (const x of [0.055, 0.1, 0.145]) for (const y of [0.5, 0.605]) g.sphere(...on(d * x, y), 0.0085, 0.0085, 0.006, trim, 6, 4);
    // cinghia di traverso
    g.of(Stuff.Leather); line([[-0.13, 0.7], [-0.07, 0.64], [0, 0.575], [0.07, 0.52], [0.12, 0.49]], 0.014, dark(plate, 0.45), 0.004);
  } else if (style === 'iron') {
    g.clay(shell(0.585, 0.735), plate, 0.0115);
    for (let i = 0; i < 4; i++) band(0.492 + i * 0.029, 0.224 + (i % 2) * 0.003, 0.0175, i % 2 ? dark(plate, 0.14) : plate);
    collar(dark(plate, 0.2)); line([[0, 0.71], [0, 0.65], [0, 0.6]], 0.008, light(plate, 0.25));
    for (const d of SIDES) for (const [x, y] of [[0.05, 0.6], [0.11, 0.6], [0.165, 0.605], [0.135, 0.7], [0.06, 0.7]]) g.sphere(...on(d * x, y), 0.009, 0.009, 0.007, trim, 6, 4);
  } else if (style === 'bronze') {
    // muscolata: addome scolpito
    for (const y of [0.592, 0.55, 0.51]) for (const d of SIDES) c.ell(d * 0.034, y, 0.17, 0.031, 0.021, 0.026, 0.012);
    g.clay(c, plate, 0.0105); collar(trim, 0.018);
    line([[-0.15, 0.622], [-0.08, 0.602], [0, 0.625], [0.08, 0.602], [0.15, 0.622]], 0.006, trim);
    for (const d of SIDES) { const p = on(d * 0.078, 0.668, 0.004); g.cyl(p[0], p[1], p[2], 0.027, 0.027, 0.012, trim, 'z', 16).sphere(p[0], p[1], p[2] + 0.007, 0.013, 0.013, 0.008, gem, 10, 6); }
    // frange di cuoio borchiate
    for (let i = 0; i < 15; i++) { const a = -1.75 + i * 0.25; g.push().ry(a).tr(0, 0.452, 0.205 - 0.022 * Math.abs(Math.cos(a))).of(Stuff.Leather).box(0, 0, 0, 0.041, 0.085, 0.012, i % 2 ? dark(cloth, 0.15) : cloth).of(Stuff.Metal).sphere(0, -0.028, 0.008, 0.009, 0.009, 0.006, trim, 6, 4).pop(); }
  } else if (style === 'tiger') {
    g.clay(c, plate, 0.011);
    for (const d of SIDES) for (const [y, l] of [[0.69, 0.07], [0.655, 0.095], [0.615, 0.085], [0.575, 0.1], [0.535, 0.08], [0.5, 0.095]]) line([[d * 0.195, y + 0.012], [d * (0.195 - l * 0.45), y], [d * (0.195 - l), y - 0.016]], 0.0075, trim, 0.0005);
    // pelliccia attorno al collo e zanne sul petto
    g.of(Stuff.Fur).clay(new Clay().path([[-0.055, 0.7, 0.16], [-0.12, 0.745, 0.09], [-0.15, 0.775, 0], [-0.09, 0.795, -0.1], [0, 0.8, -0.12], [0.09, 0.795, -0.1], [0.15, 0.775, 0], [0.12, 0.745, 0.09], [0.055, 0.7, 0.16]], 0.036, 0.036, 0.02).warp((x, y, z) => 0.008 * Math.sin(x * 120) * Math.sin(y * 110) * Math.sin(z * 120)), 0xf4e3c3, 0.011);
    g.of(Stuff.Gloss); for (const x of [-0.05, -0.018, 0.018, 0.05]) { const l = Math.abs(x) > 0.03 ? 0.035 : 0.048, p = on(x, 0.69 - Math.abs(x) * 0.2, 0.008); g.clay(horn([p, [p[0], p[1] - l * 0.6, p[2] + 0.008], [p[0], p[1] - l, p[2]]], 0.009), 0xfff4dc, 0.0062); }
  } else if (style === 'dragon') {
    g.clay(c.warp(scales(0.034, 24, 0.009)), plate, 0.0082); collar(trim, 0.02);
    const ridge = [0.705, 0.665, 0.625, 0.585, 0.545, 0.505];
    ridge.forEach((y, i) => { const p = on(0, y, 0), w = 0.034 - i * 0.002; g.of(Stuff.Metal).clay(new Clay().ell(0, y, p[2], w, 0.022, 0.016).ell(0, y - 0.008, p[2] + 0.012, w * 0.4, 0.012, 0.012, 0.01), trim, 0.0085); });
    jewel(g, 0, 0.668, on(0, 0.668)[2] + 0.016, 0.017, gem, trim);
  } else if (style === 'night') {
    c.warp((x, y) => 0.007 * Math.max(0, 1 - Math.abs(x) / 0.02) + (y < 0.6 ? 0.005 * Math.max(0, Math.sin((y - Math.abs(x) * 0.5) * 150)) : 0));
    g.clay(c, plate, 0.0095); collar(dark(plate, 0.1), 0.026);
    for (const d of SIDES) { line([[d * 0.016, 0.6], [d * 0.07, 0.625], [d * 0.13, 0.67], [d * 0.155, 0.715]], 0.008, trim); g.of(Stuff.Metal).clay(horn([[d * 0.1, 0.77, 0.075], [d * 0.128, 0.815, 0.075], [d * 0.13, 0.85, 0.055]], 0.02), plate, 0.009); }
    jewel(g, 0, 0.628, on(0, 0.628)[2] + 0.012, 0.024, gem, trim);
    g.of(Stuff.Gem); for (const d of SIDES) line([[d * 0.05, 0.575], [d * 0.09, 0.59], [d * 0.13, 0.61]], 0.0042, gem, 0.004);
  } else if (style === 'lion') {
    g.clay(c, plate, 0.011); collar(trim, 0.024);
    // muso di leone in rilievo, con la criniera a raggiera
    const [, , z] = on(0, 0.63); g.of(Stuff.Metal);
    const mane = new Clay(); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, l = 0.072 + 0.012 * (i % 2); mane.path([[Math.sin(a) * 0.026, 0.63 + Math.cos(a) * 0.026, z + 0.012], [Math.sin(a + 0.16) * l * 0.72, 0.63 + Math.cos(a + 0.16) * l * 0.72, z + 0.008], [Math.sin(a + 0.1) * l, 0.63 + Math.cos(a + 0.1) * l, z - 0.004]], 0.014, 0.004, 0.006); }
    g.clay(mane, dark(plate, 0.12), 0.0078);
    const head = new Clay().ell(0, 0.632, z + 0.018, 0.036, 0.04, 0.026).ell(0, 0.615, z + 0.038, 0.02, 0.016, 0.018, 0.015).cap([0, 0.652, z + 0.036], [0, 0.625, z + 0.05], 0.008, 0.011, 0.01); for (const d of SIDES) head.ell(d * 0.032, 0.663, z + 0.012, 0.013, 0.014, 0.01, 0.006).carve(d * 0.016, 0.642, z + 0.044, 0.008, 0.006, 0.01, 0.004);
    g.clay(head, light(plate, 0.2), 0.0062); g.of(Stuff.Gem); for (const d of SIDES) g.sphere(d * 0.016, 0.641, z + 0.036, 0.006, 0.0045, 0.005, gem, 8, 5);
    g.of(Stuff.Metal); for (const d of SIDES) line([[d * 0.05, 0.495], [d * 0.1, 0.53], [d * 0.15, 0.545]], 0.007, trim);
    band(0.482, 0.226, 0.012, trim);
  } else if (style === 'aurora') {
    g.clay(c.warp((x, y) => 0.006 * (Math.abs(((x * 0.9 + y) * 17) % 1 - 0.5) + Math.abs(((y - x * 0.9) * 17) % 1 - 0.5) - 0.5)), plate, 0.0098); collar(trim, 0.02);
    g.of(Stuff.Gem); const z = on(0, 0.62)[2];
    shard(g, [0, 0.655, z - 0.004], [0, 0.545, z + 0.02], 0.026, gem, 6);
    for (const d of SIDES) { shard(g, [d * 0.03, 0.66, z - 0.006], [d * 0.085, 0.605, z + 0.012], 0.016, light(gem, 0.3)); shard(g, [d * 0.03, 0.675, z - 0.008], [d * 0.12, 0.68, z - 0.002], 0.013, mixHex(gem, 0xb06bff, 0.55)); }
    g.of(Stuff.Metal); for (const d of SIDES) line([[d * 0.02, 0.51], [d * 0.08, 0.54], [d * 0.145, 0.6]], 0.006, trim);
    band(0.482, 0.225, 0.01, trim);
  } else {
    g.clay(c, plate, 0.011); collar(trim, 0.026); band(0.484, 0.227, 0.013, trim); band(0.512, 0.222, 0.005, trim);
    const z = on(0, 0.62)[2] + 0.006; g.of(Stuff.Metal);
    // calice con le ali spiegate
    g.push().tr(0, 0.6, z).lathe([[0, -0.036], [0.022, -0.036], [0.02, -0.03], [0.006, -0.024], [0.006, -0.006], [0.02, 0.004], [0.027, 0.03], [0.024, 0.032], [0, 0.028]], trim).pop();
    for (const d of SIDES) for (let i = 0; i < 4; i++) line([[d * 0.032, 0.626 - i * 0.018], [d * (0.09 - i * 0.008), 0.652 - i * 0.022], [d * (0.158 - i * 0.022), 0.692 - i * 0.03]], 0.0088 - i * 0.0009, trim, 0.003);
    g.of(Stuff.Gem).sphere(0, 0.642, z + 0.002, 0.017, 0.015, 0.014, gem, 14, 9); for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; g.tube([[Math.sin(a) * 0.022, 0.646 + Math.cos(a) * 0.022, z], [Math.sin(a) * 0.042, 0.646 + Math.cos(a) * 0.042, z - 0.002]], 0.0026, gem); }
  }
  if (style !== 'hide' && style !== 'iron') { g.of(Stuff.Metal).clay(new Clay().ell(0, 0.447, 0.186, 0.042, 0.034, 0.016), trim, 0.0085); if (gem) g.of(Stuff.Gem).sphere(0, 0.447, 0.2, 0.017, 0.017, 0.01, gem, 12, 7); }
}

// ---------------------------------------------------------------- braccia: z corre verso la mano, y è avanti, `s`·x è fuori
export function pauldron(g: Soft, style: ArmourStyle, s: number, cloth: number): void {
  const { plate, trim, gem, lames, span, stuff } = SUITS[style];
  g.of(stuff);
  for (let i = lames - 1; i >= 0; i--) {
    const z = -0.012 + i * 0.03, r = span - i * 0.0085, c = new Clay().ell(s * 0.01, 0, z, r, r * 1.04, 0.052).slice((_x, _y, q) => z + 0.024 - q, 0.006).slice((x) => s * x + 0.032, 0.012);
    if (style === 'dragon') c.warp((x, y, q) => 0.004 * Math.max(0, Math.sin(Math.atan2(y, s * x) * 9) * Math.sin(q * 130)));
    g.clay(c, i % 2 ? dark(plate, 0.12) : plate, 0.0092);
    if (style !== 'hide') g.tube(Array.from({ length: 13 }, (_, k): V3 => { const a = -1.75 + (k / 12) * 3.5; return [s * (0.01 + Math.cos(a) * r * 0.93), Math.sin(a) * r * 0.97, z + 0.022]; }), 0.0052, trim);
  }
  const out = (z: number, a: number, r: number): V3 => [s * (0.01 + Math.cos(a) * r), Math.sin(a) * r, z];
  g.of(Stuff.Metal);
  if (style === 'hide') { for (const a of [-0.9, -0.3, 0.3, 0.9]) g.sphere(...out(0.004, a, span * 0.98), 0.008, 0.008, 0.008, trim, 6, 4); g.of(Stuff.Fur).clay(new Clay().path([out(-0.045, -1.2, 0.05), out(-0.055, -0.4, 0.05), out(-0.055, 0.4, 0.05), out(-0.045, 1.2, 0.05)], 0.02).warp((x, y, z) => 0.006 * Math.sin(x * 130) * Math.sin(y * 120) * Math.sin(z * 130)), 0xd9c39a, 0.0105); }
  if (style === 'iron') { g.sphere(...out(-0.02, 0, span * 0.95), 0.018, 0.018, 0.018, trim, 10, 7); for (const a of [-1, 1]) g.sphere(...out(0.006, a, span), 0.008, 0.008, 0.008, trim, 6, 4); }
  if (style === 'bronze') { g.sphere(...out(-0.018, 0, span * 0.98), 0.026, 0.026, 0.02, trim, 14, 8).sphere(...out(-0.018, 0, span * 1.18), 0.012, 0.012, 0.012, gem, 10, 7); for (let i = 0; i < 6; i++) { const a = -1.2 + i * 0.48; g.of(Stuff.Leather).push().tr(...out(0.098, a, 0.062)).rz(s * a).box(0, 0, 0, 0.01, 0.026, 0.06, i % 2 ? dark(cloth, 0.15) : cloth).pop(); } }
  if (style === 'tiger') { for (const a of [-0.75, 0, 0.75]) g.of(Stuff.Gloss).clay(horn([out(-0.022, a, span * 0.9), out(-0.045, a, span + 0.03), out(-0.082, a, span + 0.045)], 0.015), 0xfff4dc, 0.0078); g.of(Stuff.Metal); for (const a of [-1.15, -0.4, 0.4, 1.15]) g.tube([out(-0.028, a, span * 0.94), out(0.004, a + 0.08, span * 1.0)], 0.0055, trim); }
  if (style === 'dragon') for (const [a, l] of [[-0.8, 0.045], [-0.25, 0.07], [0.3, 0.07], [0.85, 0.045]] as const) g.clay(horn([out(-0.02, a, span * 0.88), out(-0.03, a, span + l * 0.6), out(-0.052, a, span + l)], 0.0155), trim, 0.0082);
  if (style === 'night') { for (const [a, l] of [[-0.7, 0.06], [0, 0.095], [0.7, 0.06]] as const) g.clay(horn([out(-0.02, a, span * 0.85), out(-0.05, a, span + l * 0.45), out(-0.05 - l, a, span + l * 0.55)], 0.02), plate, 0.0085); g.of(Stuff.Gem).sphere(...out(0.0, 0, span * 1.0), 0.013, 0.013, 0.013, gem, 10, 7); }
  if (style === 'lion') {
    const m = new Clay(); for (let i = 0; i < 9; i++) { const a = -1.45 + i * 0.36; m.path([out(-0.03, a, span * 0.85), out(-0.052, a, span * 1.02), out(-0.075, a, span * (1.08 + 0.06 * (i % 2)))], 0.015, 0.004, 0.006); } g.clay(m, trim, 0.0078);
    const c = out(-0.004, 0, span); g.clay(new Clay().ell(c[0], 0, c[2], 0.02, 0.03, 0.03).ell(c[0] + s * 0.016, 0, c[2] + 0.012, 0.014, 0.016, 0.012, 0.012), light(plate, 0.2), 0.0068); g.of(Stuff.Gem); for (const y of [-0.014, 0.014]) g.sphere(c[0] + s * 0.015, y, c[2] - 0.006, 0.005, 0.005, 0.005, gem, 8, 5);
  }
  if (style === 'aurora') { g.of(Stuff.Gem); for (const [a, l, r, t] of [[0.05, 0.13, 0.021, 0.7], [-0.55, 0.09, 0.016, 0.75], [0.65, 0.095, 0.017, 0.65], [0.3, 0.075, 0.013, 0.25], [-0.25, 0.07, 0.012, 0.3]] as const) shard(g, out(-0.02, a, span * 0.78), [s * (0.01 + Math.cos(a) * (span * 0.78 + l * (1 - t))), Math.sin(a) * (span + l * 0.35), -0.02 - l * t], r, a > 0.2 ? mixHex(gem, 0xb06bff, 0.55) : gem, 6); }
  if (style === 'grail') { const w = new Clay(); for (let i = 0; i < 5; i++) { const a = 0.55 - i * 0.42, l = 0.12 - i * 0.012; w.path([out(-0.024, a, span * 0.8), out(-0.04 - l * 0.35, a * 1.05, span + 0.014), out(-0.03 - l, a * 1.25, span + 0.02)], 0.0165, 0.006, 0.005); } g.clay(w, trim, 0.0075); const c = out(-0.002, 0, span * 1.0); g.of(Stuff.Gem).sphere(...c, 0.014, 0.014, 0.014, gem, 12, 8); }
}
/** Bracciale sull'avambraccio. */
export function bracer(g: Soft, style: ArmourStyle, s: number): void {
  const { plate, trim, gem, stuff } = SUITS[style], fat = style === 'hide' ? 0.003 : 0.007;
  g.push().rx(Math.PI / 2).of(stuff).lathe([[0.04, 0.012], [0.053 + fat, 0.014], [0.0545 + fat, 0.03], [0.049 + fat, 0.07], [0.047 + fat, 0.104], [0.051 + fat, 0.118], [0.034, 0.12]], plate);
  g.of(Stuff.Metal); for (const [z, r] of [[0.018, 0.0535], [0.112, 0.0495]]) g.lathe([[r - 0.006, z - 0.007], [r + fat + 0.003, z - 0.005], [r + fat + 0.003, z + 0.005], [r - 0.006, z + 0.007]], trim); g.pop();
  const x = (r: number) => s * (r + fat);
  if (style === 'hide' || style === 'iron') for (const z of [0.04, 0.065, 0.09]) g.sphere(x(0.052), 0, z, 0.007, 0.007, 0.007, trim, 6, 4);
  else if (style === 'tiger') for (const z of [0.04, 0.064, 0.088]) g.tube([[x(0.03), 0.042, z], [x(0.051), 0, z + 0.008], [x(0.03), -0.042, z]], 0.005, trim);
  else if (style === 'dragon' || style === 'night') for (const [z, l] of [[0.036, 0.04], [0.062, 0.032], [0.086, 0.024]]) g.clay(horn([[x(0.045), 0, z], [x(0.05 + l * 0.5), 0, z - l * 0.4], [x(0.05 + l * 0.7), 0, z - l]], 0.011), style === 'night' ? trim : trim, 0.007);
  else if (style === 'aurora') { g.of(Stuff.Gem); shard(g, [x(0.044), 0, 0.09], [x(0.062), 0, 0.02], 0.014, gem, 6); }
  else { g.clay(new Clay().ell(x(0.05), 0, 0.062, 0.01, 0.026, 0.034), trim, 0.007); g.of(Stuff.Gem).sphere(x(0.058), 0, 0.062, 0.008, 0.012, 0.012, gem, 10, 7); }
}

// ---------------------------------------------------------------- gambe
/** Falde sulla coscia: seguono la gamba, quindi non si attraversano mai. */
export function tassets(g: Soft, style: ArmourStyle, s: number, cloth: number): void {
  const { plate, trim, gem, stuff } = SUITS[style], edge = (r: number, y: number, a0: number, a1: number, hex: number, w = 0.0045) => g.tube(Array.from({ length: 11 }, (_, i): V3 => { const a = a0 + ((a1 - a0) * i) / 10; return [s * Math.sin(a) * r, y, Math.cos(a) * r]; }), w, hex);
  // mezza veste di stoffa, davanti e dietro
  if (['tiger', 'dragon', 'night', 'lion', 'grail', 'aurora'].includes(style)) {
    const low = style === 'grail' || style === 'night' ? -0.158 : -0.145;
    g.of(Stuff.Cloth).sheet(panel(0.103, low, 0.004, -0.75, 0.42, s, 0.02, 0.007), cloth).sheet(panel(0.103, low, 0.004, 2.65, 3.85, s, 0.016, 0.007), dark(cloth, 0.15));
    g.of(Stuff.Metal); edge(0.1285, low + 0.006, -0.72, 0.39, trim); edge(0.1245, low + 0.006, 2.68, 3.82, trim);
  }
  g.of(stuff);
  if (style === 'hide') { for (const [a, b] of [[-0.55, 0.28], [0.4, 1.35], [2.3, 3.3]]) g.sheet(panel(0.1, -0.1, 0.004, a, b, s, 0.014, 0.01, 0.014), plate); g.of(Stuff.Metal); for (const a of [-0.13, 0.87]) g.sphere(s * Math.sin(a) * 0.123, -0.07, Math.cos(a) * 0.123, 0.009, 0.006, 0.009, trim, 6, 4); return; }
  const rows = style === 'iron' ? 2 : style === 'bronze' ? 1 : 3, spans: [number, number][] = style === 'iron' || style === 'bronze' ? [[-0.6, 1.4]] : [[0.32, 1.5]];
  for (const [a, b] of spans) for (let i = rows - 1; i >= 0; i--) {
    const y1 = 0.004 - i * 0.037, y0 = y1 - 0.048, r = 0.1045 + i * 0.0035, c = panel(r, y0, y1, a, b, s, 0.011, 0.009, style === 'night' ? 0.016 : 0, style === 'dragon' ? 5 : 0);
    g.of(stuff).sheet(c, i % 2 ? dark(plate, 0.12) : plate); g.of(Stuff.Metal); if (style !== 'night' && style !== 'dragon') edge(r + 0.0205, y0 + 0.004, a + 0.06, b - 0.06, trim, 0.004);
  }
  if (style === 'bronze') for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.36; g.push().ry(s * a).tr(0, -0.088, 0.118).of(Stuff.Leather).box(0, 0, 0, 0.034, 0.08, 0.011, i % 2 ? dark(cloth, 0.15) : cloth).of(Stuff.Metal).sphere(0, -0.026, 0.007, 0.009, 0.006, 0.006, trim, 6, 4).pop(); }
  if (gem && style !== 'bronze') { const a = 0.9; g.of(Stuff.Gem).sphere(s * Math.sin(a) * 0.127, -0.022, Math.cos(a) * 0.127, 0.012, 0.0075, 0.012, gem, 10, 7); }
}
const JOINT = 0.17;
/** Ginocchiera, nel sistema dello stinco. */
export function kneecop(g: Soft, style: ArmourStyle): void {
  const { plate, trim, gem, stuff } = SUITS[style], y = -JOINT, c = new Clay().ell(0, y, 0.052, 0.064, 0.04, 0.044).carve(0, y, 0, 0.074, 0.06, 0.074, 0.005);
  g.of(stuff).clay(c, plate, 0.0085).of(Stuff.Metal);
  if (style === 'hide' || style === 'iron') { g.sphere(0, y, 0.096, 0.012, 0.009, 0.008, trim, 8, 5); return; }
  g.tube([[-0.05, y - 0.012, 0.077], [-0.026, y - 0.027, 0.089], [0, y - 0.031, 0.092], [0.026, y - 0.027, 0.089], [0.05, y - 0.012, 0.077]], 0.0048, trim);
  if (style === 'dragon' || style === 'night' || style === 'tiger') g.clay(horn([[0, y, 0.088], [0, y + 0.012, 0.115], [0, y + 0.032, 0.126]], 0.016), style === 'tiger' ? 0xfff4dc : trim, 0.0075);
  else if (gem) g.of(Stuff.Gem).sphere(0, y, 0.097, 0.015, 0.012, 0.009, gem, 10, 7);
}
/** Schiniere e scarpa d'arme sopra lo stivale. */
export function greave(g: Soft, style: ArmourStyle, s: number, foot: () => Clay): void {
  const { plate, trim, gem, stuff } = SUITS[style], tall = style === 'hide' ? -0.215 : -0.196;
  g.of(stuff).push().tr(0, 0, -0.004).sheet(panel(0.082, -0.325, tall, style === 'hide' ? -1 : -1.75, style === 'hide' ? 1 : 1.75, s, 0.004, 0.011), plate).pop();
  g.of(Stuff.Metal);
  if (style === 'hide') { for (const y of [-0.24, -0.27, -0.3]) g.of(Stuff.Leather).tube(Array.from({ length: 21 }, (_, i): V3 => { const a = (i / 20) * 6.283; return [Math.sin(a) * 0.097, y, Math.cos(a) * 0.097 - 0.004]; }), 0.006, dark(plate, 0.45)).of(Stuff.Metal).sphere(s * 0.062, y, 0.076, 0.009, 0.009, 0.007, trim, 6, 4); return; }
  g.tube([[0, tall - 0.004, 0.091], [0, -0.25, 0.092], [0, -0.31, 0.093]], 0.0068, trim);
  // lame sul collo del piede
  for (let i = 0; i < 3; i++) g.clay(foot().warp(() => 0.0065 - i * 0.0008).slice((_x, _y, z) => z - 0.055 - i * 0.034, 0.004).slice((_x, _y, z) => (i < 2 ? 0.098 + i * 0.034 - z : 1), 0.004).above(-0.366 + 0.004), i % 2 ? dark(plate, 0.12) : plate, 0.009);
  if (style === 'dragon' || style === 'night' || style === 'tiger') { for (const d of SIDES) g.clay(horn([[d * 0.086, -0.225, -0.01], [d * 0.11, -0.205, -0.025], [d * 0.118, -0.18, -0.042]], 0.0125), style === 'tiger' ? 0xfff4dc : trim, 0.0075); if (style !== 'tiger') g.clay(horn([[0, -0.335, 0.168], [0, -0.33, 0.195], [0, -0.312, 0.212]], 0.018), trim, 0.008); }
  if (style === 'lion' || style === 'grail') g.clay(wing([s * 0.092, -0.262, -0.012], s, style === 'grail' ? 0.105 : 0.085, 4), trim, 0.007);
  if (style === 'aurora') { g.of(Stuff.Gem); shard(g, [s * 0.09, -0.275, 0], [s * 0.112, -0.195, -0.02], 0.014, gem, 6); shard(g, [s * 0.088, -0.275, 0.028], [s * 0.106, -0.222, 0.028], 0.01, mixHex(gem, 0xb06bff, 0.55)); }
  if (gem && style !== 'bronze') g.of(Stuff.Gem).sphere(0, -0.232, 0.097, 0.012, 0.014, 0.008, gem, 10, 7);
}

// ---------------------------------------------------------------- elmi
export function helm(g: Soft, style: ArmourStyle, cloth: number): void {
  const { plate, trim, gem, stuff } = SUITS[style];
  const dome = (top: number, r = 0.284, warp?: (x: number, y: number, z: number) => number) => { const c = new Clay().ell(0, 0.33, 0, r, top - 0.33, r).above(0.322, 0.006); if (warp) c.warp(warp); g.of(stuff).clay(c, plate, warp ? 0.0098 : 0.0125); return c; };
  const brow = (hex: number, h = 0.022, r = 0.288) => g.of(Stuff.Metal).lathe([[r - 0.02, 0.345 - h], [r + 0.004, 0.345 - h * 0.8], [r + 0.007, 0.345 + h * 0.6], [r - 0.012, 0.345 + h]], hex);
  const nape = (hex: number, low = 0.14) => g.of(stuff).sheet(panel(0.262, low, 0.335, 2.25, 4.03, 1, 0.022, 0.013, 0.05), hex);
  const forehead = (y: number, r: number) => { const p: V3 = [0, y, 0.296]; jewel(g, ...p, r, gem, trim); };
  if (style === 'hide') {
    dome(0.555, 0.28); g.of(Stuff.Metal);
    for (const a of [0, Math.PI / 2]) g.of(Stuff.Leather).push().ry(a).tube(Array.from({ length: 13 }, (_, i): V3 => { const t = -1.5 + (i / 12) * 3; return [0, 0.33 + Math.cos(t) * 0.23, Math.sin(t) * 0.285]; }), 0.015, dark(plate, 0.4), 8, 0.5).pop();
    brow(dark(plate, 0.35), 0.026); for (let i = 0; i < 14; i++) { const a = i * 0.449; g.sphere(Math.sin(a) * 0.294, 0.343, Math.cos(a) * 0.294, 0.011, 0.011, 0.011, trim, 6, 4); } nape(dark(plate, 0.1), 0.19);
  } else if (style === 'iron') {
    dome(0.575); g.of(Stuff.Metal).lathe([[0.27, 0.342], [0.32, 0.33], [0.372, 0.312], [0.38, 0.318], [0.33, 0.346], [0.28, 0.366]], dark(plate, 0.12));
    g.tube(Array.from({ length: 15 }, (_, i): V3 => { const t = -1.45 + (i / 14) * 2.9; return [0, 0.33 + Math.cos(t) * 0.252, Math.sin(t) * 0.288]; }), 0.014, trim);
    g.clay(new Clay().box(0, 0.262, 0.31, 0.036, 0.15, 0.018, 0.008), plate, 0.0085); for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.26; g.sphere(Math.sin(a) * 0.29, 0.368, Math.cos(a) * 0.29, 0.011, 0.011, 0.011, trim, 6, 4); }
  } else if (style === 'bronze') {
    dome(0.57); brow(trim, 0.024); nape(plate, 0.12);
    // cresta da un orecchio all'altro, del colore scelto
    const arcs = (r: number) => Array.from({ length: 17 }, (_, i): V3 => { const t = -1.12 + (i / 16) * 2.24; return [Math.sin(t) * r, 0.33 + Math.cos(t) * r * 0.86, -0.02]; });
    g.of(Stuff.Metal).tube(arcs(0.3), 0.02, trim); g.of(Stuff.Fur).clay(new Clay().path(arcs(0.36), 0.048, 0.048, 0.03).slice((x, y) => Math.hypot(x, (y - 0.33) / 0.86) - 0.305, 0.01).warp((x, y) => 0.012 * Math.sin(Math.atan2(x, y - 0.33) * 46)), cloth, 0.0125);
    g.of(Stuff.Metal).clay(new Clay().path([[-0.13, 0.35, 0.275], [-0.05, 0.36, 0.3], [0, 0.375, 0.305], [0.05, 0.36, 0.3], [0.13, 0.35, 0.275]], 0.013, 0.013, 0.01), trim, 0.0088);
  } else if (style === 'tiger') {
    dome(0.565); brow(trim, 0.017);
    g.of(Stuff.Metal); for (const d of SIDES) for (const [a, h] of [[0.35, 0.5], [0.8, 0.49], [1.25, 0.48], [1.75, 0.48], [2.3, 0.49]]) g.tube([0, 0.5, 1].map((t): V3 => { const y = 0.375 + (h - 0.375) * t, r = 0.289 * Math.sqrt(Math.max(0, 1 - ((y - 0.33) / 0.235) ** 2)); return [d * Math.sin(a + t * 0.16) * r, y, Math.cos(a + t * 0.16) * r]; }), 0.011, trim);
    for (const d of SIDES) { g.of(Stuff.Fur).clay(new Clay().ell(d * 0.175, 0.53, 0.03, 0.066, 0.075, 0.034), plate, 0.0105); g.clay(new Clay().ell(d * 0.178, 0.528, 0.052, 0.042, 0.05, 0.022), 0xf8e6cb, 0.0098); }
    g.of(Stuff.Gloss); for (const [x, l] of [[-0.13, 0.055], [-0.055, 0.085], [0.055, 0.085], [0.13, 0.055]]) { const z = Math.sqrt(0.298 ** 2 - x * x); g.clay(horn([[x, 0.345, z], [x, 0.345 - l * 0.6, z + 0.014], [x, 0.345 - l, z + 0.004]], 0.016), 0xfff4dc, 0.0085); }
    g.of(Stuff.Fur).clay(new Clay().path([[-0.27, 0.27, -0.09], [-0.2, 0.2, -0.22], [0, 0.17, -0.28], [0.2, 0.2, -0.22], [0.27, 0.27, -0.09]], 0.05, 0.05, 0.04).warp((x, y, z) => 0.009 * Math.sin(x * 90) * Math.sin(y * 85) * Math.sin(z * 90)), 0xf4e3c3, 0.0135);
  } else if (style === 'dragon') {
    dome(0.565, 0.286, scales(0.05, 16, 0.014)); brow(trim, 0.02); nape(dark(plate, 0.1));
    for (let i = 0; i < 6; i++) { const t = 1.05 - i * 0.44, y = 0.33 + Math.cos(t) * 0.235, z = Math.sin(t) * 0.285, l = 0.1 - Math.abs(i - 2) * 0.012; g.of(Stuff.Metal).clay(horn([[0, y - 0.01, z], [0, y + Math.cos(t) * l * 0.7, z + Math.sin(t) * l * 0.6 - 0.02], [0, y + Math.cos(t) * l, z + Math.sin(t) * l - 0.06]], 0.024), trim, 0.0105); }
    for (const d of SIDES) for (const [y, l] of [[0.4, 0.14], [0.36, 0.11]]) g.clay(horn([[d * 0.262, y, 0.03], [d * (0.31 + l * 0.2), y + l * 0.3, -0.04], [d * (0.31 + l * 0.35), y + l * 0.75, -0.13]], 0.024), y > 0.38 ? trim : plate, 0.0105);
    forehead(0.375, 0.024);
  } else if (style === 'night') {
    dome(0.575, 0.286, (x) => 0.012 * Math.max(0, 1 - Math.abs(x) / 0.026)); brow(trim, 0.014); nape(plate, 0.1);
    // corna lunghe che salgono e tornano in avanti
    for (const d of SIDES) { g.of(Stuff.Metal).clay(horn([[d * 0.235, 0.41, 0.03], [d * 0.345, 0.455, 0.01], [d * 0.395, 0.56, 0.02], [d * 0.36, 0.67, 0.065], [d * 0.29, 0.735, 0.12]], 0.046, 0.02), dark(plate, 0.05), 0.0115); for (const [x, y, z] of [[0.33, 0.448, 0.012], [0.378, 0.51, 0.012]]) g.push().tr(d * x, y, z).rz(d * -0.75).lathe([[0.03, -0.008], [0.046, -0.005], [0.046, 0.005], [0.03, 0.008]], trim).pop(); }
    g.of(Stuff.Metal).clay(new Clay().path([[-0.2, 0.36, 0.225], [-0.08, 0.335, 0.295], [0, 0.29, 0.32], [0.08, 0.335, 0.295], [0.2, 0.36, 0.225]], 0.018, 0.018, 0.012), plate, 0.0095); forehead(0.392, 0.03);
  } else if (style === 'lion') {
    dome(0.57); brow(trim, 0.022);
    const m = new Clay().path([[-0.262, 0.31, -0.1], [-0.215, 0.23, -0.2], [0, 0.16, -0.28], [0.215, 0.23, -0.2], [0.262, 0.31, -0.1]], 0.062, 0.062, 0.05).ell(0, 0.32, -0.23, 0.2, 0.15, 0.09, 0.06); g.of(Stuff.Hair).clay(m.warp((x, y, z) => 0.012 * Math.sin(Math.atan2(x, z) * 34 + Math.sin(y * 24) * 1.6)), 0xc9752a, 0.0125);
    for (const d of SIDES) g.of(Stuff.Metal).clay(wing([d * 0.284, 0.4, 0.045], d, 0.27, 5), trim, 0.0098);
    g.clay(new Clay().path([[0, 0.375, 0.292], [0, 0.48, 0.245], [0, 0.565, 0.11], [0, 0.585, -0.03]], 0.02, 0.026, 0.02), trim, 0.0105); forehead(0.375, 0.028);
  } else if (style === 'aurora') {
    dome(0.545, 0.282); brow(trim, 0.02); nape(plate, 0.16); g.of(Stuff.Gem);
    for (let i = 0; i < 9; i++) { const a = -1.72 + i * 0.43, l = 0.26 - Math.abs(i - 4) * 0.034, x = Math.sin(a), z = Math.cos(a); shard(g, [x * 0.272, 0.345, z * 0.272], [x * 0.335, 0.36 + l, z * 0.335], 0.034 - Math.abs(i - 4) * 0.002, i % 2 ? mixHex(gem, 0xb06bff, 0.55) : gem, 6); }
    forehead(0.345, 0.022);
  } else {
    dome(0.575); brow(trim, 0.026); nape(plate, 0.1);
    g.of(Stuff.Metal).clay(new Clay().path([[0, 0.38, 0.295], [0, 0.49, 0.245], [0, 0.575, 0.11], [0, 0.592, -0.04], [0, 0.54, -0.19]], 0.022, 0.018, 0.02), trim, 0.0105);
    for (const d of SIDES) { g.clay(wing([d * 0.286, 0.4, 0.05], d, 0.36, 6), trim, 0.0098); g.clay(wing([d * 0.284, 0.385, 0.062], d, 0.2, 4), plate, 0.0095); }
    forehead(0.385, 0.03);
    // aureola
    g.of(Stuff.Gem).tube(Array.from({ length: 37 }, (_, i): V3 => { const a = (i / 36) * 6.283; return [Math.cos(a) * 0.235, 0.73 + Math.sin(a) * 0.03, Math.sin(a) * 0.235 - 0.05]; }), 0.0125, gem);
  }
}
