// Attrezzi da scavo e pinpointer: la stessa forma in mano al personaggio e nelle miniature dei menu.
import type { DiggerModel, MagnetModel, PinpointerModel } from '../shared/catalog';
import { Geo } from './geo';

const GRIP = 0x24343a;
const hex = (c: string): number => parseInt(c.slice(1), 16);

export function spadeParts(shovel: DiggerModel, G = Geo): { geo: Geo; long: number } {
  const s = new G(1), blade = hex(shovel.color), steel = 0xc3cccc; s.iron(blade, steel);
  const len = 0.46 + (shovel.radius - 0.13) * 1.75;
  const w = shovel.radius * 0.96, neck = len - 0.19;
  s.cyl(0,0,neck/2,0.019,0.016,neck,0x92613c,'z');
  const kind = shovel.key;
  if (kind === 'paletta') s.cyl(0,0,0.061,0.028,0.022,0.16,blade,'z');
  else if (kind === 'cazzuola') { s.cyl(0,0,0.05,0.027,0.021,0.15,0xa3522d,'z',16); s.sphere(0,0,-0.026,0.03,0.03,0.022,0xa3522d,14,9); s.cyl(0,0,0.13,0.024,0.024,0.016,0xe3b448,'z',14); }
  else if (kind === 'zappetta' || kind === 'piccozza') { s.cyl(0,0,0.07,0.026,0.024,0.18,GRIP,'z',14); s.cyl(0,0,-0.022,0.031,0.028,0.02,blade,'z',14); for (let i = 0; i < 5; i++) s.cyl(0,0,0.01+i*0.032,0.0275,0.0275,0.008,blade,'z',14); }
  else {
    for (const side of [-1,1]) s.beam([side*0.062,0,0],[0,0,0.085],0.019,blade);
    s.cyl(0,0,0,0.019,0.019,0.138,GRIP,'x');
  }
  s.cyl(0,0,neck,0.024,0.023,0.09,GRIP,'z');
  if (kind === 'zappetta' || kind === 'piccozza') s.cyl(0,0,(neck+len-0.03)/2,0.0165,0.0165,len-0.03-neck,0x92613c,'z');
  s.push().rx(Math.PI/2);
  if (kind === 'cazzuola') {
    // lama a rombo su un collo a gomito
    s.beam([0,neck-0.02,0],[0,neck+0.02,0.03],0.015,steel).beam([0,neck+0.02,0.03],[0,neck+0.05,0.004],0.015,steel);
    s.frustum(0,0,neck+0.035,w*0.32,0.012,neck+0.085,w*1.2,0.01,blade).frustum(0,0,neck+0.085,w*1.2,0.01,len+0.012,0.006,0.005,blade).box(0,neck+0.075,0.007,0.012,0.09,0.006,steel);
    s.pop(); return { geo: s, long: len + 0.012 };
  }
  if (kind === 'zappetta') {
    // zappa da un lato, due rebbi dall'altro
    const y = len - 0.035; s.cyl(0,y,0,0.03,0.03,0.07,steel,'y',16);
    s.push().tr(0,y,0).rx(Math.PI/2-0.22).frustum(0,0,0.02,w*0.34,0.022,0.075,w*0.8,0.014,blade).frustum(0,0,0.075,w*0.8,0.014,0.165,w*0.98,0.005,blade).pop();
    for (const d of [-1,1]) s.beam([d*0.012,y,-0.02],[d*0.036,y+0.004,-0.09],0.017,blade).beam([d*0.036,y+0.004,-0.09],[d*0.04,y+0.05,-0.145],0.012,steel);
    s.pop(); return { geo: s, long: len };
  }
  if (kind === 'carotatore') {
    // tubo dentato che estrae la zolla intera
    const r = 0.052, y0 = neck + 0.02, h = len - y0;
    s.cyl(0,neck+0.012,0,0.028,r,0.04,blade,'y',22).cyl(0,y0+h/2,0,r,r,h-0.02,blade,'y',24);
    for (const y of [y0+0.03,len-0.03]) s.cyl(0,y,0,r+0.004,r+0.004,0.012,steel,'y',24);
    for (let i=0;i<10;i++) { const a=i*Math.PI/5; s.push().tr(r*0.9*Math.cos(a),0,r*0.9*Math.sin(a)).frustum(0,0,len-0.014,0.022,0.014,len+0.012,0.004,0.004,steel).pop(); }
    s.box(0,y0+h/2,r,0.022,h*0.6,0.006,GRIP); s.beam([-0.075,neck+0.03,0],[0.075,neck+0.03,0],0.018,GRIP);
    s.pop(); return { geo: s, long: len };
  }
  if (kind === 'badile') {
    // lama larga e tonda, con le staffe per il piede
    const c = [[0,0.5],[0.03,0.94],[0.09,1],[0.135,0.86],[0.17,0.56],[0.19,0.12]];
    for (let i=0;i<5;i++) s.frustum(0,0,neck+c[i][0],w*c[i][1],0.026-i*0.004,neck+c[i+1][0],w*c[i+1][1],0.022-i*0.004,blade);
    s.box(0,neck+0.06,0.013,0.022,0.13,0.01,steel); for (const d of [-1,1]) s.box(d*w*0.36,neck+0.018,0.006,w*0.26,0.014,0.036,steel);
    s.pop(); return { geo: s, long: len };
  }
  if (kind === 'piccozza') {
    // becco ricurvo, paletta dietro e puntale in cima
    const y = len - 0.075; s.box(0,y,0,0.042,0.06,0.056,steel).frustum(0,0,y+0.02,0.03,0.03,len+0.01,0.004,0.004,steel);
    let last: [number, number, number] = [0,y,0.02]; for (let i=1;i<=6;i++) { const t=i/6, q: [number, number, number] = [0,y+0.052*t*t,0.02+0.165*t]; s.beam(last,q,0.026*(1-t*0.7),i>4?steel:blade,0.036*(1-t*0.72)); last=q; }
    s.push().tr(0,y,0).rx(-Math.PI/2+0.2).frustum(0,0,0.02,0.032,0.03,0.07,0.04,0.02,blade).frustum(0,0,0.07,0.04,0.02,0.135,w*0.62,0.005,steel).pop();
    s.pop(); return { geo: s, long: len + 0.01 };
  }
  const teeth = kind === 'vanga', end = teeth ? len-0.032 : len;
  s.frustum(0,0,neck,w,0.028,end,teeth?w*0.92:w*0.52,0.009,blade);
  s.box(0,neck+0.07,0.013,0.02,0.14,0.009,steel);
  if (teeth) for (let i=-2;i<=2;i++) s.frustum(i*w*0.18,0,end,w*0.17,0.01,len,0.008,0.006,steel);
  s.pop();
  return { geo: s, long: len };
}

export function probeParts(probe: PinpointerModel, G = Geo): { geo: Geo; long: number } {
  const p = new G(1), kind = probe.key, premium = kind === 'pungiglione', color = hex(probe.color), brass = 0xe3b448, steel = 0xc3cccc; p.iron(brass, steel);
  if (kind === 'ago') {
    p.cyl(0,0,0.08,0.021,0.026,0.16,color,'z',18).cyl(0,0,-0.004,0.026,0.026,0.012,GRIP,'z',18).cyl(0,0,0.168,0.026,0.012,0.022,GRIP,'z',18).cyl(0,0,0.24,0.0095,0.003,0.13,steel,'z',14);
    for (let i=0;i<6;i++) p.cyl(0,0,0.03+i*0.015,0.0245+i*0.0004,0.0245+i*0.0004,0.005,GRIP,'z',18); p.box(0,-0.025,0.135,0.014,0.007,0.022,brass);
    return { geo: p, long: 0.305 };
  }
  if (kind === 'lucciola') {
    // il fondo è la lampada
    p.sphere(0,0,0.002,0.036,0.036,0.04,0xd9ff66,18,12).cyl(0,0,0.036,0.038,0.038,0.012,brass,'z',20).cyl(0,0,0.09,0.034,0.03,0.1,color,'z',18).cyl(0,0,0.165,0.031,0.024,0.056,GRIP,'z',18).cyl(0,0,0.225,0.022,0.017,0.07,GRIP,'z',18).sphere(0,0,0.262,0.017,0.017,0.02,color,14,9);
    for (let i=0;i<4;i++) p.push().rz(i*Math.PI/2).beam([0.03,0,-0.022],[0.038,0,0.036],0.006,brass).pop(); p.box(0,-0.033,0.09,0.015,0.008,0.024,0xd9ff66);
    return { geo: p, long: 0.282 };
  }
  if (kind === 'zanzara') {
    p.sphere(0,0,0.034,0.033,0.033,0.045,color,18,12).cyl(0,0,0.11,0.026,0.029,0.1,color,'z',18).cyl(0,0,0.168,0.028,0.017,0.026,GRIP,'z',18).cyl(0,0,0.21,0.013,0.009,0.07,GRIP,'z',14).cyl(0,0,0.285,0.0055,0.0025,0.09,steel,'z',10);
    for (const z of [0.082,0.1,0.118]) p.cyl(0,0,z,0.031,0.031,0.006,GRIP,'z',18);
    for (const d of [-1,1]) p.push().tr(0,d*0.03,0.03).rx(d*0.25).box(0,d*0.012,-0.012,0.03,0.006,0.075,0xcfe6f2).pop();
    return { geo: p, long: 0.33 };
  }
  const horned = kind === 'scorpione', wasp = kind === 'calabrone', long = premium ? 0.31 : horned || wasp ? 0.3 : 0.27;
  if (horned) { let last: [number, number, number] = [0,0,0.004]; for (let i=1;i<=6;i++) { const t=i/6*2.7, q: [number, number, number] = [0,0.042-0.042*Math.cos(t),0.004-0.05*Math.sin(t)]; p.beam(last,q,0.026-i*0.0024,i%2?color:GRIP); last=q; } p.frustum(0,last[2]+0.012,last[1]-0.004,0.014,0.014,last[1]+0.02,0.002,0.002,brass); }
  p.cyl(0,0,0.081,0.034,0.029,0.162,color,'z');
  p.cyl(0,0,0,0.035,0.035,0.029,GRIP,'z');
  p.cyl(0,0,0.15,0.032,0.025,0.056,GRIP,'z');
  p.cyl(0,0,(long+0.17)/2,0.022,0.013,long-0.17,GRIP,'z');
  p.cyl(0,-0.031,0.066,0.012,0.012,0.009,GRIP);
  if (horned) for (const z of [0.035,0.062,0.089,0.116]) p.cyl(0,0,z,0.0365-z*0.02,0.0365-z*0.02,0.009,GRIP,'z',18);
  if (wasp) { for (const z of [0.03,0.062,0.094,0.126]) p.cyl(0,0,z,0.0365-z*0.03,0.0365-z*0.03,0.016,0x1d1a16,'z',20); p.cyl(0,0,0.312,0.0095,0.0015,0.036,brass,'z',12); for (const d of [-1,1]) p.push().tr(d*0.02,0.032,0.03).rz(-d*0.5).box(0,0.004,-0.01,0.03,0.006,0.08,0xcfe6f2).pop(); }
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
  const g = new G(1), shell = hex(m.color), steel = 0xc3cccc, k = m.key, i = k === 'polpo' ? 1 : k === 'kraken' ? 2 : 0, z = 0.062; g.iron(shell, steel);
  const [r, h] = ({ granchio: [0.054, 0.028], polpo: [0.06, 0.036], anguilla: [0.041, 0.064], razza: [0.07, 0.022], squalo: [0.061, 0.05], balena: [0.072, 0.054], kraken: [0.069, 0.044] } as Record<string, [number, number]>)[k] ?? [0.05, 0.03];
  g.push().tr(0, 0, 0.016).ry(Math.PI / 2).ring(0, 0, 0, 0.0165, 0.0085, steel, 18).pop();
  g.cyl(0, 0, 0.044, 0.0085, 0.0085, 0.034, steel, 'z', 14).cyl(0, 0, 0.055, 0.017, 0.017, 0.013, GRIP, 'z', 6);
  g.cyl(0, 0, z + 0.004, r * 0.86, r, 0.012, shell, 'z', 32).cyl(0, 0, z + 0.01 + h / 2, r, r, h, shell, 'z', 32).cyl(0, 0, z + 0.014 + h, r * 0.9, r * 0.9, 0.009, steel, 'z', 32).cyl(0, 0, z + 0.019 + h, r * 0.36, r * 0.36, 0.004, GRIP, 'z', 24);
  g.cyl(0, 0, z + 0.01 + h * 0.5, r + 0.002, r + 0.002, 0.007, GRIP, 'z', 32);
  if (k === 'granchio') for (const d of [-1, 1]) { g.beam([d * r, 0, z + 0.02], [d * (r + 0.024), 0.012, z + 0.006], 0.015, shell); for (const e of [-1, 1]) g.beam([d * (r + 0.022), 0.012, z + 0.008], [d * (r + 0.024 + e * 0.012), 0.014, z - 0.03], 0.011, e > 0 ? shell : steel); for (const y of [-0.03, 0, 0.03]) g.beam([d * r * 0.86, y, z + 0.024], [d * (r + 0.016), y * 1.3, z + 0.046], 0.007, GRIP); }
  if (k === 'anguilla') { let last: [number, number, number] | null = null; for (let j = 0; j <= 40; j++) { const a = j * 0.42, q: [number, number, number] = [(r + 0.004) * Math.cos(a), (r + 0.004) * Math.sin(a), z + 0.012 + (j / 40) * (h - 0.006)]; if (last) g.beam(last, q, 0.008, 0xd8c65a); last = q; } }
  if (k === 'razza') { for (const d of [-1, 1]) g.push().rz(-d * Math.PI / 2).frustum(0, z + 0.02, r * 0.8, 0.105, 0.016, r + 0.046, 0.022, 0.005, shell, d * 0.02).pop(); g.beam([0, -r, z + 0.018], [0, -r - 0.045, z + 0.018], 0.007, GRIP); }
  if (k === 'squalo') for (let j = 0; j < 3; j++) { g.push().rz(j * Math.PI * 2 / 3).frustum(0, z + 0.036, r - 0.005, 0.011, 0.05, r + 0.036, 0.004, 0.012, shell, 0, -0.016).pop(); }
  if (k === 'squalo') for (let j = 0; j < 14; j++) { const a = j * Math.PI / 7; g.push().rx(Math.PI / 2).tr(r * 0.93 * Math.cos(a), 0, r * 0.93 * Math.sin(a)).frustum(0, 0, z + h + 0.012, 0.014, 0.01, z + h + 0.026, 0.002, 0.002, 0xf2efe6).pop(); }
  if (k === 'balena') { g.sphere(0, 0, z + 0.008, r * 0.94, r * 0.94, 0.026, shell, 26, 12); for (let j = 0; j < 10; j++) { const a = j * Math.PI / 5; g.sphere((r + 0.001) * Math.cos(a), (r + 0.001) * Math.sin(a), z + 0.022, 0.005, 0.005, 0.005, steel, 8, 5); } g.cyl(0, 0, z + h - 0.004, r + 0.002, r + 0.002, 0.014, 0xe6e2d4, 'z', 32); }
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
