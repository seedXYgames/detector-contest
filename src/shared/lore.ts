import type { Text } from './catalog';
import type { Vec2 } from './world';

export const bi = (it: string, en: string): Text => ({ it, en });
export const peoples = [
  ['Velkari', '☀', '#ad4838', 'Sole spezzato', 'Broken sun'],
  ['Ardeni', '✦', '#ab6732', 'Stella', 'Star'],
  ['Korathi', '▲', '#803453', 'Vetta', 'Peak'],
  ['Thaleni', '∿', '#197684', 'Serpente', 'Serpent'],
  ['Neridi', '☾', '#435f99', 'Luna', 'Moon'],
  ['Istrani', '◉', '#157762', 'Occhio', 'Eye'],
  ['Orundi', '♧', '#be872a', 'Quercia', 'Oak'],
  ['Selvari', '❧', '#577637', 'Fronda', 'Frond'],
  ['Brigani', '♈', '#91603d', 'Ariete', 'Ram'],
];
export const families = [
  bi('Monte · cresta, piastre e triangoli', 'Mountain · crest, plates and triangles'),
  bi('Acqua · ali, scaglie e onde', 'Water · wings, scales and waves'),
  bi('Bosco · corna, borchie e spirali', 'Forest · horns, studs and spirals'),
];
const lineages = [
  'sun-penny copper-coin ducal-coin sun-buckle sun-dagger eclipse-coin iron-key star-chain griffin-seal lion-coin empire-plate wild-crown oath-blade gilded-compass cross-pendant ruby-ring dog-tag river-sword',
  'harbor-token silver-coin lily-penny reed-ring moon-band pearl-chain azure-chain moon-key ice-crown heart-lake swimmer-medal silver-whistle jade-chain royal-cup rail-token opal-pin twin-key ford-helmet ferry-bell king-trident strongbox boat-anchor',
  'oak-penny three-swallows pine-brooch stag-tag amber-pin rose-seal goat-bell brass-button belt-buckle bronze-chain copper-ring thimble violet-band duke-ring aurora-pin florin vault-key horseshoe',
].map((l) => new Set(l.split(' ')));
export const clan = (key: string) => lineages.findIndex((set) => set.has(key));
export const ancientNames: Record<string, Text> = {
  'dog-tag': bi('Piastra della legione', 'Legion plate'),
  'harbor-token': bi('Gettone del porto', 'Harbour token'),
  'swimmer-medal': bi('Sigillo della riva', 'Shore seal'),
  'rail-token': bi('Gettone del pedaggio', 'Toll token'),
  'brass-button': bi('Sigillo del granaio', 'Granary seal'),
  'belt-buckle': bi('Fibbia della guardia', 'Guard buckle'),
  'silver-whistle': bi('Targa del guado', 'Ford plaque'),
  'iron-key': bi('Chiave della rocca', 'Citadel key'),
  'cross-pendant': bi('Pendente dei quattro venti', 'Pendant of four winds'),
  'ruby-ring': bi('Anello del sacerdote', 'Priest’s ring'),
  'ducal-coin': bi('Dracma del falco', 'Falcon drachm'),
  florin: bi('Moneta della torre', 'Tower coin'),
  'duke-ring': bi('Anello del sovrano', 'Ruler’s ring'),
  'gilded-compass': bi('Disco degli astri', 'Disc of stars'),
};
export type Mark = { people: number; variant: 'plain' | 'alliance' | 'overstrike' | 'scar' | 'seal'; other?: number; motif?: number };
export type Stone = Vec2 & { r: number; h: number; symbol: number; a: number };
export type Page = { n: number; title: Text; body: Text; by: string; at: number; mine: boolean; figure: number; motif: number; hint: Text };
export type Print = Mark & { type: string; serial: string; month: string };
export type Note = { id: number; by: string; text: string; points: Vec2[]; shared: boolean; mine: boolean; print?: Print; old: boolean };
export type Chronicle = {
  month: string;
  months: string[];
  people: number[];
  title: Text;
  question: Text;
  answers: Text[];
  pages: Page[];
  vote?: number;
  closed: boolean;
  solution?: number;
  reason?: Text;
  badge: boolean;
  glyphs: number[];
  reports: { byname: string; clubname: string; body: string; stamp?: Print }[];
  finds: (Print & Vec2 & { old: boolean })[];
  notes: Note[];
  club: boolean;
  replicas: { month: string; n: number }[];
};
export const symbols = ['☷', '⚿', '✧', '≋', '⚘'];
export const meanings = [
  bi('Granaio', 'Granary'),
  bi('Esodo', 'Exodus'),
  bi('Nozze', 'Wedding'),
  bi('Argine', 'Levee'),
  bi('Santuario', 'Sanctuary'),
];
export const roman = 'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX'.split(' ');
export const tablet = 'copper-tablet';
