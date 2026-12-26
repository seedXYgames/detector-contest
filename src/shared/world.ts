// Mappa del mese: funzione pura del seme. Il villaggio al centro è sempre identico.
// Il browser riceve il seme della geografia; la distribuzione dei reperti resta sul server.
import { clamp, fbm2, lerp, Rng, smoothstep, valueNoise2 } from './rng';

export const GENERATOR_VERSION = 3;
/** Metà lato dell'area esplorabile e della griglia da 1 m (multiplo di 32). */
export interface Size { half: number; grid: number }
export const MONTH_SIZE: Size = { half: 933, grid: 960 };
/** Arene del Dungeon: più piccole, senza villaggio. */
export const ARENA_SIZES = { duel: { half: 40, grid: 64 }, team: { half: 59, grid: 64 } } satisfies Record<string, Size>;
export type ArenaSize = keyof typeof ARENA_SIZES;
export const VILLAGE_R = 25;

export interface Vec2 { x: number; z: number }
export interface Box { x0: number; x1: number; z0: number; z1: number }
export interface Tree { x: number; z: number; s: number; variant: number; rot: number }
export interface Pond { x: number; z: number; r: number; level: number }
export interface Stream { /** dalla sorgente alla foce: livello dell'acqua e mezza larghezza */ pts: { x: number; z: number; level: number; w: number }[] }
/** Passerella: `rot` è la direzione di marcia, `half` la mezza lunghezza. */
export interface Bridge { x: number; z: number; rot: number; half: number; y: number }
export type SiteKind = 'cabin' | 'camp' | 'picnic';
/** Baita, campeggio o area picnic; `turn` = quarti di giro. */
export interface Site { kind: SiteKind; x: number; z: number; turn: 0 | 1 | 2 | 3; y: number }

// ---------------------------------------------------------------- villaggio (fisso)

export const SPAWN: Vec2 = { x: 0, z: -6.4 };
export const STATION: Box = { x0: -9, x1: 9, z0: 8, z1: 18 };
export const DUNGEON: Box = { x0: -21, x1: -14, z0: -9, z1: -3 };
/** Magazzino a sinistra, Hall of Fame a destra: edifici in cui si entra, con la porta verso la piazza (+z). */
export const WAREHOUSE: Box = { x0: -11.5, x1: -4.5, z0: -21.5, z1: -15.5 };
export const MUSEUM: Box = { x0: 5, x1: 17.5, z0: -25.5, z1: -10.5 };
/** Ala della season in corso: attaccata al fianco destro della Hall of Fame, con una porta sulla piazza e un arco verso la sala del passato. */
export const WING: Box = { x0: 17.5, x1: 26, z0: -19, z1: -7 };
export const ARCH = { z: -11.85, half: 0.95, h: 2.9 };
export const HALLS = [WAREHOUSE, MUSEUM, WING];
/** Distanza dalle due sale della Hall of Fame, 0 sotto il loro tetto. */
export const hallGap = (x: number, z: number): number => Math.min(...[MUSEUM, WING].map((b) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1))));
const PEDESTRIAN_BUILDINGS = [STATION, ...HALLS];
/** Monumento al centro della piazza, con il pozzo di fianco. */
export const MONUMENT = { x: 0, z: 0, r: 1.62 };
export const WELL = { x: -6.7, z: -0.7, r: 0.92 };
/** Tombini della piazza e del piazzale del magazzino: [x, z, rotazione]. */
export const MANHOLES: [number, number, number][] = [[0, -8.8, 0], [-9, 3.4, 0.7], [8.7, -1.4, 2.1], [-8, -11.4, 1.3]];
/** Posteggio dei caddy: contro il fianco sinistro della stazione, per chi ne esce. */
export const PARKING = { x: 11.1, rows: [9.7, 11.9, 14.1, 16.3] };
/** Tettoia sopra le piazzole e il chiosco di chi affitta e vende i caddy. */
export const CANOPY: Box = { x0: 9.85, x1: 13.8, z0: 6.2, z1: 17.8 };
export const CANOPY_POSTS: [number, number][] = [6.5, 8.6, 13, 17.4].flatMap((z): [number, number][] => [[9.95, z], [13.4, z]]);
export const KIOSK: Box = { x0: 11.15, x1: 11.9, z0: 6.55, z1: 8.15 };
/** Davanti al banco del chiosco: si affitta e si compra solo parlando con chi ci sta dietro. */
export const atKiosk = (p: Vec2, slack = 0): boolean => Math.hypot(p.x - KIOSK.x1, p.z - (KIOSK.z0 + KIOSK.z1) / 2) < 2 + slack;
export type PlaceId = 'warehouse' | 'museum' | 'tools' | 'smith' | 'wear' | 'club' | 'ledger' | 'dungeon';
export const PLACES: Record<PlaceId, Vec2> = {
  warehouse: { x: -8, z: -18.2 },
  museum: { x: 11.25, z: -12.4 },
  tools: { x: -5.4, z: 14 },
  smith: { x: -7, z: 10 },
  wear: { x: 5.4, z: 14 },
  club: { x: 7, z: 10 },
  ledger: { x: 0, z: 16 },
  dungeon: { x: -13.2, z: -6 },
};
export type KeeperId = Exclude<PlaceId, 'ledger'> | 'caddy';
/** Chi sta dietro ai banconi e negli edifici, e da che parte guarda. */
export const KEEPER_AT: Record<KeeperId, Vec2 & { yaw: number }> = {
  tools: { x: -5.4, z: 16.45, yaw: Math.PI }, wear: { x: 5.4, z: 16.45, yaw: Math.PI }, club: { x: 7.6, z: 11.85, yaw: -2.35 }, smith: { x: -8.2, z: 11.75, yaw: Math.PI },
  dungeon: { x: -13.1, z: -3.9, yaw: 1.9 }, warehouse: { x: -5.6, z: -17.2, yaw: -1.21 }, museum: { x: 13.6, z: -11.9, yaw: -2.6 },
  caddy: { x: 10.62, z: 7.35, yaw: Math.PI / 2 },
};
export const PLACE_REACH = 2.4;
export function atPlace(p: PlaceId, pos: Vec2, tolerance = 0): boolean {
  const { x, z } = PLACES[p];
  if (p === 'warehouse' || p === 'museum') return (p === 'warehouse' ? [WAREHOUSE] : [MUSEUM, WING]).some((b) => pos.x > b.x0 + 0.25 && pos.x < b.x1 - 0.25 && pos.z > b.z0 + 0.25 && pos.z < b.z1 - 0.6);
  return Math.hypot(pos.x - x, pos.z - z) <= PLACE_REACH + tolerance;
}
/** Metà larghezza della porta di un edificio. */
export const doorOf = (b: Box): number => (b === MUSEUM ? 1.5 : b === WING ? 1.1 : 1.3);
export function hallWalls(b: Box): Box[] {
  const mid = (b.x0 + b.x1) / 2, d = doorOf(b);
  return [
    // l'ala usa il muro della sala grande e ci aggiunge solo il tratto che sporge verso la piazza
    b === WING ? { ...b, x1: b.x0 + 0.3, z0: MUSEUM.z1 } : { ...b, x1: b.x0 + 0.3 },
    ...(b === MUSEUM ? [{ ...b, x0: b.x1 - 0.3, z1: ARCH.z - ARCH.half }, { ...b, x0: b.x1 - 0.3, z0: ARCH.z + ARCH.half }] : [{ ...b, x0: b.x1 - 0.3 }]),
    { ...b, z1: b.z0 + 0.3 },
    { ...b, z0: b.z1 - 0.3, x1: mid - d }, { ...b, z0: b.z1 - 0.3, x0: mid + d },
  ];
}
/** Bancone del magazzino. */
export const STORE_DESK: Box = { x0: -10.4, x1: -5.6, z0: -21, z1: -20.1 };
/** Sala del passato: le teche delle season stanno sulla parete dell'arco fra `z0` e `z1`, sopra un unico zoccolo. */
export const SEASON_WALL = { z0: -23.9, z1: -13.3, depth: 0.95 };
/** Sala della season in corso: una teca per ogni pezzo unico del mese. */
export const UNIQUE_CASES: [number, number][] = [-10.2, -12.9, -15.6].flatMap((z): [number, number][] => [[20, z], [23.5, z]]);
/** Podio della season precedente, in fondo alla sala del passato. */
export const PODIUM = [{x:11.25,z:-23.2,h:1.04},{x:10.07,z:-23.2,h:0.74},{x:12.43,z:-23.2,h:0.52}];
/** Camino della stazione, contro il muro di sinistra. */
export const HEARTH = { x: -8.2, z: 13.35, half: 0.95 };
/** Salotto davanti al camino: tappeto ovale e lampada a stelo. */
export const LOUNGE = { x: -5.2, z: 12.75, rx: 1.75, rz: 1.3, lamp: [-3.25, 11.45] as Pair };
type Pair = [number, number];
/** Arredi della piazza, condivisi da disegno e ostacoli. Panchine: [x, z, rotazione]. */
export const LAMPS: [number, number][] = [[-5.4, 4.6], [5.4, 4.6], [-6.2, -4.4], [6.2, -4.4], [-12, -11.6], [2.6, -12.4], [-2.6, -12.4], [-11.6, 5.6], [11.6, 5.6]];
export const BENCHES: [number, number, number][] = [[-5.75, 7.2, 0], [5.75, 7.2, 0]];
export const PLANTERS: [number, number][] = [[-4.05, 7.4], [4.05, 7.4], [-8.2, 7.4], [8.2, 7.4]];
/** Colonne del portico della stazione e del frontone della Hall of Fame. */
export const PORCH: [number, number][] = [[-3, 6.5], [3, 6.5]];
export const COLUMNS: [number, number][] = [[6, -9.1], [8.9, -9.1], [13.6, -9.1], [16.5, -9.1]];
/** Torri del Dungeon: ai lati del portone. */
export const TOWERS: [number, number, number][] = [[-14.2, -9.5, 1.45], [-14.2, -2.5, 1.45]];
/** Salotto dei Club: tavolo tondo con le poltrone attorno e credenza dei trofei sotto le finestre. */
export const CLUB_TABLE = { x: 4.85, z: 10.9, r: 0.56 };
const CLUB_SHELF: Box = { x0: 5.3, x1: 6.36, z0: 8.3, z1: 8.78 };
export const TYRES = { x: 10.6, z: 8.27, r: 0.27 };
/** Aiuole: archi attorno al monumento, dal grado al grado. */
export const BEDS = { r: 5.05, half: 0.42, arcs: [[22, 68], [112, 158]] as [number, number][] };
/** Oggetti a terra del villaggio, tondi per gli ostacoli: [modello, x, z, rotazione, raggio, scala, punti lungo il lato]. */
export const FURNITURE: [string, number, number, number, number, number?, number[]?][] = [
  ['standing_chalkboard_01', 3.9, 6.2, 2.9, 0.36, 0.85],
  // magazzino, fuori e dentro
  ['wine_barrel_01', -11, -14.95, 0.4, 0.38], ['wine_barrel_01', -11.75, -14.6, 1.9, 0.38], ['hand_truck', -5, -14.95, 0.3, 0.32],
  ['steel_frame_shelves_01', -10.85, -18.2, 1.57, 0.35, 0.1, [-0.5, 0, 0.5]], ['wooden_military_crate', -5.35, -19, -1.57, 0.4], ['Barrel_01', -10.8, -16.4, 0, 0.3],
  // Hall of Fame
  ['potted_plant_02', 5.85, -24.6, 0, 0.35], ['potted_plant_02', 16.65, -24.6, 2, 0.35],
  // salotto dei Club e chiosco dei caddy
  ['ArmChair_01', CLUB_TABLE.x - 1.2, CLUB_TABLE.z, Math.PI / 2, 0.42, 0.88], ['ArmChair_01', CLUB_TABLE.x, CLUB_TABLE.z - 1.2, 0, 0.42, 0.88], ['ArmChair_01', CLUB_TABLE.x, CLUB_TABLE.z + 1.2, Math.PI, 0.42, 0.88], ['potted_plant_02', 3.3, 8.78, 0.6, 0.3, 0.85],
  ['metal_jerrycan', 10.1, 7.05, 1.57, 0.2], ['metal_jerrycan', 10.1, 7.55, 1.4, 0.2],
  // stazione
  ['wooden_bookshelf_worn', 8.36, 13.45, -1.57, 0.32, 0.95, [-0.35, 0.35]], ['spinning_wheel_01', 8.35, 16.75, 0.5, 0.35, 0.9], ['Rockingchair_01', -6.25, 11.85, -0.75, 0.42], ['Sofa_01', -3.6, 12.85, -1.57, 0.36, 1.1, [-0.5, 0, 0.5]], ['ArmChair_01', -4.85, 11.35, 0.12, 0.42, 0.92], ['CoffeeTable_01', -5.1, 12.85, 1.57, 0.36, 0.8, [-0.3, 0.3]],
  ['side_table_01', -3.78, 11.62, 0.2, 0.24], ['Ottoman_01', -6.2, 13.45, 0.5, 0.3, 0.75], ['potted_plant_02', -2.75, 11.5, 1, 0.3, 0.85], ['vintage_grandfather_clock_01', 2.45, 17.45, 3.14, 0.3],
];
const POSTS: { x: number; z: number; r: number }[] = [
  ...FURNITURE.flatMap(([, x, z, a, r, , row]) => (row ?? [0]).map((d) => ({ x: x + Math.cos(a) * d, z: z - Math.sin(a) * d, r }))),
  { x: LOUNGE.lamp[0], z: LOUNGE.lamp[1], r: 0.16 }, ...LAMPS.map(([x, z]) => ({ x, z, r: 0.17 })), ...PORCH.map(([x, z]) => ({ x, z, r: 0.22 })), ...COLUMNS.map(([x, z]) => ({ x, z, r: 0.42 })), ...TOWERS.map(([x, z, r]) => ({ x, z, r })), ...CANOPY_POSTS.map(([x, z]) => ({ x, z, r: 0.12 })), CLUB_TABLE, TYRES,
  ...PODIUM.map(({x,z})=>({x,z,r:0.46})),
  ...UNIQUE_CASES.map(([x, z]) => ({ x, z, r: 0.5 })),
  ...BEDS.arcs.flatMap(([a, b]) => Array.from({ length: 7 }, (_, i) => { const t = ((a + ((b - a) * i) / 6) * Math.PI) / 180; return { x: Math.cos(t) * BEDS.r, z: Math.sin(t) * BEDS.r, r: BEDS.half }; })),
  ...(['warehouse', 'museum', 'caddy'] as const).map((k) => ({ x: KEEPER_AT[k].x, z: KEEPER_AT[k].z, r: 0.32 })),
  ...BENCHES.flatMap(([x, z, a]) => [-0.5, 0, 0.5].map((d) => ({ x: x + Math.cos(a) * d, z: z - Math.sin(a) * d, r: 0.3 }))),
];
const WALL = 0.3;
/** Muri e banconi del villaggio. */
export const COLLIDERS: Box[] = [
  { x0: MUSEUM.x1 - 0.3 - SEASON_WALL.depth, x1: MUSEUM.x1, z0: SEASON_WALL.z0, z1: SEASON_WALL.z1 },
  { x0: STATION.x0, x1: STATION.x0 + WALL, z0: STATION.z0, z1: STATION.z1 },
  { x0: STATION.x1 - WALL, x1: STATION.x1, z0: STATION.z0, z1: STATION.z1 },
  { x0: STATION.x0, x1: STATION.x1, z0: STATION.z1 - WALL, z1: STATION.z1 },
  { x0: STATION.x0, x1: -2.6, z0: STATION.z0, z1: STATION.z0 + WALL },
  { x0: 2.6, x1: STATION.x1, z0: STATION.z0, z1: STATION.z0 + WALL },
  { x0: -8, x1: -2.8, z0: 15.1, z1: 15.9 }, // bancone strumenti
  { x0: 2.8, x1: 8, z0: 15.1, z1: 15.9 }, // bancone abiti
  { x0: -8.7, x1: -7.7, z0: 9, z1: 11.4 }, // officina
  { x0: 7.8, x1: 8.7, z0: 9, z1: 11.4 }, // angolo Club
  { x0: -1.6, x1: 1.6, z0: 16.72, z1: 17.7 }, // catalogo del mese
  { x0: -8.75, x1: HEARTH.x + 0.1, z0: HEARTH.z - HEARTH.half, z1: HEARTH.z + HEARTH.half }, // camino
  { x0: -9.75, x1: -9, z0: HEARTH.z - 0.75, z1: HEARTH.z + 0.75 }, // canna fumaria
  DUNGEON, STORE_DESK, KIOSK, CLUB_SHELF, ...HALLS.flatMap(hallWalls),
  ...PLANTERS.map(([x, z]) => ({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.25, z1: z + 0.25 })),
];
/** Uscite del villaggio da cui partono i sentieri. */
const GATES: Vec2[] = [{ x: 0, z: -24 }, { x: 24, z: 2 }, { x: -24, z: 4 }, { x: 14, z: 20 }];

// ---------------------------------------------------------------- mappa

/** Legno a terra: 0 tronco dritto, 1 tronco spezzato con i monconi, 2 ceppaia con le radici all'aria. `half` = mezza lunghezza dell'asse, `r` = raggio d'ingombro. */
export interface Log extends Vec2 { rot: number; kind: 0 | 1 | 2; s: number; thick: number; half: number; r: number }
/** Estremi dell'asse di un tronco. */
export const logEnds = (l: Log): [Vec2, Vec2] => {
  const c = Math.cos(l.rot) * l.half, s = Math.sin(l.rot) * l.half;
  return [{ x: l.x - c, z: l.z + s }, { x: l.x + c, z: l.z - s }];
};

export interface World extends Size {
  seed: number;
  /** lato della griglia: 2 * grid + 1 */
  n: number;
  arena: boolean;
  heights: Float32Array;
  /** distanza dal centro del sentiero più vicino, in ventesimi di metro (255 = lontano) */
  path: Uint8Array;
  /** distanza dalla riva in sedicesimi di metro: negativa = acqua */
  shore: Int8Array;
  paths: Vec2[][];
  ponds: Pond[];
  streams: Stream[];
  bridges: Bridge[];
  sites: Site[];
  trees: Tree[];
  rocks: Tree[];
  /** tronchi caduti e ceppaie: fermano chi cammina e i caddy, non la piastra né la pala */
  logs: Log[];
  colliders: Box[];
  /** celle da 1 m raggiungibili a piedi dal villaggio (o dalle zone di partenza) */
  walkable: Uint8Array;
}

export const BRIDGE_HALF_WIDTH = 0.95;
/** Zone di partenza delle due squadre: lati opposti, stesso terreno. */
export const arenaStart = (w: Size, side: 0 | 1, i = 0): Vec2 => {
  const s = side ? 1 : -1;
  return { x: s * ((i % 5) - 2) * 1.6, z: s * (w.half - 9) };
};

const cellOf = (w: Size, v: number): number => clamp(Math.round(v) + w.grid, 0, w.grid * 2);
const at = (w: World, x: number, z: number): number => cellOf(w, z) * w.n + cellOf(w, x);

const cache = new Map<string, World>();
/** Il mondo è immutabile: chiedere di nuovo lo stesso seme non lo ricalcola. */
function cached(kind: string, seed: number, make: () => World): World {
  const old = cache.get(kind);
  if (old?.seed === seed) return old;
  const w = make();
  cache.set(kind, w);
  return w;
}
export const generateWorld = (seed: number): World => cached('month', seed, () => build(seed, MONTH_SIZE, false));
export const generateArena = (seed: number, size: ArenaSize): World => cached(size, seed, () => build(seed, ARENA_SIZES[size], true));

/** Aggiorna un campo di distanze attorno a un segmento. */
function strokes(n: number, grid: number, a: Vec2, b: Vec2, reach: number, put: (k: number, d: number, t: number) => void): void {
  const x0 = clamp(Math.floor(Math.min(a.x, b.x) - reach) + grid, 0, n - 1), x1 = clamp(Math.ceil(Math.max(a.x, b.x) + reach) + grid, 0, n - 1);
  const z0 = clamp(Math.floor(Math.min(a.z, b.z) - reach) + grid, 0, n - 1), z1 = clamp(Math.ceil(Math.max(a.z, b.z) + reach) + grid, 0, n - 1);
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9;
  for (let j = z0; j <= z1; j++)
    for (let i = x0; i <= x1; i++) {
      const px = i - grid - a.x, pz = j - grid - a.z, t = clamp((px * dx + pz * dz) / l2, 0, 1), d = Math.hypot(px - dx * t, pz - dz * t);
      if (d <= reach) put(j * n + i, d, t);
    }
}
/** Punto in cui due segmenti si incrociano. */
function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + rx * t, z: a.z + rz * t } : null;
}
const turnBox = (s: Pick<Site, 'x' | 'z' | 'turn'>, x: number, z: number, hx: number, hz: number): Box => {
  const [cx, cz] = s.turn === 0 ? [x, z] : s.turn === 1 ? [z, -x] : s.turn === 2 ? [-x, -z] : [-z, x], [a, b] = s.turn % 2 ? [hz, hx] : [hx, hz];
  return { x0: s.x + cx - a, x1: s.x + cx + a, z0: s.z + cz - b, z1: s.z + cz + b };
};
/** Ingombri di un luogo, nelle sue coordinate: [x, z, mezza larghezza, mezza profondità]. */
export const SITE_BOXES: Record<SiteKind, [number, number, number, number][]> = {
  cabin: [[0, 0, 2.75, 2.25], [3.3, 1.15, 0.45, 0.9]],
  camp: [[-2.6, 0.6, 1.1, 1.3], [2.5, 0.9, 1.1, 1.3], [0, -1.4, 0.64, 0.64], [0, 0.2, 0.88, 0.22], [-0.95, 0.79, 0.32, 0.34], [1.05, -1.5, 0.22, 0.22], [1.15, -0.55, 0.12, 0.12]],
  picnic: [[-1.9, 0, 0.9, 0.85], [2.1, 0.6, 0.9, 0.85]],
};

function build(seed: number, size: Size, arena: boolean): World {
  const { half, grid } = size, n = grid * 2 + 1;
  // sequenze separate per geografia e vegetazione
  const geo = new Rng(`dc:v${GENERATOR_VERSION}:${seed}:geo`);
  const veg = new Rng(`dc:v${GENERATOR_VERSION}:${seed}:veg`);
  const salt = geo.int(1, 1e6);

  // nelle arene il terreno è simmetrico rispetto al centro: distanze e pendii uguali per le due squadre
  const noise = (f: (x: number, z: number) => number) => (arena ? (x: number, z: number) => 0.5 + (f(x, z) + f(-x, -z) - 1) * 0.7 : f);
  const wide = noise((x, z) => fbm2(x / 260 - 4.1, z / 260 + 9.6, salt + 7, 2));
  const mid = noise((x, z) => fbm2(x / 85 + 31.7, z / 85 - 12.3, salt, 4));
  const fine = noise((x, z) => valueNoise2(x / 11, z / 11, salt + 313));
  const flat = (x: number, z: number): number => {
    if (!arena) return smoothstep(VILLAGE_R + 1, VILLAGE_R + 60, Math.hypot(x, z));
    return smoothstep(5, 26, Math.min(Math.hypot(x, z - half + 9), Math.hypot(x, z + half - 9)));
  };
  const relief = (x: number, z: number): number => {
    let h = arena ? (mid(x, z) - 0.5) * 13 : (wide(x, z) - 0.5) * 78 + (mid(x, z) - 0.5) * 17;
    // pendii ai margini della mappa
    const e = Math.max(Math.abs(x), Math.abs(z)), rim = arena ? 10 : 26;
    // nelle arene la griglia va ben oltre il campo: lì il pendio smette di salire, senza diventare un muro
    const m = arena ? Math.min(e, half + 8) : e;
    if (m > half - rim) h += ((m - (half - rim)) / rim) ** 1.5 * (arena ? 3 : 9) * (0.8 + 0.5 * mid(x, z));
    return h * flat(x, z);
  };
  const natural = (x: number, z: number): number => relief(x, z) + (fine(x, z) - 0.5) * 0.7 * flat(x, z);

  // ruscelli: scendono lungo il pendio fino a una conca, che diventa un laghetto, o fuori dalla mappa
  const ponds: Pond[] = [], streams: Stream[] = [];
  const clearOf = (x: number, z: number, r: number) => ponds.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r) && streams.every((s) => s.pts.every((o) => Math.hypot(o.x - x, o.z - z) > r));
  if (!arena) {
    for (let k = 0; k < 400 && streams.length < 9; k++) {
      // la sorgente sta in alto: il punto migliore fra alcuni sorteggiati
      let x = 0, z = 0, a = 0, low = Infinity, top = -Infinity, climbs = 0;
      for (let i = 0; i < 5; i++) { const u = geo.range(-half * 0.9, half * 0.9), v = geo.range(-half * 0.9, half * 0.9), h = relief(u, v); if (h > top) { top = h; x = u; z = v; } }
      for (let i = 0; i < 16; i++) { const b = (i / 16) * Math.PI * 2, h = relief(x + Math.cos(b) * 14, z + Math.sin(b) * 14); if (h < low) { low = h; a = b; } }
      const pts = [{ x, z, level: 0, w: 0.7 }];
      let ok = true, out = false;
      while (pts.length < 110) {
        const here = relief(x, z);
        let best = a, lowest = Infinity;
        for (let i = -4; i <= 4; i++) { const b = a + i * 0.24, h = relief(x + Math.cos(b) * 13, z + Math.sin(b) * 13) + Math.abs(i) * 0.05; if (h < lowest) { lowest = h; best = b; } }
        if (lowest > here + 0.1 && (lowest > here + 0.8 || ++climbs > 6)) break;
        a = a + clamp(best - a, -0.55, 0.55) + geo.range(-0.12, 0.12);
        x += Math.cos(a) * 6; z += Math.sin(a) * 6;
        if (Math.hypot(x, z) < VILLAGE_R + 40 || !clearOf(x, z, 32)) { ok = false; break; }
        pts.push({ x, z, level: 0, w: Math.min(1.7, 0.7 + pts.length * 0.03) });
        if (Math.max(Math.abs(x), Math.abs(z)) > grid + 2) { out = true; break; }
      }
      if (!ok || pts.length < 26) continue;
      let level = Infinity;
      for (const p of pts) p.level = level = Math.min(level, natural(p.x, p.z) - 0.45);
      const end = pts[pts.length - 1], r = geo.range(8, 17);
      if (!out && Math.max(Math.abs(x), Math.abs(z)) > half - r * 2 - 6) continue;
      if (!out) ponds.push({ x: end.x, z: end.z, r, level: end.level });
      streams.push({ pts });
    }
    for (let k = 0; k < 300 && ponds.length < 16; k++) {
      const r = geo.range(5, 13), x = geo.range(-half * 0.92, half * 0.92), z = geo.range(-half * 0.92, half * 0.92);
      if (Math.hypot(x, z) < VILLAGE_R + r + 22 || !clearOf(x, z, r + 18)) continue;
      ponds.push({ x, z, r, level: natural(x, z) - 0.35 });
    }
  } else {
    const a = geo.range(-0.5, 0.5) + (geo.chance(0.5) ? Math.PI : 0), d = half * geo.range(0.35, 0.6), r = geo.range(4, 6.5);
    for (const s of [1, -1]) { const x = Math.cos(a) * d * s, z = Math.sin(a) * d * s; ponds.push({ x, z, r, level: natural(x, z) - 0.35 }); }
  }

  // sentieri: camminate casuali che aggirano i laghetti e scavalcano i ruscelli
  const paths: Vec2[][] = [];
  const aside = (p: Vec2): Vec2 => { for (const o of ponds) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1, m = o.r + 7; if (d < m) return { x: o.x + (dx / d) * m, z: o.z + (dz / d) * m }; } return p; };
  /** Cammina da un punto all'altro serpeggiando. */
  const wander = (from: Vec2, to: Vec2): Vec2[] => {
    const pts = [from];
    let p = from, sway = 0;
    for (let k = 0; k < 200; k++) {
      const d = Math.hypot(to.x - p.x, to.z - p.z);
      if (d < 13) break;
      sway = clamp(sway + geo.range(-0.4, 0.4), -0.9, 0.9);
      const a = Math.atan2(to.z - p.z, to.x - p.x) + sway * Math.min(1, d / 60);
      pts.push((p = aside({ x: p.x + Math.cos(a) * 9, z: p.z + Math.sin(a) * 9 })));
    }
    pts.push(to);
    return pts;
  };
  if (!arena) {
    const rim = half - 22, trunks = GATES.map((g) => {
      const a = Math.atan2(g.z, g.x) + geo.range(-0.3, 0.3), k = rim / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const first = { x: g.x * 1.7, z: g.z * 1.7 };
      return [{ x: g.x * 0.55, z: g.z * 0.55 }, g, ...wander(first, { x: Math.cos(a) * k, z: Math.sin(a) * k })];
    });
    paths.push(...trunks);
    // raccordi fra sentieri vicini e diramazioni verso gli angoli, diversi ogni mese
    const order = [...trunks].sort((p, q) => Math.atan2(p[1].z, p[1].x) - Math.atan2(q[1].z, q[1].x));
    order.forEach((p, i) => {
      const q = order[(i + 1) % order.length];
      for (const f of [geo.range(0.22, 0.38), geo.range(0.55, 0.85)]) {
        const a = p[Math.floor(p.length * f)], b = q[Math.floor(q.length * geo.range(f - 0.08, f + 0.08))];
        const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, k = Math.max(1, (Math.hypot(a.x, a.z) * 0.9) / (Math.hypot(m.x, m.z) || 1)), lim = rim / Math.max(Math.abs(m.x * k), Math.abs(m.z * k), rim);
        const via = aside({ x: m.x * k * lim, z: m.z * k * lim }), arc = wander(a, via);
        paths.push([...arc, ...wander(via, b).slice(1)]);
        if (f > 0.5) paths.push(wander(via, aside({ x: Math.sign(via.x || 1) * geo.range(rim * 0.7, rim), z: Math.sign(via.z || 1) * geo.range(rim * 0.7, rim) })));
      }
    });
  } else {
    const a = arenaStart(size, 0), way = wander({ x: 0, z: a.z }, { x: 0, z: 0 });
    paths.push([...way, ...way.slice(0, -1).reverse().map((p) => ({ x: -p.x, z: -p.z }))]);
  }

  // ponti dove un sentiero incontra un ruscello
  const bridges: Bridge[] = [];
  for (const p of [...paths])
    for (let i = 1; i < p.length; i++)
      for (const s of streams)
        for (let j = 1; j < s.pts.length; j++) {
          const a = s.pts[j - 1], b = s.pts[j], c = crossing(p[i - 1], p[i], a, b);
          if (!c || bridges.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 16)) continue;
          // sempre di traverso al ruscello, nel verso del sentiero
          let rot = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
          if (Math.sin(rot) * (p[i].x - p[i - 1].x) + Math.cos(rot) * (p[i].z - p[i - 1].z) < 0) rot += Math.PI;
          const o = { ...c, rot, half: a.w + 1.9, y: a.level + 0.85 }, sx = Math.sin(rot) * 6, sz = Math.cos(rot) * 6;
          bridges.push(o);
          paths.push([{ x: c.x - sx, z: c.z - sz }, { x: c.x + sx, z: c.z + sz }]);
        }

  // baite, campeggi e aree picnic lungo i sentieri
  const sites: Site[] = [];
  if (!arena) {
    const spots = geo.shuffle(paths.flatMap((p) => p.slice(3, -2).map((c, i) => ({ a: c, b: p[i + 4] ?? c }))));
    const wanted: SiteKind[] = [...Array<SiteKind>(14).fill('cabin'), ...Array<SiteKind>(9).fill('camp'), ...Array<SiteKind>(13).fill('picnic')];
    for (const { a, b } of spots) {
      if (!wanted.length) break;
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 4) continue;
      const s = geo.chance(0.5) ? 1 : -1, x = a.x - ((b.z - a.z) / l) * 9.5 * s, z = a.z + ((b.x - a.x) / l) * 9.5 * s;
      if (Math.hypot(x, z) < VILLAGE_R + 30 || Math.max(Math.abs(x), Math.abs(z)) > half - 34 || !clearOf(x, z, 15) || sites.some((o) => Math.hypot(o.x - x, o.z - z) < 55)) continue;
      if ([[8, 0], [-8, 0], [0, 8], [0, -8]].some(([dx, dz]) => Math.abs(natural(x + dx, z + dz) - natural(x, z)) > 3.2)) continue;
      // la facciata (−z) guarda il sentiero
      const dx = a.x - x, dz = a.z - z, turn = (Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? 0 : 2) : dx < 0 ? 1 : 3) as Site['turn'];
      sites.push({ kind: wanted.pop()!, x, z, turn, y: natural(x, z) });
    }
  }

  const heights = new Float32Array(n * n);
  if (arena) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = natural(i - grid, j - grid);
  else {
    // i rilievi si campionano ogni 2 m: la grana fine si aggiunge metro per metro
    const c = grid + 1, coarse = new Float32Array(c * c);
    for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) coarse[j * c + i] = natural(i * 2 - grid, j * 2 - grid);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = (j >> 1) * c + (i >> 1), r = i & 1, d = j & 1 ? c : 0;
        heights[j * n + i] = (coarse[a] + coarse[a + r] + coarse[a + d] + coarse[a + d + r]) / 4;
      }
  }
  for (const s of sites)
    strokes(n, grid, s, { x: s.x + 0.001, z: s.z }, 13, (k, d) => { heights[k] = lerp(heights[k], s.y, smoothstep(12.5, 6, d)); });

  // acqua: prima le sponde, poi la distanza dalla riva
  const shoreF = new Float32Array(n * n).fill(7.9);
  const bank = new Float32Array(n * n).fill(99), bankY = new Float32Array(n * n);
  for (const s of streams)
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i];
      strokes(n, grid, a, b, 11, (k, d, t) => { const e = d - lerp(a.w, b.w, t); if (e < bank[k]) { bank[k] = e; bankY[k] = lerp(a.level, b.level, t); } });
    }
  for (let k = 0; k < bank.length; k++) {
    if (bank[k] > 9) continue;
    const e = bank[k], y = bankY[k];
    heights[k] = e < 0.6 ? y + 0.3 - 0.75 * smoothstep(0.6, -0.9, e) : lerp(y + 0.3, heights[k], smoothstep(0.6, 9, e));
    shoreF[k] = Math.min(shoreF[k], e);
  }
  for (const o of ponds)
    strokes(n, grid, o, { x: o.x + 0.001, z: o.z }, o.r * 2 + 8, (k, d) => {
      const q = d / o.r;
      if (q < 2) heights[k] = q < 1 ? Math.min(o.level + 0.25 - 1.5 * smoothstep(1, 0.5, q), bank[k] < 0 ? heights[k] : Infinity) : lerp(heights[k], o.level + 0.25, smoothstep(2, 1, q) * smoothstep(-0.5, 1.5, bank[k]));
      shoreF[k] = Math.min(shoreF[k], d - o.r * 0.97);
    });
  const shore = new Int8Array(n * n);
  for (let k = 0; k < shore.length; k++) shore[k] = clamp(Math.round(shoreF[k] * 16), -127, 127);

  const path = new Uint8Array(n * n).fill(255);
  for (const p of paths) for (let i = 1; i < p.length; i++) strokes(n, grid, p[i - 1], p[i], 12, (k, d) => { path[k] = Math.min(path[k], Math.round(d * 20)); });
  // il ponte poggia sul terreno: le due testate si raccordano al piano
  for (const b of bridges)
    for (const s of [-1, 1]) {
      const x = b.x + Math.sin(b.rot) * (b.half + 0.6) * s, z = b.z + Math.cos(b.rot) * (b.half + 0.6) * s;
      strokes(n, grid, { x, z }, { x: x + 0.001, z }, 4.5, (k, d) => { if (shoreF[k] > 0.2) heights[k] = lerp(heights[k], b.y, smoothstep(4.5, 1.2, d)); });
    }

  // la Hall of Fame arriva dove il terreno comincia a ondulare: sotto i pavimenti resta piano
  if (!arena) for (let j = Math.floor(MUSEUM.z0) - 3; j <= WING.z1; j++) for (let i = Math.floor(MUSEUM.x0) - 3; i <= WING.x1 + 3; i++)
    heights[(j + grid) * n + i + grid] *= smoothstep(1, 3, hallGap(i, j));
  const w: World = {
    seed, half, grid, n, arena, heights, path, shore, paths, ponds, streams, bridges, sites, trees: [], rocks: [], logs: [],
    colliders: [...(arena ? [] : COLLIDERS), ...sites.flatMap((s) => SITE_BOXES[s.kind].map(([x, z, a, b]) => turnBox(s, x, z, a, b)))], walkable: new Uint8Array(n * n),
  };

  const STEP = 4.2, m = Math.floor((grid - 2) / STEP), wood = noise((x, z) => fbm2(x / (arena ? 30 : 48) + 7.7, z / (arena ? 30 : 48) - 3.1, salt + 19, 3));
  // grandi radure e grandi boschi si alternano sulla mappa del mese
  const zone = (x: number, z: number) => (arena ? 0 : (valueNoise2(x / 170 + 3.3, z / 170 - 8.2, salt + 23) - 0.5) * 0.68);
  const plant = (x: number, z: number): void => {
    const roll = veg.next(), s = veg.range(0.6, 1.05), rot = veg.range(0, 6.283), v = veg.next();
    if (arena ? Math.min(Math.hypot(x, z - half + 9), Math.hypot(x, z + half - 9)) < 9 : Math.hypot(x, z) < VILLAGE_R + 5 || hallGap(x, z) < 3.5) return;
    if (path[at(w, x, z)] < 48 || shore[at(w, x, z)] < 24) return;
    if (sites.some((o) => Math.abs(o.x - x) < 7.5 && Math.abs(o.z - z) < 7.5)) return;
    const e = Math.max(Math.abs(x), Math.abs(z)), k = Math.max(smoothstep(0.42, 0.62, wood(x, z) + zone(x, z)) * 0.72, smoothstep(half - 8, half + 4, e)) + 0.03;
    const slope = arena ? 0 : Math.hypot(heightAt(w,x+12,z)-heightAt(w,x-12,z), heightAt(w,x,z+12)-heightAt(w,x,z-12));
    const crag = smoothstep(2, 7, slope) * smoothstep(0.38, 0.7, valueNoise2(x/64,z/64,salt+76));
    const list = roll < k * (1 - 0.84 * crag) ? w.trees : roll > 0.978 - crag * 0.32 ? w.rocks : null;
    if (!list) return;
    const t: Tree = list === w.trees ? { x, z, s, rot, variant: v < 0.36 ? 0 : v < 0.6 ? 1 : v < 0.75 ? 2 : v < 0.84 ? 3 : v < 0.97 ? 4 : 5 } : { x, z, s: 0.4 + v * 0.9 + (path[at(w,x,z)] > 110 && shore[at(w,x,z)] > 100 ? 2.7 * crag * v ** 3 : 0), rot, variant: 0 };
    list.push(t);
    if (arena) list.push({ ...t, x: -x, z: -z });
  };
  for (let j = arena ? 0 : -m; j <= m; j++)
    for (let i = -m; i <= m; i++) {
      if (arena && j === 0 && i <= 0) continue;
      plant((i + veg.range(-0.4, 0.4)) * STEP, (j + veg.range(-0.4, 0.4)) * STEP);
    }

  floodWalkable(w);
  // per ultimi e con una sorte tutta loro: il resto della mappa, pezzi sepolti compresi, resta dov'era
  if (!arena) w.logs = fell(w);
  return w;
}

/** Tronchi caduti e ceppaie: solo nel fitto, lontano da sentieri, acqua e luoghi di sosta, e mai incastrati negli alberi in piedi. */
function fell(w: World): Log[] {
  const r = new Rng(`dc:logs:${w.seed}`), trees = new TreeIndex(w), out: Log[] = [], lim = w.half - 8;
  for (let i = 0; i < 9000 && out.length < 1500; i++) {
    const x = r.range(-lim, lim), z = r.range(-lim, lim), rot = r.range(0, 6.283), u = r.next(), v = r.next(), q = r.next();
    const kind = u < 0.5 ? 0 : u < 0.82 ? 1 : 2, s = kind === 0 ? 0.75 + 0.75 * v : kind === 1 ? 0.7 + 0.45 * v : 0.36 + 0.24 * v, thick = kind ? s : 1.3 + 1.1 * q;
    const l: Log = { x, z, rot, kind, s, thick, half: [1.4, 1.75, 1.15][kind] * s, r: kind === 0 ? 0.14 * thick : kind === 1 ? 0.3 * s : 0.95 * s };
    if (Math.hypot(x, z) < VILLAGE_R + 14 || hallGap(x, z) < 8 || pathAt(w, x, z) < 6 || shoreAt(w, x, z) < 3.4) continue;
    if (w.sites.some((o) => Math.hypot(o.x - x, o.z - z) < 11)) continue;
    const near = trees.near(x, z, 9).filter((t) => Math.hypot(t.x - x, t.z - z) < 9);
    if (near.filter((t) => !t.rock).length < 4) continue;
    const [a, b] = logEnds(l), ya = heightAt(w, a.x, a.z), yb = heightAt(w, b.x, b.z);
    if (Math.abs(ya - yb) > l.half * 0.7 || Math.abs((ya + yb) / 2 - heightAt(w, x, z)) > 0.14) continue;
    if (near.some((t) => segmentGap(l, t.x, t.z).d < l.r + footprint(t) + 0.75) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    out.push(l);
  }
  return out;
}
/** Punto dell'asse di un tronco più vicino a un punto, e quanto dista. */
function segmentGap(l: Log, x: number, z: number): Vec2 & { d: number } {
  const c = Math.cos(l.rot), s = -Math.sin(l.rot), t = clamp((x - l.x) * c + (z - l.z) * s, -l.half, l.half), px = l.x + c * t, pz = l.z + s * t;
  return { x: px, z: pz, d: Math.hypot(x - px, z - pz) };
}

export function heightAt(w: World, x: number, z: number): number {
  const N = w.n, fx = clamp(x + w.grid, 0, N - 1.001), fz = clamp(z + w.grid, 0, N - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * N + i, h = w.heights;
  return h[k] + (h[k + 1] - h[k]) * tx + (h[k + N] - h[k]) * tz + (h[k] - h[k + 1] - h[k + N] + h[k + N + 1]) * tx * tz;
}
/** Distanza dalla riva (m): negativa dentro l'acqua, al massimo 7,9. */
export function shoreAt(w: World, x: number, z: number): number {
  const N = w.n, fx = clamp(x + w.grid, 0, N - 1.001), fz = clamp(z + w.grid, 0, N - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * N + i, s = w.shore;
  return (s[k] + (s[k + 1] - s[k]) * tx + (s[k + N] - s[k]) * tz + (s[k] - s[k + 1] - s[k + N] + s[k + N + 1]) * tx * tz) / 16;
}
/** Distanza dal centro del sentiero (m), al massimo 12,75. */
export const pathAt = (w: World, x: number, z: number): number => w.path[at(w, x, z)] / 20;
export const inWater = (w: World, x: number, z: number): boolean => shoreAt(w, x, z) < 0;

/** Quota della superficie dell'acqua in un punto; null = all'asciutto. */
export function waterAt(w: World, x: number, z: number): number | null {
  if (shoreAt(w, x, z) > 0.25) return null;
  for (const p of w.ponds) if (Math.hypot(p.x - x, p.z - z) < p.r * 1.03) return p.level;
  let best = 9, level: number | null = null;
  for (const s of w.streams) for (let i = 1; i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i];
    if (Math.abs(a.x - x) > 12 || Math.abs(a.z - z) > 12) continue;
    const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
    if (d < best) { best = d; level = lerp(a.level, b.level, t); }
  }
  return level;
}
/** Il magnete può stare qui: in acqua, non sotto un ponte e dentro la mappa. */
export const fishable = (w: World, x: number, z: number): boolean => shoreAt(w, x, z) < -0.3 && Math.max(Math.abs(x), Math.abs(z)) < w.half - 0.5 && !bridgeAt(w, x, z, 0.2);

/** Ponte sotto i piedi, se c'è. */
export function bridgeAt(w: World, x: number, z: number, margin = 0): Bridge | null {
  for (const b of w.bridges) {
    const dx = x - b.x, dz = z - b.z;
    if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
    const s = Math.sin(b.rot), c = Math.cos(b.rot);
    if (Math.abs(dx * s + dz * c) < b.half + 0.2 && Math.abs(dx * c - dz * s) < BRIDGE_HALF_WIDTH + margin) return b;
  }
  return null;
}
/** Quota su cui si cammina: terreno, assito dei ponti, pavimento della stazione. */
export function floorAt(w: World, x: number, z: number): number {
  const h = heightAt(w, x, z);
  if (!w.arena && x > STATION.x0 && x < STATION.x1 && z > STATION.z0 && z < STATION.z1) return h + 0.06;
  if (!w.arena && z < -7 && z > -22 && x > -12 && x < 24 && HALLS.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) return h + 0.05;
  const b = bridgeAt(w, x, z);
  return b ? Math.max(h, b.y + 0.06) : h;
}

/** Il suolo del villaggio è sempre quello della prima stagione: cambia la mappa attorno, non la piazza. */
const VILLAGE_SOIL = 84953016;
/** Mineralizzazione del suolo, 0..1. Due terreni: terra bruna di bosco e terra rossa ferrosa. */
export function mineralAt(w: World, x: number, z: number): number {
  const noise = (a: number, b: number, seed: number) => valueNoise2(a / 34 + 0.5, b / 34 + 0.5, (seed ^ 0x51a7) | 0), f = (a: number, b: number) => noise(a, b, w.seed);
  let v = w.arena ? 0.5 + (f(x, z) + f(-x, -z) - 1) * 0.7 : f(x, z);
  if (!w.arena) { const out = smoothstep(VILLAGE_R + 1, VILLAGE_R + 17, Math.hypot(x, z)); if (out < 1) v = lerp(noise(x, z, VILLAGE_SOIL), v, out); }
  return lerp(0.12, 0.8, smoothstep(0.47, 0.53, v));
}
export type Soil = 'brown' | 'red';
export const soilAt = (w: World, x: number, z: number): Soil => (mineralAt(w, x, z) > 0.46 ? 'red' : 'brown');

/** Il villaggio di due mappe è lo stesso? Terreno entro la piazza, edifici e niente alberi o sassi fra le case. */
export function sameVillage(a: World, b: World): boolean {
  for (let x = -22; x <= 22; x++) for (let z = -22; z <= 22; z++)
    if (Math.hypot(x, z) <= 22 && (Math.abs(heightAt(a, x, z) - heightAt(b, x, z)) > 0.002 || pathAt(a, x, z) !== pathAt(b, x, z) || Math.abs(mineralAt(a, x, z) - mineralAt(b, x, z)) > 1e-6)) return false;
  const built = (w: World) => JSON.stringify(w.colliders.filter((c) => Math.hypot((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) < VILLAGE_R + 5)), bare = (w: World) => ![...w.trees, ...w.rocks].some((t) => inVillage(w, t.x, t.z));
  return built(a) === built(b) && bare(a) && bare(b);
}
export const inVillage = (w: World, x: number, z: number): boolean => !w.arena && (Math.hypot(x, z) < VILLAGE_R + 1 || hallGap(x, z) === 0);

function floodWalkable(w: World): void {
  const { n, grid, half, walkable } = w, open = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.max(Math.abs(i - grid), Math.abs(j - grid)) <= half && w.shore[j * n + i] > 0) open[j * n + i] = 1;
  for (const b of w.colliders)
    for (let j = Math.ceil(b.z0 - 0.3) + grid; j <= Math.floor(b.z1 + 0.3) + grid; j++) for (let i = Math.ceil(b.x0 - 0.3) + grid; i <= Math.floor(b.x1 + 0.3) + grid; i++) open[j * n + i] = 0;
  // sui ponti si passa: collegano le due rive
  const deck = new Set<number>();
  for (const b of w.bridges) for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) if (bridgeAt(w, Math.round(b.x) + i, Math.round(b.z) + j, 0.3)) deck.add(at(w, Math.round(b.x) + i, Math.round(b.z) + j));
  const starts = w.arena ? [arenaStart(w, 0), arenaStart(w, 1)] : [SPAWN];
  const queue = starts.map((s) => at(w, s.x, s.z));
  for (const k of queue) walkable[k] = 1;
  while (queue.length) {
    const k = queue.pop()!;
    for (const o of [k - 1, k + 1, k - n, k + n]) {
      if (o < 0 || o >= walkable.length || walkable[o]) continue;
      if (!deck.has(o) && !(open[o] && (deck.has(k) || Math.abs(w.heights[o] - w.heights[k]) <= 1.1))) continue;
      walkable[o] = 1;
      queue.push(o);
    }
  }
}

/** Raggio d'ingombro al suolo di un tronco o di un masso. */
const footprint = (t: { s: number; rock: boolean }): number => (t.rock ? t.s : 0.27 * t.s);
/** Ingombro della piastra del metal detector. */
export const COIL_R = 0.17;
/** Spazio libero richiesto fra un oggetto e uno scavo, e fra un oggetto e un pezzo appena sepolto: la piastra deve poterci passare sopra per intero. */
export const DIG_GAP = 0.2, BURY_GAP = 0.6;

/** Distanza (m) dal bordo dell'oggetto solido più vicino: case, tronchi, massi, tende, legna, tavoli. Negativa = dentro. Oltre 1 m non conta. */
export function solidGap(w: World, trees: TreeIndex, x: number, z: number): number {
  let g = 1;
  for (const t of trees.near(x, z, 5.5)) g = Math.min(g, Math.hypot(t.x - x, t.z - z) - footprint(t));
  if (!w.arena && Math.hypot(x, z) < VILLAGE_R + 8) for (const p of [MONUMENT, WELL, ...POSTS]) g = Math.min(g, Math.hypot(p.x - x, p.z - z) - p.r);
  for (const c of trees.caddies.values()) if (Math.abs(c.x - x) < 3 && Math.abs(c.z - z) < 3) for (const e of caddyEnds(c)) g = Math.min(g, Math.hypot(e.x - x, e.z - z) - CADDY.r);
  for (const b of trees.boxes(x, z)) {
    const dx = Math.max(b.x0 - x, x - b.x1), dz = Math.max(b.z0 - z, z - b.z1);
    g = Math.min(g, dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz));
  }
  return g;
}

/** Nessun oggetto solido fra due punti? */
export function clearLine(w: World, trees: TreeIndex, a: Vec2, b: Vec2): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
  for (let k = 1; k < n; k++) if (solidGap(w, trees, a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n) < 0) return false;
  return true;
}

/** Porta la piastra da un punto a un altro facendola scorrere lungo gli oggetti, senza attraversarli né salirci sopra. */
export function slideCoil(w: World, trees: TreeIndex, from: Vec2, to: Vec2): Vec2 {
  const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.05)), sx = (to.x - from.x) / n, sz = (to.z - from.z) / n;
  let { x, z } = from;
  for (let k = 0; k < n; k++) {
    let nx = x + sx, nz = z + sz;
    for (let i = 0; i < 4; i++) {
      const g = solidGap(w, trees, nx, nz);
      if (g >= COIL_R) break;
      // si esce lungo la direzione in cui l'oggetto si allontana
      const e = 0.01, gx = solidGap(w, trees, nx + e, nz) - solidGap(w, trees, nx - e, nz), gz = solidGap(w, trees, nx, nz + e) - solidGap(w, trees, nx, nz - e), l = Math.hypot(gx, gz);
      if (l < 1e-6) break;
      nx += (gx / l) * (COIL_R - g + 0.002); nz += (gz / l) * (COIL_R - g + 0.002);
    }
    if (solidGap(w, trees, nx, nz) < COIL_R - 0.01) break; // incastrata fra due oggetti: resta dov'era
    x = nx; z = nz;
  }
  return { x, z };
}

/** Si può scavare qui? Esclude villaggio, acqua, ponti, oggetti solidi (con il margine `gap`) e punti irraggiungibili. */
export function diggable(w: World, x: number, z: number, trees: TreeIndex, gap = DIG_GAP): boolean {
  if (inVillage(w, x, z) || Math.max(Math.abs(x), Math.abs(z)) > w.half - 1.5 || shoreAt(w, x, z) < 0.15) return false;
  if (!w.walkable[at(w, x, z)] || bridgeAt(w, x, z, 0.3)) return false;
  return solidGap(w, trees, x, z) >= gap;
}

/** Tronchi, massi ed edifici per celle: collisioni e divieti di scavo. */
export class TreeIndex {
  private cells = new Map<number, { x: number; z: number; s: number; rock: boolean }[]>();
  private walls = new Map<number, Box[]>();
  private felled = new Map<number, Log[]>();
  /** Caddy parcheggiati: ostacoli che si spostano. */
  readonly caddies = new Map<number, Pose>();
  ruins: Box[]=[];
  constructor(w: World) {
    for (const t of w.trees) this.add({ x: t.x, z: t.z, s: t.s, rock: false });
    for (const t of w.rocks) this.add({ x: t.x, z: t.z, s: t.s, rock: true });
    for (const l of w.logs) { const k = this.key(Math.floor(l.x / 8), Math.floor(l.z / 8)), o = this.felled.get(k); if (o) o.push(l); else this.felled.set(k, [l]); }
    for (const b of w.colliders)
      for (let j = Math.floor((b.z0 - 1) / 8); j <= Math.floor((b.z1 + 1) / 8); j++) for (let i = Math.floor((b.x0 - 1) / 8); i <= Math.floor((b.x1 + 1) / 8); i++) { const k = this.key(i, j), l = this.walls.get(k); if (l) l.push(b); else this.walls.set(k, [b]); }
  }
  private key(i: number, j: number): number { return (j + 500) * 1000 + i + 500; }
  private add(t: { x: number; z: number; s: number; rock: boolean }): void {
    const k = this.key(Math.floor(t.x / 4), Math.floor(t.z / 4));
    const l = this.cells.get(k);
    if (l) l.push(t); else this.cells.set(k, [t]);
  }
  /** Tronchi caduti nei dintorni: il più lungo sporge meno di 4 m dal suo centro. */
  logs(x: number, z: number): Log[] {
    const out: Log[] = [];
    for (let j = Math.floor((z - 4) / 8); j <= Math.floor((z + 4) / 8); j++) for (let i = Math.floor((x - 4) / 8); i <= Math.floor((x + 4) / 8); i++) { const l = this.felled.get(this.key(i, j)); if (l) out.push(...l); }
    return out;
  }
  /** Muri e ingombri entro un metro dal punto. */
  boxes(x: number, z: number): readonly Box[] { const local=this.walls.get(this.key(Math.floor(x / 8), Math.floor(z / 8))) ?? [];
    if (!this.ruins.length) return local;
    const stones=this.ruins.filter(b=>x>b.x0-1&&x<b.x1+1&&z>b.z0-1&&z<b.z1+1);
    return stones.length?[...local,...stones]:local; }
  near(x: number, z: number, r: number): { x: number; z: number; s: number; rock: boolean }[] {
    const out = [];
    for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++)
      for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) out.push(...(this.cells.get(this.key(i, j)) ?? []));
    return out;
  }
}

// ---------------------------------------------------------------- caddy

export interface Pose { x: number; z: number; yaw: number }
/** Velocità (m/s) avanti e indietro, raggio dei due cerchi che ne fanno l'ingombro e loro distanza dal centro, portata per salire. */
export const CADDY = { top: 11, back: 3, r: 0.62, half: 0.5, reach: 2.3 };
export const caddyEnds = (c: Pose): [Vec2, Vec2] => {
  const s = Math.sin(c.yaw) * CADDY.half, k = Math.cos(c.yaw) * CADDY.half;
  return [{ x: c.x + s, z: c.z + k }, { x: c.x - s, z: c.z - k }];
};
/** Dove può stare un caddy: come un personaggio ma più ingombrante, e fuori dalla stazione. */
export function rollCaddy(w: World, trees: TreeIndex, x: number, z: number, yaw: number): Vec2 {
  for (let k = 0; k < 2; k++)
    for (const e of caddyEnds({ x, z, yaw })) {
      const p = collide(w, trees, e.x, e.z, CADDY.r), r = CADDY.r;
      if (!w.arena) for (const S of PEDESTRIAN_BUILDINGS) if (p.x > S.x0 - r && p.x < S.x1 + r && p.z > S.z0 - r && p.z < S.z1 + r) {
        const m = Math.min(p.x - S.x0 + r, S.x1 + r - p.x, p.z - S.z0 + r, S.z1 + r - p.z);
        if (m === p.z - S.z0 + r) p.z = S.z0 - r; else if (m === S.z1 + r - p.z) p.z = S.z1 + r; else if (m === p.x - S.x0 + r) p.x = S.x0 - r; else p.x = S.x1 + r;
      }
      x += p.x - e.x; z += p.z - e.z;
    }
  return { x, z };
}
/** Punto libero accanto al caddy dove scendere. */
export function stepOff(w: World, trees: TreeIndex, c: Pose): Vec2 {
  const around = [-Math.PI / 2, Math.PI / 2, Math.PI, 0].flatMap((a) => [1.3, 1.9].map((d) => ({ x: c.x + Math.sin(c.yaw + a) * d, z: c.z + Math.cos(c.yaw + a) * d })));
  for (const p of around) { const q = collide(w, trees, p.x, p.z); if (Math.hypot(q.x - p.x, q.z - p.z) < 0.01 && w.walkable[at(w, p.x, p.z)]) return p; }
  return collide(w, trees, around[0].x, around[0].z);
}
const bay = (i: number): Pose => ({ x: PARKING.x, z: PARKING.rows[i], yaw: Math.PI / 2 });
/** Ai lati del posteggio i caddy in mostra; nelle piazzole di mezzo arrivano quelli affittati e comprati. */
export const VILLAGE_CADDIES: Pose[] = [bay(0), bay(3)];
export const BAYS: Pose[] = [bay(1), bay(2)];
/** Parcheggi della mappa: accanto alla stazione, baite, campeggi, aree picnic e lungo i sentieri. `clear` esclude i punti con un pezzo sotto. */
export function caddyHomes(w: World, trees: TreeIndex, clear: (c: Pose) => boolean): Pose[] {
  const out: Pose[] = [];
  const fits = (c: Pose) => [...caddyEnds(c), c].every((e) => solidGap(w, trees, e.x, e.z) > 0.95 && shoreAt(w, e.x, e.z) > 1.5 && !bridgeAt(w, e.x, e.z, 2) && w.walkable[at(w, e.x, e.z)])
    && out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 1.8) && clear(c);
  const add = (list: Pose[]) => { const c = list.find(fits); if (c) out.push(c); };
  const round = (o: Vec2, from: number, turn: number) => Array.from({ length: 48 }, (_, i) => { const a = turn + i * 0.7854, d = from + Math.floor(i / 8) * 0.6; return { x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d, yaw: a + Math.PI / 2 }; });
  out.push(...VILLAGE_CADDIES);
  for (const s of w.sites) add(round(s, 4.6, s.turn * 1.57 + 0.6));
  for (const p of w.paths)
    for (let i = 8; i < p.length; i += 4) {
      if (out.length >= 64) return out;
      if (Math.hypot(p[i].x, p[i].z) < 90 || out.some((o) => Math.hypot(o.x - p[i].x, o.z - p[i].z) < 150)) continue;
      add(round(p[i], 2.4, i));
    }
  return out;
}

/** Sposta un personaggio fuori da muri, tronchi, monumento e acqua. */
export function collide(w: World, trees: TreeIndex, x: number, z: number, r = 0.3): Vec2 {
  x = clamp(x, -w.half + 1, w.half - 1); z = clamp(z, -w.half + 1, w.half - 1);
  const round = (cx: number, cz: number, cr: number) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1e-6;
    if (d < cr + r) { x = cx + (dx / d) * (cr + r); z = cz + (dz / d) * (cr + r); }
  };
  for (const t of trees.near(x, z, 5.5)) round(t.x, t.z, footprint(t));
  for (const l of trees.logs(x, z)) { const p = segmentGap(l, x, z); round(p.x, p.z, l.r); }
  for (const c of trees.caddies.values()) if (Math.abs(c.x - x) < 3 && Math.abs(c.z - z) < 3) for (const e of caddyEnds(c)) round(e.x, e.z, CADDY.r);
  const deck = bridgeAt(w, x, z);
  if (!deck) for (let k = 0; k < 3; k++) {
    // la riva respinge lungo il gradiente
    const s = shoreAt(w, x, z);
    if (s >= 0.02) break;
    const gx = shoreAt(w, x + 0.6, z) - shoreAt(w, x - 0.6, z), gz = shoreAt(w, x, z + 0.6) - shoreAt(w, x, z - 0.6), l = Math.hypot(gx, gz);
    if (l < 1e-3) break;
    x += (gx / l) * (0.04 - s); z += (gz / l) * (0.04 - s);
  }
  if (!w.arena && Math.hypot(x, z) < VILLAGE_R + 8) for (const p of [MONUMENT, WELL, ...POSTS]) round(p.x, p.z, p.r);
  for (const b of trees.boxes(x, z)) {
    const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1);
    if (px === x && pz === z) {
      const m = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z);
      if (m === x - b.x0) x = b.x0 - r; else if (m === b.x1 - x) x = b.x1 + r; else if (m === z - b.z0) z = b.z0 - r; else z = b.z1 + r;
    } else {
      const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d < r) { x = px + (dx / d) * r; z = pz + (dz / d) * r; }
    }
  }
  return { x, z };
}
