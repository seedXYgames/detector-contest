// I pezzi di ferro recuperati dall'acqua, modellati uno per uno. Stanno in un quadrato alto 1, rivolti verso +z.
import type { Geo } from './geo';

/** Colori del pezzo: metallo, luce, ombra e gemma. */
export interface Ink { c: number; hi: number; lo: number; gem: number }
const TAU = Math.PI * 2, WOOD = 0x92613c;

/** Anello schiacciato: maglia di catena o manico. */
function link(g: Geo, x: number, y: number, z: number, turn: number, flat: number, r: number, th: number, hex: number): void { g.push().tr(x, y, z).rz(turn).ry(flat).sc(0.68, 1, 1).ring(0, 0, 0, r, th, hex, 22).pop(); }

const IRON: Record<string, (g: Geo, k: Ink) => void> = {
  'tin-can'(g, { c, hi, lo }) {
    g.push().tr(0, 0.45, 0).rz(0.22).cyl(0, 0, 0, 0.28, 0.27, 0.66, c, 'y', 32);
    for (let i = -3; i <= 3; i++) g.cyl(0, i * 0.075, 0, 0.291, 0.291, 0.022, i % 2 ? lo : hi, 'y', 32);
    g.cyl(0, 0.33, 0, 0.292, 0.292, 0.04, hi, 'y', 32).cyl(0, 0.352, 0, 0.255, 0.255, 0.01, lo, 'y', 32);
    // coperchio aperto a metà
    g.push().tr(0, 0.35, -0.26).rx(-1.05).cyl(0, 0, 0.26, 0.262, 0.262, 0.018, hi, 'y', 32).pop().pop();
  },
  'old-bolt'(g, { c, hi, lo }) {
    g.push().tr(0, 0.5, 0).rz(0.6).cyl(0, 0.36, 0, 0.23, 0.23, 0.19, c, 'y', 6).cyl(0, 0.465, 0, 0.17, 0.12, 0.03, hi, 'y', 24).cyl(0, -0.1, 0, 0.105, 0.105, 0.78, c, 'y', 24);
    for (let i = 0; i < 11; i++) g.cyl(0, -0.47 + i * 0.042, 0, 0.122, 0.122, 0.018, i % 2 ? lo : hi, 'y', 24);
    g.cyl(0, -0.16, 0, 0.215, 0.215, 0.14, lo, 'y', 6).pop();
  },
  'mooring-chain'(g, { c, hi, lo }) {
    const at: [number, number, number, number][] = [[-0.36, 0.76, 0.75, 0], [-0.14, 0.6, 0.9, 1.2], [0.08, 0.46, 0.75, 0], [0.28, 0.27, 0.95, 1.2], [0.1, 0.13, -1.35, 0], [-0.16, 0.13, -1.62, 1.2], [-0.39, 0.22, -2, 0]];
    at.forEach(([x, y, r, f], i) => link(g, x, y, (i % 2) * 0.03, r, f, 0.165, 0.062, [c, hi, lo][i % 3]));
  },
  horseshoe(g, { c, hi, lo }) {
    g.push().tr(0, 0.5, 0).sc(0.9, 1.08, 1); g.ring(0, 0, 0, 0.37, 0.145, c, 40, -0.92, Math.PI + 0.92); g.ring(0, 0, 0.055, 0.37, 0.052, lo, 40, -0.8, Math.PI + 0.8);
    for (let i = 0; i < 8; i++) { const a = -0.62 + (i + (i > 3 ? 1.4 : 0)) * 0.46; g.push().rz(a).box(0.37, 0, 0.082, 0.05, 0.036, 0.03, hi).pop(); }
    for (const d of [0, 1]) { const a = d ? Math.PI + 0.92 : -0.92; g.push().rz(a).box(0.37, 0, 0.02, 0.19, 0.09, 0.16, hi).pop(); } g.pop();
  },
  'mill-padlock'(g, { c, hi, lo }) {
    g.box(0, 0.32, 0, 0.62, 0.54, 0.24, c); for (const y of [0.09, 0.55]) g.box(0, y, 0, 0.66, 0.06, 0.27, hi);
    for (const x of [-0.26, 0.26]) for (const y of [0.17, 0.47]) g.sphere(x, y, 0.13, 0.028, 0.028, 0.02, hi, 10, 6);
    g.ring(0, 0.6, 0, 0.21, 0.085, lo, 28, 0, Math.PI); for (const x of [-0.21, 0.21]) g.cyl(x, 0.585, 0, 0.043, 0.043, 0.08, lo, 'y', 16);
    g.cyl(0, 0.36, 0.13, 0.095, 0.095, 0.025, hi, 'z', 24).cyl(0, 0.375, 0.146, 0.036, 0.036, 0.012, 0x24343a, 'z', 16).box(0, 0.32, 0.146, 0.03, 0.1, 0.012, 0x24343a);
  },
  'cast-pan'(g, { c, hi, lo }) {
    g.push().tr(-0.13, 0.38, 0).rx(-0.32).cyl(0, 0, 0, 0.31, 0.35, 0.1, c, 'z', 44).cyl(0, 0, 0.052, 0.31, 0.31, 0.008, lo, 'z', 44).ring(0, 0, 0.056, 0.335, 0.035, hi, 44);
    g.beam([0.26, 0.24, 0.03], [0.62, 0.55, 0.05], 0.095, c).ring(0.66, 0.585, 0.05, 0.058, 0.045, hi, 20).box(-0.27, -0.24, 0.05, 0.1, 0.07, 0.04, hi).pop();
  },
  'miner-lamp'(g, { c, hi, lo }) {
    g.cyl(0, 0.08, 0, 0.27, 0.25, 0.14, c, 'y', 32).cyl(0, 0.165, 0, 0.23, 0.2, 0.05, hi, 'y', 32).cyl(0, 0.37, 0, 0.165, 0.165, 0.36, 0xff8c16, 'y', 28);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; g.beam([Math.cos(a) * 0.2, 0.18, Math.sin(a) * 0.2], [Math.cos(a) * 0.2, 0.57, Math.sin(a) * 0.2], 0.026, lo); }
    g.cyl(0, 0.375, 0, 0.212, 0.212, 0.026, hi, 'y', 32).cyl(0, 0.59, 0, 0.235, 0.225, 0.05, hi, 'y', 32).cyl(0, 0.68, 0, 0.215, 0.1, 0.14, c, 'y', 32).cyl(0, 0.77, 0, 0.115, 0.115, 0.035, lo, 'y', 24);
    g.ring(0, 0.79, 0, 0.17, 0.032, hi, 26, 0, Math.PI);
  },
  'mill-cog'(g, { c, hi, lo }) {
    g.push().tr(0, 0.5, 0).rx(-0.18).ring(0, 0, 0, 0.32, 0.12, c, 48);
    // dodici denti, uno spezzato
    for (let i = 0; i < 12; i++) g.push().rz((i / 12) * TAU + 0.2).tr(0, i === 4 ? 0.385 : 0.425, 0).box(0, 0, 0, 0.115, i === 4 ? 0.045 : 0.13, 0.13, i === 4 ? lo : hi).pop();
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.beam([0, 0, 0], [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], 0.075, c); }
    g.cyl(0, 0, 0, 0.115, 0.115, 0.2, hi, 'z', 28).cyl(0, 0, 0.102, 0.058, 0.058, 0.01, 0x24343a, 'z', 20).pop();
  },
  cannonball(g, { c, hi, lo }) {
    g.sphere(0, 0.46, 0, 0.42, 0.42, 0.42, c, 36, 24); g.push().tr(0, 0.46, 0).rx(0.5).ring(0, 0, 0, 0.418, 0.022, lo, 48).pop();
    for (const [x, y, r] of [[0.17, 0.62, 0.05], [-0.2, 0.36, 0.07], [0.09, 0.27, 0.038], [-0.07, 0.68, 0.032]]) { const z = Math.sqrt(0.42 ** 2 - x * x - (y - 0.46) ** 2); g.sphere(x, y, z, r, r, 0.018, r > 0.045 ? lo : hi, 12, 7); }
  },
  'ford-helmet'(g, { c, hi, lo }) {
    g.sphere(0, 0.44, -0.02, 0.35, 0.43, 0.37, c, 34, 20); g.cyl(0, 0.37, 0.01, 0.382, 0.372, 0.1, hi, 'y', 40); g.cyl(0, 0.21, 0, 0.362, 0.368, 0.24, lo, 'y', 40);
    g.box(0, 0.24, 0.375, 0.068, 0.3, 0.035, hi); g.beam([0, 0.41, 0.38], [0, 0.885, 0.02], 0.052, hi); g.beam([0, 0.885, -0.02], [0, 0.4, -0.4], 0.052, hi);
    for (const s of [-1, 1]) { g.sphere(s * 0.16, 0.27, 0.32, 0.075, 0.034, 0.05, 0x24343a, 14, 8); for (let i = 0; i < 4; i++) { const a = 0.35 + i * 0.36; g.sphere(s * Math.sin(a) * 0.386, 0.37, Math.cos(a) * 0.386, 0.02, 0.02, 0.02, lo, 8, 5); } }
    g.sphere(-0.25, 0.63, 0.14, 0.085, 0.075, 0.07, lo, 14, 8); g.sphere(0, 0.9, 0, 0.042, 0.05, 0.042, hi, 14, 9);
  },
  'boat-anchor'(g, { c, hi, lo }) {
    g.push().tr(0, 0.5, 0).rz(0.24).cyl(0, 0.02, 0, 0.045, 0.058, 0.8, c, 'y', 20).ring(0, 0.5, 0, 0.09, 0.042, hi, 24).cyl(0, 0.3, 0, 0.032, 0.032, 0.52, lo, 'x', 16);
    for (const s of [-1, 1]) g.sphere(s * 0.27, 0.3, 0, 0.05, 0.05, 0.05, hi, 14, 9);
    g.ring(0, -0.06, 0, 0.35, 0.085, c, 34, Math.PI + 0.28, TAU - 0.28);
    for (const s of [-1, 1]) g.push().tr(s * 0.345, -0.13, 0).rz(-s * 0.34).frustum(0, 0, -0.03, 0.2, 0.075, 0.18, 0.015, 0.03, hi).pop();
    g.sphere(0, -0.41, 0, 0.066, 0.075, 0.066, hi, 14, 9).pop();
  },
  'river-sword'(g, { c, hi, lo, gem }) {
    g.push().tr(0, 0.5, 0).rz(-0.62).frustum(0, 0, -0.1, 0.115, 0.032, 0.56, 0.085, 0.024, c).frustum(0, 0, 0.56, 0.085, 0.024, 0.68, 0.004, 0.004, c).box(0, 0.2, 0.018, 0.026, 0.6, 0.01, lo);
    g.beam([-0.21, -0.12, 0], [0.21, -0.12, 0], 0.062, hi); for (const s of [-1, 1]) g.sphere(s * 0.225, -0.12, 0, 0.046, 0.046, 0.046, hi, 14, 9);
    g.cyl(0, -0.28, 0, 0.032, 0.038, 0.28, WOOD, 'y', 16); for (let i = 0; i < 6; i++) g.cyl(0, -0.18 - i * 0.04, 0, 0.041, 0.041, 0.013, hi, 'y', 16);
    // il nodo del giuramento
    for (const s of [-1, 1]) g.push().tr(s * 0.05, -0.17, 0.045).rz(s * 0.7).ring(0, 0, 0, 0.055, 0.026, 0xc7383a, 18).pop();
    g.sphere(0, -0.46, 0, 0.065, 0.065, 0.045, hi, 18, 11).cyl(0, -0.46, 0.042, 0.036, 0.026, 0.03, gem, 'z', 7).pop();
  },
  'ferry-bell'(g, { c, hi, lo }) {
    const p: [number, number][] = [[0.42, 0.1], [0.36, 0.2], [0.305, 0.34], [0.28, 0.5], [0.24, 0.62], [0.14, 0.7]];
    for (let i = 1; i < p.length; i++) g.cyl(0, (p[i][1] + p[i - 1][1]) / 2, 0, p[i - 1][0], p[i][0], p[i][1] - p[i - 1][1], c, 'y', 48);
    g.cyl(0, 0.09, 0, 0.44, 0.425, 0.05, hi, 'y', 48); for (const [y, r] of [[0.225, 0.358], [0.53, 0.28], [0.6, 0.256]]) g.cyl(0, y, 0, r, r, 0.022, hi, 'y', 48);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.sphere(Math.sin(a) * 0.292, 0.42, Math.cos(a) * 0.292, 0.03, 0.045, 0.03, i % 2 ? hi : lo, 10, 7); }
    g.cyl(0, 0.72, 0, 0.13, 0.1, 0.05, lo, 'y', 28).ring(0, 0.82, 0, 0.09, 0.045, hi, 24).cyl(0, 0.08, 0, 0.022, 0.022, 0.16, lo, 'y', 12).sphere(0, 0, 0, 0.085, 0.085, 0.085, lo, 18, 11);
  },
  strongbox(g, { c, hi, lo, gem }) {
    g.box(0, 0.24, 0, 0.92, 0.46, 0.54, lo); g.push().tr(0, 0.47, 0).sc(1, 0.72, 1).cyl(0, 0, 0, 0.27, 0.27, 0.92, c, 'x', 40).pop();
    for (const x of [-0.4, -0.14, 0.14, 0.4]) { g.box(x, 0.24, 0, 0.075, 0.48, 0.57, hi); g.push().tr(x, 0.47, 0).sc(1, 0.74, 1).cyl(0, 0, 0, 0.283, 0.283, 0.075, hi, 'x', 40).pop(); for (const y of [0.08, 0.36]) g.sphere(x, y, 0.29, 0.021, 0.021, 0.016, lo, 9, 6); }
    g.box(0, 0.47, 0.27, 0.95, 0.055, 0.03, hi);
    // tre serrature
    for (const x of [-0.27, 0, 0.27]) g.box(x, 0.33, 0.29, 0.13, 0.17, 0.045, c).cyl(x, 0.345, 0.318, 0.024, 0.024, 0.012, 0x24343a, 'z', 14).box(x, 0.312, 0.318, 0.02, 0.055, 0.012, 0x24343a);
    for (const s of [-1, 1]) g.push().tr(s * 0.485, 0.25, 0).ry(Math.PI / 2).ring(0, 0, 0, 0.095, 0.036, hi, 22).pop();
    g.cyl(0, 0.13, 0.285, 0.05, 0.036, 0.05, gem, 'z', 7);
  },
  'king-trident'(g, { c, hi, lo, gem }) {
    g.push().tr(0, 0.5, 0).rz(-0.42).cyl(0, -0.22, 0, 0.03, 0.036, 0.9, lo, 'y', 20);
    for (let i = 0; i < 9; i++) g.push().tr(0, -0.6 + i * 0.075, 0).rz(0.55).cyl(0, 0, 0, 0.043, 0.043, 0.018, hi, 'y', 18).pop();
    g.cyl(0, 0.22, 0, 0.06, 0.05, 0.07, hi, 'y', 24).ring(0, 0.45, 0, 0.21, 0.06, c, 34, Math.PI, TAU).cyl(0, 0.44, 0, 0.032, 0.028, 0.42, c, 'y', 18);
    for (const x of [-0.21, 0, 0.21]) { const y = x ? 0.45 : 0.62; if (x) g.cyl(x, 0.5, 0, 0.03, 0.026, 0.14, c, 'y', 18); g.frustum(x, 0, y + 0.08, 0.13, 0.05, y + 0.29, 0.006, 0.006, hi); for (const s of [-1, 1]) g.beam([x, y + 0.09, 0], [x + s * 0.09, y + 0.045, 0], 0.028, hi); }
    // tre gemme, come i tre laghi
    g.cyl(0, 0.27, 0.05, 0.062, 0.042, 0.06, gem, 'z', 7); for (const s of [-1, 1]) g.cyl(s * 0.15, 0.3, 0.035, 0.036, 0.026, 0.045, 0x039997, 'z', 7);
    // corona di onde alla base delle punte
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.push().tr(Math.cos(a) * 0.062, 0.185, Math.sin(a) * 0.062).sphere(0, 0, 0, 0.022, 0.034, 0.022, hi, 9, 6).pop(); }
    g.sphere(0, -0.69, 0, 0.055, 0.055, 0.055, hi, 16, 10).pop();
  },
};
export const ironwork = (g: Geo, key: string, ink: Ink): void => IRON[key]?.(g, ink);
