// Pezzetti d'interfaccia usati da più schermate.
import { findType, type Rarity } from '../shared/catalog';
import { findArt, ICONS } from './art';
import { el, icon } from './dom';
import { code, finish } from '../shared/finish';
import { getLang, num, t } from './i18n';

export const money = (n: number) => el('span', { class: 'money' }, icon(ICONS.coin), num(n));
/** Disegno di un reperto, col bordo del colore della sua rarità. */
export const pic = (type: string,serial?:string) => icon(findArt(type,serial), `pic s rim b-${findType(type).rarity}`);
/** Colore RGB del pezzo: pallino e codice. */
export function hue(type: string, serial?: string): HTMLElement | false { const { rgb } = finish(type, serial); return rgb !== null && el('span', { class: 'hue' }, el('i', { style: `background:${code(rgb)}` }), code(rgb)); }
export const rarity = (r: Rarity) => el('span', { class: `rarity r-${r}` }, t(`r_${r}`));
export const when = (ms: number) => new Date(ms).toLocaleString(getLang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const bar = (label: string, k: number, text: string, old?: number) =>
  el('div', { class: 'bar' }, el('span', {}, label), el('div', { class: 'track' }, el('div', { class: 'fill', style: `width:${Math.round(k * 100)}%` }), old !== undefined && el('div', { class: 'old', style: `left:${Math.round(old * 100)}%` })), el('span', {}, text));
/** Riscrive un testo ogni secondo finché resta sullo schermo. */
export function ticking<T extends HTMLElement>(e: T, draw: () => void, ms = 1000): T {
  draw();
  let seen = false;
  const id = setInterval(() => { if (e.isConnected) { seen = true; draw(); } else if (seen) clearInterval(id); }, ms);
  return e;
}
const two = (n: number): string => String(n).padStart(2, '0');
/** Tempo che manca: «2 g 5 h», «3:04:10», «4:10». */
export function span(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600);
  if (h >= 24) return t('daysHours', { d: Math.floor(h / 24), h: h % 24 });
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
/** Conto alla rovescia che si aggiorna da solo. */
export function countdown(now: () => number, to: number, text = (left: string): string => left): HTMLElement { const e = el('b', { class: 'count' }); return ticking(e, () => { e.textContent = text(span(to - now())); }); }
