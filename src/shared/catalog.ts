// Catalogo del gioco: reperti, strumenti, abbigliamento. Dati puri, condivisi da server e browser.
export type Lang = 'it' | 'en';
export type Text = Record<Lang, string>;

export const RARITIES = ['junk', 'common', 'uncommon', 'rare', 'exceptional', 'unique', 'lore'] as const;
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
  /** le tavole di rame: si raccontano, non danno punti */
  lore: { xp: 0, points: 0 },
};

export type Art = 'coin' | 'ring' | 'chain' | 'seal' | 'plate' | 'brooch' | 'key' | 'crown' | 'goblet' | 'dagger' | 'compass' | 'buckle' | 'nail' | 'cap' | 'scrap' | 'iron';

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
  /** Peso in kg: ce l'hanno solo i pezzi di ferro sul fondo dell'acqua, che si recuperano soltanto con il magnete. */
  weight?: number;
}

type RelicSpec = [string, Art, Rarity, number, number, number, string, string, string];
const relics: RelicSpec[] = [
  ["copper-coin", "coin", "common", 1150, 6, 64, "#b8733a", "Monetina di rame", "Copper coin"],
  ["brass-button", "seal", "common", 1350, 4, 56, "#c79a3c", "Sigillo della posta", "Postal seal"],
  ["thimble", "ring", "common", 1350, 7, 51, "#c9b27a", "Fede d’ottone", "Brass wedding band"],
  ["goat-bell", "plate", "common", 1350, 9, 68, "#b08a45", "Targa dell’alpeggio", "Alpine plaque"],
  ["oak-penny", "coin", "common", 1350, 5, 61, "#987244", "Soldo della quercia", "Oak penny"],
  ["harbor-token", "coin", "common", 1350, 6, 60, "#c48857", "Gettone del porto", "Harbour token"],
  ["sun-penny", "coin", "common", 1350, 7, 67, "#cf944c", "Obolo del sole", "Sun obol"],
  ["iron-key", "key", "common", 1350, 5, 47, "#918778", "Chiave della locanda", "Inn key"],
  ["bronze-chain", "chain", "common", 1350, 9, 57, "#b9784d", "Girocollo di bronzo", "Bronze choker"],
  ["reed-ring", "ring", "common", 1350, 6, 54, "#b59364", "Anello di canna", "Reed band"],
  ["dog-tag", "plate", "common", 1350, 7, 59, "#a4acaf", "Piastrina del reggimento", "Regimental tag"],
  ["pine-brooch", "brooch", "common", 1350, 9, 55, "#b29a4f", "Spilla di pino", "Pine brooch"],
  ["silver-coin", "coin", "uncommon", 300, 26, 80, "#c9ced3", "Moneta d’argento del mulino", "Silver mill coin"],
  ["copper-ring", "ring", "uncommon", 300, 30, 49, "#c07a44", "Anello di rame intrecciato", "Braided copper ring"],
  ["belt-buckle", "buckle", "uncommon", 300, 24, 59, "#a98a4a", "Fibbia del postino", "Postman’s buckle"],
  ["rose-seal", "seal", "uncommon", 300, 27, 67, "#cb8b78", "Sigillo della rosa", "Rose seal"],
  ["stag-tag", "plate", "uncommon", 300, 25, 62, "#bca268", "Targa del cervo", "Stag plaque"],
  ["twin-key", "key", "uncommon", 300, 29, 73, "#ba9451", "Chiave a doppia mappa", "Double bit key"],
  ["star-chain", "chain", "uncommon", 300, 32, 68, "#c1c9d4", "Collana della stella", "Star necklace"],
  ["moon-band", "ring", "uncommon", 300, 25, 72, "#d0d9eb", "Anello lunare", "Moon ring"],
  ["rail-token", "coin", "uncommon", 300, 23, 71, "#c29b46", "Gettone della ferrovia", "Rail token"],
  ["lily-penny", "coin", "uncommon", 300, 28, 82, "#c6d0df", "Denaro del giglio", "Lily denier"],
  ["amber-pin", "brooch", "uncommon", 300, 31, 71, "#ca8c35", "Spilla d’ambra", "Amber brooch"],
  ["cross-pendant", "chain", "uncommon", 300, 33, 67, "#c19348", "Croce del pellegrino", "Pilgrim cross"],
  ["swimmer-medal", "seal", "rare", 28, 120, 83, "#d6b257", "Medaglia della traversata", "Lake crossing medal"],
  ["silver-whistle", "plate", "rare", 32, 110, 75, "#d3d8db", "Targa d’argento della stazione", "Silver station plaque"],
  ["ducal-coin", "coin", "rare", 32, 140, 86, "#dbab40", "Ducato del falco", "Falcon ducat"],
  ["ruby-ring", "ring", "rare", 32, 135, 77, "#e2ab4b", "Anello del cardinale", "Cardinal’s ring"],
  ["jade-chain", "chain", "rare", 32, 146, 71, "#d6b779", "Pendente di giada", "Jade pendant"],
  ["sun-buckle", "buckle", "rare", 32, 104, 73, "#ca9335", "Fibbia del solstizio", "Solstice buckle"],
  ["griffin-seal", "seal", "rare", 32, 118, 79, "#b7c9dc", "Sigillo della guardia", "Guard seal"],
  ["vault-key", "key", "rare", 32, 116, 73, "#dfb55a", "Chiave del tesoro", "Treasury key"],
  ["florin", "coin", "rare", 32, 125, 86, "#ebb047", "Fiorino della torre", "Tower florin"],
  ["opal-pin", "brooch", "rare", 32, 139, 80, "#c2cbd8", "Spilla d’opale", "Opal brooch"],
  ["violet-band", "ring", "rare", 32, 137, 74, "#bbbeca", "Anello d’ametista", "Amethyst ring"],
  ["pearl-chain", "chain", "rare", 32, 149, 76, "#e8bc68", "Collier di perle", "Pearl collar"],
  ["gilded-compass", "compass", "exceptional", 2, 400, 89, "#e0b64a", "Bussola dorata", "Gilded compass"],
  ["royal-cup", "goblet", "exceptional", 2, 480, 85, "#e4b249", "Calice reale", "Royal goblet"],
  ["lion-coin", "coin", "exceptional", 2, 450, 90, "#e5b144", "Aureo imperiale", "Imperial aureus"],
  ["azure-chain", "chain", "exceptional", 2, 465, 79, "#eed79b", "Collana delle maree", "Tide necklace"],
  ["duke-ring", "ring", "exceptional", 2, 410, 81, "#eeb952", "Anello ducale", "Ducal ring"],
  ["ice-crown", "crown", "exceptional", 2, 490, 83, "#bbdaec", "Diadema del ghiaccio", "Frost diadem"],
  ["sun-dagger", "dagger", "exceptional", 2, 475, 82, "#ced3d9", "Pugnale del sole", "Sun dagger"],
  ["moon-key", "key", "exceptional", 2, 430, 77, "#d1dbea", "Chiave delle maree", "Tide key"],
  ["empire-plate", "plate", "exceptional", 2, 425, 79, "#eac565", "Targa imperiale", "Imperial plaque"],
  ["aurora-pin", "brooch", "exceptional", 2, 470, 84, "#f6ce71", "Spilla dell’aurora", "Dawn brooch"],
  ["three-swallows", "brooch", "unique", 1, 1500, 77, "#e3c069", "Fibula delle tre rondini", "Three Swallows brooch"],
  ["eclipse-coin", "coin", "unique", 1, 1500, 91, "#ffd268", "Statere dell’eclissi", "Eclipse stater"],
  ["wild-crown", "crown", "unique", 1, 1500, 86, "#f5b94c", "Corona delle sette vette", "Crown of Seven Peaks"],
  ["oath-blade", "dagger", "unique", 1, 1500, 83, "#a8dcef", "Lama del giuramento", "Oath blade"],
  ["heart-lake", "chain", "unique", 1, 1500, 80, "#f7d78d", "Cuore del lago", "Heart of the lake"],
];
const details: Partial<Record<Art,[string,string]>> = {
  coin:['Il conio decentrato lascia un sottile bordo liscio.','The off-centre strike left a smooth edge.'],
  ring:['Sotto la fascia si intravede il marchio di un orafo.','A tiny maker’s mark hides inside the band.'],
  plate:['Due fori sul retro conservano tracce dei rivetti.','The back still bears traces of two rivets.'],
  chain:['L’ultima maglia è stata saldata a mano.','The last link was soldered by hand.'],
  key:['Nelle tacche della chiave è rimasta cera rossa.','Red wax still fills the grooves.'],
};
const legends:Record<string,[string,string]> = {
  'three-swallows':['Tre rondini in volo ricordano il ritorno dei figli dell’orafo.','Three swallows mark the homecoming of the goldsmith’s children.'],
  'eclipse-coin':['Un disco di ossidiana copre il sole. Fu battuta una sola moneta.','Obsidian veils the sun. Only one coin was struck.'],
  'wild-crown':['Ogni punta corrisponde a una vetta della valle.','Each spike traces a peak of the valley.'],
  'oath-blade':['Due guardie incrociate custodiscono il sigillo di un patto.','Twin guards protect the seal of a pact.'],
  'heart-lake':['La pietra cambia colore sotto la superficie dell’acqua.','The gem changes colour under water.'],
};
export const FINDS: FindType[] = [
  ...relics.map(([key,art,rarity,count,value,id,color,it,en]):FindType=>{
    const [a,b]=legends[key]??details[art]??['Il bordo reca i segni di una lavorazione a bulino.','Fine engraving marks run along the rim.'];
    const size=art==='ring'?0.95:['plate','goblet','compass','crown','buckle'].includes(art)?1.15:1;
    const elong=['key','dagger'].includes(art)?0.65:['ring','brooch','chain','plate','buckle'].includes(art)?0.35:0;
    const depth:[number,number]=rarity==='unique'?[0.16,0.28]:rarity==='exceptional'?[0.16,0.4]:rarity==='rare'?[0.1,0.36]:rarity==='uncommon'?[0.08,0.34]:[0.05,0.3];
    return {key,art,rarity,count,value,id,color,name:{it,en},story:{it:a,en:b},depth,size,elong};
  }),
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
type SunkSpec = [string, Rarity, number, number, number, string, string, string, string, string];
/** Ferro sul fondo di laghi e torrenti: chiave, rarità, quantità, valore, kg, colore, nome e storia. */
const sunk: SunkSpec[] = [
  ['tin-can', 'junk', 260, 1, 0.2, '#8a8f8c', 'Barattolo di latta', 'Tin can', 'Pesche sciroppate. Il fondo del lago le ha digerite.', 'Peaches in syrup. The lake bed has digested them.'],
  ['old-bolt', 'junk', 240, 1, 0.5, '#7d5a44', 'Bullone di ferro', 'Iron bolt', 'Da qualche parte c’è un ponte con un bullone in meno.', 'Somewhere a bridge is one bolt short.'],
  ['mooring-chain', 'junk', 160, 2, 9, '#6d5a4c', 'Catena d’ormeggio', 'Mooring chain', 'Teneva ferma una barca. Ora la barca dov’è?', 'It kept a boat in place. Where is the boat now?'],
  ['horseshoe', 'common', 140, 6, 1.2, '#8c7462', 'Ferro di cavallo del guado', 'Ford horseshoe', 'Il cavallo è arrivato all’altra riva. Il ferro no.', 'The horse made it across. The shoe did not.'],
  ['mill-padlock', 'common', 130, 8, 1.6, '#a58a52', 'Lucchetto del mulino', 'Mill padlock', 'Chiuso. La chiave è sempre stata il problema.', 'Locked. The key was always the problem.'],
  ['cast-pan', 'common', 130, 7, 3, '#4f5357', 'Padella di ghisa', 'Cast iron pan', 'Un pescatore l’ha persa insieme alla cena.', 'An angler lost it together with dinner.'],
  ['miner-lamp', 'common', 120, 10, 2.2, '#b18a48', 'Lanterna del barcaiolo', 'Ferryman lantern', 'Ha illuminato la traversata fino a un certo punto.', 'It lit the crossing, up to a point.'],
  ['mill-cog', 'common', 120, 9, 11, '#776557', 'Ingranaggio del mulino', 'Mill cog', 'Undici denti buoni e uno spezzato, quello che ha fermato la macina.', 'Eleven good teeth and a broken one: the one that stopped the mill.'],
  ['cannonball', 'uncommon', 70, 26, 14, '#5c6266', 'Palla di cannone', 'Cannonball', 'Mirava al ponte. Ha mancato il ponte.', 'It was aimed at the bridge. It missed the bridge.'],
  ['ford-helmet', 'uncommon', 60, 32, 4, '#93a0a6', 'Elmo del guado', 'Ford helmet', 'Ammaccato sul lato sinistro, dove si guarda la corrente.', 'Dented on the left, the side that faces the current.'],
  ['boat-anchor', 'uncommon', 50, 34, 28, '#66717a', 'Ancora della barca', 'Boat anchor', 'Ha fatto il suo lavoro meglio del previsto.', 'It did its job better than expected.'],
  ['river-sword', 'rare', 18, 135, 3, '#aebcc6', 'Spada del torrente', 'River sword', 'Gettata in acqua di proposito: il nodo sull’elsa è un giuramento.', 'Thrown in on purpose: the knot on the hilt is an oath.'],
  ['ferry-bell', 'rare', 12, 160, 42, '#c1974e', 'Campana del traghetto', 'Ferry bell', 'Chi abita sulla riva giura di sentirla nelle notti di nebbia.', 'People on the shore swear they hear it on foggy nights.'],
  ['strongbox', 'exceptional', 5, 460, 85, '#6b7f86', 'Forziere del dazio', 'Toll strongbox', 'Tre serrature, nessuna forzata. Qualcuno voleva tornare a prenderlo.', 'Three locks, none of them forced. Someone meant to come back for it.'],
  ['king-trident', 'unique', 1, 1600, 24, '#e4b956', 'Tridente del Re Pescatore', 'Trident of the Fisher King', 'Le tre punte segnano i tre laghi più antichi della valle.', 'Its three points mark the three oldest lakes in the valley.'],
];
// in fondo all'elenco: l'indice dei reperti già sepolti non cambia
FINDS.push(...sunk.map(([key, rarity, count, value, weight, color, it, en, sit, sen]): FindType => ({ key, art: 'iron', rarity, count, value, weight, color, name: { it, en }, story: { it: sit, en: sen }, id: 20, size: 1, elong: 0, depth: [0.1, 0.1] })));
/** Pezzo che sta sul fondo dell'acqua. */
export const isSunk = (f: FindType): boolean => f.weight !== undefined;
/** Quota di ogni tipo in un'arena del Dungeon: niente pezzi unici, quelli appartengono alla mappa del mese. */
export const ARENA_SHARE: Partial<Record<Rarity, number>> = { common: 0.78, uncommon: 0.18, rare: 0.03, exceptional: 0.01 };
/** Pezzi buoni e rottami sepolti in un'arena. */
export const ARENA_STOCK = { duel: { good: 240, junk: 100, sunk: 28 }, team: { good: 500, junk: 200, sunk: 44 } } as const;
/** Nel Dungeon tutti usano la stessa dotazione. */
export const ARENA_KIT = { detector: 'tasso', digger: 'vanghetta', pinpointer: 'pungiglione', magnet: 'polpo' } as const;
export const FIND = new Map(FINDS.map((f) => [f.key, f]));
export const TABLET:FindType={key:'copper-tablet',art:'plate',rarity:'lore',name:{it:'Tavola di rame',en:'Copper tablet'},story:{it:'Conservata nella Hall of Fame',en:'Kept in the Hall of Fame'},count:20,color:'#c07e50',id:69,value:0,depth:[0.05,0.2],size:1.15,elong:0};
FIND.set(TABLET.key,TABLET);
export const TARGETS=[...FINDS,TABLET];
/** Caddy: colori fra cui scegliere comprandolo, prezzi in monete, ore vere di noleggio. */
export const CADDY_COLORS: { color: string; name: Text }[] = [
  { color: '#2f7f86', name: { it: 'petrolio', en: 'teal' } }, { color: '#d9812e', name: { it: 'arancio', en: 'orange' } }, { color: '#c9a13a', name: { it: 'ocra', en: 'ochre' } }, { color: '#b5342b', name: { it: 'rosso', en: 'red' } },
  { color: '#2f5fa8', name: { it: 'blu', en: 'blue' } }, { color: '#4f8a3a', name: { it: 'verde', en: 'green' } }, { color: '#7a4a9a', name: { it: 'viola', en: 'purple' } }, { color: '#d9739b', name: { it: 'rosa', en: 'pink' } },
  { color: '#6fb7d6', name: { it: 'celeste', en: 'sky blue' } }, { color: '#e9e4d6', name: { it: 'bianco', en: 'white' } }, { color: '#7d858a', name: { it: 'grigio', en: 'grey' } }, { color: '#2b2f33', name: { it: 'nero', en: 'black' } },
];
export const CADDY_PRICE = 900, CADDY_RESALE = 450, CADDY_RENT = 20, CADDY_HOURS = 12;
/** Un caddy comprato è un oggetto dello zaino: si vende, si scambia e va all'asta come gli altri. */
export const caddyKey = (color: number): string => `caddy-${color}`;
export const isCaddy = (key: string): boolean => key.startsWith('caddy-');
export const caddyColor = (key: string): number => Number(key.slice(6));
CADDY_COLORS.forEach((c, i) => FIND.set(caddyKey(i), { key: caddyKey(i), art: 'iron', rarity: 'exceptional', name: { it: `Caddy ${c.name.it}`, en: `${c.name.en[0].toUpperCase()}${c.name.en.slice(1)} caddy` },
  story: { it: 'Tutto tuo: con C appare accanto a te, e con C se ne va.', en: 'All yours: press C and it appears beside you, press C and it goes.' }, count: 0, value: CADDY_RESALE, color: c.color, id: 0, size: 1, elong: 0, depth: [0, 0] }));
export const findType = (key: string): FindType => {
  const f = FIND.get(key);
  if (!f) throw new Error(`reperto sconosciuto: ${key}`);
  return f;
};

// ---------------------------------------------------------------- strumenti

export interface DetectorModel { key: string; name: Text; price: number; /** m, su un bersaglio di taglia 1 */ depth: number; /** 0..1 */ stability: number; /** ms */ response: number; color: string }
export const DETECTORS: DetectorModel[] = [
  { key: 'grillo', name: { it: 'Grillo', en: 'Cricket' }, price: 0, depth: 0.3, stability: 0.45, response: 200, color: '#2f7f86' },
  { key: 'riccio', name: { it: 'Riccio', en: 'Hedgehog' }, price: 70, depth: 0.32, stability: 0.4, response: 150, color: '#8a6a42' },
  { key: 'tasso', name: { it: 'Tasso', en: 'Badger' }, price: 180, depth: 0.36, stability: 0.65, response: 130, color: '#d9812e' },
  { key: 'volpe', name: { it: 'Volpe', en: 'Fox' }, price: 280, depth: 0.34, stability: 0.6, response: 75, color: '#d2542c' },
  { key: 'lontra', name: { it: 'Lontra', en: 'Otter' }, price: 340, depth: 0.37, stability: 0.88, response: 170, color: '#3f7fa6' },
  { key: 'talpa', name: { it: 'Talpa', en: 'Mole' }, price: 460, depth: 0.425, stability: 0.55, response: 190, color: '#7a5f94' },
  { key: 'falco', name: { it: 'Falco', en: 'Falcon' }, price: 560, depth: 0.39, stability: 0.74, response: 55, color: '#b9c4cb' },
  { key: 'gufo', name: { it: 'Gufo', en: 'Owl' }, price: 650, depth: 0.43, stability: 0.85, response: 70, color: '#c9a13a' },
];
export interface DiggerModel { key: string; name: Text; price: number; radius: number; bite: number; color: string }
export const DIGGERS: DiggerModel[] = [
  { key: 'paletta', name: { it: 'Paletta da giardino', en: 'Garden trowel' }, price: 0, radius: 0.13, bite: 0.09, color: '#7d8a8c' },
  { key: 'cazzuola', name: { it: 'Cazzuola', en: 'Mason trowel' }, price: 40, radius: 0.12, bite: 0.115, color: '#a9b1b4' },
  { key: 'vanghetta', name: { it: 'Vanghetta', en: 'Hand spade' }, price: 90, radius: 0.17, bite: 0.11, color: '#b5642d' },
  { key: 'zappetta', name: { it: 'Zappetta', en: 'Hand hoe' }, price: 130, radius: 0.2, bite: 0.085, color: '#5f8a4a' },
  { key: 'carotatore', name: { it: 'Carotatore', en: 'Plug cutter' }, price: 170, radius: 0.135, bite: 0.15, color: '#3f7fa6' },
  { key: 'badile', name: { it: 'Badile', en: 'Round shovel' }, price: 210, radius: 0.2, bite: 0.12, color: '#a5462f' },
  { key: 'piccozza', name: { it: 'Piccozza', en: 'Pick' }, price: 240, radius: 0.15, bite: 0.16, color: '#6a7a8c' },
  { key: 'vanga', name: { it: 'Vanga dentata', en: 'Serrated spade' }, price: 260, radius: 0.21, bite: 0.13, color: '#c9a13a' },
];
export interface PinpointerModel { key: string; name: Text; price: number; /** m */ range: number; /** più alto = distingue meglio due punti vicini */ focus: number; color: string }
export const PINPOINTERS: PinpointerModel[] = [
  { key: 'spillo', name: { it: 'Spillo', en: 'Pin' }, price: 0, range: 0.24, focus: 1, color: '#d9812e' },
  { key: 'ago', name: { it: 'Ago', en: 'Needle' }, price: 30, range: 0.22, focus: 1.5, color: '#c9ced1' },
  { key: 'pungiglione', name: { it: 'Pungiglione', en: 'Stinger' }, price: 80, range: 0.3, focus: 1.9, color: '#c9a13a' },
  { key: 'lucciola', name: { it: 'Lucciola', en: 'Firefly' }, price: 120, range: 0.34, focus: 1.2, color: '#8fbf3f' },
  { key: 'zanzara', name: { it: 'Zanzara', en: 'Mosquito' }, price: 160, range: 0.26, focus: 2.6, color: '#7a68b8' },
  { key: 'scorpione', name: { it: 'Scorpione', en: 'Scorpion' }, price: 220, range: 0.36, focus: 1.6, color: '#a5303b' },
  { key: 'calabrone', name: { it: 'Calabrone', en: 'Hornet' }, price: 300, range: 0.35, focus: 2.3, color: '#e0b020' },
];
export interface MagnetModel { key: string; name: Text; price: number; /** m di corda */ rope: number; /** m entro cui il ferro si attacca */ grip: number; /** kg che regge */ force: number; color: string }
export const MAGNETS: MagnetModel[] = [
  { key: 'girino', name: { it: 'Girino', en: 'Tadpole' }, price: 0, rope: 5, grip: 0.38, force: 35, color: '#2f7f86' },
  { key: 'granchio', name: { it: 'Granchio', en: 'Crab' }, price: 60, rope: 5.5, grip: 0.46, force: 45, color: '#c2452d' },
  { key: 'polpo', name: { it: 'Polpo', en: 'Octopus' }, price: 160, rope: 7, grip: 0.5, force: 80, color: '#d9812e' },
  { key: 'anguilla', name: { it: 'Anguilla', en: 'Eel' }, price: 230, rope: 10, grip: 0.42, force: 70, color: '#4f7a55' },
  { key: 'razza', name: { it: 'Razza', en: 'Ray' }, price: 300, rope: 6.5, grip: 0.72, force: 90, color: '#5f86ad' },
  { key: 'squalo', name: { it: 'Squalo', en: 'Shark' }, price: 420, rope: 8, grip: 0.5, force: 150, color: '#8a97a2' },
  { key: 'balena', name: { it: 'Balena', en: 'Whale' }, price: 520, rope: 7, grip: 0.66, force: 200, color: '#2f4f7a' },
  { key: 'kraken', name: { it: 'Kraken', en: 'Kraken' }, price: 560, rope: 9.5, grip: 0.62, force: 160, color: '#c9a13a' },
];
/** m/s a cui il magnete striscia sul fondo quando non regge niente. */
export const DRAG_SPEED = 2.1;
/** Velocità a cui si può tirare un pezzo senza che si stacchi: più pesa rispetto alla forza del magnete, più si va piano. */
export const haulSpeed = (weight: number, force: number): number => 1.5 * (1 - 0.7 * Math.min(1, weight / force));
/** Marker: si consumano piantandoli e tutti li vedono sulla mappa. Ognuno parte con qualche pezzo di scorta. */
export const MARKER_PRICE = 5, MARKERS_START = 3, MARKERS_MAX = 10;
/** Durata di un marker piantato: due ore vere, anche a gioco chiuso. */
export const MARKER_LIFE = 2 * 3600_000;
/** Quanto resta a terra un oggetto gettato. */
export const TOSS_LIFE = 5 * 60_000;
/** Monete per ora vera di un pezzo esposto nella collezione: in poco più di un giorno rende quanto venderlo. */
export const MUSEUM_PAY: Partial<Record<Rarity, number>> = { rare: 4, exceptional: 15, unique: 50 };
export const museumPay = (key: string): number => MUSEUM_PAY[findType(key).rarity] ?? 0;
/** Attesa fra una scavata e l'altra, in ms. */
export const DIG_COOLDOWN = 1000;
export const BATTERY_PRICE = 5;
/** Minuti reali di luce con una batteria. */
export const BATTERY_MINUTES = 25;

export type ToolSlot = 'detector' | 'digger' | 'pinpointer' | 'magnet';
export const BAG_CAPACITY = 40;
export const TOOLS: Record<ToolSlot, { key: string; name: Text; price: number; color: string }[]> = { detector: DETECTORS, digger: DIGGERS, pinpointer: PINPOINTERS, magnet: MAGNETS };

/** Pregio e livello richiesto da ogni strumento; chi non è in elenco è di serie. */
const GRADES: Record<string, [Rarity, number]> = {
  riccio: ['uncommon', 1], tasso: ['rare', 2], volpe: ['rare', 3], lontra: ['rare', 3], talpa: ['rare', 4], falco: ['exceptional', 5], gufo: ['exceptional', 5],
  cazzuola: ['uncommon', 1], vanghetta: ['rare', 2], zappetta: ['rare', 2], carotatore: ['rare', 3], badile: ['rare', 4], piccozza: ['exceptional', 4], vanga: ['exceptional', 5],
  ago: ['uncommon', 1], pungiglione: ['rare', 2], lucciola: ['rare', 2], zanzara: ['rare', 3], scorpione: ['exceptional', 4], calabrone: ['exceptional', 5],
  granchio: ['uncommon', 1], polpo: ['rare', 2], anguilla: ['rare', 3], razza: ['rare', 3], squalo: ['exceptional', 4], balena: ['exceptional', 5], kraken: ['exceptional', 5],
};
export const toolRarity = (key: string): Rarity => GRADES[key]?.[0] ?? 'common';
export const toolLevel = (key: string): number => GRADES[key]?.[1] ?? 1;

// ---------------------------------------------------------------- abbigliamento

/** Dove si attaccano gli adesivi sullo zaino: tre dietro, uno sopra, due ai fianchi. */
export const STICKER_SPOTS = ['backL', 'backC', 'backR', 'lid', 'sideL', 'sideR'] as const;
export type StickerSpot = (typeof STICKER_SPOTS)[number];
export type WearSlot = 'hat' | 'top' | 'legs' | 'boots' | 'patch' | StickerSpot;
export type WearKind = Exclude<WearSlot, StickerSpot> | 'sticker';
export const isSpot = (s: string): s is StickerSpot => (STICKER_SPOTS as readonly string[]).includes(s);
export const wearKind = (s: WearSlot): WearKind => (isSpot(s) ? 'sticker' : s);
export interface WearItem { key: string; slot: WearKind; name: Text; price: number; exclusive?: boolean; tier: 1 | 2 | 3; style: string; /** livello richiesto per comprarlo */ level?: number; /** colore di partenza degli adesivi */ color?: number }
export const WEAR: WearItem[] = [
  {"key": "wear-miner", "slot": "hat", "style": "miner", "tier": 1, "price": 30, "name": {"it": "Casco da minatore", "en": "Miner helmet"}},
  {"key": "wear-sailor", "slot": "hat", "style": "sailor", "tier": 2, "price": 70, "name": {"it": "Berretto di marina", "en": "Sailor cap"}},
  {"key": "wear-ranger", "slot": "hat", "style": "ranger", "tier": 2, "price": 100, "name": {"it": "Cappello del ranger", "en": "Ranger hat"}},
  {"key": "wear-pilot", "slot": "hat", "style": "pilot", "tier": 3, "price": 170, "name": {"it": "Casco da aviatore", "en": "Aviator helmet"}},
  {"key": "wear-wizard", "slot": "hat", "style": "wizard", "tier": 3, "price": 230, "name": {"it": "Cappello dell’alchimista", "en": "Alchemist hat"}},
  {"key": "wear-royal", "slot": "hat", "style": "royal", "tier": 3, "price": 340, "name": {"it": "Corona del marchesato", "en": "Marchionial crown"}},
  {"key": "wear-navy", "slot": "top", "style": "navy", "tier": 1, "price": 30, "name": {"it": "Maglia a righe", "en": "Striped jumper"}},
  {"key": "wear-fisher", "slot": "top", "style": "fisher", "tier": 2, "price": 70, "name": {"it": "Gilet da pesca", "en": "Angler vest"}},
  {"key": "wear-rescue", "slot": "top", "style": "rescue", "tier": 2, "price": 100, "name": {"it": "Giubbotto di soccorso", "en": "Rescue jacket"}},
  {"key": "wear-scout", "slot": "top", "style": "scout", "tier": 3, "price": 170, "name": {"it": "Camicia da esploratore", "en": "Scout shirt"}},
  {"key": "wear-fur", "slot": "top", "style": "fur", "tier": 3, "price": 230, "name": {"it": "Parka del Nord", "en": "Northern parka"}},
  {"key": "wear-guard", "slot": "top", "style": "guard", "tier": 3, "price": 340, "name": {"it": "Uniforme della guardia", "en": "Guard uniform"}},
  {"key": "wear-sash", "slot": "top", "style": "sash", "tier": 3, "price": 420, "name": {"it": "Tunica da viaggio", "en": "Traveller tunic"}},
  {"key": "wear-knight", "slot": "top", "style": "knight", "tier": 3, "price": 610, "exclusive": true, "name": {"it": "Corazza da torneo", "en": "Tournament armour"}},
  {"key": "wear-sideband", "slot": "legs", "style": "sideband", "tier": 1, "price": 30, "name": {"it": "Pantaloni da corsa", "en": "Track trousers"}},
  {"key": "wear-hunter", "slot": "legs", "style": "hunter", "tier": 2, "price": 70, "name": {"it": "Pantaloni da bosco", "en": "Woodland trousers"}},
  {"key": "wear-knees", "slot": "legs", "style": "knees", "tier": 2, "price": 100, "name": {"it": "Jeans con toppe", "en": "Patched jeans"}},
  {"key": "wear-armour", "slot": "legs", "style": "armour", "tier": 3, "price": 170, "exclusive": true, "name": {"it": "Gambali della guardia", "en": "Guard leggings"}},
  {"key": "wear-mud", "slot": "boots", "style": "mud", "tier": 1, "price": 30, "name": {"it": "Stivali da guado", "en": "Wading boots"}},
  {"key": "wear-runner", "slot": "boots", "style": "runner", "tier": 2, "price": 70, "name": {"it": "Scarpe da corsa", "en": "Running shoes"}},
  {"key": "wear-polar", "slot": "boots", "style": "polar", "tier": 2, "price": 100, "name": {"it": "Scarponi da neve", "en": "Snow boots"}},
  {"key": "wear-steel", "slot": "boots", "style": "steel", "tier": 3, "price": 170, "name": {"it": "Stivali rinforzati", "en": "Steel boots"}},
  {"key": "wear-medic", "slot": "patch", "style": "medic", "tier": 1, "price": 30, "name": {"it": "Croce del soccorso", "en": "Rescue cross"}},
  {"key": "wear-sun", "slot": "patch", "style": "sun", "tier": 2, "price": 70, "name": {"it": "Sole nascente", "en": "Rising sun"}},
  {"key": "wear-anchor", "slot": "patch", "style": "anchor", "tier": 2, "price": 100, "name": {"it": "Ancora del porto", "en": "Harbour anchor"}},
  {"key": "wear-crystal", "slot": "patch", "style": "crystal", "tier": 3, "price": 170, "name": {"it": "Cristallo di vetta", "en": "Summit crystal"}},
  {"key": "wear-leaf", "slot": "patch", "style": "leaf", "tier": 3, "price": 230, "name": {"it": "Foglia di quercia", "en": "Oak leaf"}},
  { key:'first-signal', slot:'patch', tier:1, price:0, exclusive:true, style:'star', name:{it:'Stella di Ottone',en:'Brass star'} },
  { key:'trail', slot:'top', tier:2, price:0, exclusive:true, style:'trail', name:{it:'Giacca del sentiero',en:'Trail jacket'} },
  { key:'summit', slot:'hat', tier:3, price:0, exclusive:true, style:'summit', name:{it:'Cappello delle vette',en:'Summit hat'} },
  ...['gold','silver','bronze','ten','hundred'].map((key,i): WearItem => ({
    key, slot:i<3?'top':'patch', tier:3, price:0, exclusive:true, style:key,
    name:{it:['Giacca del campione','Giacca argento','Giacca bronzo','Distintivo Top 10','Distintivo Top 100'][i],
          en:['Champion jacket','Silver jacket','Bronze jacket','Top 10 badge','Top 100 badge'][i]}
  })),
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
  { key: 'sticker-smile', slot: 'sticker', style: 'smile', tier: 1, price: 8, color: 2, name: { it: 'Faccina', en: 'Smiley' } },
  { key: 'sticker-heart', slot: 'sticker', style: 'heart', tier: 1, price: 12, color: 13, name: { it: 'Cuore', en: 'Heart' } },
  { key: 'sticker-star', slot: 'sticker', style: 'star', tier: 1, price: 15, color: 1, name: { it: 'Stella', en: 'Star' } },
  { key: 'sticker-clover', slot: 'sticker', style: 'clover', tier: 1, price: 25, color: 4, name: { it: 'Quadrifoglio', en: 'Four-leaf clover' } },
  { key: 'sticker-mushroom', slot: 'sticker', style: 'mushroom', tier: 2, price: 40, color: 13, name: { it: 'Fungo', en: 'Mushroom' } },
  { key: 'sticker-signal', slot: 'sticker', style: 'signal', tier: 2, price: 55, color: 5, name: { it: 'Bip bip', en: 'Beep beep' } },
  { key: 'sticker-fox', slot: 'sticker', style: 'fox', tier: 2, price: 70, color: 0, name: { it: 'Volpe', en: 'Fox' } },
  { key: 'sticker-ufo', slot: 'sticker', style: 'ufo', tier: 2, price: 90, color: 10, name: { it: 'UFO', en: 'UFO' } },
  { key: 'sticker-skull', slot: 'sticker', style: 'skull', tier: 3, price: 120, color: 8, name: { it: 'Teschio', en: 'Skull' } },
  { key: 'sticker-flame', slot: 'sticker', style: 'flame', tier: 3, price: 150, color: 0, name: { it: 'Fiamma', en: 'Flame' } },
  { key: 'sticker-rainbow', slot: 'sticker', style: 'rainbow', tier: 3, price: 200, color: 11, name: { it: 'Arcobaleno', en: 'Rainbow' } },
  { key: 'sticker-grail', slot: 'sticker', style: 'grail', tier: 3, price: 320, color: 3, name: { it: 'Santo Graal', en: 'Holy Grail' } },
];
export type ArmourStyle = 'hide' | 'iron' | 'bronze' | 'tiger' | 'dragon' | 'night' | 'lion' | 'aurora' | 'grail';
export const ARMOUR_SLOTS = ['hat', 'top', 'legs', 'boots'] as const;
export type ArmourSlot = (typeof ARMOUR_SLOTS)[number];
type Pair = readonly [it: string, en: string];
/** Tenute da cercatore a fasce di livello: più si sale, più sono ricche. Le chiavi restano quelle salvate nei mondi. `price` = tutto il completo. */
const SUITS: ({ style: ArmourStyle; level: number; price: number; tier: 1 | 2 | 3; name: Pair } & Record<ArmourSlot, Pair>)[] = [
  { style: 'hide', level: 1, price: 120, tier: 1, name: ['Apprendista cercatore', 'Apprentice seeker'], top: ['Gilet delle prime uscite', 'First outing vest'], hat: ['Cuffia con occhialoni', 'Goggle cap'], legs: ['Pantaloni con tasche', 'Pocket trousers'], boots: ['Scarponi allacciati', 'Laced boots'] },
  { style: 'iron', level: 3, price: 280, tier: 1, name: ['Minatore di Fondovalle', 'Deep valley miner'], top: ['Imbracatura da miniera', 'Mine harness'], hat: ['Casco con lampada', 'Lamp helmet'], legs: ['Pantaloni da galleria', 'Tunnel trousers'], boots: ['Scarponi con puntale', 'Toe-cap boots'] },
  { style: 'bronze', level: 5, price: 560, tier: 2, name: ['Inventore d’ottone', 'Brass inventor'], top: ['Gilet a ingranaggi', 'Clockwork vest'], hat: ['Occhialoni d’ottone', 'Brass goggles'], legs: ['Pantaloni da officina', 'Workshop trousers'], boots: ['Scarponi a ingranaggi', 'Clockwork boots'] },
  { style: 'tiger', level: 8, price: 1100, tier: 2, name: ['Esploratore della giungla', 'Jungle explorer'], top: ['Sahariana con binocolo', 'Safari vest with binoculars'], hat: ['Cappello a tesa larga', 'Wide-brim hat'], legs: ['Pantaloni da spedizione', 'Expedition trousers'], boots: ['Scarponi da sentiero', 'Trail boots'] },
  { style: 'dragon', level: 12, price: 2200, tier: 2, name: ['Palombaro dei relitti', 'Wreck diver'], top: ['Muta con manometro', 'Suit with pressure gauge'], hat: ['Casco con oblò', 'Porthole helmet'], legs: ['Zavorre da fondale', 'Seabed weights'], boots: ['Scarponi di rame', 'Copper boots'] },
  { style: 'night', level: 16, price: 4200, tier: 3, name: ['Cercatore notturno', 'Night seeker'], top: ['Giubbotto con schermo', 'Screen jacket'], hat: ['Visore a quattro lenti', 'Four-lens visor'], legs: ['Pantaloni a profili accesi', 'Lit-line trousers'], boots: ['Scarponi con faretto', 'Spotlight boots'] },
  { style: 'lion', level: 21, price: 8000, tier: 3, name: ['Cercatore d’oro', 'Gold prospector'], top: ['Panciotto delle monete', 'Coin waistcoat'], hat: ['Cappello della pepita', 'Nugget hat'], legs: ['Pantaloni del filone', 'Lode trousers'], boots: ['Scarponi dorati', 'Golden boots'] },
  { style: 'aurora', level: 27, price: 15000, tier: 3, name: ['Cacciatore di cristalli', 'Crystal hunter'], top: ['Gilet dei campioni', 'Sample vest'], hat: ['Casco del geode', 'Geode helmet'], legs: ['Pantaloni da grotta', 'Cave trousers'], boots: ['Scarponi di cristallo', 'Crystal boots'] },
  { style: 'grail', level: 34, price: 28000, tier: 3, name: ['Custode del Graal', 'Grail keeper'], top: ['Gilet del ritrovamento', 'Vest of the great find'], hat: ['Cappello della piastra di luce', 'Hat of the coil of light'], legs: ['Pantaloni della leggenda', 'Trousers of legend'], boots: ['Scarponi della leggenda', 'Boots of legend'] },
];
const SHARE: Record<ArmourSlot, number> = { top: 0.4, hat: 0.25, legs: 0.2, boots: 0.15 };
export interface Suit { style: ArmourStyle; level: number; tier: 1 | 2 | 3; name: Text; keys: Record<ArmourSlot, string> }
export const ARMOURS: Suit[] = SUITS.map((s) => ({ style: s.style, level: s.level, tier: s.tier, name: { it: s.name[0], en: s.name[1] }, keys: Object.fromEntries(ARMOUR_SLOTS.map((k) => [k, `armour-${s.style}-${k}`])) as Record<ArmourSlot, string> }));
WEAR.push(...SUITS.flatMap((s) => ARMOUR_SLOTS.map((k): WearItem => ({ key: `armour-${s.style}-${k}`, slot: k, tier: s.tier, price: Math.round((s.price * SHARE[k]) / 5) * 5, style: s.style, level: s.level, name: { it: s[k][0], en: s[k][1] } }))));
/** Solo i pezzi delle tenute si potenziano dal fabbro e brillano. */
export const isArmour = (key: string): boolean => key.startsWith('armour-') && WEAR_BY_KEY.has(key);
/** Colore del luccichio: 0 niente, 1 appena accennato, poi azzurro a +7, viola a +8, oro a +9. */
export const glowOf = (plus = 0): number => (plus >= 7 ? plus - 5 : plus >= 5 ? 1 : 0);
/** Il completo indossato con i suoi potenziamenti, com'è mandato a tutti. */
export function worn(o: Outfit, upgrades: Record<string, number>): Outfit {
  return Object.fromEntries(Object.entries(o).map(([slot, w]) => { const n = w && isArmour(w.key) ? upgrades[w.key] ?? 0 : 0; return [slot, w && { key: w.key, color: w.color, ...(n ? { plus: n } : {}) }]; }));
}
export const WEAR_BY_KEY = new Map(WEAR.map((w) => [w.key, w]));
export const FREE_WEAR = WEAR.filter((w) => !w.exclusive && w.price === 0).map((w) => w.key);
export const WEAR_COLORS = ['#d9812e', '#2f7f86', '#c9a13a', '#8c3b3b', '#4c6b3c', '#3d4a6b', '#e9dcc0', '#5a4334','#212330','#bb6da5','#5bc6d1','#f5eede','#6c42ac','#bf252b','#29492f','#ffb332'] as const;

export type Outfit = Partial<Record<WearSlot, { key: string; color: number; /** potenziamento, aggiunto dal server */ plus?: number }>>;
/** Tratti del viso: numeri dentro `FACE`; se mancano si ricavano dal resto, così ognuno ha già una faccia sua. */
export interface Face { cut?: number; beard?: number; nose?: number; specs?: number }
export interface Body extends Face { sex?: 'male' | 'female'; skin: number; build: number; hair: number }
export const FACE = { cut: 7, beard: 6, nose: 4, specs: 4 } as const;
export type FacePart = keyof typeof FACE;
export function faceOf(b: Body): Required<Face> {
  const n = b.skin * 3 + b.hair * 5 + Math.abs(b.build - 1) * 7, woman = b.sex === 'female';
  return { cut: b.cut ?? (woman ? [4, 3, 5][n % 3] : [0, 1, 2, 6][n % 4]), beard: b.beard ?? (woman ? 0 : [0, 2, 4, 1, 5, 3][n % 6]), nose: b.nose ?? n % 4, specs: b.specs ?? (n % 5 === 4 ? 1 : 0) };
}
export const SKINS = ['#f1c9a5', '#d9a077', '#a86f4a', '#6f4530', '#f7dcc6', '#4b2d20'] as const;
export const HAIRS = ['#3a2a20', '#8a5a2c', '#c9a13a', '#b9b4aa', '#a8431c', '#17120f', '#f0ece2', '#3f7391', '#c2557a', '#5c7d3a'] as const;
/** Aspetto ricevuto da un giocatore: ciò che non esiste torna al primo della lista. */
export function cleanBody(b: Partial<Record<keyof Body, unknown>>): Body {
  const pick = (v: unknown, n: number): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : 0);
  const body: Body = { sex: b.sex === 'female' ? 'female' : 'male', skin: pick(b.skin, SKINS.length), build: pick(b.build, 3), hair: pick(b.hair, HAIRS.length) };
  // i tratti non scelti restano liberi: si ricavano dal resto
  for (const k of Object.keys(FACE) as FacePart[]) if (b[k] !== undefined) body[k] = pick(b[k], FACE[k]);
  return body;
}
export const DEFAULT_OUTFIT: Outfit = { top: { key: 'tee', color: 0 }, legs: { key: 'work-trousers', color: 5 }, boots: { key: 'rubber-boots', color: 1 } };

export const UPGRADE_CHANCES = [100, 100, 100, 85, 70, 55, 40, 25, 10] as const;
export const upgradePrice = (level: number) => 25 * (level + 1) ** 2;

export function boosted<T extends DetectorModel | DiggerModel | PinpointerModel | MagnetModel>(tool: T, level = 0): T {
  if (!level) return tool;
  const gain = 1 + level * 0.025;
  if ('depth' in tool) return { ...tool, depth: tool.depth * gain, response: Math.round(tool.response / gain), stability: tool.stability + (1 - tool.stability) * 0.05 * level };
  if ('radius' in tool) return { ...tool, radius: tool.radius * gain, bite: tool.bite * gain };
  if ('force' in tool) return { ...tool, force: tool.force * gain, grip: tool.grip * gain, rope: tool.rope * (1 + level * 0.012) };
  return { ...tool, range: tool.range * gain, focus: tool.focus * gain };
}
