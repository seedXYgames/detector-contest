import {hashString} from './rng';
export const grades = [
  {it:'Corroso',en:'Corroded'}, {it:'Vissuto',en:'Worn'}, {it:'Ottimo',en:'Fine'}, {it:'Fior di conio',en:'Mint'}
];
export const tones=[{it:'Naturale',en:'Natural'},{it:'Rosato',en:'Rose'},{it:'Glaciale',en:'Frost'},{it:'Dorato',en:'Golden'}];
export function finish(key:string,serial?:string) {
  const seed=hashString(key+'|'+serial),roll=(seed>>>8)%100;
  return {tone:serial?seed%4:0,grade:!serial?2:roll<17?0:roll<54?1:roll<90?2:3};
}
