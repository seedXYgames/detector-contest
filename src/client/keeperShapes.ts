// Aspetto dei venditori e delle altre persone del villaggio, scolpito come quello dei cercatori ma con vestiti e attrezzi propri.
import type { KeeperId } from '../shared/world';
import { Clay, Soft, Stuff } from './clay';
import { mixHex, type V3 } from './geo';
import { drawFace, lids, type FaceLook } from './people';

const GOLD = 0xe0b64a, INK = 0x24343a, LEATHER = 0x6b4327, STEEL = 0xb9c4c6, CREAM = 0xf3e6c8;

export interface Look {
  name: string; scale: number; skin: number; hair: number; top: number; legs: number; girth: number;
  /** braccio destro e sinistro: rotazione a riposo */ arms: [number, number];
  /** tratti del viso, come quelli dei giocatori */ face: Partial<FaceLook>;
  body(g: Soft): void; head(g: Soft): void; /** ciò che tiene nella destra, attorno alla mano */ hold?(g: Soft): void;
}
const apron = (g: Soft, c: number, girth: number): void => {
  g.of(Stuff.Leather).push().sc(girth, 1, girth); g.frustum(0, 0.205, 0.45, 0.4, 0.03, 0.98, 0.34, 0.03, c); g.frustum(0, 0.2, 0.98, 0.34, 0.03, 1.3, 0.22, 0.03, c); g.box(0, 0.74, 0.225, 0.24, 0.13, 0.02, mixHex(c, 0, 0.25));
  g.cyl(0, 0.98, 0, 0.222, 0.222, 0.045, mixHex(c, 0, 0.35)); for (const s of [-1, 1]) g.beam([s * 0.1, 1.29, 0.2], [s * 0.1, 1.4, 0.02], 0.03, mixHex(c, 0, 0.35)); g.pop();
};

/** Gli abitanti con un modello proprio: i gestori e chi va a zonzo. */
export type FolkId = KeeperId | 'drunk';
export const LOOKS: Record<FolkId, Look> = {
  // emporio: baffoni, bombetta con lente e catalogo di piastre appese addosso
  tools: { name: 'Ottone', scale: 1.02, skin: 0xe8b48c, hair: 0x8d8b86, top: 0x2f7f86, legs: 0x3b3a44, girth: 1.18, arms: [-1.15, -0.25], face: { beard: 2, cut: 0, nose: 0, hat: true, line: 0.375 },
    body(g) { g.of(Stuff.Cloth); apron(g, 0xb5642d, 1.18); for (let i = 0; i < 3; i++) g.beam([-0.08 + i * 0.08, 0.8, 0.29], [-0.08 + i * 0.08, 0.92, 0.29], 0.022, [STEEL, GOLD, 0xd9312e][i]); },
    head(g) { g.of(Stuff.Cloth).cyl(0, 0.36, 0, 0.29, 0.29, 0.03, INK); g.sphere(0, 0.38, 0, 0.215, 0.18, 0.215, INK, 14, 8); g.cyl(0, 0.395, 0, 0.222, 0.218, 0.05, 0xb5642d); g.push().tr(0.1, 0.44, 0.2).rx(-0.35); g.ring(0, 0, 0, 0.055, 0.02, GOLD, 14); g.cyl(0, 0, 0, 0.045, 0.045, 0.012, 0x9fe0c8, 'z'); g.pop(); },
    hold(g) { g.of(Stuff.Metal); g.push().tr(0, 0.12, 0.06).rx(-0.2); g.ring(0, 0, 0, 0.13, 0.03, INK, 16); g.box(0, 0, 0, 0.25, 0.03, 0.018, 0xd9812e); g.box(0, 0, 0, 0.03, 0.25, 0.018, 0xd9812e); g.pop(); } },
  // sartoria: chignon altissimo con spilloni, metro al collo
  wear: { name: 'Taffetà', scale: 1, skin: 0xd9a077, hair: 0x7a2432, top: 0xb5533a, legs: 0x4a2a4c, girth: 0.88, arms: [-1.2, -0.35], face: { woman: true, cut: 5, specs: 1, nose: 1 },
    body(g) { g.of(Stuff.Cloth); g.frustum(0, 0, 0.12, 0.56, 0.5, 0.86, 0.32, 0.28, 0x4a2a4c); g.cyl(0, 0.9, 0, 0.19, 0.18, 0.08, GOLD); for (const s of [-1, 1]) { g.beam([s * 0.1, 1.4, 0.04], [s * 0.11, 1.3, 0.2], 0.036, 0xf2d64a, 0.016); g.beam([s * 0.11, 1.3, 0.2], [s * 0.1, 0.98 + s * 0.08, 0.21], 0.036, 0xf2d64a, 0.016); for (let i = 0; i < 5; i++) g.box(s * 0.106, 1.25 - i * 0.05, 0.215, 0.026, 0.006, 0.01, INK); } g.sphere(0, 1.36, 0.05, 0.15, 0.05, 0.14, CREAM, 12, 6); },
    head(g) { g.of(Stuff.Hair).sphere(0, 0.52, -0.05, 0.14, 0.13, 0.14, 0x7a2432, 12, 8); g.sphere(0, 0.67, -0.05, 0.085, 0.08, 0.085, 0x93303f, 10, 7).of(Stuff.Metal); for (const s of [-1, 1]) { g.beam([s * 0.2, 0.62, 0], [-s * 0.1, 0.46, 0], 0.014, STEEL); g.sphere(s * 0.2, 0.62, 0, 0.026, 0.026, 0.026, s > 0 ? GOLD : 0x2f7f86, 6, 5); g.sphere(s * 0.205, 0.12, 0.02, 0.022, 0.035, 0.022, GOLD, 6, 5); } },
    hold(g) { g.of(Stuff.Metal); for (const s of [-1, 1]) { g.beam([s * 0.025, 0, 0.03], [-s * 0.03, 0.02, 0.2], 0.016, STEEL); g.push().tr(s * 0.04, 0, 0); g.ring(0, 0, 0, 0.028, 0.012, 0xb5533a, 10); g.pop(); } } },
  // officina: colosso calvo, barba rossa, maschera da saldatore alzata e martello
  smith: { name: 'Bullone', scale: 1.12, skin: 0xd59a72, hair: 0xb8481f, top: 0x5b6468, legs: 0x3a3f47, girth: 1.36, arms: [-0.95, -0.15], face: { beard: 5, cut: 6, nose: 2, build: 2, hat: true },
    body(g) { g.of(Stuff.Cloth); apron(g, LEATHER, 1.36); g.box(0.24, 0.93, 0.2, 0.07, 0.16, 0.05, INK); g.beam([0.24, 1, 0.23], [0.24, 1.12, 0.23], 0.03, STEEL); },
    head(g) { g.of(Stuff.Leather).cyl(0, 0.33, 0, 0.222, 0.215, 0.035, INK); g.push().tr(0, 0.45, 0.1).rx(-1); g.of(Stuff.Metal).box(0, 0, 0, 0.32, 0.24, 0.05, 0x3c4a50).of(Stuff.Gloss); g.box(0, 0.01, 0.03, 0.2, 0.07, 0.02, 0x58d6a0); g.pop(); },
    hold(g) { g.of(Stuff.Metal); g.beam([0, -0.12, 0.02], [0, 0.34, 0.02], 0.036, 0x92613c); g.box(0, 0.36, 0.02, 0.1, 0.11, 0.26, STEEL); g.box(0, 0.36, 0.15, 0.12, 0.13, 0.03, 0x7d8a8c); } },
  // Club: Chiavistello, fratello di Catenaccio. Stessa stazza, stessa barba e stesso elmo di famiglia, ma d'ottone e col pennacchio; porta le chiavi della sede
  club: { name: 'Chiavistello', scale: 1.07, skin: 0xb9a08c, hair: 0xb98a5a, top: 0x5a3d6b, legs: 0x2c2436, girth: 1.12, arms: [-1.2, -0.2], face: { beard: 4, cut: 0, nose: 1, hat: true },
    body(g) { g.of(Stuff.Cloth); g.frustum(0, -0.03, 0.06, 0.62, 0.52, 1.36, 0.42, 0.34, 0x4b3259); g.box(0, 0.7, 0.225, 0.15, 1.1, 0.03, 0xd9a93c); g.box(0, 0.7, 0.236, 0.09, 1.04, 0.02, 0x4b3259); g.cyl(0, 0.92, 0, 0.27, 0.27, 0.06, LEATHER); g.of(Stuff.Metal).cyl(0, 0.92, 0.265, 0.05, 0.05, 0.03, GOLD, 'z'); for (const s of [-1, 1]) { g.sphere(s * 0.27, 1.34, 0, 0.13, 0.09, 0.14, 0xc08a3e, 12, 7); for (let i = 0; i < 5; i++) g.box(s * 0.385, 1.28, -0.06 + i * 0.03, 0.012, 0.07, 0.014, GOLD); }
      // medaglione del Club
      g.cyl(0, 1.16, 0.225, 0.062, 0.062, 0.02, GOLD, 'z'); g.cyl(0, 1.16, 0.238, 0.04, 0.04, 0.012, 0x7a2432, 'z'); for (const s of [-1, 1]) g.beam([s * 0.045, 1.2, 0.222], [s * 0.13, 1.37, 0.13], 0.018, GOLD); },
    head(g) { const BRASS = 0xc99a46; g.of(Stuff.Metal).sphere(0, 0.29, -0.01, 0.24, 0.2, 0.235, BRASS, 14, 9); g.box(0, 0.24, 0.225, 0.035, 0.16, 0.03, BRASS); g.cyl(0, 0.3, 0, 0.246, 0.246, 0.035, STEEL);
      // cresta di piume viola, da fronte a nuca
      g.beam([0, 0.49, 0.1], [0, 0.49, -0.14], 0.03, STEEL); g.of(Stuff.Cloth); for (let i = 0; i < 7; i++) { const a = -0.5 + i * 0.3; g.sphere(0, 0.46 + Math.cos(a) * 0.12, -0.02 - Math.sin(a) * 0.2, 0.032, 0.085, 0.05, i % 2 ? 0x7c5294 : 0x5a3d6b, 10, 7); } },
    hold(g) { g.of(Stuff.Metal); g.push().tr(0, -0.1, 0.02); g.ring(0, 0, 0, 0.09, 0.014, STEEL, 18); for (const [i, c] of [GOLD, STEEL, 0xc08a3e].entries()) { const x = (i - 1) * 0.05, y = -0.09 - (i === 1 ? 0.012 : 0); g.ring(x, y - 0.03, 0, 0.024, 0.01, c, 10); g.box(x, y - 0.13, 0, 0.014, 0.15, 0.014, c); g.box(x + 0.02, y - 0.19, 0, 0.034, 0.014, 0.012, c); g.box(x + 0.017, y - 0.165, 0, 0.026, 0.012, 0.012, c); } g.pop(); } },
  // posteggio: Marmitta, ex pilota, casco di cuoio con gli occhialoni, sciarpa e volante in mano
  caddy: { name: 'Marmitta', scale: 1.02, skin: 0xd8a07a, hair: 0x4a3326, top: 0xc98a2e, legs: 0x3b4a58, girth: 1.06, arms: [-1.25, -0.25], face: { beard: 2, cut: 0, nose: 2, hat: true, line: 0.35 },
    body(g) { g.of(Stuff.Cloth).lathe([[0.1, 1.36], [0.16, 1.365], [0.172, 1.4], [0.145, 1.435], [0.1, 1.44]], 0xb5333a); g.beam([-0.07, 1.37, 0.165], [-0.13, 1.1, 0.24], 0.075, 0xb5333a, 0.022);
      // bande da corsa e cintura con gli attrezzi
      for (const x of [0.06, 0.1]) g.beam([x, 1.3, 0.195], [x, 0.94, 0.222], 0.022, CREAM, 0.012); g.of(Stuff.Leather).cyl(0, 0.9, 0, 0.228, 0.228, 0.05, LEATHER); g.of(Stuff.Metal).box(0, 0.9, 0.226, 0.06, 0.045, 0.02, GOLD); g.beam([0.2, 0.92, 0.13], [0.21, 0.72, 0.15], 0.022, STEEL); g.box(0.211, 0.71, 0.15, 0.05, 0.035, 0.02, STEEL); },
    head(g) { g.of(Stuff.Leather).sphere(0, 0.29, -0.015, 0.236, 0.185, 0.232, 0x6b4327, 16, 10); for (const s of [-1, 1]) g.sphere(s * 0.215, 0.12, -0.01, 0.04, 0.1, 0.075, 0x5a3820, 10, 7);
      // occhialoni alzati sulla fronte
      g.cyl(0, 0.33, 0, 0.234, 0.24, 0.035, INK); for (const s of [-1, 1]) { g.push().tr(s * 0.078, 0.335, 0.222).rx(-0.3); g.of(Stuff.Metal).cyl(0, 0, 0, 0.068, 0.068, 0.045, GOLD, 'z'); g.of(Stuff.Gloss).cyl(0, 0, 0.018, 0.054, 0.054, 0.02, 0x7fc4d0, 'z'); g.pop(); } },
    hold(g) { g.of(Stuff.Leather).push().tr(0, 0.13, 0.05).rx(-0.25); g.ring(0, 0, 0, 0.135, 0.028, INK, 22); g.of(Stuff.Metal); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; g.beam([0, 0, 0], [Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0], 0.022, STEEL, 0.012); } g.cyl(0, 0, 0, 0.035, 0.035, 0.026, 0xb5333a, 'z'); g.pop(); } },
  // Dungeon: Catenaccio, guardiano incappucciato con elmo e lanterna
  dungeon: { name: 'Catenaccio', scale: 1.1, skin: 0xb9a08c, hair: 0xd8d8d2, top: 0x3a3540, legs: 0x26232b, girth: 1.12, arms: [-1.35, -0.1], face: { beard: 5, cut: 0, nose: 1, hat: true },
    body(g) { g.of(Stuff.Cloth); g.frustum(0, -0.03, 0.06, 0.66, 0.54, 1.36, 0.42, 0.34, 0x3a3540); g.box(0, 0.7, 0.225, 0.13, 1.1, 0.03, 0x6e2b34); g.cyl(0, 0.92, 0, 0.27, 0.27, 0.06, LEATHER); g.cyl(0, 0.92, 0.265, 0.05, 0.05, 0.03, GOLD, 'z'); for (const s of [-1, 1]) g.sphere(s * 0.27, 1.34, 0, 0.13, 0.09, 0.14, STEEL, 12, 7); g.push().tr(-0.2, 0.8, 0.22); g.ring(0, 0, 0, 0.05, 0.014, GOLD, 12); g.pop(); for (let i = 0; i < 3; i++) g.box(-0.23 + i * 0.03, 0.7, 0.24, 0.014, 0.12, 0.012, GOLD); },
    head(g) { g.of(Stuff.Metal).sphere(0, 0.29, -0.01, 0.24, 0.2, 0.235, STEEL, 14, 9); g.box(0, 0.24, 0.225, 0.035, 0.16, 0.03, STEEL); g.cyl(0, 0.3, 0, 0.246, 0.246, 0.035, GOLD); g.cyl(0, 0.52, 0, 0.03, 0.012, 0.12, GOLD); for (const s of [-1, 1]) g.beam([s * 0.22, 0.36, 0], [s * 0.36, 0.52, 0.02], 0.05, CREAM); },
    hold(g) { g.of(Stuff.Metal); g.beam([0, 0, 0], [0, -0.09, 0], 0.014, INK); g.cyl(0, -0.11, 0, 0.075, 0.03, 0.04, INK); g.cyl(0, -0.21, 0, 0.06, 0.06, 0.16, 0xffc860); g.cyl(0, -0.3, 0, 0.075, 0.075, 0.025, INK); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; g.box(Math.cos(a) * 0.066, -0.21, Math.sin(a) * 0.066, 0.012, 0.17, 0.012, INK); } } },
  // Magazzino: facchino in salopette, coppola, matita e mazzo di chiavi
  warehouse: { name: 'Baule', scale: 1.06, skin: 0xc98d63, hair: 0x3a2a20, top: 0xd8c08a, legs: 0x31597a, girth: 1.25, arms: [-1.25, -1.25], face: { beard: 4, cut: 0, nose: 0, build: 2, hat: true },
    body(g) { g.of(Stuff.Cloth); g.push().sc(1.25, 1, 1.2); g.frustum(0, 0.185, 0.8, 0.36, 0.05, 1.24, 0.26, 0.04, 0x31597a); g.pop(); for (const s of [-1, 1]) { g.beam([s * 0.13, 1.23, 0.24], [s * 0.15, 1.4, 0], 0.05, 0x31597a, 0.02); g.sphere(s * 0.13, 1.2, 0.25, 0.022, 0.022, 0.014, GOLD, 8, 5); } g.push().tr(0.27, 0.82, 0.16); g.ring(0, 0, 0, 0.075, 0.016, GOLD, 14); g.pop(); for (let i = 0; i < 4; i++) g.box(0.22 + i * 0.033, 0.69, 0.15, 0.015, 0.12, 0.012, i % 2 ? STEEL : GOLD);
      // cassa tra le braccia
      g.box(0, 1.0, 0.46, 0.5, 0.32, 0.34, 0x9a6a3c); for (const s of [-1, 1]) g.box(s * 0.21, 1.0, 0.46, 0.05, 0.34, 0.36, LEATHER); g.box(0, 1.02, 0.635, 0.16, 0.09, 0.01, CREAM); },
    head(g) { g.of(Stuff.Cloth).sphere(0, 0.36, 0.01, 0.27, 0.085, 0.27, 0x6e5a46, 14, 7); g.sphere(0, 0.32, 0.2, 0.17, 0.02, 0.12, 0x574636, 12, 5); g.beam([0.22, 0.27, 0.12], [0.23, 0.29, -0.1], 0.02, 0xf0b840); } },
  // Hall of Fame: curatore coi capelli bianchi, monocolo, papillon e bastone
  museum: { name: 'Professor Teca', scale: 1.05, skin: 0xf0c8a4, hair: 0xf1efe8, top: 0x442f52, legs: 0x2d2836, girth: 0.95, arms: [-0.75, -0.2], face: { beard: 2, cut: 6, nose: 1 },
    body(g) { g.of(Stuff.Cloth); for (const s of [-1, 1]) g.frustum(s * 0.1, -0.11, 0.35, 0.18, 0.05, 0.98, 0.18, 0.14, 0x442f52); g.frustum(0, 0.168, 0.86, 0.2, 0.05, 1.33, 0.15, 0.05, CREAM); for (const s of [-1, 1]) { g.tri([0, 1.33, 0.215], [s * 0.095, 1.38, 0.215], [s * 0.095, 1.28, 0.215], 0xb5333a, [0, 0, 1]); g.beam([s * 0.13, 1.34, 0.15], [s * 0.07, 0.95, 0.205], 0.045, 0x5e4470, 0.02); } g.beam([-0.02, 1.02, 0.21], [0.13, 0.96, 0.2], 0.012, GOLD); g.sphere(0.13, 0.95, 0.205, 0.028, 0.028, 0.012, GOLD, 8, 5); },
    head(g) { g.of(Stuff.Hair); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.sphere(s * (0.2 + (i % 2) * 0.05), 0.34 - i * 0.065, -0.05 - i * 0.02, 0.085, 0.075, 0.09, 0xf1efe8, 8, 6); g.sphere(0, 0.3, -0.13, 0.19, 0.17, 0.13, 0xf1efe8, 10, 7); g.of(Stuff.Metal).push().tr(0.08, 0.217, 0.258); g.ring(0, 0, 0, 0.056, 0.014, GOLD, 16); g.pop(); g.beam([0.13, 0.22, 0.2], [0.17, -0.02, 0.1], 0.009, GOLD); },
    hold(g) { g.of(Stuff.Metal); g.beam([0, 0.1, 0.03], [0, -0.78, 0.03], 0.028, 0x3a2418); g.sphere(0, 0.12, 0.03, 0.045, 0.045, 0.045, GOLD, 10, 7); } },
  // per il villaggio: l'ubriacone, naso rosso, cappello ammaccato, sciarpa, toppe e bottiglia
  drunk: { name: 'Fiasco', scale: 1, skin: 0xe2a07c, hair: 0x7c7268, top: 0x5f6a45, legs: 0x4d4238, girth: 1.14, arms: [-1, -0.3], face: { beard: 5, cut: 0, nose: 2, hat: true, line: 0.35 },
    body(g) { g.of(Stuff.Cloth); g.push().sc(1.14, 1, 1.1); for (const s of [-1, 1]) g.beam([s * 0.09, 1.34, 0.17], [s * 0.05, 0.92, 0.215], 0.05, 0x4c5537, 0.018); g.pop(); g.lathe([[0.1, 1.36], [0.165, 1.365], [0.178, 1.4], [0.15, 1.435], [0.1, 1.44]], 0xa8402f); g.beam([0.07, 1.37, 0.17], [0.12, 1.08, 0.255], 0.075, 0xa8402f, 0.022); g.beam([0.112, 1.14, 0.245], [0.118, 1.11, 0.25], 0.08, 0xe0c070, 0.026);
      g.box(-0.15, 1.08, 0.2, 0.1, 0.095, 0.018, 0x8a5a35); g.box(0.17, 0.9, 0.18, 0.09, 0.08, 0.02, 0x3f5a68); g.cyl(0, 0.9, 0, 0.24, 0.24, 0.028, 0x9a7a48); },
    head(g) { g.of(Stuff.Skin).sphere(0, 0.168, 0.262, 0.052, 0.046, 0.044, 0xd0523f, 12, 8); for (const s of [-1, 1]) g.sphere(s * 0.125, 0.135, 0.178, 0.042, 0.032, 0.02, 0xd9745a, 10, 6);
      g.of(Stuff.Cloth).push().tr(0.015, 0.37, -0.01).rz(-0.13).rx(-0.08); g.cyl(0, 0, 0, 0.325, 0.31, 0.022, 0x5b4632); g.cyl(0, 0.095, 0, 0.185, 0.222, 0.18, 0x6a523a); g.sphere(-0.03, 0.185, 0.01, 0.165, 0.045, 0.16, 0x5f4933, 12, 6); g.cyl(0, 0.03, 0, 0.227, 0.227, 0.045, 0x33281e); g.box(0.1, 0.12, 0.17, 0.07, 0.06, 0.02, 0xa8703f); g.pop(); },
    hold(g) { g.of(Stuff.Gloss); g.cyl(0, 0.0, 0.03, 0.05, 0.052, 0.2, 0x2f6a3c); g.cyl(0, 0.125, 0.03, 0.02, 0.05, 0.05, 0x2f6a3c); g.cyl(0, 0.19, 0.03, 0.018, 0.02, 0.09, 0x2f6a3c); g.cyl(0, 0.232, 0.03, 0.024, 0.024, 0.018, 0x24522e); g.of(Stuff.Cloth).cyl(0, -0.045, 0.03, 0.054, 0.054, 0.08, CREAM); } },
};

export type KeeperPart = 'body' | 'head' | 'lids' | 'armR' | 'armL' | 'legR' | 'legL' | 'shinR' | 'shinL' | 'foreR' | 'foreL';
export const KEEPER_PARTS: KeeperPart[] = ['body', 'head', 'lids', 'armR', 'armL', 'legR', 'legL'];
/** Chi si muove davvero ha anche ginocchia e gomiti. */
export const WALKER_PARTS: KeeperPart[] = [...KEEPER_PARTS, 'shinR', 'shinL', 'foreR', 'foreL'];
/** Ginocchio sotto l'anca; gomito rispetto alla spalla, in fuori e in basso. */
export const KNEE_AT = -0.36, ELBOW = [0.05, -0.27] as const;

export function sculptKeeper(id: FolkId, part: KeeperPart, low: boolean): Soft {
  const l = LOOKS[id], w = l.girth, g = new Soft(3, low), s = part.endsWith('L') ? -1 : 1, dark = mixHex(l.legs, 0, 0.3);
  const face: FaceLook = { skin: l.skin, hair: l.hair, cut: 0, beard: 0, nose: 0, specs: 0, woman: false, build: 1, line: 0.345, ...l.face };
  if (part === 'head' || part === 'lids') {
    g.push().sc(0.92, 0.95, 0.93);
    if (part === 'lids') { const e = lids(face, low); e.pos.forEach((v, i) => { e.pos[i] = v * [0.92, 0.95, 0.93][i % 3]; }); return e; }
    drawFace(g, face); g.pop(); l.head(g); return g.shade();
  }
  const joints = id === 'drunk';
  if (joints && (part === 'legL' || part === 'legR')) return g.of(Stuff.Denim).clay(new Clay().cap([0, 0, 0], [0, KNEE_AT, 0], 0.112 * w, 0.094 * w), l.legs, 0.017).shade();
  if (part === 'legL' || part === 'legR' || part === 'shinL' || part === 'shinR') {
    if (joints) g.push().tr(0, -KNEE_AT, 0);
    g.of(Stuff.Denim).clay(new Clay().cap([0, joints ? KNEE_AT : 0, 0], [0, -0.68, 0], (joints ? 0.094 : 0.112) * w, 0.082 * w).warp((x, y, z) => { const k = Math.max(0, 1 - Math.abs(y + 0.62) / 0.14); return 0.006 * k * Math.sin(y * 90 + 2 * Math.sin(Math.atan2(x, z) * 2)); }), l.legs, 0.017);
    const shoe = new Clay().ell(s * 0.005, -0.765, 0.05, 0.095, 0.075, 0.165).cap([0, -0.68, 0], [0, -0.76, 0], 0.08, 0.085, 0.04).above(-0.82);
    g.of(Stuff.Leather).clay(shoe, dark, 0.0135).clay(new Clay().ell(s * 0.005, -0.8, 0.052, 0.102, 0.09, 0.174).above(-0.84).below(-0.808), 0x1d1a18, 0.0125);
    if (joints) g.pop();
    return g.shade();
  }
  if (part === 'body') {
    const fold = (x: number, y: number, z: number): number => 0.005 * Math.max(0, 1 - Math.abs(y - 0.97) / 0.12) * Math.sin(y * 74 + 2 * Math.sin(Math.atan2(x, z) * 2));
    g.push().sc(w, 1, w);
    g.of(Stuff.Denim).clay(new Clay().ell(0, 0.86, 0, 0.2, 0.14, 0.17).below(0.9), l.legs, 0.0155);
    g.of(Stuff.Cloth).clay(new Clay().ell(0, 1.0, 0, 0.207, 0.19, 0.2).ell(0, 1.2, 0, 0.2, 0.17, 0.185, 0.06).cap([-0.15, 1.3, 0], [0.15, 1.3, 0], 0.085, 0.085, 0.06).above(0.87, 0.012).warp(fold), l.top, 0.0155);
    g.pop();
    g.of(Stuff.Skin).cyl(0, 1.41, 0, 0.078, 0.074, 0.14, l.skin).of(Stuff.Cloth).lathe([[0.1, 1.375], [0.118, 1.38], [0.112, 1.42], [0.096, 1.425]], mixHex(l.top, 0xffffff, 0.2));
    l.body(g); return g.shade();
  }
  if (joints && part.startsWith('arm')) return g.of(Stuff.Cloth).clay(new Clay().ell(0, 0, 0, 0.1, 0.1, 0.1).cap([0, 0, 0], [s * ELBOW[0], ELBOW[1], 0], 0.085, 0.075, 0.04).warp((x, y, z) => 0.0042 * Math.sin(y * 78 + 2 * Math.sin(Math.atan2(x, z) * 2))), l.top, 0.0145).shade();
  if (joints) g.push().tr(-s * ELBOW[0], -ELBOW[1], 0);
  const bare = id === 'smith', sleeve = (joints ? new Clay().cap([s * ELBOW[0], ELBOW[1], 0], [s * 0.022, -0.46, 0.062], 0.075, 0.062) : new Clay().ell(0, 0, 0, 0.1, 0.1, 0.1).path(bare ? [[0, 0, 0], [s * 0.032, -0.17, 0]] : [[0, 0, 0], [s * 0.05, -0.27, 0], [s * 0.022, -0.46, 0.062]], bare ? 0.098 : 0.085, bare ? 0.092 : 0.062, 0.04)).warp((x, y, z) => 0.0042 * Math.sin(y * 78 + 2 * Math.sin(Math.atan2(x, z) * 2)));
  if (bare) g.of(Stuff.Skin).clay(new Clay().path([[s * 0.02, -0.1, 0], [s * 0.05, -0.27, 0], [s * 0.02, -0.5, 0.075]], 0.08, 0.052, 0.05).ell(s * 0.04, -0.33, 0.03, 0.07, 0.1, 0.068, 0.05), l.skin, 0.0135);
  g.of(Stuff.Cloth).clay(sleeve, l.top, 0.0145);
  // il polso, poi la mano chiusa: l'attrezzo si disegna dritto, compensando l'inclinazione del braccio
  if (!bare) g.push().tr(s * 0.02, -0.468, 0.066).rx(-0.33).lathe([[0.05, -0.024], [0.07, -0.02], [0.074, 0], [0.07, 0.02], [0.05, 0.022]], mixHex(l.top, 0xffffff, 0.24)).pop();
  g.push().tr(s * 0.015, -0.545, 0.09).rx(-l.arms[s > 0 ? 0 : 1]);
  const h = new Clay().ell(0, 0, -0.012, 0.05, 0.052, 0.042);
  for (let i = 0; i < 4; i++) { const y = 0.036 - i * 0.024, r = i === 3 ? 0.0135 : 0.0155, pts: V3[] = [[s * 0.036, y, -0.014], [s * 0.046, y, 0.02], [s * 0.022, y - 0.002, 0.046], [-s * 0.012, y - 0.002, 0.046], [-s * 0.03, y, 0.026]]; h.path(pts, r, r * 0.92, 0.005); }
  h.path([[-s * 0.034, 0.02, -0.014], [-s * 0.05, 0.036, 0.018], [-s * 0.028, 0.046, 0.044]], 0.02, 0.016, 0.012);
  g.of(Stuff.Skin).clay(h, l.skin, 0.0085);
  if (l.hold && s > 0) l.hold(g);
  g.pop();
  if (joints) g.pop();
  return g.shade();
}
