// Ciò che si trova scavando e non si raccoglie: ossa, crani, scheletri, fossili e scarafaggi. L'origine è il filo della terra.
import { Clay, Soft, Stuff } from './clay';
import type { V3 } from './geo';

export const SKULLS = ['uomo', 'cervo', 'volpe', 'cinghiale', 'uccello', 'gabbia', 'mano', 'serpente'] as const;
export const BONES = ['femore', 'costole', 'vertebre', 'mandibola', 'corno', 'zampa', 'bacino'] as const;
export const FOSSILS = ['ammonite', 'trilobite', 'pesce', 'felce', 'dente', 'conchiglia'] as const;
export const BUGS = ['scarafaggio', 'scarabeo'] as const;
export type RemainKey = (typeof SKULLS)[number] | (typeof BONES)[number] | (typeof FOSSILS)[number] | `${(typeof BUGS)[number]}${'' | '-a' | '-b'}`;

const BONE = 0xd8c59c, OLD = 0xb99f70, HOLE = 0x2b1c12, ROCK = 0x8d8168, SHELL = 0x5b4a35;

/** Cranio di animale: scatola, muso, orbite di lato e denti; le corna si aggiungono fuori. */
function beast(g: Soft, wide: number, box: number, snout: number, tip: number, fang: number): void {
  const eye = wide * 0.78, c = new Clay().ell(0, wide * 0.72, -box * 0.5, wide, wide * 0.8, box * 0.62).cap([0, wide * 0.72, 0], [0, tip, snout], wide * 0.72, tip, wide * 0.5);
  for (const s of [-1, 1]) c.path([[s * wide * 0.92, wide * 0.5, -box * 0.35], [s * wide * 1.16, wide * 0.42, box * 0.06], [s * wide * 0.7, wide * 0.4, box * 0.42]], wide * 0.13, wide * 0.15, 0.006).carve(s * wide * 0.92, eye, box * 0.02, wide * 0.36, wide * 0.32, wide * 0.42, 0.005);
  c.carve(0, tip * 1.5, snout + tip * 0.6, tip * 0.62, tip * 0.6, tip * 1.1, 0.004);
  g.of(Stuff.Leather).clay(c, BONE, 0.0036);
  for (const s of [-1, 1]) {
    g.sphere(s * wide * 0.62, eye, box * 0.02, wide * 0.2, wide * 0.24, wide * 0.3, HOLE, 10, 7);
    for (let i = 0; i < 5; i++) { const t = 0.32 + i * 0.13, w = wide * 0.66 * (1 - t) + tip * 0.8 * t; g.sphere(s * w, 0.002 + tip * 0.12, snout * t, 0.0036, 0.0065, 0.0046, 0xe9dcb8, 7, 5); }
    if (fang) g.clay(new Clay().path([[s * tip * 0.8, tip * 0.5, snout * 0.84], [s * (tip * 0.95 + fang * 0.35), tip * 0.35, snout * 0.9], [s * (tip + fang * 0.4), tip * 0.3 + fang * 0.75, snout * 0.92]], 0.005, 0.0018, 0.004), 0xefe5c8, 0.0026);
  }
}
/** Osso lungo con le teste ai capi. */
const shaft = (c: Clay, a: V3, b: V3, r: number, head: number): Clay => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), px = d[2] / l, pz = -d[0] / l;
  c.cap(a, b, r, r, 0); for (const [p, s] of [[a, 1], [b, 0.92]] as const) for (const k of [-1, 1]) c.ell(p[0] + px * head * 0.62 * k, p[1], p[2] + pz * head * 0.62 * k, head * s, head * 0.9 * s, head * s, 0.012);
  return c;
};
function slab(g: Soft, w: number, d: number, seed: number): void {
  const c = new Clay().box(0, -0.006, 0, w, 0.03, d, 0.008);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + seed; c.carve(Math.cos(a) * w * 0.62, 0, Math.sin(a) * d * 0.62, w * 0.17, 0.05, d * 0.17, 0.008); }
  g.of(Stuff.Leather).clay(c, ROCK, 0.0044);
}

export function sculptRemain(key: RemainKey): Soft {
  const g = new Soft(3);
  g.of(Stuff.Leather);
  switch (key) {
    case 'uomo': {
      const c = new Clay().ell(0, 0.078, -0.016, 0.066, 0.062, 0.08).ell(0, 0.043, 0.04, 0.047, 0.043, 0.034, 0.025).box(0, 0.007, 0.05, 0.046, 0.03, 0.036, 0.012, 0.014);
      for (const s of [-1, 1]) c.cap([s * 0.05, 0.047, 0.012], [s * 0.04, 0.034, 0.055], 0.0085, 0.01, 0.01).cap([s * 0.036, 0.074, 0.06], [s * 0.012, 0.071, 0.066], 0.008, 0.007, 0.01).carve(s * 0.0235, 0.055, 0.074, 0.0155, 0.0145, 0.027, 0.005).carve(s * 0.064, 0.06, 0.03, 0.013, 0.022, 0.022, 0.012);
      c.carve(0, 0.031, 0.077, 0.0075, 0.0125, 0.016, 0.004).path([[-0.047, 0.03, 0.006], [-0.043, -0.012, 0.018], [-0.022, -0.022, 0.056], [0, -0.024, 0.063], [0.022, -0.022, 0.056], [0.043, -0.012, 0.018], [0.047, 0.03, 0.006]], 0.0085, 0.0085, 0.008);
      g.clay(c, BONE, 0.0034);
      for (const s of [-1, 1]) g.sphere(s * 0.0235, 0.055, 0.052, 0.0125, 0.012, 0.012, HOLE, 12, 8); g.sphere(0, 0.031, 0.063, 0.0065, 0.0105, 0.008, HOLE, 9, 7);
      for (let i = -4; i <= 4; i++) { if (i === 2) continue; const a = i * 0.2, x = Math.sin(a) * 0.026, z = 0.043 + Math.cos(a) * 0.027; g.box(x, -0.0095, z, 0.0048, 0.0095, 0.005, 0xe9dcb8); if (i !== -3) g.box(x, -0.0195, z - 0.001, 0.0045, 0.008, 0.005, 0xe2d3ab); }
      break;
    }
    case 'cervo':
      beast(g, 0.036, 0.06, 0.12, 0.014, 0);
      for (const s of [-1, 1]) g.clay(new Clay().path([[s * 0.018, 0.052, -0.045], [s * 0.05, 0.095, -0.07], [s * 0.085, 0.13, -0.05], [s * 0.088, 0.175, -0.015]], 0.0078, 0.0035, 0.006).cap([s * 0.05, 0.095, -0.07], [s * 0.052, 0.12, -0.03], 0.0056, 0.0025, 0.005).cap([s * 0.085, 0.13, -0.05], [s * 0.122, 0.155, -0.045], 0.0052, 0.0024, 0.005), 0x9a7a50, 0.0034);
      break;
    case 'volpe': beast(g, 0.028, 0.05, 0.075, 0.0095, 0.016); break;
    case 'cinghiale': beast(g, 0.04, 0.068, 0.135, 0.02, 0.042); break;
    case 'uccello':
      g.clay(new Clay().ell(0, 0.022, -0.012, 0.021, 0.02, 0.025).cap([0, 0.019, 0.006], [0, 0.008, 0.07], 0.0105, 0.0022, 0.014).carve(-0.019, 0.025, 0.004, 0.009, 0.0095, 0.011, 0.003).carve(0.019, 0.025, 0.004, 0.009, 0.0095, 0.011, 0.003), BONE, 0.0024);
      for (const s of [-1, 1]) g.sphere(s * 0.0125, 0.025, 0.004, 0.006, 0.0075, 0.009, HOLE, 9, 6);
      break;
    case 'gabbia': {
      const c = new Clay(); for (let i = 0; i < 9; i++) c.ell(0, 0.074 - (i - 4) ** 2 * 0.0011, -0.105 + i * 0.026, 0.0115, 0.0125, 0.0095, 0.004).cap([0, 0.076, -0.105 + i * 0.026], [0, 0.093 - (i - 4) ** 2 * 0.0011, -0.11 + i * 0.026], 0.0045, 0.002, 0.004);
      g.clay(c, BONE, 0.0034);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { if (i === 4 && s > 0) continue; const w = 0.068 + 0.018 * Math.sin((i + 1) * 0.55), z = -0.08 + i * 0.029, p: V3[] = []; for (let k = 0; k <= 6; k++) { const a = k * 0.36; p.push([s * w * Math.sin(a), 0.07 - w * 0.86 * (1 - Math.cos(a)), z + k * 0.0028]); } g.clay(new Clay().path(p, 0.0052, 0.0036, 0.003), i % 2 ? BONE : OLD, 0.003); }
      break;
    }
    case 'mano': {
      const c = new Clay(); for (const s of [-1, 1]) shaft(c, [s * 0.009, 0.004, -0.13], [s * 0.008, 0.008, -0.045], 0.0052, 0.0072);
      for (let i = 0; i < 7; i++) c.ell(-0.017 + (i % 4) * 0.0115, 0.009, -0.03 + (i >> 2) * 0.0125, 0.0072, 0.0065, 0.0066, 0.002); g.clay(c, BONE, 0.003);
      for (let f = 0; f < 5; f++) { const a = f === 4 ? 0.85 : -0.3 + f * 0.17, long = [0.8, 0.95, 1, 0.92, 0.66][f], q = new Clay(); let at: V3 = [-0.02 + (f === 4 ? 3.2 : f) * 0.0125, 0.01, f === 4 ? -0.024 : -0.008]; for (const [n, l] of [0.036, 0.024, 0.017, 0.013].entries()) { const b: V3 = [at[0] + Math.sin(a) * l * long, at[1] + [0.007, 0.002, -0.006, -0.008][n], at[2] + Math.cos(a) * l * long]; q.cap(at, b, 0.0032, 0.0029).ell(at[0], at[1], at[2], 0.0047, 0.0045, 0.0045, 0.004); at = [b[0] + Math.sin(a) * 0.003, b[1], b[2] + Math.cos(a) * 0.003]; } g.clay(q, f % 2 ? OLD : BONE, 0.0026); }
      break;
    }
    case 'serpente': {
      const p: V3[] = []; for (let i = 0; i <= 44; i++) { const a = i * 0.21, r = 0.028 + i * 0.0014; p.push([Math.cos(a) * r, 0.007, Math.sin(a) * r]); }
      for (let i = 0; i < 44; i++) { const a = i * 0.21, r = 1 - Math.abs(i - 26) / 60; g.sphere(p[i][0], p[i][1], p[i][2], 0.006 * r, 0.0056 * r, 0.006 * r, BONE, 8, 6); if (i % 2) for (const s of [-1, 1]) g.tube([p[i], [p[i][0] + Math.cos(a) * s * 0.0085 * r, 0.0085, p[i][2] + Math.sin(a) * s * 0.0085 * r], [p[i][0] + Math.cos(a) * s * 0.0115 * r, 0.001, p[i][2] + Math.sin(a) * s * 0.0115 * r]], 0.0015, OLD, 5); }
      const e = p[44]; g.push().tr(e[0], 0.004, e[2]).ry(-44 * 0.21).clay(new Clay().ell(0, 0.004, 0.012, 0.0095, 0.006, 0.0145).carve(0.0075, 0.008, 0.012, 0.004, 0.004, 0.0045, 0.002).carve(-0.0075, 0.008, 0.012, 0.004, 0.004, 0.0045, 0.002), BONE, 0.0018).pop();
      break;
    }
    case 'femore': g.clay(shaft(new Clay(), [-0.12, 0.014, -0.01], [0.115, 0.017, 0.012], 0.0115, 0.0165).ell(0.118, 0.02, 0.036, 0.0165, 0.0165, 0.0165, 0.008), BONE, 0.0036); break;
    case 'costole': for (let i = 0; i < 3; i++) { const p: V3[] = []; for (let k = 0; k <= 8; k++) { const a = -1.15 + k * 0.29; p.push([Math.sin(a) * 0.1, 0.006 + i * 0.002 + 0.012 * Math.cos(a * 1.3), Math.cos(a) * 0.1 - 0.07 + i * 0.028]); } g.push().ry((i - 1) * 0.16).clay(new Clay().path(p, 0.0066, 0.0045, 0.004), i % 2 ? OLD : BONE, 0.0032).pop(); } break;
    case 'vertebre': for (let i = 0; i < 5; i++) { const c = new Clay().cap([0, 0.013, -0.0095], [0, 0.013, 0.0095], 0.0155, 0.0155).cap([0, 0.022, 0], [0, 0.047, -0.008], 0.0062, 0.0035, 0.008); for (const s of [-1, 1]) c.cap([s * 0.008, 0.02, 0], [s * 0.034, 0.024, -0.005], 0.0058, 0.0042, 0.006); g.push().tr(Math.sin(i * 0.5) * 0.014, 0, -0.07 + i * 0.034).ry(Math.sin(i * 1.7) * 0.3).rz((i - 2) * 0.09).clay(c, i % 2 ? OLD : BONE, 0.003).pop(); } break;
    case 'mandibola': {
      g.clay(new Clay().path([[-0.045, 0.05, -0.05], [-0.043, 0.012, -0.035], [-0.03, 0.007, 0.012], [-0.011, 0.008, 0.036], [0.011, 0.008, 0.036], [0.03, 0.007, 0.012], [0.043, 0.012, -0.035], [0.045, 0.05, -0.05]], 0.0095, 0.0095, 0.01), BONE, 0.0032);
      for (let i = -6; i <= 6; i++) { if (i === 3 || i === -5) continue; const a = i * 0.26; g.box(Math.sin(a) * 0.033, 0.0205, 0.034 - (1 - Math.cos(a)) * 0.047, 0.0058, 0.0125, 0.0062, 0xe9dcb8); }
      break;
    }
    case 'corno': g.clay(new Clay().ell(-0.12, 0.012, 0, 0.0145, 0.014, 0.0145).path([[-0.12, 0.012, 0], [-0.05, 0.014, 0.022], [0.03, 0.02, 0.012], [0.1, 0.03, -0.03]], 0.0105, 0.0045, 0.006).path([[-0.085, 0.014, 0.012], [-0.075, 0.02, 0.06], [-0.05, 0.03, 0.085]], 0.0075, 0.003, 0.006).path([[0.0, 0.018, 0.018], [0.03, 0.026, 0.06], [0.055, 0.04, 0.075]], 0.0068, 0.0028, 0.006).cap([0.055, 0.024, 0], [0.11, 0.04, 0.03], 0.0055, 0.0025, 0.006), 0x9a7a50, 0.0036); break;
    case 'zampa':
      g.clay(shaft(new Clay(), [-0.012, 0.009, -0.12], [-0.006, 0.01, -0.03], 0.0065, 0.0092).cap([0.01, 0.008, -0.11], [0.008, 0.009, -0.03], 0.0036, 0.0036, 0.003), BONE, 0.003);
      for (let f = 0; f < 4; f++) { const a = -0.36 + f * 0.24; g.clay(new Clay().cap([a * 0.045, 0.01, -0.018], [a * 0.09, 0.014, 0.022], 0.0048, 0.004).cap([a * 0.095, 0.014, 0.027], [a * 0.12, 0.009, 0.044], 0.004, 0.0036), f % 2 ? OLD : BONE, 0.0026).clay(new Clay().path([[a * 0.125, 0.0095, 0.048], [a * 0.135, 0.011, 0.058], [a * 0.14, 0.003, 0.067]], 0.0034, 0.001, 0.002), 0x4a3828, 0.0018); }
      break;
    case 'bacino': { const c = new Clay().box(0, 0.02, -0.02, 0.04, 0.026, 0.045, 0.01); for (const s of [-1, 1]) c.ell(s * 0.052, 0.034, -0.02, 0.04, 0.032, 0.0135, 0.014).cap([s * 0.05, 0.016, -0.006], [s * 0.014, 0.008, 0.046], 0.0115, 0.0095, 0.01).carve(s * 0.033, 0.008, 0.016, 0.0075, 0.014, 0.0085, 0.003).carve(s * 0.052, 0.046, -0.004, 0.03, 0.026, 0.012, 0.006); g.clay(c, BONE, 0.0036); break; }
    case 'ammonite': {
      slab(g, 0.13, 0.115, 0.4); const p: V3[] = []; for (let i = 0; i <= 60; i++) { const a = i * 0.29, r = 0.0045 * Math.exp(i * 0.037); p.push([Math.cos(a) * r, 0.01, Math.sin(a) * r]); }
      const c = new Clay(); for (let i = 0; i < 60; i++) c.cap(p[i], p[i + 1], 0.0016 + 0.0001 * i + 0.00000285 * i ** 3 * 0.016 + (i % 2 ? 0.0009 : 0) + Math.max(0, i - 20) * 0.00016, undefined, 0.0014);
      g.clay(c, 0xb08a52, 0.0021); break;
    }
    case 'trilobite': {
      slab(g, 0.1, 0.13, 1.1); const c = new Clay().ell(0, 0.009, 0.032, 0.03, 0.0105, 0.017).ell(0, 0.0125, 0.031, 0.0105, 0.0095, 0.0145, 0.003);
      for (const s of [-1, 1]) c.ell(s * 0.015, 0.0165, 0.036, 0.0042, 0.0045, 0.005, 0.002).cap([s * 0.027, 0.008, 0.024], [s * 0.031, 0.008, -0.012], 0.003, 0.0014, 0.003);
      for (let i = 0; i < 10; i++) { const z = 0.014 - i * 0.0062, w = 0.0265 * (1 - (i / 11) ** 2 * 0.72); c.cap([-w * 0.32, 0.0135, z], [w * 0.32, 0.0135, z], 0.0036, 0.0036); for (const s of [-1, 1]) c.cap([s * w * 0.36, 0.0115, z], [s * w, 0.0085, z - 0.003], 0.003, 0.0018); }
      g.clay(c, SHELL, 0.0019); break;
    }
    case 'pesce': {
      slab(g, 0.19, 0.1, 2.2); g.clay(new Clay().ell(-0.055, 0.0085, 0, 0.0225, 0.0062, 0.018).carve(-0.062, 0.0145, 0.003, 0.0052, 0.006, 0.0052, 0.001).cap([-0.035, 0.0095, 0], [0.055, 0.0095, 0], 0.0028, 0.0016), 0x4b3826, 0.0022);
      for (let i = 0; i < 13; i++) { const x = -0.03 + i * 0.0064, l = 0.024 * Math.sin(0.55 + i * 0.17); for (const s of [-1, 1]) g.tube([[x, 0.0095, 0], [x + 0.007, 0.0105, s * l * 0.6], [x + 0.012, 0.0095, s * l]], 0.0011, 0x4b3826, 5); }
      for (let i = -4; i <= 4; i++) g.tube([[0.055, 0.0095, 0], [0.082 - Math.abs(i) * -0.0012, 0.0098, i * 0.0062]], 0.0012, 0x4b3826, 5); break;
    }
    case 'felce': {
      slab(g, 0.11, 0.17, 0.2); g.tube([[0, 0.0095, -0.07], [0.004, 0.0098, 0], [-0.004, 0.0095, 0.07]], 0.0016, 0x3c3a2a, 6);
      for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const z = -0.055 + i * 0.0098, l = 0.036 * Math.sin(0.5 + i * 0.2); g.push().tr(0, 0.0094, z).ry(s * 1.05).sphere(0, 0, l * 0.52, 0.0036, 0.0016, l * 0.5, i % 3 ? 0x3c3a2a : 0x4d4733, 8, 5).pop(); } break;
    }
    case 'dente': g.clay(new Clay().cap([-0.026, 0.01, -0.03], [0.026, 0.01, -0.03], 0.0125, 0.0125).carve(0, 0.01, -0.046, 0.013, 0.02, 0.012, 0.008), 0x6b5a44, 0.003).of(Stuff.Gloss).clay(new Clay().path([[0, 0.01, -0.022], [0.002, 0.012, 0.012], [0.009, 0.013, 0.05]], 0.02, 0.0025, 0.004).ell(-0.012, 0.01, -0.018, 0.015, 0.009, 0.013, 0.008).ell(0.012, 0.01, -0.018, 0.015, 0.009, 0.013, 0.008).slice((_x, y) => 0.019 - y, 0.003), 0x4d5a5e, 0.0027); break;
    case 'conchiglia': {
      const c = new Clay().ell(0, 0.002, 0, 0.046, 0.022, 0.041).cap([-0.018, 0.006, -0.036], [0.018, 0.006, -0.036], 0.0065, 0.0065, 0.006).above(-0.008);
      c.warp((x, y, z) => (y > 0 ? 0.0021 * Math.cos(Math.atan2(x, z + 0.045) * 27) : 0)); g.clay(c, 0xa9875c, 0.0024); break;
    }
    default: {
      const [kind, legs] = key.split('-'), roach = kind === 'scarafaggio';
      if (legs) {
        // tre zampe per volta: due davanti e dietro da un lato, quella di mezzo dall'altro
        const k = legs === 'a' ? 1 : -1; for (const [s, z] of [[k, 0.0085], [-k, 0.0005], [k, -0.0075]]) { const f = z * 1.5, w = roach ? 0.0165 : 0.0145; g.tube([[s * 0.004, 0.0034, z], [s * w * 0.62, 0.0078, z + f * 0.4], [s * w, 0.0004, z + f]], 0.0008, 0x1f130b, 5); g.tube([[s * w, 0.0004, z + f], [s * (w + 0.0035), 0.0003, z + f * 1.25]], 0.0005, 0x1f130b, 4); }
        break;
      }
      g.of(Stuff.Gloss);
      if (roach) {
        g.clay(new Clay().ell(0, 0.0052, -0.003, 0.0088, 0.0042, 0.0175), 0x6a3416, 0.0013).clay(new Clay().ell(0, 0.0064, 0.0105, 0.0078, 0.0034, 0.0056), 0x8a4c22, 0.0012).sphere(0, 0.0048, 0.0165, 0.0038, 0.003, 0.0032, 0x2c170b, 10, 7);
        g.box(0, 0.0093, -0.005, 0.0006, 0.0006, 0.024, 0x3a1c0c); for (const s of [-1, 1]) g.tube([[s * 0.0018, 0.0055, 0.019], [s * 0.0085, 0.0105, 0.028], [s * 0.0155, 0.0075, 0.038]], 0.00045, 0x2c170b, 4).tube([[s * 0.003, 0.004, -0.019], [s * 0.0052, 0.0045, -0.0245]], 0.0006, 0x2c170b, 4);
      } else {
        g.clay(new Clay().ell(0, 0.0066, -0.004, 0.0098, 0.0072, 0.0128), 0x1f4a35, 0.0013).clay(new Clay().ell(0, 0.0064, 0.0085, 0.0083, 0.0058, 0.0055), 0x173528, 0.0012).clay(new Clay().ell(0, 0.0045, 0.0145, 0.0058, 0.0032, 0.0042), 0x12231c, 0.0011);
        g.box(0, 0.0137, -0.004, 0.0007, 0.0007, 0.02, 0x0e1c16); for (const s of [-1, 1]) g.tube([[s * 0.0032, 0.005, 0.0165], [s * 0.0068, 0.0062, 0.0205], [s * 0.0092, 0.0058, 0.0196]], 0.0007, 0x3a2414, 5);
      }
    }
  }
  return key.startsWith('scara') ? g : g.shade(0.42);
}
