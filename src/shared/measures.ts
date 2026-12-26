// Numeri della carriera di un giocatore: il server li conta, le statistiche li mostrano.
export type Measure =
  | 'good' | 'junk' | 'types' | 'uncommon' | 'rare' | 'exceptional' | 'unique' | 'night' | 'deep' | 'level' | 'earned' | 'club' | 'ranked' | 'placed' | 'rankedWon' | 'warWon' | 'months' | 'quests' | 'treasures';
/** Profondità, in metri, da cui un ritrovamento conta come profondo. */
export const DEEP = 0.33;
