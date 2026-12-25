// Missioni del giorno e della settimana: uguali per tutti, estratte dalla data. Il server conta, il browser mostra.
import type { Text } from './catalog';
import { Rng } from './rng';

export type QuestWhat = 'good' | 'coin' | 'water' | 'coinWater' | 'night' | 'deep' | 'red' | 'junk' | 'uncommon' | 'rare' | 'bell' | 'sell' | 'museum' | 'cover' | 'treasure' | 'magnet';
export interface Quest { key: string; what: QuestWhat; goal: number; coins: number; xp: number; text: Text }
/** Entro questa distanza (m) dalla riva un pezzo è «vicino all'acqua»; da questa profondità (m) è «profondo». */
export const NEAR_WATER = 7, QUEST_DEEP = 0.25;

const q = (key: string, what: QuestWhat, goal: number, coins: number, xp: number, it: string, en: string): Quest => ({ key, what, goal, coins, xp, text: { it, en } });
export const DAILY: Quest[] = [
  q('d-good', 'good', 8, 30, 40, 'Trova 8 pezzi da collezione', 'Find 8 collectibles'),
  q('d-coin', 'coin', 4, 30, 40, 'Trova 4 monete', 'Find 4 coins'),
  q('d-coinwater', 'coinWater', 3, 50, 70, 'Trova 3 monete vicino a un lago o a un torrente', 'Find 3 coins near a lake or a stream'),
  q('d-water', 'water', 4, 35, 50, 'Trova 4 pezzi vicino all’acqua', 'Find 4 pieces near water'),
  q('d-night', 'night', 3, 35, 50, 'Trova 3 pezzi di notte', 'Find 3 pieces at night'),
  q('d-deep', 'deep', 2, 40, 60, 'Trova 2 pezzi a più di 25 cm', 'Find 2 pieces deeper than 25 cm'),
  q('d-red', 'red', 4, 35, 50, 'Trova 4 pezzi nella terra rossa', 'Find 4 pieces in red soil'),
  q('d-junk', 'junk', 5, 25, 40, 'Porta via 5 rottami', 'Clear away 5 pieces of junk'),
  q('d-uncommon', 'uncommon', 2, 40, 60, 'Trova 2 pezzi Non comuni o migliori', 'Find 2 pieces, Uncommon or better'),
  q('d-bell', 'bell', 2, 30, 50, 'Trova 2 targhe', 'Find 2 plaques'),
  q('d-sell', 'sell', 60, 30, 40, 'Guadagna 60 monete all’emporio', 'Earn 60 coins at the shop'),
  q('d-museum', 'museum', 2, 30, 40, 'Esponi 2 pezzi nuovi nella tua collezione', 'Put 2 new pieces in your collection'),
  q('d-magnet', 'magnet', 3, 40, 60, 'Ripesca 3 pezzi dall’acqua con il magnete', 'Fish 3 pieces out of the water with the magnet'),
  q('d-cover', 'cover', 8, 25, 40, 'Ricopri 8 buche', 'Fill in 8 holes'),
];
export const WEEKLY: Quest[] = [
  q('w-good', 'good', 60, 180, 300, 'Trova 60 pezzi da collezione', 'Find 60 collectibles'),
  q('w-uncommon', 'uncommon', 10, 200, 300, 'Trova 10 pezzi Non comuni o migliori', 'Find 10 pieces, Uncommon or better'),
  q('w-rare', 'rare', 1, 200, 300, 'Trova un pezzo Raro o migliore', 'Find a piece, Rare or better'),
  q('w-coinwater', 'coinWater', 10, 200, 300, 'Trova 10 monete vicino a un lago o a un torrente', 'Find 10 coins near a lake or a stream'),
  q('w-treasure', 'treasure', 1, 200, 300, 'Porta a termine una mappa del tesoro', 'Complete a treasure map'),
  q('w-night', 'night', 20, 180, 300, 'Trova 20 pezzi di notte', 'Find 20 pieces at night'),
  q('w-deep', 'deep', 12, 200, 300, 'Trova 12 pezzi a più di 25 cm', 'Find 12 pieces deeper than 25 cm'),
  q('w-junk', 'junk', 30, 150, 250, 'Porta via 30 rottami', 'Clear away 30 pieces of junk'),
  q('w-magnet', 'magnet', 20, 200, 300, 'Ripesca 20 pezzi dall’acqua con il magnete', 'Fish 20 pieces out of the water with the magnet'),
  q('w-sell', 'sell', 500, 180, 250, 'Guadagna 500 monete all’emporio', 'Earn 500 coins at the shop'),
  q('w-museum', 'museum', 10, 180, 250, 'Esponi 10 pezzi nuovi nella tua collezione', 'Put 10 new pieces in your collection'),
];
export const QUEST = new Map([...DAILY, ...WEEKLY].map((x) => [x.key, x]));
/** Tre missioni diverse per ogni giorno e per ogni settimana. */
export const questsOf = (period: string): Quest[] => new Rng(`dc:quests:${period}`).shuffle([...(period.startsWith('w') ? WEEKLY : DAILY)]).slice(0, 3);
