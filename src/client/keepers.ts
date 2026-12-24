// Chi manda avanti i luoghi del villaggio: alti appena più dei cercatori, con vestiti e attrezzi del mestiere propri.
import type { Material } from '@babylonjs/core/Materials/material';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { KEEPER_AT, type KeeperId } from '../shared/world';
import type { Errand } from './hearth';
import { Geo, mixHex } from './geo';

/** Un cercatore è alto circa 1,25 m; chi sta dietro un banco lavora su una pedana. */
const SIZE = 0.72;
export const DAIS = 0.24;
export const ON_DAIS: KeeperId[] = ['tools', 'wear', 'smith', 'club', 'warehouse'];

const GOLD = 0xe0b64a, INK = 0x24343a, LEATHER = 0x6b4327, STEEL = 0xb9c4c6, CREAM = 0xf3e6c8;

interface Look {
  name: string; scale: number; skin: number; hair: number; top: number; legs: number; girth: number;
  /** braccio destro e sinistro: rotazione a riposo */ arms: [number, number];
  body(g: Geo): void; head(g: Geo): void; /** ciò che tiene nella destra, attorno alla mano */ hold?(g: Geo): void;
}
const beard = (g: Geo, c: number, long: number): void => { g.sphere(0, 0.12, 0.1, 0.165, 0.11, 0.13, c, 12, 8); for (let i = 0; i < 3; i++) g.sphere(0, 0.06 - i * 0.055 * long, 0.13, 0.12 - i * 0.03, 0.07, 0.075, mixHex(c, 0xffffff, i * 0.06), 10, 6); };
const moustache = (g: Geo, c: number): void => { for (const s of [-1, 1]) { g.beam([0, 0.155, 0.215], [s * 0.1, 0.135, 0.205], 0.036, c); g.beam([s * 0.1, 0.135, 0.205], [s * 0.145, 0.175, 0.17], 0.024, c); } };
const glasses = (g: Geo, c: number, y = 0.235): void => { for (const s of [-1, 1]) { g.push().tr(s * 0.078, y, 0.215); g.ring(0, 0, 0, 0.05, 0.013, c, 14); g.pop(); g.beam([s * 0.13, y, 0.205], [s * 0.2, y, 0.02], 0.011, c); } g.beam([-0.03, y, 0.222], [0.03, y, 0.222], 0.012, c); };
const apron = (g: Geo, c: number, girth: number): void => {
  g.push().sc(girth, 1, girth); g.frustum(0, 0.205, 0.45, 0.4, 0.03, 0.98, 0.34, 0.03, c); g.frustum(0, 0.2, 0.98, 0.34, 0.03, 1.3, 0.22, 0.03, c); g.box(0, 0.74, 0.225, 0.24, 0.13, 0.02, mixHex(c, 0, 0.25));
  g.cyl(0, 0.98, 0, 0.222, 0.222, 0.045, mixHex(c, 0, 0.35)); for (const s of [-1, 1]) g.beam([s * 0.1, 1.29, 0.2], [s * 0.1, 1.4, 0.02], 0.03, mixHex(c, 0, 0.35)); g.pop();
};

const LOOKS: Record<KeeperId, Look> = {
  // emporio: baffoni, bombetta con lente e catalogo di piastre appese addosso
  tools: { name: 'Ottone', scale: 1.02, skin: 0xe8b48c, hair: 0x8d8b86, top: 0x2f7f86, legs: 0x3b3a44, girth: 1.18, arms: [-1.15, -0.25],
    body(g) { apron(g, 0xb5642d, 1.18); for (let i = 0; i < 3; i++) g.beam([-0.08 + i * 0.08, 0.8, 0.29], [-0.08 + i * 0.08, 0.92, 0.29], 0.022, [STEEL, GOLD, 0xd9312e][i]); },
    head(g) { moustache(g, 0x8d8b86); g.cyl(0, 0.36, 0, 0.29, 0.29, 0.03, INK); g.sphere(0, 0.38, 0, 0.215, 0.18, 0.215, INK, 14, 8); g.cyl(0, 0.395, 0, 0.222, 0.218, 0.05, 0xb5642d); g.push().tr(0.1, 0.44, 0.2).rx(-0.35); g.ring(0, 0, 0, 0.055, 0.02, GOLD, 14); g.cyl(0, 0, 0, 0.045, 0.045, 0.012, 0x9fe0c8, 'z'); g.pop(); },
    hold(g) { g.push().tr(0, 0.12, 0.06).rx(-0.2); g.ring(0, 0, 0, 0.13, 0.03, INK, 16); g.box(0, 0, 0, 0.25, 0.03, 0.018, 0xd9812e); g.box(0, 0, 0, 0.03, 0.25, 0.018, 0xd9812e); g.pop(); } },
  // sartoria: chignon altissimo con spilloni, metro al collo
  wear: { name: 'Taffetà', scale: 1, skin: 0xd9a077, hair: 0x7a2432, top: 0xb5533a, legs: 0x4a2a4c, girth: 0.88, arms: [-1.2, -0.35],
    body(g) { g.frustum(0, 0, 0.12, 0.56, 0.5, 0.86, 0.32, 0.28, 0x4a2a4c); g.cyl(0, 0.9, 0, 0.19, 0.18, 0.08, GOLD); for (const s of [-1, 1]) { g.beam([s * 0.1, 1.4, 0.04], [s * 0.11, 1.3, 0.2], 0.036, 0xf2d64a, 0.016); g.beam([s * 0.11, 1.3, 0.2], [s * 0.1, 0.98 + s * 0.08, 0.21], 0.036, 0xf2d64a, 0.016); for (let i = 0; i < 5; i++) g.box(s * 0.106, 1.25 - i * 0.05, 0.215, 0.026, 0.006, 0.01, INK); } g.sphere(0, 1.36, 0.05, 0.15, 0.05, 0.14, CREAM, 12, 6); },
    head(g) { g.sphere(0, 0.27, -0.05, 0.235, 0.2, 0.21, 0x7a2432, 14, 10); g.sphere(0, 0.52, -0.05, 0.14, 0.13, 0.14, 0x7a2432, 12, 8); g.sphere(0, 0.67, -0.05, 0.085, 0.08, 0.085, 0x93303f, 10, 7); for (const s of [-1, 1]) { g.beam([s * 0.2, 0.62, 0], [-s * 0.1, 0.46, 0], 0.014, STEEL); g.sphere(s * 0.2, 0.62, 0, 0.026, 0.026, 0.026, s > 0 ? GOLD : 0x2f7f86, 6, 5); g.sphere(s * 0.205, 0.12, 0.02, 0.022, 0.035, 0.022, GOLD, 6, 5); } glasses(g, GOLD); g.box(0, 0.105, 0.2, 0.07, 0.022, 0.02, 0xa5283a); },
    hold(g) { for (const s of [-1, 1]) { g.beam([s * 0.025, 0, 0.03], [-s * 0.03, 0.02, 0.2], 0.016, STEEL); g.push().tr(s * 0.04, 0, 0); g.ring(0, 0, 0, 0.028, 0.012, 0xb5533a, 10); g.pop(); } } },
  // officina: colosso calvo, barba rossa, maschera da saldatore alzata e martello
  smith: { name: 'Bullone', scale: 1.12, skin: 0xd59a72, hair: 0xb8481f, top: 0x5b6468, legs: 0x3a3f47, girth: 1.36, arms: [-0.95, -0.15],
    body(g) { apron(g, LEATHER, 1.36); g.box(0.24, 0.93, 0.2, 0.07, 0.16, 0.05, INK); g.beam([0.24, 1, 0.23], [0.24, 1.12, 0.23], 0.03, STEEL); },
    head(g) { beard(g, 0xb8481f, 1.35); moustache(g, 0xb8481f); for (const s of [-1, 1]) g.box(s * 0.078, 0.3, 0.2, 0.085, 0.028, 0.03, 0xb8481f); g.cyl(0, 0.33, 0, 0.222, 0.215, 0.035, INK); g.push().tr(0, 0.45, 0.1).rx(-1); g.box(0, 0, 0, 0.32, 0.24, 0.05, 0x3c4a50); g.box(0, 0.01, 0.03, 0.2, 0.07, 0.02, 0x58d6a0); g.pop(); },
    hold(g) { g.beam([0, -0.12, 0.02], [0, 0.34, 0.02], 0.036, 0x92613c); g.box(0, 0.36, 0.02, 0.1, 0.11, 0.26, STEEL); g.box(0, 0.36, 0.15, 0.12, 0.13, 0.03, 0x7d8a8c); } },
  // Club: cerimoniere in marsina viola, cilindro e registro
  club: { name: 'Contessa', scale: 1.02, skin: 0x8a583a, hair: 0x1f1714, top: 0x5a3d6b, legs: 0x2c2436, girth: 0.92, arms: [-1.1, -0.3],
    body(g) { for (const s of [-1, 1]) g.frustum(s * 0.1, -0.12, 0.42, 0.16, 0.05, 0.98, 0.18, 0.12, 0x5a3d6b); g.beam([-0.17, 1.33, 0.13], [0.16, 0.95, 0.19], 0.075, GOLD, 0.02); g.sphere(0.02, 1.13, 0.205, 0.045, 0.045, 0.02, 0xc9584a, 10, 6); for (const s of [-1, 1]) { g.sphere(s * 0.24, 1.36, 0, 0.085, 0.035, 0.085, GOLD, 10, 5); for (let i = 0; i < 4; i++) g.box(s * 0.3, 1.31, -0.045 + i * 0.03, 0.012, 0.06, 0.012, GOLD); } g.box(0, 1.35, 0.13, 0.13, 0.09, 0.05, CREAM); },
    head(g) { g.sphere(0, 0.27, -0.05, 0.235, 0.2, 0.215, 0x1f1714, 14, 10); for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; g.sphere(s * (0.2 + (i >> 1) * 0.012), 0.14 - (i >> 1) * 0.07, -0.05, 0.062, 0.055, 0.062, 0x1f1714, 8, 6); } g.cyl(0, 0.38, 0, 0.3, 0.3, 0.026, 0x3a2748); g.cyl(0, 0.55, 0, 0.19, 0.215, 0.34, 0x3a2748); g.cyl(0, 0.42, 0, 0.197, 0.197, 0.065, GOLD); g.beam([0.19, 0.42, 0], [0.27, 0.72, -0.08], 0.05, 0xc9584a, 0.015); g.box(0, 0.105, 0.2, 0.07, 0.02, 0.02, 0x8c2b3b); },
    hold(g) { g.push().rx(-0.5); g.box(0, 0.02, 0.08, 0.26, 0.03, 0.32, 0x8c3b3b); g.box(0, 0.042, 0.08, 0.23, 0.02, 0.28, CREAM); g.pop(); } },
  // Dungeon: guardiano incappucciato con elmo e lanterna
  dungeon: { name: 'Guardiano', scale: 1.1, skin: 0xb9a08c, hair: 0xd8d8d2, top: 0x3a3540, legs: 0x26232b, girth: 1.12, arms: [-1.35, -0.1],
    body(g) { g.frustum(0, -0.03, 0.06, 0.66, 0.54, 1.36, 0.42, 0.34, 0x3a3540); g.box(0, 0.7, 0.225, 0.13, 1.1, 0.03, 0x6e2b34); g.cyl(0, 0.92, 0, 0.27, 0.27, 0.06, LEATHER); g.cyl(0, 0.92, 0.265, 0.05, 0.05, 0.03, GOLD, 'z'); for (const s of [-1, 1]) g.sphere(s * 0.27, 1.34, 0, 0.13, 0.09, 0.14, STEEL, 12, 7); g.push().tr(-0.2, 0.8, 0.22); g.ring(0, 0, 0, 0.05, 0.014, GOLD, 12); g.pop(); for (let i = 0; i < 3; i++) g.box(-0.23 + i * 0.03, 0.7, 0.24, 0.014, 0.12, 0.012, GOLD); },
    head(g) { beard(g, 0xd8d8d2, 1.7); g.sphere(0, 0.29, -0.01, 0.24, 0.2, 0.235, STEEL, 14, 9); g.box(0, 0.24, 0.225, 0.035, 0.16, 0.03, STEEL); g.cyl(0, 0.3, 0, 0.246, 0.246, 0.035, GOLD); g.cyl(0, 0.52, 0, 0.03, 0.012, 0.12, GOLD); for (const s of [-1, 1]) g.beam([s * 0.22, 0.36, 0], [s * 0.36, 0.52, 0.02], 0.05, CREAM); },
    hold(g) { g.beam([0, 0, 0], [0, -0.09, 0], 0.014, INK); g.cyl(0, -0.11, 0, 0.075, 0.03, 0.04, INK); g.cyl(0, -0.21, 0, 0.06, 0.06, 0.16, 0xffc860); g.cyl(0, -0.3, 0, 0.075, 0.075, 0.025, INK); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; g.box(Math.cos(a) * 0.066, -0.21, Math.sin(a) * 0.066, 0.012, 0.17, 0.012, INK); } } },
  // Magazzino: facchino in salopette, coppola, matita e mazzo di chiavi
  warehouse: { name: 'Baule', scale: 1.06, skin: 0xc98d63, hair: 0x3a2a20, top: 0xd8c08a, legs: 0x31597a, girth: 1.25, arms: [-1.25, -1.25],
    body(g) { g.push().sc(1.25, 1, 1.2); g.frustum(0, 0.185, 0.8, 0.36, 0.05, 1.24, 0.26, 0.04, 0x31597a); g.pop(); for (const s of [-1, 1]) { g.beam([s * 0.13, 1.23, 0.24], [s * 0.15, 1.4, 0], 0.05, 0x31597a, 0.02); g.sphere(s * 0.13, 1.2, 0.25, 0.022, 0.022, 0.014, GOLD, 8, 5); } g.push().tr(0.27, 0.82, 0.16); g.ring(0, 0, 0, 0.075, 0.016, GOLD, 14); g.pop(); for (let i = 0; i < 4; i++) g.box(0.22 + i * 0.033, 0.69, 0.15, 0.015, 0.12, 0.012, i % 2 ? STEEL : GOLD);
      // cassa tra le braccia
      g.box(0, 1.0, 0.46, 0.5, 0.32, 0.34, 0x9a6a3c); for (const s of [-1, 1]) g.box(s * 0.21, 1.0, 0.46, 0.05, 0.34, 0.36, LEATHER); g.box(0, 1.02, 0.635, 0.16, 0.09, 0.01, CREAM); },
    head(g) { g.sphere(0, 0.26, -0.05, 0.232, 0.18, 0.21, 0x3a2a20, 14, 9); g.sphere(0, 0.36, 0.01, 0.27, 0.085, 0.27, 0x6e5a46, 14, 7); g.sphere(0, 0.32, 0.2, 0.17, 0.02, 0.12, 0x574636, 12, 5); g.beam([0.22, 0.27, 0.12], [0.23, 0.29, -0.1], 0.02, 0xf0b840); for (let i = 0; i < 9; i++) g.sphere(-0.12 + i * 0.03, 0.1 + Math.abs(i - 4) * 0.012, 0.19, 0.02, 0.02, 0.012, 0x6b4a38, 5, 4); } },
  // Hall of Fame: curatore coi capelli bianchi, monocolo, papillon e bastone
  museum: { name: 'Professor Teca', scale: 1.05, skin: 0xf0c8a4, hair: 0xf1efe8, top: 0x442f52, legs: 0x2d2836, girth: 0.95, arms: [-0.75, -0.2],
    body(g) { for (const s of [-1, 1]) g.frustum(s * 0.1, -0.11, 0.35, 0.18, 0.05, 0.98, 0.18, 0.14, 0x442f52); g.frustum(0, 0.168, 0.86, 0.2, 0.05, 1.33, 0.15, 0.05, CREAM); for (const s of [-1, 1]) { g.tri([0, 1.33, 0.215], [s * 0.095, 1.38, 0.215], [s * 0.095, 1.28, 0.215], 0xb5333a, [0, 0, 1]); g.beam([s * 0.13, 1.34, 0.15], [s * 0.07, 0.95, 0.205], 0.045, 0x5e4470, 0.02); } g.beam([-0.02, 1.02, 0.21], [0.13, 0.96, 0.2], 0.012, GOLD); g.sphere(0.13, 0.95, 0.205, 0.028, 0.028, 0.012, GOLD, 8, 5); },
    head(g) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.sphere(s * (0.2 + (i % 2) * 0.05), 0.34 - i * 0.065, -0.05 - i * 0.02, 0.085, 0.075, 0.09, 0xf1efe8, 8, 6); g.sphere(0, 0.3, -0.13, 0.19, 0.17, 0.13, 0xf1efe8, 10, 7); moustache(g, 0xf1efe8); g.push().tr(0.078, 0.235, 0.222); g.ring(0, 0, 0, 0.056, 0.014, GOLD, 16); g.pop(); g.beam([0.13, 0.22, 0.2], [0.17, -0.02, 0.1], 0.009, GOLD); for (const s of [-1, 1]) g.box(s * 0.078, 0.31, 0.2, 0.09, 0.026, 0.028, 0xf1efe8); },
    hold(g) { g.beam([0, 0.1, 0.03], [0, -0.78, 0.03], 0.028, 0x3a2418); g.sphere(0, 0.12, 0.03, 0.045, 0.045, 0.045, GOLD, 10, 7); } },
};

export class Keeper {
  readonly name: string;
  x: number; z: number;
  /** altezza della targhetta con il nome */
  readonly top: number;
  private root: TransformNode; private body: Mesh; private head: Mesh; private armR: Mesh; private armL: Mesh; private legs: Mesh[]; private stand: number; private step = 0;
  /** quanto sta sopra il pavimento */ height = 0;
  private look: Look; private yaw: number; private t: number;
  constructor(scene: Scene, mat: Material, readonly id: KeeperId, onMesh: (m: Mesh) => void) {
    const l = (this.look = LOOKS[id]), at = KEEPER_AT[id];
    this.name = l.name; this.x = at.x; this.z = at.z; this.yaw = at.yaw; this.t = at.x * 1.7 + at.z;
    const size = SIZE * (1 + (l.scale - 1) * 0.5); this.stand = ON_DAIS.includes(id) ? DAIS : 0;
    this.top = (2.12 + (id === 'club' || id === 'wear' ? 0.2 : 0)) * size;
    this.root = new TransformNode(`keeper-${id}`, scene); this.root.scaling.setAll(size);
    const make = (name: string, g: Geo, x = 0, y = 0): Mesh => { const m = g.build(name, scene, mat, this.root); m.position.set(x, y, 0); m.receiveShadows = true; m.isPickable = false; onMesh(m); return m; };
    const w = l.girth, dark = mixHex(l.legs, 0, 0.3);
    const b = new Geo(3); b.jit = 0.02; b.segs = 14;
    // gambe a parte, con il perno all'anca: servono a chi va fino al camino
    this.legs = [-1, 1].map((s) => { const q = new Geo(4); q.jit = 0.02; q.segs = 14; q.cyl(0, -0.38, 0, 0.082 * w, 0.105 * w, 0.76, l.legs); q.sphere(s * 0.005 * w, -0.77, 0.05, 0.095, 0.075, 0.165, dark, 10, 7); return make('leg', q, s * 0.105 * w, 0.84); });
    b.push().sc(w, 1, w); b.sphere(0, 0.86, 0, 0.2, 0.14, 0.17, l.legs, 14, 8); b.cyl(0, 1.08, 0, 0.19, 0.21, 0.42, l.top); b.sphere(0, 1.29, 0, 0.225, 0.12, 0.175, l.top, 14, 8); b.pop();
    b.cyl(0, 1.4, 0, 0.075, 0.07, 0.14, l.skin);
    l.body(b); this.body = make('body', b);
    const h = new Geo(5); h.jit = 0.015; h.segs = 16;
    h.sphere(0, 0.21, 0, 0.215, 0.225, 0.205, l.skin, 16, 11); h.sphere(0, 0.19, 0.21, 0.032, 0.04, 0.036, mixHex(l.skin, 0xe0604a, 0.25), 8, 6);
    for (const s of [-1, 1]) { h.sphere(s * 0.078, 0.238, 0.19, 0.024, 0.032, 0.018, 0x2a1c14, 8, 6); h.sphere(s * 0.072, 0.25, 0.206, 0.008, 0.01, 0.007, 0xffffff, 5, 4); h.sphere(s * 0.215, 0.2, 0, 0.03, 0.05, 0.035, l.skin, 7, 5); h.sphere(s * 0.13, 0.17, 0.155, 0.04, 0.028, 0.025, mixHex(l.skin, 0xe0604a, 0.35), 8, 5); }
    l.head(h); this.head = make('head', h, 0, 1.42);
    const arm = (s: number): Geo => { const a = new Geo(7 + s); a.jit = 0.02; a.segs = 10; a.sphere(0, 0, 0, 0.09, 0.09, 0.09, l.top, 10, 7); a.beam([0, 0, 0], [s * 0.05, -0.27, 0], 0.13, l.top); a.beam([s * 0.05, -0.27, 0], [s * 0.02, -0.48, 0.07], 0.105, id === 'smith' ? l.skin : l.top); a.sphere(s * 0.015, -0.54, 0.09, 0.062, 0.066, 0.062, id === 'smith' ? LEATHER : l.skin, 9, 7); return a; };
    const r = arm(1);
    // l'attrezzo si disegna dritto nella mano, compensando l'inclinazione del braccio
    if (l.hold) { r.push().tr(0.015, -0.54, 0.09).rx(-l.arms[0]); l.hold(r); r.pop(); }
    this.armR = make('armR', r, 0.225 * w + 0.03, 1.31); this.armL = make('armL', arm(-1), -0.225 * w - 0.03, 1.31);
  }
  /** `look` = giocatore vicino da seguire con lo sguardo; `errand` = va ad accendere o spegnere il camino. */
  update(dt: number, floor: number, look: { x: number; z: number } | null, errand: Errand | null = null): void {
    this.t += dt;
    const breath = Math.sin(this.t * 1.7), l = this.look;
    const home = KEEPER_AT[this.id], at = errand ?? home, walk = !!errand?.walking, act = errand?.act ?? 0;
    this.x = at.x; this.z = at.z;
    // si scende dalla pedana nel primo mezzo metro
    const up = errand ? this.stand * Math.max(0, 1 - Math.hypot(at.x - home.x, at.z - home.z) / 0.5) : this.stand;
    const d = at.yaw - this.yaw; this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 8));
    this.step = walk ? this.step + dt * 7.2 : 0; const sw = Math.sin(this.step);
    this.legs[0].rotation.x = sw * 0.5; this.legs[1].rotation.x = -sw * 0.5;
    this.height = up; this.root.setEnabled(true); this.root.position.set(this.x, floor + up + (walk ? Math.abs(Math.cos(this.step)) * 0.02 : 0), this.z);
    this.root.rotation.y = this.yaw; this.root.rotation.x = Math.sin(Math.min(1, act) * Math.PI) * 0.35;
    if (errand) look = null;
    let turn = Math.sin(this.t * 0.35) * 0.25;
    if (look) { let a = Math.atan2(look.x - this.x, look.z - this.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.7) turn = Math.max(-0.95, Math.min(0.95, a)); }
    this.head.rotation.y += (turn - this.head.rotation.y) * (1 - Math.exp(-dt * 5));
    this.head.position.y = 1.42 + breath * 0.006; this.body.scaling.x = 1 + breath * 0.006;
    // il fabbro batte, gli altri si muovono appena; la cassa del Magazzino resta ferma tra le mani
    const beat = this.id === 'smith' ? -(Math.max(0, Math.sin(this.t * 2.6)) ** 2) * 0.55 : this.id === 'warehouse' ? 0 : breath * 0.03;
    this.armR.rotation.x = l.arms[0] + beat; this.armL.rotation.x = l.arms[1] - (this.id === 'warehouse' ? 0 : breath * 0.03);
    if (walk) this.armL.rotation.x = sw * 0.5; else if (act) this.armL.rotation.x = this.armR.rotation.x = -1.2 + Math.sin(this.t * 9) * 0.25;
  }
  hide(): void { this.root.setEnabled(false); }
}
export const KEEPERS = Object.keys(LOOKS) as KeeperId[];
