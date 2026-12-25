import type { Body, Outfit, Text } from './catalog';
export const toolLevel = (key: string) => ['gufo','vanga','kraken'].includes(key) ? 5 : ['tasso','vanghetta','pungiglione','polpo'].includes(key) ? 2 : 1;
export const endurance = (level: number) => Math.min(25, 5*Math.floor(level/5));
export const levelPrize = (level: number) => level === 5 ? 'trail' : level === 10 ? 'summit' : null;
export const medal = (rank: number) => ['','gold','silver','bronze'][rank] ?? (rank <= 10 ? 'ten' : 'hundred');
export const prizeCoins = (rank: number) => [0,1500,1000,750][rank] ?? (rank <= 10 ? 350 : 100);
export const titles: Text[] = [
  {it:'Esordiente',en:'Rookie'}, {it:'Esploratore',en:'Explorer'}, {it:'Cercatore esperto',en:'Veteran'},
  {it:'Maestro dei segnali',en:'Signal master'}, {it:'Leggenda',en:'Legend'}, {it:'Campione del mese',en:'Monthly champion'}
];
export const titleOf = (level: number, champion: boolean) => champion ? 5 : Math.min(4,Math.floor(level/5));
export interface Winner { month:string; rank:number; name:string; points:number; coins:number; body:Body; outfit:Outfit }
export interface Career { tutorial:number; milestone:number; title:number; medals: Pick<Winner,'month'|'rank'|'coins'>[] }
export interface Contact {
  id:number; name:string; online:boolean; friend:'none'|'sent'|'received'|'friends';
  invited:boolean; sent:boolean; together:boolean; level:number; club?:string;
}
export interface SocialView { people:Contact[]; party:number[] }
export interface Inspection { name:string; level:number; tools:{key:string;level:number}[]; outfit:Outfit }
export type Channel = 'global'|'local'|'club'|'party'|'private';
export type Emote = 'wave'|'cheer'|'sad';
