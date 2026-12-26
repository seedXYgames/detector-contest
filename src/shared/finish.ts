import {findType, isCaddy} from './catalog';
import {hashString} from './rng';
export const grades = [
  {it:'Corroso',en:'Corroded'}, {it:'Vissuto',en:'Worn'}, {it:'Ottimo',en:'Fine'}, {it:'Fior di conio',en:'Mint'}
];
/** La matricola decide tutto: conservazione e colore, uno qualunque dei 16.777.216 codici RGB. Senza matricola è il disegno di catalogo. */
export function finish(key:string,serial?:string):{rgb:number|null;grade:number} {
  if(isCaddy(key))return {rgb:natural(key),grade:2};
  const id=key+'|'+serial,roll=(hashString(id)>>>8)%100;
  return {rgb:serial?hashString('rgb|'+id)&0xffffff:null,grade:!serial?2:roll<17?0:roll<54?1:roll<90?2:3};
}
export const natural=(key:string):number=>parseInt(findType(key).color.slice(1),16);
export const code=(rgb:number):string=>'#'+rgb.toString(16).padStart(6,'0').toUpperCase();
export const blend=(a:number,b:number,k:number):number=>[16,8,0].reduce((n,s)=>n|(Math.round((a>>s&255)*(1-k)+(b>>s&255)*k)<<s),0);
/** La terra spegne un po' il colore dei pezzi consumati. */
export const aged=(rgb:number,grade:number):number=>blend(rgb,0x433e32,[0.3,0.14,0.04,0][grade]);
