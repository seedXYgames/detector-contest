// Traguardi: si sbloccano con i ritrovamenti della mappa principale, con i Club e nel Dungeon. Il server misura, il browser mostra.
import type { Text } from './catalog';

export type Measure =
  | 'good' | 'junk' | 'types' | 'uncommon' | 'rare' | 'exceptional' | 'unique' | 'night' | 'deep' | 'level' | 'earned' | 'club' | 'ranked' | 'placed' | 'rankedWon' | 'warWon' | 'months' | 'series' | 'quests' | 'treasures';
export interface Achievement { key: string; measure: Measure; goal: number; coins: number; name: Text; hint: Text }

const a = (key: string, measure: Measure, goal: number, coins: number, name: [string, string], hint: [string, string]): Achievement =>
  ({ key, measure, goal, coins, name: { it: name[0], en: name[1] }, hint: { it: hint[0], en: hint[1] } });

export const ACHIEVEMENTS: Achievement[] = [
  a('first', 'good', 1, 10, ['Il primo bip', 'First beep'], ['Trova il tuo primo pezzo da collezione.', 'Find your first collectible.']),
  a('good25', 'good', 25, 40, ['Tasche piene', 'Full pockets'], ['Trova 25 pezzi da collezione.', 'Find 25 collectibles.']),
  a('good100', 'good', 100, 120, ['Cento e lode', 'A clean hundred'], ['Trova 100 pezzi da collezione.', 'Find 100 collectibles.']),
  a('good500', 'good', 500, 500, ['Archivio ambulante', 'Walking archive'], ['Trova 500 pezzi da collezione.', 'Find 500 collectibles.']),
  a('types', 'types', 8, 80, ['Una vetrina per tutti', 'One of each'], ['Trova 8 tipi diversi di pezzi da collezione.', 'Find 8 different kinds of collectibles.']),
  a('uncommon', 'uncommon', 1, 20, ['Non se ne vedono tanti', 'Not seen every day'], ['Trova un pezzo Non comune.', 'Find an Uncommon piece.']),
  a('rare', 'rare', 1, 60, ['Fascio di luce', 'Beam of light'], ['Trova un pezzo Raro.', 'Find a Rare piece.']),
  a('exceptional', 'exceptional', 1, 200, ['Si gira tutto il server', 'The whole server turned'], ['Trova un pezzo Eccezionale.', 'Find an Exceptional piece.']),
  a('unique', 'unique', 1, 500, ['Ce n’era uno solo', 'There was only one'], ['Trova il pezzo Unico del mese.', 'Find the Unique piece of the month.']),
  a('junk', 'junk', 50, 50, ['Ferro vecchio', 'Scrap dealer'], ['Dissotterra 50 rottami. Con dignità.', 'Dig up 50 pieces of junk. With dignity.']),
  a('night', 'night', 5, 40, ['Turno di notte', 'Night shift'], ['Trova 5 pezzi da collezione di notte.', 'Find 5 collectibles at night.']),
  a('deep', 'deep', 1, 60, ['Fino al gomito', 'Up to the elbow'], ['Trova un pezzo sepolto a più di 33 cm.', 'Find a piece buried deeper than 33 cm.']),
  a('level5', 'level', 5, 40, ['Mano ferma', 'Steady hand'], ['Raggiungi il livello 5.', 'Reach level 5.']),
  a('level10', 'level', 10, 150, ['Orecchio fino', 'Sharp ear'], ['Raggiungi il livello 10.', 'Reach level 10.']),
  a('level20', 'level', 20, 600, ['Maestro di piastra', 'Coil master'], ['Raggiungi il livello 20.', 'Reach level 20.']),
  a('earned', 'earned', 1000, 100, ['Cliente dell’emporio', 'Regular at the shop'], ['Guadagna 1.000 monete vendendo ritrovamenti.', 'Earn 1,000 coins by selling finds.']),
  a('months', 'months', 3, 150, ['Cambio di stagione', 'Change of season'], ['Trova pezzi da collezione in 3 mesi diversi.', 'Find collectibles in 3 different months.']),
  a('club', 'club', 1, 20, ['In buona compagnia', 'Good company'], ['Entra in un Club o fondane uno.', 'Join a Club or start one.']),
  a('ranked', 'ranked', 1, 30, ['Oltre il portone', 'Past the door'], ['Finisci una partita classificata.', 'Finish a ranked match.']),
  a('placed', 'placed', 1, 80, ['Un distintivo vero', 'A real badge'], ['Completa il piazzamento in un formato.', 'Complete placement in one format.']),
  a('ranked10', 'rankedWon', 10, 200, ['Dieci volte primo', 'Ten times first'], ['Vinci 10 partite classificate.', 'Win 10 ranked matches.']),
  a('series', 'series', 1, 40, ['Vetrina al completo', 'A full cabinet'], ['Completa una serie della tua collezione.', 'Complete a series in your collection.']),
  a('series6', 'series', 6, 300, ['Direttore del museo', 'Museum director'], ['Completa 6 serie della tua collezione.', 'Complete 6 series in your collection.']),
  a('quests', 'quests', 20, 150, ['Un impegno al giorno', 'One thing a day'], ['Porta a termine 20 missioni.', 'Complete 20 missions.']),
  a('treasure', 'treasures', 1, 80, ['La X era giusta', 'X marked the spot'], ['Trova il tesoro di una mappa.', 'Find the treasure on a map.']),
  a('war', 'warWon', 1, 100, ['Per il Club!', 'For the Club!'], ['Vinci una guerra tra Club da partecipante.', 'Win a Club war as a participant.']),
];
export const ACHIEVEMENT = new Map(ACHIEVEMENTS.map((x) => [x.key, x]));
export const DEEP = 0.33;
