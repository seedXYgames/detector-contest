// Le due sezioni della Hall of Fame nella schermata del curatore: season attuale e season passate.
import { COMING, showcases, TABLETS, UNIQUES, type HallView, type SeasonView, type Trophy } from '../shared/hall';
import { countdown, pic, when } from './bits';
import { button, el } from './dom';
import { label, lang as L } from './engraving';
import { monthName, num } from './i18n';
import './hall.css';

const tile = (what: string, value: string) => el('div', {}, el('small', {}, what), el('b', {}, value));
const heading = (s: SeasonView, right?: Node) => el('div', { class: 'hall-head' }, el('div', {}, el('small', {}, `SEASON ${s.n}`), el('h3', {}, monthName(s.month))), right ?? null);
function facts(s: SeasonView): HTMLElement {
  const y = s.tally, d = y.deepest;
  return el('div', { class: 'hall-facts' },
    tile(L('Tavole di rame', 'Copper tablets'), `${y.tablets}/${TABLETS}`), tile(L('Pezzi unici', 'Unique pieces'), `${s.trophies.length}/${UNIQUES.length}`), tile(L('Pezzi recuperati', 'Pieces recovered'), num(y.pieces)),
    tile(L('Rari o migliori', 'Rare or better'), num(y.rare)), tile(L('Cercatori', 'Seekers'), num(y.seekers)), tile(L('Buche scavate', 'Holes dug'), num(y.holes)), tile(L('Punti assegnati', 'Points awarded'), num(y.points)),
    d ? tile(L('Più profondo', 'Deepest'), `${Math.round(d.depth * 100)} cm · ${label(d.type)} · ${d.by}`) : null);
}
const ranking = (s: SeasonView, none: string) => el('div', { class: 'hall-ranks' },
  el('section', {}, el('h4', {}, L('Cercatori', 'Seekers')), s.top.length ? el('ol', { class: 'board' }, ...s.top.map((r) => el('li', {}, el('b', {}, r.rank), r.name, num(r.points)))) : el('p', { class: 'empty' }, none)),
  s.clubs.length ? el('section', {}, el('h4', {}, 'Club'), el('ol', { class: 'board' }, ...s.clubs.map((c, i) => el('li', {}, el('b', {}, i + 1), c.name, num(c.points))))) : null);
/** I posti dei pezzi unici: chi li ha trovati, oppure il nome soltanto. */
const shelf = (list: Trophy[], gap: string) => el('div', { class: 'hall-shelf' }, ...UNIQUES.map((u) => {
  const won = list.find((t) => t.type === u.key);
  return el('div', { class: won ? '' : 'gap' }, won ? pic(u.key, won.serial) : el('i', {}, '?'), el('b', {}, label(u.key, won?.serial)), el('small', {}, won ? `${won.by} · ${when(won.at)}` : gap), won?.kept && el('small', {}, el('b', {}, L('Proprietà del museo', 'Museum property'))));
}));

export const nowSection = (v: HallView, clock: () => number): Node[] => [
  el('section', { class: 'hall' }, heading(v.now, el('div', {}, el('small', {}, L('SI CHIUDE FRA', 'CLOSES IN')), countdown(clock, v.now.ends))), facts(v.now), shelf(v.now.trophies, L('Ancora da trovare', 'Yet to be found')),
    el('details', {}, el('summary', {}, L('Classifica della season', 'Season standings')), ranking(v.now, L('Nessun ritrovamento, per ora.', 'No finds yet.')))),
];
export const pastSection = (v: HallView, read: (month: string) => void): Node[] => [
  el('section', { class: 'hall' },
    v.last ? heading(v.last) : null,
    v.last ? facts(v.last) : null,
    v.last ? ranking(v.last, L('Nessun punteggio in questa season.', 'No scores this season.'))
      : el('p', { class: 'hall-site' }, L(`La prima season è ancora in corso. Podio e statistiche arrivano alla sua chiusura, il ${when(v.now.ends - 1)}.`, `The first season is still running. Its podium and statistics arrive when it closes, on ${when(v.now.ends - 1)}.`)),
    el('h3', {}, L('Teche delle season', 'Season cases')),
    ...showcases(v, v.past.length + 1 + COMING).map((c) => c.state === 'past'
      ? el('article', { class: 'hall-case' }, el('div', { class: 'line' }, el('b', {}, `Season ${c.n} · ${monthName(c.month)}`), button(L('Leggi le cronache', 'Read the chronicles'), () => read(c.month), { class: 'small' })), shelf(c.trophies, L('Mai ritrovato', 'Never found')))
      : el('article', { class: 'hall-case hall-site' }, el('b', {}, `Season ${c.n} · ${monthName(c.month)}`), el('span', {}, c.state === 'now' ? L('In corso, si inaugura a fine mese', 'In progress, opens at month end') : L('Lavori in corso', 'Work in progress'))))),
];
