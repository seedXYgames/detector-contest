// Attrezzi da scavo e pinpointer: la stessa forma in mano al personaggio e nelle miniature dei menu.
import type { DiggerModel, MagnetModel, PinpointerModel } from '../shared/catalog';
import { Geo } from './geo';

const GRIP = 0x24343a;
const hex = (c: string): number => parseInt(c.slice(1), 16);

export function spadeParts(shovel: DiggerModel, G = Geo): { geo: Geo; long: number } {
  const s = new G(1), blade = hex(shovel.color), steel = 0xc3cccc;
  const len = 0.46 + (shovel.radius - 0.13) * 1.75;
  const w = shovel.radius * 0.96, neck = len - 0.19;
  s.cyl(0,0,neck/2,0.019,0.016,neck,0x92613c,'z');
  if (shovel.key === 'paletta') s.cyl(0,0,0.061,0.028,0.022,0.16,blade,'z');
  else {
    for (const side of [-1,1]) s.beam([side*0.062,0,0],[0,0,0.085],0.019,blade);
    s.cyl(0,0,0,0.019,0.019,0.138,GRIP,'x');
  }
  s.cyl(0,0,neck,0.024,0.023,0.09,GRIP,'z');
  s.push().rx(Math.PI/2);
  const teeth = shovel.key === 'vanga', end = teeth ? len-0.032 : len;
  s.frustum(0,0,neck,w,0.028,end,teeth?w*0.92:w*0.52,0.009,blade);
  s.box(0,neck+0.07,0.013,0.02,0.14,0.009,steel);
  if (teeth) for (let i=-2;i<=2;i++) s.frustum(i*w*0.18,0,end,w*0.17,0.01,len,0.008,0.006,steel);
  s.pop();
  return { geo: s, long: len };
}

export function probeParts(probe: PinpointerModel, G = Geo): { geo: Geo; long: number } {
  const p = new G(1), premium = probe.key === 'pungiglione', color = hex(probe.color);
  const long = premium ? 0.31 : 0.27;
  p.cyl(0,0,0.081,0.034,0.029,0.162,color,'z');
  p.cyl(0,0,0,0.035,0.035,0.029,GRIP,'z');
  p.cyl(0,0,0.15,0.032,0.025,0.056,GRIP,'z');
  p.cyl(0,0,(long+0.17)/2,0.022,0.013,long-0.17,GRIP,'z');
  p.cyl(0,-0.031,0.066,0.012,0.012,0.009,GRIP);
  if (premium) for (const z of [0.172,0.193,0.214]) p.cyl(0,0,z,0.024,0.024,0.008,color,'z');
  return { geo: p, long };
}

/** Fondina di cuoio del pinpointer: stesse coordinate dello strumento, aperta in alto e in punta; `-x` è il lato dello zaino. */
export function holsterParts(G = Geo): Geo {
  const g = new G(7), hide = 0x7a4a28, edge = 0x5a3419, brass = 0xe3b448;
  g.cyl(0, 0, 0.14, 0.044, 0.031, 0.15, hide, 'z', 20).cyl(0, 0, 0.0655, 0.037, 0.037, 0.003, 0x24170e, 'z', 20);
  g.ring(0, 0, 0.068, 0.0415, 0.009, edge, 24).ring(0, 0, 0.214, 0.0295, 0.008, edge, 20);
  // cuciture sul fianco e passante che la regge allo zaino
  for (let i = 0; i < 6; i++) g.sphere(0.0425 - i * 0.0021, 0.008, 0.088 + i * 0.021, 0.0028, 0.0028, 0.006, 0xe8cf9a, 6, 4);
  g.box(-0.042, 0, 0.055, 0.011, 0.046, 0.19, hide).box(-0.052, 0, -0.03, 0.03, 0.05, 0.016, edge).box(-0.052, 0, 0.012, 0.03, 0.05, 0.016, edge);
  for (const s of [-1, 1]) g.sphere(-0.035, s * 0.014, 0.03, 0.005, 0.006, 0.006, brass, 8, 5);
  return g;
}

/** Magnete da pesca: l'occhiello della corda sta nell'origine, il disco lungo +z. */
export function magnetParts(m: MagnetModel, G = Geo): Geo {
  const g = new G(1), shell = hex(m.color), steel = 0xc3cccc, i = ['girino', 'polpo', 'kraken'].indexOf(m.key), r = [0.05, 0.06, 0.069][i], h = [0.03, 0.036, 0.044][i], z = 0.062;
  g.push().tr(0, 0, 0.016).ry(Math.PI / 2).ring(0, 0, 0, 0.0165, 0.0085, steel, 18).pop();
  g.cyl(0, 0, 0.044, 0.0085, 0.0085, 0.034, steel, 'z', 14).cyl(0, 0, 0.055, 0.017, 0.017, 0.013, GRIP, 'z', 6);
  g.cyl(0, 0, z + 0.004, r * 0.86, r, 0.012, shell, 'z', 32).cyl(0, 0, z + 0.01 + h / 2, r, r, h, shell, 'z', 32).cyl(0, 0, z + 0.014 + h, r * 0.9, r * 0.9, 0.009, steel, 'z', 32).cyl(0, 0, z + 0.019 + h, r * 0.36, r * 0.36, 0.004, GRIP, 'z', 24);
  g.cyl(0, 0, z + 0.01 + h * 0.5, r + 0.002, r + 0.002, 0.007, GRIP, 'z', 32);
  // polpo e kraken: costole a ventosa; il kraken ha anche i ganci
  if (i) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); g.beam([c * 0.018, s * 0.018, z - 0.006], [c * r * 0.93, s * r * 0.93, z + 0.008], 0.011, i > 1 ? steel : GRIP); if (i > 1) g.beam([c * (r + 0.002), s * (r + 0.002), z + 0.012], [c * (r + 0.011), s * (r + 0.011), z + 0.014 + h], 0.01, GRIP); }
  return g;
}

// ---- solo per le miniature

export function torchParts(G = Geo): Geo {
  const g = new G(3), body = 0xc9782c;
  g.cyl(0, 0, -0.12, 0.085, 0.085, 0.5, GRIP, 'z'); g.cyl(0, 0, 0.17, 0.09, 0.17, 0.14, body, 'z'); g.cyl(0, 0, 0.29, 0.17, 0.17, 0.12, body, 'z');
  g.ring(0, 0, 0.35, 0.158, 0.036, 0xdfe6e8, 32); g.cyl(0, 0, 0.342, 0.14, 0.14, 0.012, 0xff8c16, 'z'); g.cyl(0, 0, 0.352, 0.07, 0.07, 0.012, 0xf4efe2, 'z');
  for (let i = 0; i < 7; i++) g.ring(0, 0, -0.3 + i * 0.05, 0.086, 0.016, 0x3b4b51, 32);
  g.cyl(0, 0, -0.39, 0.092, 0.08, 0.06, body, 'z'); g.box(0, 0.095, 0.05, 0.05, 0.03, 0.09, 0xdfe6e8);
  return g;
}
export function batteryParts(G = Geo): Geo {
  const g = new G(4), brass = 0xe3b448;
  for (const x of [-0.17, 0.17]) {
    g.cyl(x, 0, 0, 0.15, 0.15, 0.5, GRIP); g.cyl(x, 0.3, 0, 0.15, 0.15, 0.12, brass); g.cyl(x, 0.38, 0, 0.055, 0.055, 0.06, 0xdfe6e8); g.cyl(x, -0.27, 0, 0.146, 0.146, 0.04, 0xdfe6e8);
    g.box(x, 0.02, 0.15, 0.04, 0.15, 0.014, brass); g.box(x, 0.02, 0.15, 0.15, 0.04, 0.016, brass);
  }
  return g;
}
export function markerParts(G = Geo): Geo {
  const g = new G(5), flag = 0xe0642c, n = 14, x = (i: number) => 0.02 + (i / n) * 0.62, z = (i: number) => Math.sin((i / n) * 5) * 0.045 * (i / n), half = (i: number) => 0.2 * (1 - i / n);
  g.cyl(0, -0.02, 0, 0.022, 0.022, 1.3, 0xdfe6e8); g.sphere(0, 0.65, 0, 0.042, 0.042, 0.042, 0xe3b448); g.cyl(0, -0.7, 0, 0.002, 0.022, 0.1, 0xdfe6e8);
  const from = g.mark;
  for (let i = 0; i < n; i++) for (const s of [1, -1]) g.quad([x(i), 0.4 - half(i), z(i) + s * 0.006], [x(i + 1), 0.4 - half(i + 1), z(i + 1) + s * 0.006], [x(i + 1), 0.4 + half(i + 1), z(i + 1) + s * 0.006], [x(i), 0.4 + half(i), z(i) + s * 0.006], flag, [0, 0, s]);
  return g.soften(from);
}
/** Diario delle missioni: cuoio, borchie d'ottone, rosa dei venti e segnalibro. */
export function questParts(G = Geo): Geo {
  const g = new G(6), hide = 0xb5612d, dark = 0x8a4420, brass = 0xf0bd4a, page = 0xf7ecd2;
  g.box(0.02, 0, 0, 0.84, 1.08, 0.17, page); g.box(0, 0, 0.105, 0.92, 1.18, 0.055, hide); g.box(0, 0, -0.105, 0.92, 1.18, 0.055, hide); g.cyl(-0.45, 0, 0, 0.125, 0.125, 1.18, dark);
  for (const y of [-0.38, 0.38]) g.cyl(-0.45, y, 0, 0.138, 0.138, 0.07, brass);
  for (const sx of [1]) for (const sy of [-1, 1]) { g.box(sx * 0.39, sy * 0.52, 0.108, 0.17, 0.17, 0.082, brass); g.sphere(sx * 0.39, sy * 0.52, 0.155, 0.035, 0.035, 0.025, 0xfff0b8); }
  g.box(0.47, 0, 0, 0.07, 0.2, 0.3, brass);
  g.ring(0.02, 0, 0.14, 0.31, 0.055, brass, 40); g.cyl(0.02, 0, 0.138, 0.3, 0.3, 0.02, 0x1d6b70, 'z');
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 0.17 : 0.285;
    g.push().tr(0.02, 0, 0.15).rz((i * Math.PI) / 4);
    for (const s of [-1, 1]) g.tri([0, 0, 0.055], [s * 0.05, 0.055, 0], [0, long, 0], s > 0 ? brass : 0xfff0b8, [s, 0, 1]);
    g.pop();
  }
  g.cyl(0.02, 0, 0.2, 0.062, 0.04, 0.05, 0xe32240, 'z', 7);
  g.box(0.2, -0.66, 0.02, 0.12, 0.3, 0.02, 0xc7383a);
  return g;
}
