// Collezione personale: serie di pezzi da esporre. Un premio per serie, una volta sola.
import type { Text } from './catalog';

export interface Series { key: string; name: Text; hint: Text; /** pezzi richiesti: [tipo, quanti] */ need: [string, number][]; coins: number }
const s = (key: string, coins: number, name: [string, string], hint: [string, string], need: [string, number][]): Series => ({ key, coins, need, name: { it: name[0], en: name[1] }, hint: { it: hint[0], en: hint[1] } });

export const SERIES: Series[] = [
  s('tailor', 60, ['La bottega della sarta', 'The seamstress’s shop'], ['Bottoni, ditali e una fibbia mai ritirata.', 'Buttons, thimbles and a buckle nobody came back for.'], [['brass-button', 3], ['thimble', 2], ['belt-buckle', 1]]),
  s('purse', 80, ['Il salvadanaio rotto', 'The broken piggy bank'], ['Rame da spendere, argento da tenere.', 'Copper to spend, silver to keep.'], [['copper-coin', 5], ['silver-coin', 2]]),
  s('rust', 40, ['Museo della ruggine', 'Museum of rust'], ['Qualcuno doveva pur cominciare.', 'Somebody had to start one.'], [['iron-nail', 4], ['rusty-cap', 4], ['iron-scrap', 4]]),
  s('jewels', 110, ['Il portagioie', 'The jewellery box'], ['Tre anelli e l’argento intorno.', 'Three rings, and silver to match.'], [['copper-ring', 3], ['silver-coin', 1], ['belt-buckle', 1]]),
  s('pasture', 180, ['Ritorno dall’alpeggio', 'Back from the pasture'], ['Tre campanelli e il fischio che li chiamava.', 'Three bells and the whistle that called them.'], [['goat-bell', 3], ['silver-whistle', 1]]),
  s('everyone', 150, ['Uno di ciascuno', 'One of each'], ['Tutti i pezzi comuni e non comuni.', 'Every common and uncommon piece.'], [['copper-coin', 1], ['brass-button', 1], ['thimble', 1], ['goat-bell', 1], ['silver-coin', 1], ['copper-ring', 1], ['belt-buckle', 1]]),
  s('podium', 300, ['Teche chiuse a chiave', 'Locked cabinets'], ['Due medaglie, due fischietti: servono vetri spessi.', 'Two medals, two whistles: thick glass required.'], [['swimmer-medal', 2], ['silver-whistle', 2]]),
  s('north', 500, ['La stanza della bussola', 'The compass room'], ['La sala da cui passano tutti.', 'The room everyone walks through.'], [['gilded-compass', 1], ['swimmer-medal', 1]]),
  s('swallows', 1000, ['Le tre rondini', 'The three swallows'], ['Ne esistono cinque al mese.', 'There are five each month.'], [['three-swallows', 1]]),
];
export const SERIES_BY_KEY = new Map(SERIES.map((x) => [x.key, x]));
/** Quanti pezzi di un tipo servono al massimo per una serie: oltre, sono doppioni. */
export const wanted = (type: string): number => SERIES.reduce((a, x) => Math.max(a, x.need.find(([k]) => k === type)?.[1] ?? 0), 0);
