// Guida illustrata al segnale.
import { DETECTORS } from '../shared/catalog';
import { reachOf, type Target } from '../shared/signal';
import type { Sound } from './audio';
import { button, el } from './dom';
import { t, type Key } from './i18n';
import { sample, Sweep, type SweepSetup } from './sweep';

const BROWN = 0.12, RED = 0.8;

export function slider(label: string, min: number, max: number, step: number, value: number, fmt: (v: number) => string, on: (v: number) => void): HTMLElement {
  const out = el('output', {}, fmt(value));
  const input = el('input', { type: 'range', min, max, step, value, on: { input: () => { const v = Number(input.value); out.textContent = fmt(v); on(v); } } });
  return el('label', { class: 'slider' }, el('span', {}, label), input, out);
}
export function choice<T>(label: string, items: [T, string][], value: T, on: (v: T) => void): HTMLElement {
  const row = el('div', { class: 'choice', role: 'group', 'aria-label': label });
  const draw = (v: T) => row.replaceChildren(...items.map(([k, text]) => button(text, () => { draw(k); on(k); }, { 'aria-pressed': k === v ? 'true' : 'false' })));
  draw(value);
  return el('div', { class: 'slider' }, el('span', {}, label), row);
}
const cm = (v: number) => `${Math.round(v * 100)} cm`;
const deg = (v: number) => `${Math.round(v)}°`;

export function guidePanel(sound: Sound): HTMLElement {
  const m = DETECTORS[0];
  const lesson = (n: 1 | 2 | 3, setups: [Key, SweepSetup][]) =>
    el('section', {}, el('h3', {}, t(`g${n}`)), el('div', { class: 'pair' }, ...setups.map(([k, s]) => new Sweep(sound, t(k), () => s).root)), el('p', { class: 'ask' }, t(`g${n}q` as Key)));
  const base = { model: m, half: 0.3, off: 0 };
  const deep = reachOf('copper-coin', m, RED) * 0.93, faint = reachOf('silver-coin', m, BROWN) * 0.88, cross = 0.4 + Math.PI / 2;

  // stesso ID in due modi: un ferro sfiorato di bordo e una moneta accanto a un chiodo
  const scrap: Target = sample('iron-scrap', 0.05, 0, 0, 0, 21);
  const coin = sample('copper-coin', 0.13, 0, 0), nail = sample('iron-nail', 0.05, 0.13, 0, 1.57, 5);
  const st = { dir: [0, 90] as [number, number], half: 0.3, off: [0.14, 0] as [number, number], open: false, nail: true, mineral: BROWN };
  const a = new Sweep(sound, t('g4a'), () => ({ ...base, targets: [scrap], mineral: BROWN, dir: (st.dir[0] * Math.PI) / 180, off: st.off[0], half: st.half, hidden: !st.open }));
  const b = new Sweep(sound, t('g4b'), () => ({ ...base, targets: st.nail ? [coin, nail] : [coin], mineral: st.mineral, dir: (st.dir[1] * Math.PI) / 180, off: st.off[1], half: st.half, hidden: !st.open }));
  const redraw = () => { a.refresh(); b.refresh(); };
  const after = el('div', { class: 'after', hidden: true }, el('p', {}, t('g4r')),
    choice(t('nailBeside'), [[true, t('on')], [false, t('noNail')]], true, (v) => { st.nail = v; b.refresh(); }),
    choice(t('soil'), [[BROWN, t('brown')], [RED, t('red')]], BROWN, (v) => { st.mineral = v; b.refresh(); }));
  const show = button(t('reveal'), () => { st.open = true; after.hidden = false; show.hidden = true; redraw(); }, { class: 'primary' });

  return el('div', { class: 'guide' }, el('p', { class: 'lead' }, t('guideIntro')),
    lesson(1, [['g1a', { ...base, targets: [sample('copper-coin', 0.07)], mineral: RED, dir: cross }], ['g1b', { ...base, targets: [sample('copper-coin', deep)], mineral: RED, dir: cross }]]),
    lesson(2, [['g2a', { ...base, targets: [sample('silver-coin', faint)], mineral: BROWN, dir: cross, off: 0.1 }], ['g2b', { ...base, targets: [sample('silver-coin', faint)], mineral: BROWN, dir: cross }]]),
    lesson(3, [['g3a', { ...base, targets: [sample('copper-coin', 0.1)], mineral: BROWN, dir: 1.9 }], ['g3b', { ...base, targets: [sample('copper-ring', 0.1)], mineral: BROWN, dir: 1.9 }]]),
    el('section', {}, el('h3', {}, t('g4')), el('div', { class: 'pair' },
      el('div', {}, a.root, slider(t('direction'), 0, 175, 5, 0, deg, (v) => { st.dir[0] = v; a.refresh(); })),
      el('div', {}, b.root, slider(t('direction'), 0, 175, 5, 90, deg, (v) => { st.dir[1] = v; b.refresh(); }))),
    slider(t('length'), 0.06, 0.4, 0.02, 0.3, (v) => cm(v * 2), (v) => { st.half = v; redraw(); }),
    el('p', { class: 'ask' }, t('g4q')), show, after));
}
