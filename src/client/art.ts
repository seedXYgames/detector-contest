// Illustrazioni originali in SVG: reperti, spille del menu, meteo, comandi.
import { findType, type Art } from '../shared/catalog';
import type { Weather } from '../shared/signal';

const INK = '#173f47', COPPER = '#b8733a', CREAM = '#fbeecb', TEAL = '#3f9aa3', ORANGE = '#e08a35', BRASS = '#e3b448';
const svg = (box: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${box} ${box}" class="${cls}" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const FIND_ART: Record<Art, (c: string) => string> = {
  coin: (c) => `<circle cx="32" cy="32" r="22" fill="${c}"/><circle cx="32" cy="32" r="16.5" stroke="#0003" stroke-width="2"/><path d="M25 42V29l7-6 7 6v13M20 29l24-9M24 18l16 13" stroke="#0005" stroke-width="2.6"/><path d="M16 24a18 18 0 0 1 9-9" stroke="#fff8" stroke-width="3"/>`,
  button: (c) => `<circle cx="32" cy="32" r="20" fill="${c}"/><circle cx="32" cy="32" r="13" stroke="#0003" stroke-width="3"/><circle cx="27" cy="32" r="3" fill="#0007"/><circle cx="37" cy="32" r="3" fill="#0007"/><path d="M27 32c4-5 6-5 10 0s8 9 14 6" stroke="#3a6fb5" stroke-width="2.4"/><path d="M17 26a16 16 0 0 1 9-9" stroke="#fff8" stroke-width="3"/>`,
  thimble: (c) => `<path d="M20 50 24 20q8-9 16 0l4 30z" fill="${c}"/><path d="M18 50h28" stroke="#0004" stroke-width="5"/>${[24, 30, 36, 42].map((y) => [26, 32, 38].map((x) => `<circle cx="${x}" cy="${y}" r="1.5" fill="#0004"/>`).join('')).join('')}<path d="M26 22q-2 10-3 22" stroke="#fff8" stroke-width="2.6"/>`,
  bell: (c) => `<path d="M16 46q5-5 6-17 1-12 10-12t10 12q1 12 6 17z" fill="${c}"/><path d="M27 16q0-7 5-7t5 7" stroke="${c}" stroke-width="4"/><path d="M27 48q5 9 10 0z" fill="#8c3b3b"/><path d="M19 40h26" stroke="#0003" stroke-width="3"/><path d="M26 24q-2 8-3 13" stroke="#fff8" stroke-width="3"/>`,
  ring: (c) => `<ellipse cx="32" cy="35" rx="19" ry="17" stroke="${c}" stroke-width="8"/><path d="M14 30q6 4 5 10M22 20q5 5 2 9M34 17q3 6-2 9M46 23q-1 6-7 5M51 34q-6 3-9-1M44 47q-5-1-4-6M30 52q-2-5 3-7M18 46q2-4 7-3" stroke="#0004" stroke-width="2.4"/>`,
  buckle: (c) => `<rect x="11" y="16" width="42" height="32" rx="7" stroke="${c}" stroke-width="7"/><path d="M32 13v38" stroke="${c}" stroke-width="5"/><path d="M32 32h21" stroke="#0005" stroke-width="3"/><path d="M19 36q0-8 7-8M19 36l-2 3h7" stroke="${c}" stroke-width="3"/>`,
  medal: (c) => `<path d="M22 6l10 20L42 6" stroke="#3a6fb5" stroke-width="7"/><circle cx="32" cy="40" r="17" fill="${c}"/><circle cx="32" cy="40" r="12.5" stroke="#0003" stroke-width="2"/><path d="M23 42q4-4 9 0t9 0M27 36l5-4 3 4" stroke="#0006" stroke-width="2.6"/>`,
  whistle: (c) => `<path d="M8 24h34a14 14 0 1 1-14 14v-4H8z" fill="${c}"/><circle cx="42" cy="38" r="5.5" fill="#0005"/><path d="M20 24v5" stroke="#0006" stroke-width="4"/><path d="M12 27h20" stroke="#fff8" stroke-width="2.4"/><circle cx="50" cy="20" r="4" stroke="${c}" stroke-width="3"/>`,
  compass: (c) => `<circle cx="32" cy="35" r="21" fill="${c}"/><circle cx="32" cy="35" r="15.5" fill="#fbf3dc"/><path d="M32 6v7" stroke="${c}" stroke-width="7"/><path d="M39 25 34.5 37.5 29.5 32.500z" fill="#c9443a"/><path d="M25 45l4.5-12.5 5 5z" fill="${INK}"/><path d="M32 22v2M32 46v2M19 35h2M43 35h2" stroke="#0007" stroke-width="2"/>`,
  fibula: (c) => `<path d="M9 40q12-26 46-18" stroke="${c}" stroke-width="9"/><path d="M9 41q24 14 46-17" stroke="${c}" stroke-width="3"/><circle cx="10" cy="40" r="5" stroke="${c}" stroke-width="4"/><path d="M19 28q4 0 6-4 1 5 6 4-5 2-6 5-2-4-6-5zM34 23q4 0 6-4 1 5 6 3-5 2-6 5-2-3-6-4z" fill="${INK}"/>`,
  nail: (c) => `<path d="M14 14l32 34 5 4-3-6-31-34z" fill="${c}"/><path d="M8 19 20 7" stroke="${c}" stroke-width="6"/><path d="M24 22l3 1M33 32l3 1" stroke="#0005" stroke-width="2"/>`,
  cap: (c) => `<path d="M32 11l5 4 6-2 3 6 6 2-1 6 4 5-4 5 1 6-6 2-3 6-6-2-5 4-5-4-6 2-3-6-6-2 1-6-4-5 4-5-1-6 6-2 3-6 6 2z" fill="${c}"/><circle cx="32" cy="32" r="12" stroke="#0004" stroke-width="2.6"/><path d="M27 35q5-8 10-2" stroke="#d9a07a" stroke-width="3"/>`,
  scrap: (c) => `<path d="M12 40l7-20 14 5 9-12 10 18-8 16-15-3-8 8z" fill="${c}"/><path d="M20 38l12-6 8 6M34 26l6 5" stroke="#0005" stroke-width="2.4"/>`,
};
export const findArt = (key: string): string => { const f = findType(key); return svg(64, FIND_ART[f.art](f.color), 'art'); };

/** Spilla smaltata: contorno petrolio, bordo color rame, riflesso crema. */
const pin = (fill: string, body: string): string =>
  svg(64, `<circle cx="32" cy="32" r="29" fill="${COPPER}"/><circle cx="32" cy="32" r="26.5" fill="${fill}" stroke="${INK}" stroke-width="2.5"/><path d="M12 24a22 22 0 0 1 14-12" stroke="${CREAM}" stroke-width="3" opacity=".75"/><g stroke="${INK}" stroke-width="2.6">${body}</g>`, 'pin');
export const PINS = {
  inventory: pin(TEAL, `<path d="M20 28q0-10 12-10t12 10v16q0 3-3 3H23q-3 0-3-3z" fill="${ORANGE}"/><path d="M27 18q0-5 5-5t5 5"/><rect x="25" y="33" width="14" height="10" rx="2" fill="${BRASS}"/><path d="M47 17v14" stroke-width="3.5"/><path d="M43.5 31h7v7q-3.5 6-7 0z" fill="${CREAM}"/>`),
  wardrobe: pin(BRASS, `<path d="M24 17l-10 6 4 8 4-2v18h20V29l4 2 4-8-10-6q-8 6-16 0z" fill="${TEAL}"/><circle cx="37" cy="31" r="4.5" fill="${ORANGE}"/>`),
  map: pin(ORANGE, `<path d="M14 21l12-4 12 4 12-4v26l-12 4-12-4-12 4z" fill="${CREAM}"/><path d="M26 17v26M38 21v26" stroke-width="1.8"/><path d="M34 35q-7-8-7-12a7 7 0 0 1 14 0q0 4-7 12z" fill="${TEAL}"/><circle cx="34" cy="23" r="2.2" fill="${CREAM}"/>`),
  finds: pin(TEAL, `<rect x="16" y="16" width="32" height="32" rx="3" fill="${CREAM}"/><path d="M22 16v32"/><circle cx="30" cy="26" r="4.5" fill="${BRASS}"/><circle cx="41" cy="26" r="4.5" fill="${ORANGE}"/><circle cx="30" cy="38" r="4.5" fill="${ORANGE}"/><circle cx="41" cy="38" r="4.5" fill="${BRASS}"/>`),
  museum: pin(ORANGE, `<path d="M15 25 32 14l17 11z" fill="${CREAM}"/><path d="M19 25v17M27.500 25v17M36.500 25v17M45 25v17" stroke-width="4" stroke="${CREAM}"/><path d="M14 43h36v5H14z" fill="${BRASS}"/><circle cx="32" cy="34" r="6" fill="${TEAL}"/>`),
  quests: pin(BRASS, `<path d="M19 15h22q5 0 5 5v24q0 5-5 5H19z" fill="${CREAM}"/><path d="M19 15q-5 0-5 5t5 5" fill="${ORANGE}"/><path d="M25 26l3 3 5-6M25 38l3 3 5-6" stroke="${TEAL}" stroke-width="3.500"/><path d="M37 27h5M37 39h5"/>`),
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
  caddy: line('<path d="M4 4h14M6 4v8M16 4l2 8M3 12h18v5H3z"/><circle cx="7" cy="18.5" r="2.5" fill="currentColor"/><circle cx="17" cy="18.5" r="2.5" fill="currentColor"/>'),
  detector: line('<path d="M19 2 9 16"/><ellipse cx="8" cy="18.5" rx="6" ry="3"/><path d="M16 3l4 3"/>'),
  digger: line('<path d="M20 3 11 12M8 10l6 6-5 5-6-1 0-5z"/>'),
  pinpointer: line('<path d="M20 4 12 12M12 12l-6 6-3 3 1-4 6-7z" fill="currentColor"/><path d="M3 13a6 6 0 0 1 0-6"/>'),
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
  check: line('<path d="M4 13l5 5L20 6" stroke-width="3"/>'),
};
/** Medaglia dei traguardi: una moneta appesa a un nastro. */
export const MEDAL = svg(64, `<path d="M20 6h24l-8 20h-8z" fill="${TEAL}"/><path d="M28 6l4 20 4-20" fill="${CREAM}"/><circle cx="32" cy="41" r="17" fill="${BRASS}"/><circle cx="32" cy="41" r="12"/><path d="M32 33l2.600 5.200 5.700.8-4.100 4 1 5.700-5.200-2.700-5.200 2.700 1-5.700-4.100-4 5.700-.8z" fill="${CREAM}"/>`, 'art');
export const weatherIcon = (w: Weather, day: boolean): string => (w === 'sun' ? (day ? ICONS.sun : ICONS.moon) : ICONS[w]);
