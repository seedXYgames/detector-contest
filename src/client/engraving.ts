import { findType } from '../shared/catalog';
import { ancientNames, bi, peoples, type Mark, type Page } from '../shared/lore';
import { getLang, name } from './i18n';

export const marks = new Map<string, Mark>();
export function remember(data: any) {
  if (!data) return;
  const add = (i: any) => {
    if (i?.serial && i.mark) marks.set(i.serial, i.mark);
  };
  if (Array.isArray(data)) data.forEach(add);
  else {
    add(data);
    for (const list of [data.items, data.auctions]) if (Array.isArray(list)) list.forEach(add);
  }
}
export const label = (key: string, serial?: string) => name((serial && marks.has(serial) && ancientNames[key]) || findType(key).name);
export const lang = (it: string, en: string) => (getLang() === 'it' ? it : en);
export const variants = {
  plain: bi('Punzone', 'Stamp'),
  scar: bi('Insegna sfregiata', 'Defaced crest'),
  alliance: bi('Conio comune', 'Joint issue'),
  overstrike: bi('Ribattitura', 'Overstrike'),
  seal: bi('Marchio sul retro', 'Reverse seal'),
};
export const describe = (m: Mark) =>
  name(variants[m.variant]) +
  ' · ' +
  [m.people, m.other]
    .filter((i, j) => i !== undefined && (!j || ['alliance', 'overstrike'].includes(m.variant)))
    .map((i) => peoples[i!][getLang() === 'it' ? 3 : 4])
    .join(' / ');
const logos = [
  'M-2 -10A10 10 0 0 0 -2 10L-5 1L0 -2ZM3 -10A10 10 0 0 1 3 10L0 2L5 -2ZM0 -14V-19M0 14V19M-14 0H-19M14 0H19M10 10L14 14M-10 -10L-14 -14M10 -10L14 -14M-10 10L-14 14',
  'M0 -19L4 -5L18 0L4 5L0 19L-4 5L-18 0L-4 -5ZM-10 -10L10 10M10 -10L-10 10',
  'M-18 13L0 -17L18 13ZM-8 -3L-2 2L4 -5L10 1M-10 13L0 4L10 13',
  'M-18 15Q-9 12 -5 5C2 -7 18 2 15 -10C13 -20 -10 -18 -11 -8Q-12 -2 -5 -4L-1 -9L-6 -13M-4 -5L2 -2M-11 13C14 17 20 7 11 2',
  'M8 -16A18 18 0 1 0 15 11Q-8 9 8 -16ZM8 -5V5M3 0H13',
  'M-19 0Q0 -24 19 0Q0 24 -19 0ZM-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0',
  'M-2 11Q-23 13 -15 -3Q-16 -12 -7 -12Q0 -22 7 -12Q18 -13 14 -3Q24 12 2 11M0 18V-8M0 5L-8 -3M0 2L8 -6M-7 18H7',
  'M-13 18L13 -18M-9 12Q-22 0 -12 -5L-6 8M-5 6Q-15 -13 0 -13L2 -3M-5 8Q10 1 14 9Q5 18 -5 8M2 -2Q19 -14 17 -3Q12 6 2 -2',
  'M0 18L-4 -4C-8 -22 -23 -10 -15 -1Q-9 3 -10 -7M0 18L4 -4C8 -22 23 -10 15 -1Q9 3 10 -7',
];
const signs = [
  'M0 17V-15M-7 17L-13 -10M7 17L13 -10M-11 10L11 7M-4 -6L0 0L4 -6M-16 -3L-10 2L-7 -5M16 -3L10 2L7 -5',
  'M-8 -6A7 7 0 1 0 6 -6A7 7 0 1 0 -8 -6M0 1V17H9V12H1',
  'M-15 0A10 10 0 1 0 5 0A10 10 0 1 0 -15 0M-5 0A10 10 0 1 0 15 0A10 10 0 1 0 -5 0M-8 -13L0 -19L8 -13',
  'M-14 -13V13L-7 9V-8ZM-3 -13V13L4 9V-8ZM8 -13V13L15 9V-8Z',
  'M-12 15L10 -12M-12 -12L12 15M-17 -9L-8 -17M17 -9L8 -17',
];
const path = (d: string, at = '', fill = 'none') => '<path transform="' + at + '" fill="' + fill + '" d="' + d + '"/>';
export const emblem = (id: number, x: number, y: number, k = 1) => path(logos[id], 'translate(' + x + ' ' + y + ') scale(' + k + ')');
const sign = (id: number, x: number, y: number, k = 1) => path(signs[id], 'translate(' + x + ' ' + y + ') scale(' + k + ')');
export function stamp(m: Mark, reverse = false) {
  const id = m.people,
    style = Math.floor(id / 3);
  const edge = Array.from({ length: 18 }, (_, i) =>
    path(['M-4 -26L0 -30L4 -26', 'M-5 -27Q0 -33 5 -27', 'M-4 -28q5 -5 7 -1t-5 1'][style], 'rotate(' + i * 20 + ')'),
  ).join('');
  const a = m.variant === 'alliance',
    b = m.variant === 'overstrike';
  return (
    '<g stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
    edge +
    (reverse && m.variant === 'seal'
      ? sign(m.motif ?? 0, 0, 0)
      : a
        ? emblem(id, -11, 0, 0.54) + emblem(m.other!, 11, 0, 0.54)
        : b
          ? '<g transform="rotate(-32)">' +
            emblem(id, -5, 2) +
            '</g>' +
            path('M-16 0A18 18 0 1 0 20 0A18 18 0 1 0 -16 0', '', '#b77b51') +
            emblem(m.other!, 2, 0, 0.87)
          : emblem(id, 0, 0)) +
    (m.variant === 'scar' ? path('M-21 -12L17 14M-17 -17L15 18M-16 8L14 -12M-8 18L19 -7') : '') +
    '</g>'
  );
}
export function ornament(m: Mark, coin: boolean) {
  return (
    '<g transform="' +
    (coin ? 'translate(32 31) scale(.66)' : 'translate(47 42) scale(.39)') +
    '" style="color:#382219"><circle r="31" fill="#eec483" fill-opacity=".85" stroke="#674724" stroke-width="2"/>' +
    stamp(m) +
    '</g>'
  );
}
const copper = '#c98a55';
function warrior(id: number, x: number, flip = 1, arms = true) {
  const f = Math.floor(id / 3),
    helmet = [
      'M-19 -15Q-18 -47 16 -34L23 -26L7 -28Q-11 -29 -12 -12Z',
      'M-5 -12L-27 -36L-22 -15L-6 -3ZM-8 -12L-22 -24',
      'M-7 -12Q-36 -14 -21 -34Q-20 -21 -3 -20ZM3 -19Q17 -22 18 -35Q25 -14 6 -12Z',
    ][f];
  const shield = ['M-23 -29H23V29H-23Z', 'M-28 0A28 28 0 1 0 28 0A28 28 0 1 0 -28 0', 'M-23 0A23 32 0 1 0 23 0A23 32 0 1 0 -23 0'][f];
  return (
    '<g transform="translate(' +
    x +
    ' 78) scale(' +
    flip +
    ' 1)">' +
    path('M-8 4L-16 15L-11 42L-21 62H14L9 16L2 4M-12 63L-21 91L-8 91M4 63L13 90H26M-8 -12V2L9 9L11 -1L16 -2L9 -14Z', '', copper) +
    path(helmet, '', peoples[id][2]) +
    path('M-15 -10Q0 -33 14 -12L-6 -8V5L-14 1Z', '', peoples[id][2]) +
    path('M4 -7H8M-14 20L-35 45L-28 53M-16 48H9') +
    Array.from({ length: 4 }, (_, j) =>
      path(['M-12 0H8', 'M-12 0q5 9 10 0q5 9 10 0', 'M-12 0h3m5 0h3m5 0h3'][f], 'translate(0 ' + (21 + j * 6) + ')'),
    ).join('') +
    (arms
      ? path('M29 70V-30L25 -22L29 -38L33 -22L29 -30') + path(shield, 'translate(19 41)', copper) + emblem(id, 19, 41, 0.95)
      : emblem(id, -4, 30, 0.6)) +
    '</g>'
  );
}
export function relief(page: Page, people: number[]) {
  const n = page.n,
    id = page.figure < 0 ? people[0] : page.figure;
  const temple = path('M111 161V65L160 32L209 65V161M102 65H218M121 71V158M199 71V158M110 146H210M95 160H225M140 145V86H180V145');
  const night = [
    temple +
      warrior(id, 62, 1, false) +
      warrior(id, 255, -1, false) +
      path('M59 125L253 100L253 112L59 137Z', '', copper) +
      sign(page.motif, 92, 115, 0.7) +
      path('M242 88l7 5l7 -6m-20 8l7 5l7 -6m-5 9l7 5l7 -6'),
    path('M60 164V61H68V164M255 164V61H263V164M54 68q10 -4 20 0m-20 6q10 -4 20 0m-20 6q10 -4 20 0') +
      '<g transform="translate(30 45) scale(.7)">' +
      warrior(id, 128, 1, false) +
      warrior(id, 224, 1, false) +
      sign(1, 151, 111) +
      sign(1, 247, 111) +
      '</g>',
    warrior(id, 70, 1, false) +
      warrior(people[1], 250, -1, false) +
      path('M118 103A42 42 0 1 0 202 103A42 42 0 1 0 118 103', '', copper) +
      emblem(people[1], 147, 107) +
      emblem(people[0], 163, 101, 1.3) +
      sign(2, 160, 40),
    warrior(people[0], 75) +
      warrior(people[2], 245, -1) +
      sign(3, 160, 60, 1.8) +
      path('M25 136q20 -16 40 0t40 0t40 0t40 0t40 0t40 0t40 0M25 150q20 -16 40 0t40 0t40 0t40 0t40 0t40 0t40 0'),
    warrior(people[0], 76, 1, false) +
      warrior(id, 244, -1, false) +
      path('M121 60H199Q199 111 164 112V127H180V134H140V127H156V112Q121 111 121 60ZM198 69Q225 65 193 95', '', copper) +
      sign(4, 160, 153, 0.82),
  ];
  const ink =
    n < 11
      ? Array.from({ length: 6 }, (_, j) =>
          Array.from({ length: 13 }, (_, i) => emblem(people[(i * j + n + i) % 3], 38 + 20 * i, 44 + j * 21, 0.3)).join(''),
        ).join('')
      : n === 20
        ? people.map((p, i) => warrior(p, 78 + i * 82, 1, false)).join('')
        : n === 14 || n === 15
          ? warrior(people[0], 60) +
            warrior(people[1], 260, -1) +
            path('M119 94A41 41 0 1 0 201 94A41 41 0 1 0 119 94', '', copper) +
            emblem(people[0], 142, 94, 0.85) +
            emblem(people[1], 178, 94, 0.85) +
            (n === 15 ? path('M84 153q19 -16 38 0t38 0t38 0t38 0') : '')
          : n === 18
            ? night[page.motif]
            : n === 17
              ? temple + warrior(id, 58) + warrior(id, 262, -1)
              : n === 16
                ? warrior(id, 72, 1, false) +
                  path('M138 148Q110 135 147 84L139 65H174L166 84Q205 135 178 148Z', '', copper) +
                  sign(page.motif, 158, 113) +
                  warrior(id, 252, -1, false)
                : n === 19
                  ? warrior(id, 100, 1, false) + warrior(id, 218, 1, false) + path('M40 172Q80 146 120 172T200 172T280 172')
                  : warrior(id, 107) + emblem(id, 215, 93, 2.1) + (n === 13 ? sign(page.motif, 69, 125, 0.52) : '');
  return (
    '<svg viewBox="0 0 320 200" stroke="#452b1d" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" fill="none"><path d="M12 12H308V188H12ZM17 17H303V183H17Z" stroke-width="1"/>' +
    ink +
    '</svg>'
  );
}
