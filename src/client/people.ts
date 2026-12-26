// Modelli dei cercatori: corpi, visi, capelli e vestiti scolpiti dal codice. `Figure` li anima.
import { applyStickers } from './stickers';
import { cuff, gaiter, headgear, kit, kneepad, shoulder, suitOf, vest } from './armour';
import { faceOf, glowOf, HAIRS, SKINS, STICKER_SPOTS, WEAR_BY_KEY, WEAR_COLORS, type Body, type Outfit } from '../shared/catalog';
import { Clay, Soft, Stuff } from './clay';
import { mixHex, type V3 } from './geo';

export const hex = (s: string): number => parseInt(s.slice(1), 16);
export const GOLD = 0xe0b64a, INK = 0x24343a, LEATHER = 0x6b4327, RUBBER = 0x2b2a2c;
const dark = (c: number, k = 0.25) => mixHex(c, 0x1c140e, k), light = (c: number, k = 0.3) => mixHex(c, 0xfff4dd, k);
/** Pieghe della stoffa: `n` onde lungo y attorno all'altezza `y0`. */
const folds = (y0: number, spread: number, n: number, amp: number) => (x: number, y: number, z: number): number => { const w = Math.max(0, 1 - Math.abs(y - y0) / spread); return w ? amp * w * w * Math.sin(y * n + 2.2 * Math.sin(Math.atan2(x, z) * 2 + y * 9)) : 0; };

// ---------------------------------------------------------------- viso
export interface FaceLook { skin: number; hair: number; cut: number; beard: number; nose: number; specs: number; woman: boolean; /** corporatura 0..2 */ build: number; hat?: boolean; /** taglio dei capelli sotto il cappello */ line?: number }

export function skull(l: FaceLook): Clay {
  const w = l.woman ? 0.92 : 1, f = 1 + (l.build - 1) * 0.07, c = new Clay()
    .ell(0, 0.235, -0.012, 0.236, 0.222, 0.222).ell(0, 0.112, 0.028, 0.188 * w * f, 0.125, 0.166, 0.07);
  for (const s of [-1, 1]) c.ell(s * 0.112, 0.142, 0.142, 0.07 * f, 0.057, 0.058, 0.05).ell(s * 0.246, 0.19, -0.01, 0.032, 0.056, 0.042, 0.015);
  c.ell(0, l.woman ? 0.05 : 0.044, 0.135, 0.055 * w, 0.04, 0.05, 0.05).cap([0, -0.075, -0.012], [0, 0.05, -0.012], 0.088, 0.088, 0.04).ell(0, 0.285, 0.188, 0.14, 0.02, 0.036, 0.045);
  for (const s of [-1, 1]) c.carve(s * 0.087, 0.232, 0.243, 0.05, 0.044, 0.034, 0.035);
  if (l.nose === 1) c.cap([0, 0.24, 0.2], [0, 0.168, 0.296], 0.019, 0.028, 0.03).ell(0, 0.158, 0.27, 0.038, 0.02, 0.034, 0.02);
  else if (l.nose === 2) { c.cap([0, 0.25, 0.205], [0, 0.18, 0.245], 0.026, 0.034, 0.03).ell(0, 0.17, 0.252, 0.05, 0.034, 0.036, 0.03); for (const s of [-1, 1]) c.ell(s * 0.05, 0.163, 0.235, 0.03, 0.026, 0.03, 0.02); }
  else if (l.nose === 3) c.cap([0, 0.235, 0.21], [0, 0.185, 0.235], 0.014, 0.024, 0.03).ell(0, 0.183, 0.249, 0.029, 0.026, 0.026, 0.02);
  else { c.cap([0, 0.25, 0.205], [0, 0.19, 0.245], 0.02, 0.032, 0.03).ell(0, 0.178, 0.268, 0.049, 0.044, 0.047, 0.02); for (const s of [-1, 1]) c.ell(s * 0.037, 0.164, 0.247, 0.023, 0.021, 0.027, 0.016); }
  return c;
}
export const eyeAt = (face: Clay, s: number): V3 => [s * 0.087, 0.226, face.front(s * 0.087, 0.226) - 0.022];

/** Palpebra chiusa: si accende per un attimo quando il personaggio sbatte gli occhi. */
export function lids(l: FaceLook, low = false): Soft {
  const g = new Soft(4, low), face = skull(l); g.of(Stuff.Skin);
  for (const s of [-1, 1]) { const [x, y, z] = eyeAt(face, s); g.sphere(x, y, z, 0.055, 0.0575, 0.059, mixHex(l.skin, 0x9a4a38, 0.16), 10, 7); g.of(Stuff.Hair).tube([-0.034, -0.016, 0, 0.016, 0.034].map((d): V3 => [x + d, y - 0.024 + d * d * 5, z + 0.055 - d * d * 11]), 0.0042, 0x2a1c14); g.of(Stuff.Skin); }
  return g;
}
const locks = (n: number, amp: number) => (x: number, y: number, z: number): number => { const a = Math.atan2(x, z); return amp * (Math.sin(a * n + Math.sin(y * 21) * 1.3) + 0.45 * Math.sin(a * n * 2.3 + y * 30)); };

export function hairClay(l: FaceLook): Clay | null {
  const cut = l.cut, c = new Clay();
  if (cut === 6) { c.ell(0, 0.24, -0.02, 0.24, 0.226, 0.226).carve(0, 0.13, 0.17, 0.235, 0.215, 0.18, 0.03).above(0.12, 0.02); if (l.hat) c.below(l.line ?? 0.33); return c; }
  c.ell(0, 0.262, -0.032, 0.256, 0.224, 0.235);
  for (const s of [-1, 1]) c.cap([s * 0.226, 0.25, 0.045], [s * 0.216, 0.15, 0.06], 0.028, 0.012, 0.03);
  if (cut === 0) for (const [x, z, a] of [[-0.11, 0.12, -0.5], [-0.03, 0.16, -0.1], [0.06, 0.15, 0.3], [0.13, 0.09, 0.7], [-0.02, 0.05, 0.2], [0.05, -0.05, 0.5], [-0.09, -0.02, -0.4]]) c.cap([x, 0.42, z], [x + a * 0.07, 0.49, z + 0.045], 0.052, 0.016, 0.045);
  if (cut === 1) c.path([[-0.15, 0.36, 0.13], [-0.09, 0.45, 0.14], [0.03, 0.5, 0.12], [0.13, 0.47, 0.07], [0.19, 0.4, 0.0]], 0.05, 0.05, 0.05).ell(-0.02, 0.46, 0.08, 0.15, 0.055, 0.1, 0.05);
  if (cut === 2) for (let i = 0; i < 46; i++) { const y = 1 - (i / 45) * 1.45, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 0.25 && y < 0.42) continue; c.ell(x * 0.235, 0.27 + y * 0.215, -0.03 + z * 0.215, 0.062, 0.06, 0.062, 0.014); }
  if (cut === 3) { c.ell(0, 0.07, -0.13, 0.205, 0.25, 0.115, 0.06); for (const s of [-1, 1]) c.path([[s * 0.22, 0.27, 0.06], [s * 0.238, 0.12, 0.035], [s * 0.215, -0.03, 0.03], [s * 0.18, -0.12, 0.05]], 0.052, 0.022, 0.05); c.path([[-0.12, 0.41, 0.14], [0.05, 0.42, 0.16], [0.18, 0.33, 0.12]], 0.05, 0.035, 0.05); }
  if (cut === 4) for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) c.ell(s * (0.2 + i * 0.012 + (i % 2) * 0.012), 0.16 - i * 0.047, -0.13 + i * 0.012, 0.058 - i * 0.005, 0.042, 0.052 - i * 0.004, 0.008); c.cap([s * 0.258, -0.13, -0.065], [s * 0.27, -0.185, -0.055], 0.03, 0.008, 0.012); c.path([[s * 0.02, 0.45, 0.13], [s * 0.12, 0.4, 0.16], [s * 0.2, 0.3, 0.11]], 0.045, 0.03, 0.04); }
  if (cut === 5) { c.ell(0, 0.53, -0.07, 0.1, 0.088, 0.1, 0.02); c.path([[0.08, 0.43, 0.14], [-0.08, 0.42, 0.155], [-0.2, 0.31, 0.12]], 0.045, 0.028, 0.045); }
  if (cut !== 2) c.warp(locks(cut === 0 ? 17 : 23, cut === 4 ? 0.0032 : 0.0042));
  // la fronte resta scoperta
  c.carve(0, 0.15, 0.2, 0.205, cut === 3 || cut === 5 ? 0.21 : 0.195, 0.17, 0.03);
  if (l.hat) { c.below(l.line ?? 0.33); if (cut === 5) c.ell(0, 0.13, -0.24, 0.075, 0.07, 0.06, 0.02); }
  return c;
}

/** Viso completo: pelle, occhi, sopracciglia, bocca, barba, occhiali e capelli. */
export function drawFace(g: Soft, l: FaceLook): Clay {
  const face = skull(l), hair = l.hair, on = (x: number, y: number, d: number): V3 => [x, y, face.front(x, y) + d];
  g.of(Stuff.Skin).clay(face, l.skin, 0.0125);
  // guance e naso più rosei
  for (const s of [-1, 1]) {
    const [x, y, z] = eyeAt(face, s);
    g.of(Stuff.Gloss).sphere(x, y, z, 0.049, 0.053, 0.049, 0xfbf6ea, 10, 8);
    const look = -s * 0.004;
    g.sphere(x + look, y - 0.002, z + 0.031, 0.0275, 0.0295, 0.0205, l.hair === 0x3f7391 ? 0x3f8f6a : [0x6b4426, 0x3f7f9c, 0x587a3c, 0x7a5a2a][(l.nose + l.cut) % 4], 9, 6);
    g.sphere(x + look, y - 0.002, z + 0.0385, 0.0155, 0.017, 0.0155, 0x15100e, 8, 5); g.of(Stuff.Plain).sphere(x + look + 0.009, y + 0.011, z + 0.0505, 0.0058, 0.0062, 0.004, 0xffffff, 5, 4);
    const lid = new Clay().ell(x, y, z, 0.0535, 0.0565, 0.053).slice((_x, q, w) => q - (y + (l.woman ? 0.031 : 0.028) - (w - z) * 0.1), 0.003);
    g.of(Stuff.Skin).clay(lid, mixHex(l.skin, 0x9a4a38, 0.2), 0.0062);
    g.of(Stuff.Hair);
    if (l.woman) { g.tube([-0.043, -0.02, 0.005, 0.03, 0.047].map((d): V3 => [x + s * d, y + 0.028 - Math.max(0, d - 0.02) * 0.1, z + Math.sqrt(Math.max(0, 0.055 ** 2 - d * d - 0.0007))]), 0.0046, 0x1d1411); for (const [d, up] of [[0.036, 0.016], [0.047, 0.01]]) g.tube([[x + s * d, y + 0.026, z + 0.03], [x + s * (d + 0.02), y + 0.026 + up, z + 0.028]], 0.0032, 0x1d1411); }
    const thick = l.woman ? 0.0085 : 0.0145, b = new Clay().path([on(s * 0.043, 0.309, 0.004), on(s * 0.09, 0.322, 0.006), on(s * 0.133, 0.305, 0.007)], thick, thick * 0.6, 0.012);
    g.clay(b, dark(hair, 0.18), 0.008);
  }
  // bocca: un sorriso aperto con i denti
  const my = 0.093, mz = face.front(0, my), mouth = new Clay().ell(0, my + 0.004, mz - 0.006, l.woman ? 0.043 : 0.052, 0.031, 0.016).slice((x, y) => my + 0.006 + x * x * 5 - y, 0.004);
  g.of(Stuff.Gloss).clay(mouth, 0x5a1c1c, 0.007);
  g.clay(new Clay().ell(0, my + 0.005, mz - 0.001, l.woman ? 0.034 : 0.042, 0.02, 0.0135).slice((x, y) => my + 0.0045 + x * x * 5 - y, 0.002).above(my - 0.0065, 0.002), 0xfff8ea, 0.0065);
  g.sphere(0, my - 0.018, mz - 0.0005, 0.02, 0.0085, 0.0095, 0xd9695f, 7, 5);
  g.of(Stuff.Skin).tube([-0.045, -0.023, 0, 0.023, 0.045].map((x): V3 => [x * (l.woman ? 0.85 : 1), my - 0.03 + x * x * 13, face.front(x, my - 0.03) + 0.002]), l.woman ? 0.0095 : 0.0075, mixHex(l.skin, l.woman ? 0xc23b45 : 0xa8443a, l.woman ? 0.7 : 0.36));
  if (l.woman) g.tube([-0.045, -0.02, 0, 0.02, 0.045].map((x): V3 => [x * 0.9, my + 0.009 + Math.abs(x) * 0.12, face.front(x, my + 0.01) + 0.001]), 0.006, mixHex(l.skin, 0xc23b45, 0.7));
  beard(g, face, l);
  if (l.specs) spectacles(g, face, l.specs);
  const h = hairClay(l);
  if (h) g.of(l.cut === 6 ? Stuff.Skin : Stuff.Hair).clay(h, l.cut === 6 ? mixHex(l.skin, hair, 0.55) : hair, l.cut === 2 ? 0.0115 : 0.0125);
  if (l.cut === 4) for (const s of [-1, 1]) g.of(Stuff.Metal).push().tr(s * 0.258, -0.112, -0.068).cyl(0, 0, 0, 0.037, 0.037, 0.02, GOLD).pop();
  return face;
}

function beard(g: Soft, face: Clay, l: FaceLook): void {
  const n = l.beard, c = l.hair, z = face.front(0, 0.128), strands = (k: number) => (x: number, y: number): number => 0.0026 * Math.sin(x * 210 + Math.sin(y * 60) * 1.4) * k;
  if (!n) return;
  g.of(Stuff.Hair);
  // 1 baffi, 2 baffoni a manubrio, 3 pizzetto, 4 barba, 5 barbone
  if (n === 2) { const m = new Clay(); for (const s of [-1, 1]) m.path([[s * 0.008, 0.133, z + 0.017], [s * 0.05, 0.128, z + 0.019], [s * 0.095, 0.117, z - 0.004], [s * 0.136, 0.13, face.front(s * 0.136, 0.13) + 0.017], [s * 0.153, 0.156, face.front(s * 0.153, 0.156) + 0.02], [s * 0.138, 0.174, face.front(s * 0.138, 0.174) + 0.02]], 0.027, 0.007, 0.018); g.clay(m.warp(strands(1)), c, 0.0088); }
  if (n === 1 || n === 5) { const m = new Clay(); for (const s of [-1, 1]) m.path([[s * 0.008, 0.134, z + 0.013], [s * 0.045, 0.129, z + 0.011], [s * 0.08, 0.112, z - 0.01]], 0.023, 0.011, 0.016); g.clay(m.warp(strands(1)), c, 0.0088); }
  if (n === 3 || n === 4) { const m = new Clay(); for (const s of [-1, 1]) m.path([[s * 0.006, 0.133, z + 0.006], [s * 0.045, 0.125, z + 0.004], [s * 0.066, 0.09, z - 0.014]], 0.014, 0.01, 0.012); m.path([[-0.06, 0.066, face.front(-0.06, 0.066)], [0, 0.045, face.front(0, 0.045) + 0.005], [0.06, 0.066, face.front(0.06, 0.066)]], 0.016, 0.016, 0.02).ell(0, 0.022, face.front(0, 0.03) - 0.005, 0.04, 0.045, 0.032, 0.025); g.clay(m.warp(strands(1)), c, 0.0088); }
  if (n >= 4) {
    const b = new Clay().ell(0, 0.1, 0.028, 0.212, 0.142, 0.186);
    if (n === 5) b.ell(0, 0.005, 0.12, 0.15, 0.13, 0.095, 0.06).ell(0, -0.075, 0.135, 0.085, 0.09, 0.065, 0.05).warp((x, y, w) => 0.0065 * Math.sin(Math.atan2(x, w) * 21 + Math.sin(y * 24) * 1.2));
    else b.warp(locks(30, 0.0025));
    b.carve(0, 0.2, 0.25, 0.155, 0.082, 0.13, 0.03).carve(0, my0, 0.27, 0.06, 0.036, 0.12, 0.018).slice((x, y, w) => 0.2 - (w > 0.05 ? (w - 0.05) * 0.2 : 0) - y, 0.03).slice((_x, _y, w) => w + 0.055, 0.03);
    g.clay(b, c, 0.0115);
  }
}
const my0 = 0.092;
export function spectacles(g: Soft, face: Clay, kind: number): void {
  const c = kind === 1 ? 0xc79a3a : 0x1f2022;
  for (const s of [-1, 1]) {
    const [x, y, z] = eyeAt(face, s), q = z + 0.058, w = kind === 1 ? 0.056 : 0.06, h = kind === 1 ? 0.056 : 0.044, e = kind === 1 ? 1 : 0.55, sq = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    g.of(kind === 1 ? Stuff.Metal : Stuff.Gloss).tube(Array.from({ length: 29 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2; return [x + sq(Math.cos(a)) * w, y + sq(Math.sin(a)) * h, q - Math.abs(x + Math.cos(a) * w) * 0.12]; }), kind === 1 ? 0.0052 : 0.0088, c);
    if (kind === 3) g.push().tr(x, y, q - 0.012).ry(s * 0.12).of(Stuff.Gloss).sphere(0, 0, 0, w, h, 0.008, 0x16282c, 12, 7).pop();
    g.of(kind === 1 ? Stuff.Metal : Stuff.Gloss).tube([[x + s * w, y + 0.01, q - 0.018], [s * 0.225, y + 0.01, 0.1], [s * 0.25, y, -0.01]], 0.0055, c);
  }
  const z = face.front(0, 0.235) + 0.008; g.tube([[-0.034, 0.238, z + 0.004], [0, 0.246, z + 0.012], [0.034, 0.238, z + 0.004]], 0.0055, c);
}

// ---------------------------------------------------------------- cappelli
/** Profilo ammorbidito: tre passi per tratto. */
function curve(p: [number, number][]): [number, number][] {
  const out: [number, number][] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 3; k++) { const t = k / 3, f = (j: 0 | 1) => { const a = at(i - 1)[j], b = at(i)[j], c = at(i + 1)[j], d = at(i + 2)[j]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }; out.push([Math.max(0, f(0)), f(1)]); }
  return [...out, p[p.length - 1]];
}
export function drawHat(g: Soft, hat: string, hc: number): void {
  const wobble = (lift: number, dip = 0) => (x: number, y: number, z: number, r: number): V3 => { const k = Math.max(0, r - 0.25), a = Math.atan2(x, z); return [x, y + k * (lift * Math.cos(2 * a + Math.PI) - dip), z]; };
  if (hat === 'beanie') {
    g.of(Stuff.Knit).lathe([[0.262, 0.292], [0.284, 0.3], [0.293, 0.33], [0.29, 0.365], [0.279, 0.382], [0.266, 0.376]], light(hc, 0.22));
    g.lathe(curve([[0.268, 0.345], [0.271, 0.4], [0.256, 0.462], [0.215, 0.522], [0.15, 0.566], [0.07, 0.588], [0, 0.592]]), hc, undefined, (x, y, z) => { const a = Math.atan2(x, z), k = 1 + 0.012 * Math.sin(a * 14) * Math.max(0, y - 0.38) * 6; return [x * k, y, z * k - Math.max(0, y - 0.46) * 0.32]; });
    const pom = new Clay().ell(0, 0.613, -0.042, 0.068, 0.066, 0.068).warp((x, y, z) => 0.008 * Math.sin(x * 160) * Math.sin(y * 150 + 1) * Math.sin(z * 160)); g.of(Stuff.Fur).clay(pom, light(hc, 0.65), 0.01);
  }
  if (hat === 'cap') {
    g.of(Stuff.Cloth).lathe(curve([[0.262, 0.302], [0.275, 0.306], [0.276, 0.36], [0.268, 0.42], [0.24, 0.482], [0.18, 0.53], [0.09, 0.555], [0, 0.56]]), hc, undefined, (x, y, z) => { const a = Math.atan2(x, z), k = 1 - 0.012 * Math.max(0, Math.cos(a * 6) - 0.86) * 7; return [x * k, y, z * k * 0.97]; });
    g.of(Stuff.Leather).tube(Array.from({ length: 25 }, (_, i): V3 => { const a = (i / 24) * Math.PI * 2; return [Math.cos(a) * 0.276, 0.313, Math.sin(a) * 0.268]; }), 0.009, dark(hc, 0.3));
    const peak = new Clay().ell(0, 0.312, 0.265, 0.2, 0.03, 0.18).slice((x, y, z) => y - (0.318 - x * x * 0.9 - Math.max(0, z - 0.2) * 0.12) + 0.007, 0.004).slice((x, y, z) => 0.318 - x * x * 0.9 - Math.max(0, z - 0.2) * 0.12 + 0.007 - y, 0.004).slice((_x, _y, z) => z - 0.2, 0.004);
    g.of(Stuff.Cloth).clay(peak, dark(hc, 0.2), 0.0095); g.sphere(0, 0.56, 0, 0.026, 0.014, 0.026, dark(hc), 6, 4);
    g.of(Stuff.Plain).push().tr(0, 0.41, 0.262).rx(-0.24).cyl(0, 0, 0, 0.056, 0.056, 0.014, 0xf6e6ca, 'z').cyl(0, 0, 0.008, 0.04, 0.04, 0.012, GOLD, 'z').pop();
  }
  if (hat === 'brim' || hat === 'gilded') {
    const lift = hat === 'gilded' ? 0.36 : 0.26;
    g.of(Stuff.Leather).lathe([[0.25, 0.328], [0.33, 0.326], [0.41, 0.33], [0.438, 0.338], [0.44, 0.348], [0.41, 0.346], [0.33, 0.344], [0.262, 0.352]], hc, undefined, wobble(lift));
    g.lathe(curve([[0.268, 0.34], [0.266, 0.4], [0.252, 0.47], [0.224, 0.535], [0.17, 0.56], [0.1, 0.545], [0, 0.53]]), hc, undefined, (x, y, z) => { const t = Math.max(0, y - 0.42) / 0.14; return [x * (1 - 0.2 * t * Math.max(0, z / 0.25)), y - 0.035 * t * Math.exp(-((x / 0.05) ** 2)), z]; });
    g.lathe([[0.268, 0.352], [0.278, 0.358], [0.274, 0.4], [0.262, 0.406]], hat === 'gilded' ? GOLD : dark(hc, 0.5));
    if (hat === 'gilded') { g.of(Stuff.Metal).tube(Array.from({ length: 41 }, (_, i): V3 => { const a = (i / 40) * Math.PI * 2; return wobble(lift)(Math.cos(a) * 0.441, 0.344, Math.sin(a) * 0.441, 0.441); }), 0.0075, GOLD); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.sphere(Math.cos(a) * 0.247, 0.462, Math.sin(a) * 0.247, 0.014, 0.022, 0.014, GOLD, 5, 4); } }
    else g.of(Stuff.Fur).push().tr(-0.268, 0.42, 0.04).rz(0.36).rx(-0.3).sphere(0, 0.07, 0, 0.012, 0.11, 0.034, 0xb5533a, 8, 7).pop();
  }
    if(['sailor','ranger','miner','pilot','royal','wizard'].includes(hat)) {
      g.of(hat==='royal'||hat==='miner'?Stuff.Metal:hat==='pilot'||hat==='ranger'?Stuff.Leather:Stuff.Cloth).cyl(0,0.35,0,0.276,0.279,0.091,dark(hc,0.27));
      g.sphere(0,0.382,0,0.274,0.161,0.273,hc,18,8);
      if(hat==='miner'){
        g.cyl(0,0.336,0,0.338,0.332,0.028,hc);
        g.cyl(0,0.404,0.27,0.084,0.077,0.072,0x222732,'z',14);
        g.cyl(0,0.404,0.311,0.057,0.057,0.016,0xffef9e,'z',14);
      }
      if(hat==='pilot')for(const d of [-1,1]){
        g.cyl(d*0.113,0.384,0.249,0.105,0.101,0.064,0x674832,'z',12);
        g.cyl(d*0.113,0.384,0.285,0.078,0.073,0.025,0x56bacc,'z',12);
      }
      if(hat==='sailor'){g.cyl(0,0.437,0,0.29,0.32,0.137,0xfff7dc);g.cyl(0,0.487,0,0.324,0.324,0.031,hc);g.sphere(0,0.542,0,0.071,0.068,0.071,0xc93232);}
      if(hat==='royal'){
        g.cyl(0,0.41,0,0.29,0.298,0.122,GOLD);
        for(let i=0;i<10;i++)g.push().ry(i*0.628).tr(0,0.464,0.281).rz(0.785).box(0,0,0,0.132,0.132,0.035,GOLD).box(0,0,0.024,0.06,0.06,0.026,hc).pop();
      }
      if(hat==='ranger'||hat==='wizard'){
        g.cyl(0,0.337,0,0.412,0.407,0.028,hc);
        g.cyl(0,0.478,0,0.269,hat==='wizard'?0.132:0.19,0.256,hc);
        g.cyl(0,0.409,0,0.268,0.259,0.056,0x673f27);
        if(hat==='wizard')g.cyl(0,0.733,0,0.132,0.009,0.26,hc);
        else g.push().tr(0.227,0.569,0).rz(-0.49).sphere(0,0,0,0.049,0.162,0.029,0xf9d1a2).pop();
      }
    }
    if (hat === 'summit') {
      g.cyl(0,0.355,0,0.31,0.29,0.085,hc);
      g.cyl(0,0.469,0,0.287,0.12,0.17,hc);
      g.cyl(0,0.4,0,0.294,0.29,0.037,0xe9f7fe);
      g.sphere(0,0.57,0,0.067,0.067,0.067,0xe9f7fe);
    }
}

// ---------------------------------------------------------------- busto
/** Solo la giacca o la maglietta, con le sue decorazioni; `badge` = c'è una toppa. */
export function drawTop(g: Soft, kind: string, top: number, badge = false): void {
  const tee = kind === 'tee', c = new Clay().ell(0, 0.6, 0, 0.214, 0.2, 0.18).ell(0, 0.5, 0, 0.213, 0.1, 0.178, 0.04).cap([-0.16, 0.69, 0], [0.16, 0.69, 0], 0.07, 0.07, 0.05).ell(0, 0.725, -0.012, 0.13, 0.062, 0.095, 0.06);
  if (!tee) c.ell(0, 0.455, 0, 0.217, 0.03, 0.183, 0.02);
  c.above(0.43, 0.012); if (!['navy', 'rescue', 'knight'].includes(kind)) c.warp(folds(0.5, 0.11, 88, tee ? 0.0028 : 0.0042)).warp(folds(0.68, 0.06, 70, 0.0022));
  g.of(kind === 'knight' ? Stuff.Metal : kind === 'navy' || kind === 'fur' ? Stuff.Knit : Stuff.Cloth).clay(c, top, 0.0125);
  g.of(Stuff.Cloth);
  if (tee) {
    // girocollo a costine: abbraccia il collo, che è spostato indietro come in `neck`, senza entrarci
    g.lathe([[0.121, 0.735], [0.134, 0.742], [0.141, 0.762], [0.137, 0.784], [0.128, 0.793], [0.116, 0.789]], light(top, 0.5), undefined, (X, y, Z) => [X, y, Z - 0.012]);
    // disegno sulla maglietta
    const z = c.front(0, 0.6); g.of(Stuff.Plain).push().tr(0, 0.605, z - 0.004).rx(-0.08).cyl(0, 0, 0, 0.066, 0.066, 0.01, light(top, 0.72), 'z').ring(0, 0, 0.006, 0.043, 0.012, dark(top, 0.35), 14).cyl(0, 0, 0.004, 0.014, 0.014, 0.01, dark(top, 0.35), 'z').pop();
  } else if (suitOf(kind)) vest(g, suitOf(kind)!, top);
  else {
    // colletto, cerniera, tasche con patta
    const col = new Clay(); for (const s of [-1, 1]) col.path([[s * 0.02, 0.724, 0.15], [s * 0.085, 0.762, 0.098], [s * 0.122, 0.782, 0], [s * 0.07, 0.79, -0.095], [0, 0.79, -0.112]], 0.026, 0.026, 0.02); g.clay(col, light(top, 0.2), 0.0105);
    const zip = [0.47, 0.52, 0.57, 0.62, 0.67, 0.715].map((y): V3 => [0, y, c.front(0, y) + 0.001]); g.of(Stuff.Metal).tube(zip, 0.009, light(top, 0.55), 6, 0.6); g.box(0, 0.7, zip[5][2] + 0.012, 0.016, 0.034, 0.008, GOLD);
    g.of(Stuff.Cloth);
    for (const s of [-1, 1]) { const y = 0.52, z = c.front(s * 0.11, y); g.push().tr(s * 0.11, y, z - 0.002).ry(s * 0.5).box(0, 0, 0, 0.09, 0.078, 0.024, dark(top, 0.12)).box(0, 0.03, 0.008, 0.096, 0.026, 0.02, dark(top, 0.24)).of(Stuff.Metal).cyl(0, 0.026, 0.02, 0.008, 0.008, 0.006, GOLD, 'z').of(Stuff.Cloth).pop(); }
      const trim:Record<string,number>={gold:GOLD,silver:0xc9e1ea,bronze:0xd68151,trail:0x9aca8a};
      if (trim[kind]) {
        for (const side of [-1,1]) {
          g.beam([side*0.15,0.704,0.11],[0,0.58,0.19],0.023,trim[kind]);
          g.beam([side*0.14,0.733,-0.11],[side*0.19,0.7,0.09],0.026,trim[kind]);
        }
        g.push().sc(1,1,0.83).cyl(0,0.475,0,0.215,0.215,0.025,trim[kind]).pop();
      }
      if(kind==='navy'||kind==='rescue')for(const y of kind==='navy'?[0.495,0.55,0.606,0.662]:[0.512,0.636])
        g.push().sc(1,1,0.847).cyl(0,y,0,0.221,0.221,kind==='navy'?0.024:0.038,kind==='navy'?0xf3ebce:0xe9f84b).pop();
      if(kind==='sash'||kind==='scout')for(const d of kind==='scout'?[-1,1]:[1])g.beam([d*0.145,0.722,0.15],[-d*(kind==='sash'?0.147:0),kind==='sash'?0.476:0.614,0.19],kind==='scout'?0.042:0.062,kind==='sash'?0xa5303b:0xf9ac32);
      for(const d of [-1,1]){
        if(kind==='fisher')for(const y of [0.514,0.6]){g.box(d*0.101,y,0.177,0.134,0.068,0.051,light(top));g.box(d*0.101,y+0.016,0.207,0.117,0.024,0.01,dark(top));}
        if(kind==='guard'||kind==='knight'){
          g.box(d*0.187,0.756,0,0.112,0.044,0.181,kind==='guard'?GOLD:0x8795a7);
          for(let i=0;i<3;i++)g.sphere(d*0.048,0.498+0.052*i,0.195,0.014,0.014,0.014,GOLD);
        }
      }
      if(kind==='knight')for(let i=0;i<4;i++)g.push().sc(1,1,0.847).cyl(0,0.497+i*0.046,0,0.226,0.215,0.044,i%2?light(top,0.45):light(top,0.29)).pop();
      if(kind==='fur')for(let i=0;i<16;i++)g.sphere(Math.cos(i*0.393)*0.157,0.738,Math.sin(i*0.393)*0.147,0.045,0.042,0.047,0xe9d6ad);
    if (kind === 'swallows') for (const [x, y] of [[-0.092, badge ? 0.545 : 0.62], [0.092, 0.64], [0, 0.485]]) { const z = c.front(x, y) + 0.008; g.of(Stuff.Metal).tube([[x - 0.052, y + 0.03, z - 0.008], [x - 0.022, y + 0.032, z], [x, y, z + 0.004], [x + 0.022, y + 0.032, z], [x + 0.052, y + 0.03, z - 0.008]], 0.0075, GOLD).tube([[x, y + 0.004, z], [x, y - 0.03, z]], 0.006, GOLD); }
  }
}
export function drawPatch(g: Soft, kind: string, color: number): void {
  const o = { patch: true }, col = (_s: string, _d: number) => color, style = (_s: string) => kind;
  g.of(Stuff.Cloth);
  if (o.patch) { g.push().tr(-0.062, 0.665, 0.174).rx(-0.15); g.cyl(0, 0, 0, 0.048, 0.048, 0.025, col('patch', GOLD), 'z'); g.cyl(0, 0, 0.012, 0.032, 0.032, 0.02, style('patch')==='hundred'?0xd4e7ef:GOLD, 'z');
      if(style('patch')==='medic') {g.box(0,0,0.026,0.05,0.016,0.008,0xb91d29);g.box(0,0,0.026,0.016,0.05,0.008,0xb91d29);}
      else if(style('patch')==='anchor'){g.ring(0,0,0.027,0.022,0.008,0x243b51,10,Math.PI,2*Math.PI);g.box(0,0,0.026,0.009,0.045,0.01,0x243b51);}
      else if(style('patch')==='crystal')g.push().rz(0.785).box(0,0,0.028,0.034,0.034,0.01,0x4af5fe).pop();
      else if(style('patch')==='leaf')g.push().rz(0.52).sphere(0,0,0.026,0.012,0.026,0.009,0x26724b).pop();
      else if(style('patch')==='sun')g.cyl(0,0,0.026,0.024,0.024,0.01,0xe35a0f,'z',10);
      else if(style('patch')==='ten') {
        for(const a of [-0.65,0.65]) g.push().rz(a).box(0,0,0.025,0.009,0.052,0.006,0x184653).pop();
      } else if(style('patch')!=='coin') for(let i=0;i<5;i++) g.push().rz(i*Math.PI*0.4).box(0,0.012,0.025,0.012,0.034,0.006,0x184653).pop(); g.pop(); }
}

export interface Parts { body: Soft; pack: Soft; head: Soft; lids: Soft; legL: Soft; legR: Soft; shinL: Soft; shinR: Soft; armL: Soft; armR: Soft; wristL: Soft; wristR: Soft; handL: Soft; handR: Soft; gripL: Soft; gripR: Soft }
/** Pezzi della mano articolata: palmo, falangi, pollice. */
type HandPart = `${'palm' | 'boneA' | 'boneB' | 'boneC' | 'pollA' | 'pollB'}${'L' | 'R'}`;
export type PartName = keyof Parts | HandPart;
/** Lunghezza delle tre falangi e della prima del pollice. */
export const PHALANX = [0.028, 0.022, 0.015, 0.03] as const;
/** Ginocchio sotto l'anca nel modello di partenza, dove la gamba si piega. */
const JOINT = 0.17;
/** Proporzioni del corpo, da eroe: testa piccola, gambe e braccia lunghe, vita stretta, petto e spalle larghi. I pezzi si scolpiscono in grande e si portano a misura qui. */
export const BUILD = { head: 0.66, girth: 0.8, depth: 0.82, rise: 0.221, thigh: 1.95, shin: 1.28, arm: 1.22 } as const;
export const KNEE = JOINT * BUILD.thigh;
/** Dove si attaccano i pezzi: anche, spalle e collo, e la lunghezza di ognuno dei due segmenti del braccio. */
export const RIG = { hip: 0.227 * BUILD.shin + KNEE, shoulder: 0.7 + BUILD.rise, neck: 0.803 + BUILD.rise, arm: 0.175 * BUILD.arm } as const;
export const hipX = (w: number): number => (0.112 + (w - 1) * 0.1) * BUILD.girth;
export const shoulderX = (w: number): number => 0.25 * w * BUILD.girth;
export function measure<G extends { pos: number[]; nor: number[] }>(name: PartName, g: G): G {
  const k = name.slice(0, 3), B = BUILD, [x, y, z] = k === 'hea' || k === 'lid' ? [B.head, B.head, B.head] : k === 'leg' ? [B.girth, B.thigh, 0.84] : k === 'shi' ? [0.85, B.shin, 0.88] : k === 'arm' || k === 'wri' ? [0.95, 0.95, B.arm] : ['han', 'gri', 'pal', 'bon', 'pol'].includes(k) ? [1, 1, 1] : [B.girth, 1, B.depth], up = k === 'bod' || k === 'pac' ? B.rise : 0;
  for (let i = 0; i < g.pos.length; i += 3) {
    // petto largo e vita stretta: gli spallacci e le cuciture seguono la stessa curva
    if (k === 'bod') { const t = Math.max(0, Math.min(1, (g.pos[i + 1] - 0.48) / 0.2)), q = t * t * (3 - 2 * t); const h = Math.max(0, Math.min(1, (0.46 - g.pos[i + 1]) / 0.08)); g.pos[i] *= 0.92 + 0.2 * q + 0.07 * h; g.pos[i + 2] *= 0.98 + 0.1 * q; }
    g.pos[i] *= x; g.pos[i + 1] = g.pos[i + 1] * y + up; g.pos[i + 2] *= z;
    const a = g.nor[i] / x, b = g.nor[i + 1] / y, c = g.nor[i + 2] / z, l = Math.hypot(a, b, c) || 1; g.nor[i] = a / l; g.nor[i + 1] = b / l; g.nor[i + 2] = c / l;
  }
  return g;
}

export const looks = (b: Body): FaceLook => ({ skin: hex(SKINS[b.skin] ?? SKINS[0]), hair: hex(HAIRS[b.hair] ?? HAIRS[0]), woman: b.sex === 'female', build: b.build, ...faceOf(b) });
const styled = (o: Outfit, s: keyof Outfit) => (o[s] ? WEAR_BY_KEY.get(o[s]!.key)?.style ?? '' : '');
const tinted = (o: Outfit, s: keyof Outfit, d: number) => (o[s] ? hex(WEAR_COLORS[o[s]!.color]) : d);
export const wide = (b: Body): number => 1 + (b.build - 1) * 0.13;

/** Da che cosa dipende l'aspetto di ogni pezzo: chi è vestito uguale usa lo stesso modello. */
export function partKey(name: PartName, b: Body, o: Outfit, equipped: boolean): string {
  const w = (s: keyof Outfit) => (o[s] ? `${o[s]!.key}.${o[s]!.color}.${glowOf(o[s]!.plus)}` : '-'), k = name.slice(0, 3);
  const l = faceOf(b);
  const by = k === 'bod' ? [b.build, w('top'), w('legs'), w('patch'), equipped] : k === 'pac' ? [styled(o, 'top') === 'swallows', ...STICKER_SPOTS.map(w)] : k === 'hea' ? [b.sex, b.skin, b.hair, b.build, l.cut, l.beard, l.nose, l.specs, w('hat')] : k === 'lid' ? [b.sex, b.skin, b.build, l.nose] : k === 'leg' ? [w('legs')] : k === 'shi' ? [w('boots'), w('legs')] : ['han', 'gri', 'pal', 'bon', 'pol'].includes(k) ? [b.skin] : [w('top'), b.skin];
  return `${name}/${by.join('/')}`;
}

export const sculpt = (name: PartName, b: Body, o: Outfit, equipped: boolean, low: boolean): Soft => measure(name, model(name, b, o, equipped, low));
function model(name: PartName, b: Body, o: Outfit, equipped: boolean, low: boolean): Soft {
  const skin = hex(SKINS[b.skin] ?? SKINS[0]), s = name.endsWith('L') ? -1 : 1, g = new Soft(5 + s, low);
  const top = tinted(o, 'top', 0xd9812e), legs = tinted(o, 'legs', 0x3d4a6b), boots = tinted(o, 'boots', 0x2f7f86), kind = styled(o, 'top');
  const suit = (k: keyof Outfit) => suitOf(styled(o, k)), lit = (k: keyof Outfit, draw: () => void) => { g.glow = glowOf(o[k]?.plus); draw(); g.glow = 0; };
  if (name === 'lids') return lids(looks(b), low);
  if (name === 'legL' || name === 'legR') {
    const leg = styled(o, 'legs'), c = new Clay().cap([0, -0.01, 0], [0, -JOINT + 0.012, 0.003], 0.103, 0.081).above(-JOINT, 0.004).below(-0.002, 0.004).ell(0, -0.004, 0, 0.102, 0.026, 0.108, 0.012).ell(0, -JOINT, 0.003, 0.081, 0.034, 0.083, 0.012).warp(folds(-0.03, 0.05, 120, 0.003)).warp(folds(-0.15, 0.04, 150, 0.0028));
    g.of(leg === 'armour' ? Stuff.Metal : leg === 'sideband' || suitOf(leg) ? Stuff.Cloth : Stuff.Denim).clay(c, suitOf(leg) ? dark(legs, 0.55) : legs, 0.0125);
    g.of(Stuff.Cloth);
    if (leg === 'pockets') g.box(s * 0.098, -0.087, 0, 0.05, 0.085, 0.12, dark(legs, 0.15)).box(s * 0.108, -0.052, 0, 0.044, 0.03, 0.126, dark(legs, 0.3));
    if (leg === 'sideband') for (const z of [-0.018, 0.018]) g.tube([[s * 0.1, 0.04, z], [s * 0.103, -0.04, z], [s * 0.102, -0.11, z], [s * 0.109, -0.16, z]], 0.0085, 0xffefd7);
    if (leg === 'hunter') for (let i = 0; i < 9; i++) { const a = i * 2.4, y = -0.01 - i * 0.017; g.push().ry(a).sphere(0, y, 0.092, 0.036, 0.024, 0.012, [dark(legs, 0.48), light(legs, 0.22), 0x4a5a34][i % 3], 8, 5).pop(); }
    if (leg === 'knees') { g.box(0, -0.105, 0.096, 0.112, 0.085, 0.018, s < 0 ? 0xb08151 : 0x75889e); for (const [x, y] of [[-0.05, -0.068], [0.05, -0.068], [-0.05, -0.142], [0.05, -0.142]]) g.tube([[x - 0.01, y, 0.105], [x + 0.01, y, 0.105]], 0.0035, 0xf6e6ca); }
    const plates = suit('legs'); if (plates) lit('legs', () => kit(g, plates, s, legs));
    if (leg === 'armour') for (let i = 0; i < 3; i++) g.of(Stuff.Metal).lathe([[0.1, -0.05 - i * 0.045], [0.122, -0.045 - i * 0.045], [0.118, -0.012 - i * 0.045], [0.1, -0.004 - i * 0.045]], i === 1 ? GOLD : light(legs));
  } else if (name === 'shinL' || name === 'shinR') {
    const shoe = styled(o, 'boots'), leg = styled(o, 'legs'), foot = () => new Clay().ell(0, -0.337, 0.045, 0.083, 0.062, 0.128, 0.05).ell(s * -0.004, -0.345, 0.108, 0.085, 0.052, 0.078, 0.05), c = foot().cap([0, -0.23, -0.003], [0, -0.325, -0.012], 0.083, 0.078, 0.05);
    g.push().tr(0, JOINT, 0);
    const rubber = shoe === 'plain' || shoe === 'mud' || !shoe;
    // il calzone copre ginocchio e polpaccio, poi entra nello stivale
    g.of(leg === 'armour' ? Stuff.Metal : leg === 'sideband' || suitOf(leg) ? Stuff.Cloth : Stuff.Denim).clay(new Clay().ell(0, -JOINT, 0.003, 0.0765, 0.05, 0.0795).cap([0, -JOINT - 0.005, 0.002], [0, -0.215, -0.005], 0.0755, 0.074, 0.02).cap([0, -0.215, -0.005], [0, -0.25, -0.004], 0.074, 0.07, 0.02).warp(folds(-0.2, 0.05, 130, 0.0026)), suitOf(leg) ? dark(legs, 0.55) : legs, 0.0115);
    const cop = suitOf(leg), iron = suitOf(shoe); if (cop) lit('legs', () => kneepad(g, cop));
    c.above(-0.378).slice((_x, y) => -0.206 - y, 0.008); if (!rubber) c.warp(folds(-0.28, 0.05, 105, 0.003));
    g.of(rubber ? Stuff.Gloss : shoe === 'runner' ? Stuff.Cloth : Stuff.Leather).clay(c, iron ? dark(boots, 0.5) : boots, 0.012);
    if (iron) lit('boots', () => gaiter(g, iron, s, foot));
    // suola con tacco e tasselli
    const sole = new Clay().ell(0, -0.36, 0.045, 0.09, 0.09, 0.138, 0.05).ell(s * -0.004, -0.36, 0.108, 0.092, 0.09, 0.086, 0.05).above(-0.397).below(-0.366).carve(0, -0.4, 0.02, 0.15, 0.014, 0.03, 0.006);
    g.of(Stuff.Leather).clay(sole, shoe === 'runner' ? 0xf3ead8 : rubber ? dark(boots, 0.5) : RUBBER, 0.0095);
    g.of(rubber ? Stuff.Gloss : Stuff.Leather).lathe([[0.078, -0.222], [0.088, -0.225], [0.093, -0.214], [0.089, -0.203], [0.077, -0.204]], light(boots, 0.28));
    if (rubber) g.lathe([[0.083, -0.25], [0.088, -0.246], [0.083, -0.241]], light(boots, 0.28));
    if (shoe === 'polar') g.of(Stuff.Fur).clay(new Clay().ell(0, -0.212, -0.004, 0.105, 0.03, 0.105).warp((x, y, z) => 0.007 * Math.sin(x * 130) * Math.sin(y * 120) * Math.sin(z * 130)), 0xf6e6ca, 0.011);
    if (shoe === 'steel') g.of(Stuff.Metal).clay(foot().warp(() => 0.006).slice((_x, _y, z) => z - 0.105, 0.006).above(-0.37), 0xb7c2cf, 0.011);
    if (shoe === 'runner') for (let i = 0; i < 3; i++) g.of(Stuff.Cloth).tube([[s * 0.08, -0.305, i * 0.03], [s * 0.088, -0.35, i * 0.03 + 0.025]], 0.007, 0xf6e6ca);
    if (shoe === 'mud') for (let i = 0; i < 14; i++) { const a = i * 2.4; g.of(Stuff.Leather).sphere(Math.cos(a) * 0.081, -0.34 + (i % 5) * 0.017, 0.042 + Math.sin(a) * (0.1 - (i % 5) * 0.012), 0.018, 0.013, 0.02, 0x5d4129, 5, 4); }
    if (shoe === 'laced' || shoe === 'steel' || shoe === 'runner') {
      const at = (x: number, y: number): V3 => [x, y, c.front(x, y) + 0.004], w = shoe === 'laced' ? 0xe2453a : 0xf0e2c4;
      for (const [y0, y1] of [[-0.238, -0.257], [-0.262, -0.281], [-0.286, -0.302]]) for (const d of [-1, 1]) g.of(Stuff.Cloth).tube([at(d * 0.04, y0), at(0, (y0 + y1) / 2), at(-d * 0.04, y1)], 0.0052, w).of(Stuff.Metal).sphere(...at(d * 0.043, y0), 0.007, 0.007, 0.005, GOLD, 5, 4);
      for (const d of [-1, 1]) g.of(Stuff.Cloth).tube([at(0, -0.234), [d * 0.028, -0.223, 0.098], [d * 0.04, -0.24, 0.1], [d * 0.006, -0.237, 0.092]], 0.0048, w);
    }
    g.pop();
  } else if (name === 'armL' || name === 'armR') {
    const tee = kind === 'tee' || !kind;
    if (tee) g.of(Stuff.Skin).clay(new Clay().cap([0, 0, 0.03], [0, 0, 0.175], 0.045, 0.039).ell(0, 0.003, 0.095, 0.045, 0.046, 0.05, 0.02), skin, 0.0095);
    // la spalla scende dritta nella manica, senza palla
    const c = new Clay().ell(0, -0.004, 0.004, 0.058, 0.057, 0.052).cap([0, 0, 0.01], [0, 0, tee ? 0.092 : 0.175], tee ? 0.057 : 0.056, tee ? 0.056 : 0.049, 0.02);
    if (tee) c.slice((_x, _y, z) => 0.107 - z, 0.007); c.warp((x, y, z) => (tee ? 0.0014 : 0.0022) * Math.sin(z * 100 + 1.6 * Math.sin(Math.atan2(x, y) * 2)));
    g.of(kind === 'knight' ? Stuff.Metal : kind === 'navy' || kind === 'fur' ? Stuff.Knit : Stuff.Cloth).clay(c, top, 0.0105);
    const plates = suit('top'); if (plates) lit('top', () => shoulder(g, plates, s, top));
    if (kind === 'navy') for (const z of [0.045, 0.095]) g.push().rx(Math.PI / 2).lathe([[0.05, z - 0.012], [0.062, z - 0.008], [0.061, z + 0.008], [0.049, z + 0.012]], 0xf3ebce).pop();
  } else if (name === 'wristL' || name === 'wristR') {
    const tee = kind === 'tee' || !kind;
    if (tee) g.of(Stuff.Skin).clay(new Clay().cap([0, 0, 0], [0, 0, 0.138], 0.039, 0.029).ell(0, 0, 0.045, 0.042, 0.042, 0.052, 0.03), skin, 0.0095);
    else {
      g.of(kind === 'knight' ? Stuff.Metal : kind === 'navy' || kind === 'fur' ? Stuff.Knit : Stuff.Cloth).clay(new Clay().cap([0, 0, 0], [0, 0, 0.09], 0.049, 0.042).warp((x, y, z) => 0.002 * Math.sin(z * 95 + 1.6 * Math.sin(Math.atan2(x, y) * 2))), top, 0.0105);
      g.push().rx(Math.PI / 2).of(kind === 'fur' ? Stuff.Fur : Stuff.Cloth).lathe([[0.034, 0.094], [0.046, 0.096], [0.049, 0.109], [0.047, 0.124], [0.032, 0.126]], kind === 'fur' ? 0xe9d6ad : light(top, 0.22)).pop();
      const plates = suit('top'); if (plates) lit('top', () => cuff(g, plates, s));
      g.of(Stuff.Skin).clay(new Clay().cap([0, 0, 0.1], [0, 0, 0.138], 0.031, 0.029), skin, 0.0095);
    }
  } else if (name === 'handL' || name === 'handR') {
    // mano aperta e rilassata, lungo il braccio: pollice in alto (+y), palmo verso il corpo
    const h = new Clay().cap([0, 0, -0.06], [0, 0, -0.03], 0.0305, 0.032, 0.01).ell(0, 0.001, -0.004, 0.0235, 0.041, 0.043, 0.03);
    ([[0.0305, 0.062], [0.0105, 0.071], [-0.0095, 0.066], [-0.0285, 0.052]] as const).forEach(([y, l], i) => h.path([[0, y * 0.9, 0.016], [-s * 0.004, y, 0.022 + l * 0.42], [-s * 0.015, y, 0.022 + l * 0.76], [-s * 0.03, y * 0.97, 0.022 + l]], i === 3 ? 0.0118 : 0.0132, i === 3 ? 0.0098 : 0.011, 0.007));
    h.path([[-s * 0.008, 0.022, -0.03], [-s * 0.017, 0.049, -0.006], [-s * 0.024, 0.052, 0.026]], 0.0175, 0.0122, 0.012);
    g.of(Stuff.Skin).clay(h, skin, 0.0066);
  } else if (name === 'gripL' || name === 'gripR') {
    // mano chiusa attorno a un manico che corre lungo z
    const h = new Clay().cap([s * 0.004, 0.001, -0.036], [s * 0.012, 0.002, -0.022], 0.031, 0.034, 0.01).ell(s * 0.017, 0.004, 0, 0.0265, 0.036, 0.05, 0.03).ell(0, -0.004, 0.002, 0.024, 0.028, 0.044, 0.02);
    for (let i = 0; i < 4; i++) { const z = -0.031 + i * 0.0235, k = [0.94, 1, 1, 0.92][i]; h.path([[s * 0.033, 0.004, z], [s * 0.031 * k, -0.026 * k, z], [s * 0.002, -0.0405 * k, z], [-s * 0.03 * k, -0.028 * k, z], [-s * 0.034 * k, -0.002, z]], 0.0138 * k, 0.0125 * k, 0.0055); }
    h.path([[s * 0.016, 0.03, -0.03], [-s * 0.012, 0.0405, -0.004], [-s * 0.034, 0.026, 0.02]], 0.018, 0.0128, 0.012);
    g.of(Stuff.Skin).clay(h, skin, 0.0066);
  } else if (name === 'palmL' || name === 'palmR') {
    const h = new Clay().cap([0, 0, -0.024], [0, 0, -0.014], 0.027, 0.0275, 0.01).ell(0, 0, 0.003, 0.0205, 0.0385, 0.037, 0.03).ell(-s * 0.009, 0.021, -0.01, 0.0165, 0.02, 0.026, 0.016).ell(-s * 0.007, -0.022, -0.004, 0.0145, 0.016, 0.026, 0.014);
    for (const [y, z] of [[0.0275, 0.031], [0.0092, 0.0355], [-0.0092, 0.033], [-0.0262, 0.0255]]) h.ell(s * 0.002, y, z, 0.0135, 0.0118, 0.0125, 0.012);
    g.of(Stuff.Skin).clay(h, skin, 0.0062);
  } else if (/^(bone|poll)/.test(name)) {
    // una falange lungo z; l'ultima ha l'unghia sul dorso
    const [r0, r1, long, nail] = ({ boneA: [0.0128, 0.0119, PHALANX[0], 0], boneB: [0.0119, 0.0109, PHALANX[1], 0], boneC: [0.0109, 0.0094, PHALANX[2], 1], pollA: [0.0158, 0.0138, PHALANX[3], 0], pollB: [0.0138, 0.0108, 0.024, 1] } as Record<string, number[]>)[name.slice(0, 5)];
    g.of(Stuff.Skin).clay(new Clay().cap([0, 0, 0], [0, 0, long], r0, r1, 0.004), skin, 0.0044);
    if (nail) g.of(Stuff.Gloss).sphere(s * r1 * 0.74, 0, long + r1 * 0.22, r1 * 0.34, r1 * 0.62, r1 * 0.72, light(skin, 0.32), 10, 7);
  } else if (name === 'pack') drawPack(g, kind, o);
  else if (name === 'head') {
    const hat = styled(o, 'hat');
    const l: FaceLook = { ...looks(b), hat: !!hat, line: hat === 'pilot' || hat === 'miner' ? 0.33 : 0.335 };
    drawFace(g, l); neck(g, l.skin);
    const helmet = suit('hat'), dye = tinted(o, 'hat', 0xd9812e);
    if (helmet) lit('hat', () => headgear(g, helmet, dye)); else if (hat) drawHat(g, hat, dye);
    // cuffie con cuscinetti; l'archetto sparisce sotto il cappello
    for (const d of [-1, 1]) { g.of(Stuff.Leather).push().tr(d * 0.252, 0.195, -0.005).rz(-Math.PI / 2 * d).lathe([[0.05, -0.02], [0.092, -0.016], [0.104, 0.004], [0.094, 0.022], [0.06, 0.026]], 0x2c3336).of(Stuff.Gloss).lathe([[0.088, 0.018], [0.09, 0.05], [0.078, 0.068], [0.05, 0.073], [0, 0.073]], 0xd9812e).of(Stuff.Metal).lathe([[0.046, 0.07], [0.044, 0.08], [0.03, 0.084], [0, 0.084]], 0xf2ddb0).pop(); }
    if (!hat) { const band = (r: number, y: number) => Array.from({ length: 23 }, (_, i): V3 => { const a = 0.1 + (i / 22) * (Math.PI - 0.2); return [Math.cos(a) * r, 0.225 + Math.sin(a) * y, -0.008]; }); g.of(Stuff.Gloss).tube(band(0.302, 0.315), 0.0165, INK, 8, 0.65).of(Stuff.Leather).tube(band(0.288, 0.3).slice(6, 17), 0.021, 0x2c3336, 8, 0.6); }
    else if (hat === 'beanie' || hat === 'cap') { /* archetto dietro la nuca */ g.of(Stuff.Gloss).tube(Array.from({ length: 15 }, (_, i): V3 => { const a = 0.05 + (i / 14) * (Math.PI - 0.1); return [Math.cos(a) * 0.29, 0.2, -0.01 - Math.sin(a) * 0.262]; }), 0.012, INK); }
    // filo che scende verso il detector
    g.of(Stuff.Gloss).tube([[0.292, 0.12, -0.01], [0.285, 0.05, 0.02], [0.25, -0.03, 0.05]], 0.0055, 0x1b1e20);
  } else {
    const w = wide(b), hips = new Clay().ell(0, 0.468, 0, 0.2, 0.105, 0.168).below(0.47);
    for (const d of [-1, 1]) hips.ell(d * 0.1, 0.412, -0.004, 0.109, 0.066, 0.122, 0.035);
    g.push().sc(w, 1, 1 + (w - 1) * 0.8);
    g.of(styled(o, 'legs') === 'sideband' || suit('legs') ? Stuff.Cloth : Stuff.Denim).clay(hips, suit('legs') ? dark(legs, 0.55) : legs, 0.0125);
    lit('top', () => drawTop(g, kind || 'tee', top, !!o.patch));
    if (o.patch) drawPatch(g, styled(o, 'patch'), tinted(o, 'patch', GOLD));
    g.of(Stuff.Leather).push().sc(1, 1, 0.84).lathe([[0.2, 0.418], [0.22, 0.42], [0.224, 0.447], [0.22, 0.474], [0.2, 0.476]], 0x513624).pop();
    g.of(Stuff.Metal).ring(0, 0.447, 0.19, 0.024, 0.012, GOLD, 12).box(0, 0.447, 0.189, 0.008, 0.044, 0.008, GOLD);
    // spallacci imbottiti
    for (const d of [-1, 1]) g.of(Stuff.Leather).tube([[d * 0.13, 0.75, -0.115], [d * 0.142, 0.785, -0.04], [d * 0.146, 0.778, 0.045], [d * 0.147, 0.725, 0.12], [d * 0.15, 0.64, 0.158], [d * 0.158, 0.55, 0.152], [d * 0.178, 0.487, 0.115]], 0.0225, 0x7a5730, 8, 0.5).of(Stuff.Metal).box(d * 0.149, 0.645, 0.171, 0.05, 0.02, 0.01, GOLD);
    g.pop();
    if (equipped) for (const d of [-1, 1]) {
      const x = d * (0.246 + (b.build - 1) * 0.022);
      g.of(Stuff.Leather).beam([d * 0.145 * w, 0.45, -0.109], [x, 0.45, -0.23], 0.045, LEATHER, 0.03).lathe([[0.044, 0.42], [0.052, 0.424], [0.05, 0.478], [0.044, 0.482]].map(([r, y]): [number, number] => [r, y]), 0x774627, undefined, (X, y, z) => [X + x, y, z - 0.249]);
      g.of(Stuff.Metal).box(x, 0.45, -0.302, 0.032, 0.024, 0.008, GOLD);
    }
  }
  return g.shade();
}

/** Collo: si infila nel colletto. */
export function neck(g: Soft, skin: number): void { g.of(Stuff.Skin).cyl(0, -0.05, -0.012, 0.122, 0.108, 0.24, skin); }

/** Anello sul fondo dello zaino, da cui pende il filo del magnete. */
export const HOOK: V3 = [0, 0.43, -0.426];
function drawPack(g: Soft, kind: string, o: Outfit): void {
  const canvas = 0x8f7043, c = new Clay().box(0, 0.6, -0.248, 0.31, 0.36, 0.2, 0.075).ell(0, 0.55, -0.27, 0.165, 0.14, 0.13, 0.05).warp(folds(0.56, 0.16, 58, 0.0045));
  g.of(Stuff.Cloth).clay(c, canvas, 0.0135);
  const flap = new Clay().box(0, 0.6, -0.248, 0.335, 0.385, 0.232, 0.08).above(0.665, 0.012).warp((x, _y, z) => 0.003 * Math.sin(x * 48 + z * 20)); g.clay(flap, 0x6f5330, 0.0125);
  for (const s of [-1, 1]) {
    g.of(Stuff.Leather).box(s * 0.082, 0.62, -0.372, 0.03, 0.17, 0.012, LEATHER).of(Stuff.Metal).ring(s * 0.082, 0.595, -0.381, 0.02, 0.008, GOLD, 10);
    g.of(Stuff.Cloth).clay(new Clay().box(s * 0.172, 0.545, -0.25, 0.075, 0.16, 0.14, 0.032).warp(folds(0.54, 0.1, 70, 0.003)), 0x7d6138, 0.0125).box(s * 0.176, 0.61, -0.25, 0.08, 0.035, 0.15, 0x5d4527);
  }
  g.clay(new Clay().box(0, 0.52, -0.378, 0.17, 0.12, 0.06, 0.026), 0x7d6138, 0.012).box(0, 0.572, -0.386, 0.18, 0.028, 0.062, 0x5d4527);
  // passante da cui esce l'asta del metal detector e, sul fianco, quello che regge la pala
  g.of(Stuff.Leather).box(-0.226, 0.572, -0.25, 0.06, 0.03, 0.02, LEATHER).push().tr(-0.277, 0.572, -0.25).rx(Math.PI / 2).ring(0, 0, 0, 0.034, 0.013, LEATHER, 18).pop();
  g.of(Stuff.Leather).push().tr(0.087, 0.79, -0.258).rz(-0.29).lathe([[0.02, -0.02], [0.046, -0.016], [0.049, 0], [0.043, 0.012], [0.028, 0.013], [0.022, 0]], LEATHER).pop();
  // corda del magnete arrotolata e legata, con il capo che scende all'anello
  const [hx, hy, hz] = HOOK, mid: V3 = [0, 0.551, -0.437], turns = 5, rope = 0xd8b777;
  g.of(Stuff.Hair).tube(Array.from({ length: turns * 14 + 1 }, (_, i): V3 => { const a = Math.PI / 2 + (i / 14) * Math.PI * 2, k = i / 14, r = 0.046 + 0.0045 * Math.sin(k * 2.6); return [mid[0] + Math.cos(a) * r * 1.02, mid[1] + Math.sin(a) * r, mid[2] + 0.013 - k * 0.0062]; }), 0.0072, rope);
  g.tube([[0.044, 0.553, -0.452], [0.047, 0.523, -0.452], [0.034, 0.499, -0.446], [0.014, 0.487, -0.436], [hx + 0.004, hy + 0.038, hz]], 0.0065, rope);
  g.of(Stuff.Leather).box(0, 0.6, -0.432, 0.024, 0.05, 0.05, LEATHER).box(0, 0.478, -0.412, 0.03, 0.05, 0.012, LEATHER).of(Stuff.Metal).sphere(0, 0.606, -0.458, 0.0075, 0.0075, 0.005, GOLD, 8, 5).ring(hx, hy + 0.018, hz, 0.019, 0.007, 0xc3cccc, 14);
  applyStickers(g, flap, o);
  if (kind === 'swallows' && !o.backL && !o.backC && !o.backR) for (const s of [-1, 1]) g.of(Stuff.Metal).tube([[s * 0.13, 0.735, -0.374], [s * 0.05, 0.725, -0.38], [0, 0.69, -0.384]], 0.009, GOLD);
}
