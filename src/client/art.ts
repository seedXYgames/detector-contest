// Illustrazioni originali in SVG: reperti, spille del menu, meteo, comandi.
import {marks,ornament} from './engraving';
import {aged,blend,code,finish,natural} from '../shared/finish';
import { findType, isCaddy, RARITIES } from '../shared/catalog';
import type { Weather } from '../shared/signal';

const INK = '#173f47', COPPER = '#b8733a', CREAM = '#fbeecb', TEAL = '#3f9aa3', ORANGE = '#e08a35', BRASS = '#e3b448';
const svg = (box: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${box} ${box}" class="${cls}" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const photo = (file: string): string => svg(64, `<image href="./relics/${file}.webp" width="64" height="64"/>`);
/** Attrezzi, torcia, batterie e bandierine: fotografati dallo stesso modello che si ha in mano. */
export const gearIcon = (key: string): string => photo(key);
/** Metallo in grigio per grado di conservazione, e le parti che non cambiano colore. */
const layer = (key: string, part: number | 'rest'): string => `./relics/${findType(key).key}-${part}.webp`;
/** Caddy visto di lato, nel suo colore. */
function cart(color: string): string {
  return svg(64, `<ellipse cx="32" cy="54" rx="26" ry="3" fill="#0003"/><path d="M15 17L18 38M46 17L51 36" stroke="#b9c0c2" stroke-width="2.4" stroke-linecap="round"/><path d="M9 12.500q0-3 3-3h35q4 0 4.500 3.500l.5 3.500H9z" fill="${color}" stroke="#173f47" stroke-width="2" stroke-linejoin="round"/><path d="M10 16.500h41" stroke="#fff4d8" stroke-width="2"/>` +
    `<path d="M5 34h10v10H5z" fill="#8a5f3c" stroke="#173f47" stroke-width="2" stroke-linejoin="round"/><path d="M17 25q0-2 2-2h2q2 0 2 2l1 9h9q2 0 2 2v3H18z" fill="#fff4d8" stroke="#173f47" stroke-width="2" stroke-linejoin="round"/><path d="M41 31l-4-5" stroke="#173f47" stroke-width="2.600" stroke-linecap="round"/><path d="M34.500 28l5-4" stroke="#173f47" stroke-width="2.600" stroke-linecap="round"/>` +
    `<path d="M10 38h26v5h4l2-12q.5-2 3-2h6q7 1.500 8 9v7q0 2-2 2H12q-2 0-2-2z" fill="${color}" stroke="#173f47" stroke-width="2" stroke-linejoin="round"/><path d="M46 32.500h5q4 1 5 4" stroke="#fff" stroke-opacity=".55" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="57" cy="40" r="2" fill="#ffe9a8" stroke="#173f47"/>` +
    [18, 48].map((x) => `<circle cx="${x}" cy="48" r="7" fill="#24343a" stroke="#173f47" stroke-width="1.500"/><circle cx="${x}" cy="48" r="3.200" fill="#fff4d8"/>`).join(''));
}
let filters = 0;
/** Colora il metallo: ombre verso il nero, grigio medio = il colore del pezzo, riflessi verso il bianco. */
function painted(key: string, rgb: number, grade: number): string {
  const c = aged(rgb, grade), id = `rgb${++filters}`, stops = Array.from({ length: 9 }, (_, i) => (i < 4 ? blend(0x0a0810, c, (i / 4) ** 0.85) : blend(c, 0xfffaf0, ((i - 4) / 4) ** 1.5 * [0.45, 0.6, 0.78, 0.92][grade])));
  return `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feComponentTransfer>${(['R', 'G', 'B'] as const).map((n, k) => `<feFunc${n} type="table" tableValues="${stops.map((s) => (((s >> (16 - k * 8)) & 255) / 255).toFixed(3)).join(' ')}"/>`).join('')}</feComponentTransfer></filter>` +
    `<image href="${layer(key, grade)}" width="64" height="64" filter="url(#${id})"/><image href="${layer(key, 'rest')}" width="64" height="64"/>`;
}
/** Il disegno di catalogo come file a sé, per chi lo dipinge su una tela. */
export const portraitUrl = (key: string): { metal: string; rest: string; color: string } => ({ metal: layer(key, 2), rest: layer(key, 'rest'), color: code(natural(key)) });
export function findArt(key:string, serial?:string):string {
  if(isCaddy(key))return cart(findType(key).color);
  if(key==='copper-tablet')return svg(64,'<rect x="11" y="6" width="42" height="52" rx="4" fill="#be8152" stroke="#6b391c" stroke-width="3"/><path d="M18 17H46M18 23H42M18 29H46M18 35H44M18 41H46M18 47H42" stroke="#552e18" stroke-width="3"/>');
  const mark=serial?marks.get(serial):undefined;
  const {rgb,grade}=finish(key,serial), rarity=findType(key).rarity, color=rgb??natural(key);
  const glow=code(blend(color,0xffffff,0.45));
  const count=Math.max(0,RARITIES.indexOf(rarity)+grade-4);
  const gleam=Array.from({length:count},(_,i)=>`<path style="animation-delay:-${i*0.49}s;transform-origin:${[48,14,55,25][i]}px ${[13,38,44,9][i]}px" transform="translate(${[48,14,55,25][i]} ${[13,38,44,9][i]})" d="M0 -8L1.7 -1.7L6 0L1.7 1.7L0 8L-1.7 1.7L-6 0L-1.7 -1.7Z" fill="white"/>`).join('');
  return svg(64,`${painted(key,color,grade)}${mark?ornament(mark,findType(key).art==="coin"):""}<g class="glints" style="color:${glow}">${gleam}</g>`+
    (serial?`<rect x="14" y="56" width="36" height="7" rx="3" fill="#122d35"/>`+Array.from({length:4},(_,i)=>`<rect x="${17+i*8}" y="58" width="6" height="3" rx="1" fill="${i<=grade?glow:'#41575a'}"/>`).join(''):''),'portrait');
}

/** Spilla smaltata: contorno petrolio, bordo color rame, riflesso crema. */
const pin = (fill: string, body: string): string =>
  svg(64, `<defs><linearGradient id="rim" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#ffe3b0"/><stop offset=".35" stop-color="#d08a4a"/><stop offset=".65" stop-color="#7d4520"/><stop offset="1" stop-color="#e9ae6d"/></linearGradient><radialGradient id="glaze" cx=".35" cy=".25" r=".95"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#05262c" stop-opacity=".5"/></radialGradient></defs><circle cx="32" cy="32" r="30" fill="url(#rim)"/><circle cx="32" cy="32" r="26" fill="${fill}" stroke="${INK}" stroke-width="1.6"/><circle cx="32" cy="32" r="25.3" fill="url(#glaze)"/><g stroke="${INK}" stroke-width="1.9">${body}</g><path d="M11 25a22.500 22.500 0 0 1 16-14.500q3 2 0 4a20 20 0 0 0-12 11q-3 2-4-.5z" fill="#fff" opacity=".42"/>`, 'pin');
export const PINS = {
  social: pin(TEAL, `<g fill="${CREAM}"><circle cx="25" cy="24" r="8"/><circle cx="42" cy="26" r="6"/><path d="M12 46q0-13 13-13t13 13zM37 34q15-4 15 11H41z"/></g>`),
  inventory: pin(TEAL, `<path d="M20 28q0-10 12-10t12 10v16q0 3-3 3H23q-3 0-3-3z" fill="${ORANGE}"/><path d="M27 18q0-5 5-5t5 5"/><rect x="25" y="33" width="14" height="10" rx="2" fill="${BRASS}"/><path d="M47 17v14" stroke-width="3.5"/><path d="M43.5 31h7v7q-3.5 6-7 0z" fill="${CREAM}"/>`),
  map: pin(ORANGE, `<path d="M14 21l12-4 12 4 12-4v26l-12 4-12-4-12 4z" fill="${CREAM}"/><path d="M26 17v26M38 21v26" stroke-width="1.8"/><path d="M34 35q-7-8-7-12a7 7 0 0 1 14 0q0 4-7 12z" fill="${TEAL}"/><circle cx="34" cy="23" r="2.2" fill="${CREAM}"/>`),
  finds: pin(TEAL, `<rect x="16" y="16" width="32" height="32" rx="3" fill="${CREAM}"/><path d="M22 16v32"/><circle cx="30" cy="26" r="4.5" fill="${BRASS}"/><circle cx="41" cy="26" r="4.5" fill="${ORANGE}"/><circle cx="30" cy="38" r="4.5" fill="${ORANGE}"/><circle cx="41" cy="38" r="4.5" fill="${BRASS}"/>`),
  museum: pin(ORANGE, `<path d="M15 25 32 14l17 11z" fill="${CREAM}"/><path d="M19 25v17M27.500 25v17M36.500 25v17M45 25v17" stroke-width="4" stroke="${CREAM}"/><path d="M14 43h36v5H14z" fill="${BRASS}"/><circle cx="32" cy="34" r="6" fill="${TEAL}"/>`),
  /** Diario di cuoio con la rosa dei venti, lo stesso in gioco, nel menu e sulla mappa. */
  quests: photo('quest'),
  market: pin(TEAL, `<path d="M17 22l9-9 10 10-9 9z" fill="${ORANGE}"/><path d="M31 27l15 15" stroke-width="6"/><path d="M31 27l15 15" stroke="${CREAM}" stroke-width="2.500"/><path d="M14 47h20v-5H14z" fill="${BRASS}"/>`),
  club: pin(ORANGE, `<path d="M19 15l22 26M45 15 23 41" stroke-width="4"/><ellipse cx="44" cy="44" rx="8" ry="5" fill="${TEAL}"/><ellipse cx="20" cy="44" rx="8" ry="5" fill="${BRASS}"/>`),
  boards: pin(TEAL, `<path d="M15 47V35h11v12M26 47V24h12v23M38 47V30h11v17z" fill="${BRASS}"/><path d="M15 39h11M15 43h11M26 29h12M26 34h12M26 39h12M26 43h12M38 35h11M38 39h11M38 43h11" stroke-width="1.7"/><path d="M32 12l2 4 4 .5-3 3 .8 4-3.8-2-3.8 2 .8-4-3-3 4-.5z" fill="${CREAM}" stroke-width="1.8"/>`),
  dungeon: pin(BRASS, `<path d="M17 48V30a15 15 0 0 1 30 0v18z" fill="${CREAM}"/><path d="M22 48V31a10 10 0 0 1 20 0v17z" fill="${ORANGE}"/><circle cx="32" cy="34" r="3" fill="${INK}"/><path d="M32 35v6" stroke-width="3.5"/>`),
  chat: pin(ORANGE, `<path d="M14 18h24v16H25l-6 6v-6h-5z" fill="${CREAM}"/><path d="M28 28h22v15h-4v6l-6-6H28z" fill="${TEAL}"/><path d="M34 35h.1M39 35h.1M44 35h.1" stroke="${CREAM}" stroke-width="3.5"/>`),
  settings: pin(TEAL, `<path d="M29 13h6l1 5 4 2 5-2 3 5-4 4v5l4 4-3 5-5-2-4 2-1 6h-6l-1-6-4-2-5 2-3-5 4-4v-5l-4-4 3-5 5 2 4-2z" fill="${BRASS}"/><path d="M32 23l7 4v8l-7 4-7-4v-8z" fill="${ORANGE}"/><circle cx="32" cy="31" r="2.5" fill="${INK}"/>`),
};

const line = (body: string): string => svg(24, `<g stroke="currentColor" stroke-width="2">${body}</g>`, 'ico');
export const ICONS = {
  // paletta che entra nel suolo / zolla che torna nella buca
  dig: line('<path d="M14 2 9 11M6 10l6 3-2 6-5-1-1-4z" fill="currentColor"/><path d="M1 21h6l3-1 4 1h9"/>'),
  cover: line('<path d="M6 8q6-6 12 0l-2 4H8z" fill="currentColor"/><path d="M12 14v3M9.5 15l2.5 2.5 2.5-2.500M1 17h4l3 5h8l3-5h4"/>'),
  jump: line('<path d="M12 3v12M6 9l6-6 6 6"/><path d="M4 21q8-5 16 0"/>'),
  caddy: line('<path d="M4 4h14M6 4v8M16 4l2 8M3 12h18v5H3z"/><circle cx="7" cy="18.5" r="2.5" fill="currentColor"/><circle cx="17" cy="18.5" r="2.5" fill="currentColor"/>'),
  // piastra ad anello che manda il segnale, asta, impugnatura e bracciolo
  detector: line('<ellipse cx="7.5" cy="19" rx="6.300" ry="3" stroke-width="2.200"/><path d="M8 17.800 17 6" stroke-width="2"/><path d="M17 6h4.200" stroke-width="2"/><path d="M17 6l-1.800-3.300" stroke-width="2.200"/><path d="M19.300 2.600q3.600.6 2.900 6" stroke-width="2"/><path d="M1.800 12.800q1.800-2.600 4.700-2.800M3.900 15q1-1.500 2.700-1.700" stroke-width="1.600"/>'),
  digger: line('<path d="M20 3 11 12M8 10l6 6-5 5-6-1 0-5z"/>'),
  pinpointer: line('<path d="M20 4 12 12M12 12l-6 6-3 3 1-4 6-7z" fill="currentColor"/><path d="M3 13a6 6 0 0 1 0-6"/>'),
  magnet: line('<path d="M12 2v5"/><path d="M5 7h14v4a7 7 0 0 1-14 0z" fill="currentColor"/><path d="M8 20l-1 2M12 20v2.500M16 20l1 2"/>'),
  torch: line('<path d="M3 9h9l5-3v12l-5-3H3zM20 8l2-1M20.5 12H23M20 16l2 1"/>'),
  coin: line('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 10h5M9 14h6"/>'),
  sun: line('<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.500M17.5 17.5 19 19M5 19l1.5-1.500M17.5 6.5 19 5"/>'),
  moon: line('<path d="M19 14A8 8 0 0 1 10 4a8 8 0 1 0 9 10z" fill="currentColor"/>'),
  cloudy: line('<path d="M6 18h11a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1A3.5 3.5 0 0 0 6 18z"/>'),
  wind: line('<path d="M2 9h12a3 3 0 1 0-3-3M2 13h17a3 3 0 1 1-3 3M2 17h8"/>'),
  fog: line('<path d="M3 7h14M6 11h15M3 15h13M8 19h12"/>'),
  rain: line('<path d="M6 13h11a4 4 0 0 0 0-8A6 6 0 0 0 5.5 6 3.5 3.5 0 0 0 6 13zM8 17l-1 3M13 17l-1 3M18 17l-1 3"/>'),
  snow: line('<path d="M12 2v20M4 7l16 10M20 7 4 17M9 3l3 3 3-3M9 21l3-3 3 3"/>'),
  lock: line('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  menu: line('<path d="M4 7h16M4 12h16M4 17h16" stroke-width="2.6"/>'),
  chat: line('<path d="M4 5h16v11h-9l-5 4v-4H4z"/>'),
  zoom: line('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.500 15.500 21 21M10.500 7.500v6M7.500 10.500h6"/>'),
  left: line('<path d="M2 9h20"/><circle cx="12" cy="16" r="4" fill="currentColor"/><path d="M5 13v2M19 13v2M7 5l2 2M17 5l-2 2M12 3v3"/>'),
  arrow: line('<path d="M12 2l7 18-7-4-7 4z" fill="currentColor"/>'),
  flag: line('<path d="M6 21V4M6 4l12 4-12 5" fill="currentColor"/>'),
  battery: line('<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3M10 9.500l-2 3h4l-2 3"/>'),
  hammer: line('<path d="M3 21 13 11M10 4l10 10-3 3L7 7z" fill="currentColor"/>'),
  next: line('<path d="M4 12h15M13 5l7 7-7 7" stroke-width="3"/>'),
  bag: line('<path d="M6 9h12l1.500 12h-15zM9 9V7a3 3 0 0 1 6 0v2"/>'),
  check: line('<path d="M4 13l5 5L20 6" stroke-width="3"/>'),
};
/** Medaglia dei traguardi: una moneta appesa a un nastro. */
export const MEDAL = svg(64, `<path d="M20 6h24l-8 20h-8z" fill="${TEAL}"/><path d="M28 6l4 20 4-20" fill="${CREAM}"/><circle cx="32" cy="41" r="17" fill="${BRASS}"/><circle cx="32" cy="41" r="12"/><path d="M32 33l2.600 5.200 5.700.8-4.100 4 1 5.700-5.200-2.700-5.200 2.700 1-5.700-4.100-4 5.700-.8z" fill="${CREAM}"/>`, 'art');
export const weatherIcon = (w: Weather, day: boolean): string => (w === 'sun' ? (day ? ICONS.sun : ICONS.moon) : ICONS[w]);
