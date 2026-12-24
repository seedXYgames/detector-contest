// Catalogo del gioco: reperti, strumenti, abbigliamento. Dati puri, condivisi da server e browser.
export type Lang = 'it' | 'en';
export type Text = Record<Lang, string>;

export const RARITIES = ['junk', 'common', 'uncommon', 'rare', 'exceptional', 'unique'] as const;
export type Rarity = (typeof RARITIES)[number];
/** Da Raro in su parte l'evento globale con il fascio di luce. */
/** Abbastanza raro da avere una notifica e una musica. */
export const isNotable = (r: Rarity): boolean => RARITIES.indexOf(r) >= RARITIES.indexOf('uncommon');
export const isCelebrated = (r: Rarity): boolean => RARITIES.indexOf(r) >= RARITIES.indexOf('rare');

export const REWARD: Record<Rarity, { xp: number; points: number }> = {
  junk: { xp: 1, points: 0 },
  common: { xp: 10, points: 5 },
  uncommon: { xp: 25, points: 12 },
  rare: { xp: 80, points: 40 },
  exceptional: { xp: 250, points: 100 },
  unique: { xp: 800, points: 250 },
};

export type Art = 'coin' | 'button' | 'thimble' | 'bell' | 'ring' | 'buckle' | 'medal' | 'whistle' | 'compass' | 'fibula' | 'nail' | 'cap' | 'scrap';

export interface FindType {
  key: string;
  name: Text;
  story: Text;
  art: Art;
  color: string;
  rarity: Rarity;
  /** Esemplari sepolti ogni mese. */
  count: number;
  value: number;
  /** Lettura nominale sulla scala ID 0-99: fino a IRON_MAX è ferro. */
  id: number;
  /** Quanto è facile da sentire (moltiplica la portata dello strumento). */
  size: number;
  /** 0 = tondo, 1 = lungo e sottile: più è allungato, più l'ID dipende dalla direzione. */
  elong: number;
  depth: [number, number];
}

export const FINDS: FindType[] = [
  {
    key: 'copper-coin', art: 'coin', color: '#b8733a', rarity: 'common', count: 5200, value: 6, id: 64, size: 1, elong: 0, depth: [0.05, 0.3],
    name: { it: 'Monetina di rame', en: 'Copper coin' },
    story: { it: 'Il bordo è consumato da un lato solo. Qualcuno la faceva girare tra le dita mentre pensava.', en: 'Worn on one side only. Someone used to turn it between their fingers while thinking.' },
  },
  {
    key: 'brass-button', art: 'button', color: '#c79a3c', rarity: 'common', count: 4200, value: 4, id: 56, size: 0.95, elong: 0, depth: [0.04, 0.26],
    name: { it: 'Bottone d’ottone', en: 'Brass button' },
    story: { it: 'Nel foro c’è ancora un filo blu. La giacca, invece, è andata avanti senza di lui.', en: 'A blue thread is still in the hole. The jacket went on without it.' },
  },
  {
    key: 'thimble', art: 'thimble', color: '#c9b27a', rarity: 'common', count: 3000, value: 7, id: 51, size: 1, elong: 0.15, depth: [0.05, 0.28],
    name: { it: 'Ditale da sarta', en: 'Seamstress’s thimble' },
    story: { it: 'Dentro è inciso un numero piccolissimo: 7. Gli altri sei non sono mai stati trovati.', en: 'A tiny number is engraved inside: 7. The other six were never found.' },
  },
  {
    key: 'goat-bell', art: 'bell', color: '#b08a45', rarity: 'common', count: 3600, value: 9, id: 68, size: 1.1, elong: 0.1, depth: [0.06, 0.34],
    name: { it: 'Campanellino da capra', en: 'Goat bell' },
    story: { it: 'Il battaglio è avvolto in un pezzetto di stoffa. La capra, di notte, voleva passare inosservata.', en: 'The clapper is wrapped in cloth. At night, the goat preferred to go unnoticed.' },
  },
  {
    key: 'silver-coin', art: 'coin', color: '#c9ced3', rarity: 'uncommon', count: 1400, value: 26, id: 80, size: 1.05, elong: 0, depth: [0.08, 0.36],
    name: { it: 'Moneta d’argento del mulino', en: 'Silver mill coin' },
    story: { it: 'Da un lato c’è un mulino, dall’altro lo stesso mulino con la porta aperta.', en: 'One side shows a mill. The other shows the same mill with its door open.' },
  },
  {
    key: 'copper-ring', art: 'ring', color: '#c07a44', rarity: 'uncommon', count: 1200, value: 30, id: 49, size: 0.95, elong: 0.35, depth: [0.06, 0.3],
    name: { it: 'Anello di rame intrecciato', en: 'Braided copper ring' },
    story: { it: 'Tre fili intrecciati. Uno è più nuovo degli altri: l’anello è stato riparato con cura.', en: 'Three braided wires. One is newer: the ring was carefully mended.' },
  },
  {
    key: 'belt-buckle', art: 'buckle', color: '#a98a4a', rarity: 'uncommon', count: 1000, value: 24, id: 59, size: 1.15, elong: 0.5, depth: [0.08, 0.38],
    name: { it: 'Fibbia del postino', en: 'Postman’s buckle' },
    story: { it: 'Il corno postale è inciso al contrario. Allo specchio, però, è perfetto.', en: 'The post horn is engraved backwards. In a mirror it is perfect.' },
  },
  {
    key: 'swimmer-medal', art: 'medal', color: '#d6b257', rarity: 'rare', count: 190, value: 120, id: 83, size: 1.1, elong: 0.1, depth: [0.12, 0.38],
    name: { it: 'Medaglia della traversata', en: 'Lake crossing medal' },
    story: { it: 'Secondo posto alla traversata del lago. Sul retro, graffiato a mano: «Il primo barava».', en: 'Second place in the lake crossing. Scratched on the back: “The winner cheated.”' },
  },
  {
    key: 'silver-whistle', art: 'whistle', color: '#d3d8db', rarity: 'rare', count: 190, value: 110, id: 75, size: 1, elong: 0.6, depth: [0.1, 0.34],
    name: { it: 'Fischietto del capostazione', en: 'Stationmaster’s whistle' },
    story: { it: 'Suona ancora. Il treno di cui dava la partenza non è mai passato di qui.', en: 'It still works. The train it announced never came this way.' },
  },
  {
    key: 'gilded-compass', art: 'compass', color: '#e0b64a', rarity: 'exceptional', count: 20, value: 400, id: 89, size: 1.15, elong: 0.1, depth: [0.16, 0.4],
    name: { it: 'Bussola dorata', en: 'Gilded compass' },
    story: { it: 'L’ago indica sempre il villaggio. Chi l’ha persa, evidentemente, non voleva tornarci.', en: 'The needle always points to the village. Whoever lost it clearly did not want to go back.' },
  },
  {
    key: 'three-swallows', art: 'fibula', color: '#e3c069', rarity: 'unique', count: 5, value: 1500, id: 77, size: 1.05, elong: 0.55, depth: [0.16, 0.28],
    name: { it: 'Fibula delle tre rondini', en: 'Three Swallows brooch' },
    story: { it: 'Sul dorso sono incise due rondini. La terza è nascosta sotto la staffa, dove l’orafo firmava i lavori destinati alla sua famiglia.', en: 'Two swallows are engraved on the back. The third hides under the clasp, where the goldsmith signed the pieces meant for his own family.' },
  },
  {
    key: 'iron-nail', art: 'nail', color: '#7a5240', rarity: 'junk', count: 15000, value: 1, id: 14, size: 0.95, elong: 0.9, depth: [0.03, 0.28],
    name: { it: 'Chiodo di ferro', en: 'Iron nail' },
    story: { it: 'Teneva insieme qualcosa. Adesso tiene in tasca un po’ di ruggine.', en: 'It used to hold something together. Now it mostly holds rust.' },
  },
  {
    key: 'rusty-cap', art: 'cap', color: '#8a5a3c', rarity: 'junk', count: 9000, value: 1, id: 27, size: 1.05, elong: 0, depth: [0.02, 0.2],
    name: { it: 'Tappo arrugginito', en: 'Rusty bottle cap' },
    story: { it: 'Gazzosa, a giudicare dal profumo. Molto tempo fa.', en: 'Lemonade, judging by the smell. A long time ago.' },
  },
  {
    key: 'iron-scrap', art: 'scrap', color: '#6b4a3c', rarity: 'junk', count: 6000, value: 1, id: 20, size: 1.1, elong: 0.4, depth: [0.05, 0.32],
    name: { it: 'Frammento di ferro', en: 'Iron scrap' },
    story: { it: 'Potrebbe essere stato qualunque cosa. Ha scelto di non dirlo.', en: 'It could have been anything. It would rather not say.' },
  },
];
/** Quota di ogni tipo in un'arena del Dungeon: niente pezzi unici, quelli appartengono alla mappa del mese. */
export const ARENA_SHARE: Partial<Record<Rarity, number>> = { common: 0.78, uncommon: 0.18, rare: 0.03, exceptional: 0.01 };
/** Pezzi buoni e rottami sepolti in un'arena. */
export const ARENA_STOCK = { duel: { good: 240, junk: 100 }, team: { good: 500, junk: 200 } } as const;
/** Nel Dungeon tutti usano la stessa dotazione. */
export const ARENA_KIT = { detector: 'tasso', digger: 'vanghetta', pinpointer: 'pungiglione' } as const;
export const FIND = new Map(FINDS.map((f) => [f.key, f]));
export const findType = (key: string): FindType => {
  const f = FIND.get(key);
  if (!f) throw new Error(`reperto sconosciuto: ${key}`);
  return f;
};

// ---------------------------------------------------------------- strumenti

export interface DetectorModel { key: string; name: Text; price: number; /** m, su un bersaglio di taglia 1 */ depth: number; /** 0..1 */ stability: number; /** ms */ response: number; color: string }
export const DETECTORS: DetectorModel[] = [
  { key: 'grillo', name: { it: 'Grillo', en: 'Cricket' }, price: 0, depth: 0.3, stability: 0.45, response: 200, color: '#2f7f86' },
  { key: 'tasso', name: { it: 'Tasso', en: 'Badger' }, price: 180, depth: 0.36, stability: 0.65, response: 130, color: '#d9812e' },
  { key: 'gufo', name: { it: 'Gufo', en: 'Owl' }, price: 650, depth: 0.43, stability: 0.85, response: 70, color: '#c9a13a' },
];
export interface DiggerModel { key: string; name: Text; price: number; radius: number; bite: number; color: string }
export const DIGGERS: DiggerModel[] = [
  { key: 'paletta', name: { it: 'Paletta da giardino', en: 'Garden trowel' }, price: 0, radius: 0.13, bite: 0.09, color: '#7d8a8c' },
  { key: 'vanghetta', name: { it: 'Vanghetta', en: 'Hand spade' }, price: 90, radius: 0.17, bite: 0.11, color: '#b5642d' },
  { key: 'vanga', name: { it: 'Vanga dentata', en: 'Serrated spade' }, price: 260, radius: 0.21, bite: 0.13, color: '#c9a13a' },
];
export interface PinpointerModel { key: string; name: Text; price: number; /** m */ range: number; /** più alto = distingue meglio due punti vicini */ focus: number; color: string }
export const PINPOINTERS: PinpointerModel[] = [
  { key: 'spillo', name: { it: 'Spillo', en: 'Pin' }, price: 0, range: 0.24, focus: 1, color: '#d9812e' },
  { key: 'pungiglione', name: { it: 'Pungiglione', en: 'Stinger' }, price: 80, range: 0.3, focus: 1.9, color: '#c9a13a' },
];
/** Marker: si consumano piantandoli e tutti li vedono sulla mappa. Ognuno parte con qualche pezzo di scorta. */
export const MARKER_PRICE = 5, MARKERS_START = 3, MARKERS_MAX = 10;
export const BATTERY_PRICE = 5;
/** Minuti reali di luce con una batteria. */
export const BATTERY_MINUTES = 25;

export type ToolSlot = 'detector' | 'digger' | 'pinpointer';
export const BAG_CAPACITY = 40;
export const TOOLS: Record<ToolSlot, { key: string; name: Text; price: number; color: string }[]> = { detector: DETECTORS, digger: DIGGERS, pinpointer: PINPOINTERS };

/** Gli strumenti usano la stessa scala di rarità dei reperti: di serie, di mezzo, il migliore. */
export const toolRarity = (key: string): Rarity => (['common', 'rare', 'exceptional'] as const)[Object.values(TOOLS).reduce((n, l) => Math.max(n, l.findIndex((x) => x.key === key)), 0)];

// ---------------------------------------------------------------- abbigliamento

export type WearSlot = 'hat' | 'top' | 'legs' | 'boots' | 'patch';
export interface WearItem { key: string; slot: WearSlot; name: Text; price: number; tier: 1 | 2 | 3; style: string }
export const WEAR: WearItem[] = [
  { key: 'tee', slot: 'top', tier: 1, price: 0, style: 'tee', name: { it: 'Maglietta', en: 'T-shirt' } },
  { key: 'work-trousers', slot: 'legs', tier: 1, price: 0, style: 'plain', name: { it: 'Pantaloni da lavoro', en: 'Work trousers' } },
  { key: 'rubber-boots', slot: 'boots', tier: 1, price: 0, style: 'plain', name: { it: 'Stivali di gomma', en: 'Rubber boots' } },
  { key: 'beanie', slot: 'hat', tier: 1, price: 12, style: 'beanie', name: { it: 'Berretto di lana', en: 'Wool beanie' } },
  { key: 'cap', slot: 'hat', tier: 1, price: 15, style: 'cap', name: { it: 'Berretto con visiera', en: 'Peaked cap' } },
  { key: 'coin-patch', slot: 'patch', tier: 1, price: 10, style: 'coin', name: { it: 'Toppa con moneta', en: 'Coin patch' } },
  { key: 'field-hat', slot: 'hat', tier: 2, price: 70, style: 'brim', name: { it: 'Cappello da campo', en: 'Field hat' } },
  { key: 'field-jacket', slot: 'top', tier: 2, price: 140, style: 'jacket', name: { it: 'Giacca da campo', en: 'Field jacket' } },
  { key: 'pocket-trousers', slot: 'legs', tier: 2, price: 90, style: 'pockets', name: { it: 'Pantaloni con tasche', en: 'Pocket trousers' } },
  { key: 'hiking-boots', slot: 'boots', tier: 2, price: 110, style: 'laced', name: { it: 'Scarponi', en: 'Hiking boots' } },
  { key: 'swallow-jacket', slot: 'top', tier: 3, price: 900, style: 'swallows', name: { it: 'Giacca delle tre rondini', en: 'Three Swallows jacket' } },
  { key: 'gilded-hat', slot: 'hat', tier: 3, price: 600, style: 'gilded', name: { it: 'Cappello ricamato in oro', en: 'Gold-embroidered hat' } },
];
export const WEAR_BY_KEY = new Map(WEAR.map((w) => [w.key, w]));
export const FREE_WEAR = WEAR.filter((w) => w.price === 0).map((w) => w.key);
export const WEAR_COLORS = ['#d9812e', '#2f7f86', '#c9a13a', '#8c3b3b', '#4c6b3c', '#3d4a6b', '#e9dcc0', '#5a4334'] as const;

export type Outfit = Partial<Record<WearSlot, { key: string; color: number }>>;
export interface Body { sex?: 'male' | 'female'; skin: number; build: number; hair: number }
export const SKINS = ['#f1c9a5', '#d9a077', '#a86f4a', '#6f4530'] as const;
export const HAIRS = ['#3a2a20', '#8a5a2c', '#c9a13a', '#b9b4aa'] as const;
export const DEFAULT_OUTFIT: Outfit = { top: { key: 'tee', color: 0 }, legs: { key: 'work-trousers', color: 5 }, boots: { key: 'rubber-boots', color: 1 } };

export const UPGRADE_CHANCES = [100, 100, 100, 85, 70, 55, 40, 25, 10] as const;
export const upgradePrice = (level: number) => 25 * (level + 1) ** 2;

export function boosted<T extends DetectorModel | DiggerModel | PinpointerModel>(tool: T, level = 0): T {
  if (!level) return tool;
  const gain = 1 + level * 0.025;
  if ('depth' in tool) return { ...tool, depth: tool.depth * gain, response: Math.round(tool.response / gain), stability: tool.stability + (1 - tool.stability) * 0.05 * level };
  if ('radius' in tool) return { ...tool, radius: tool.radius * gain, bite: tool.bite * gain };
  return { ...tool, range: tool.range * gain, focus: tool.focus * gain };
}
