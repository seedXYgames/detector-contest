// Scelte di viso e corpo: le stesse alla creazione del personaggio e dal sarto.
import { FACE, faceOf, HAIRS, SKINS, type Body, type FacePart } from '../shared/catalog';
import { button, el } from './dom';
import { t } from './i18n';
import { thumb } from './thumbs';

const pills = (label: string, items: string[], now: number, on: (i: number) => void) => el('div', { class: 'choice', role: 'group', 'aria-label': label }, ...items.map((x, i) => button(x, () => on(i), { 'aria-pressed': i === now ? 'true' : 'false' })));
const LABEL = { cut: 'cut', beard: 'beard', nose: 'nose', specs: 'specs' } as const;
/** `set` riceve il corpo già cambiato. */
export function aspect(body: Body, set: (b: Body) => void): HTMLElement {
  const face = faceOf(body), full: Body = { ...body, ...face };
  const dots = (label: string, k: 'skin' | 'hair', colors: readonly string[]) => el('div', { class: 'trait' }, el('b', {}, label),
    el('div', { class: 'colors', role: 'group', 'aria-label': label }, ...colors.map((c, i) => button('', () => set({ ...full, [k]: i }), { style: `background:${c}`, 'aria-label': `${label} ${i + 1}`, 'aria-pressed': body[k] === i ? 'true' : 'false' }))));
  const faces = (k: FacePart) => el('div', { class: 'trait' }, el('b', {}, t(LABEL[k])),
    el('div', { class: 'faces', role: 'group', 'aria-label': t(LABEL[k]) }, ...Array.from({ length: FACE[k] }, (_, i) => button(thumb(k === 'nose' || k === 'specs' ? 'close' : 'face', { ...full, [k]: i }, {}, 96), () => set({ ...full, [k]: i }), { 'aria-label': `${t(LABEL[k])} ${i + 1}`, 'aria-pressed': face[k] === i ? 'true' : 'false' }))));
  return el('div', { class: 'aspect' },
    el('div', { class: 'trait two' }, el('div', {}, el('b', {}, t('sex')), pills(t('sex'), [t('male'), t('female')], body.sex === 'female' ? 1 : 0, (i) => set({ ...full, sex: i ? 'female' : 'male' }))),
      el('div', {}, el('b', {}, t('build')), pills(t('build'), [t('slim'), t('midBuild'), t('sturdy')], body.build, (build) => set({ ...full, build })))),
    dots(t('skin'), 'skin', SKINS), dots(t('hair'), 'hair', HAIRS), faces('cut'), faces('beard'), faces('nose'), faces('specs'));
}
