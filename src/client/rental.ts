// Posteggio dei caddy: a ore in affitto, oppure comprato nel colore che si vuole.
import { BAG_CAPACITY, CADDY_COLORS, CADDY_HOURS, CADDY_PRICE, CADDY_RENT, caddyKey } from '../shared/catalog';
import type { CaddyView } from '../shared/protocol';
import type { Frame } from './activities';
import { findArt, ICONS } from './art';
import { countdown, money } from './bits';
import { button, el, icon } from './dom';
import { name, t } from './i18n';
import { shopHead } from './shops';

export class Rental {
  private hours = 1; private color = 3;
  constructor(private f: Frame) {}
  nodes(): Node[] {
    const { h } = this.f, p = h.profile(), now = h.now(), mine = h.fleet().find((c): c is CaddyView & { until: number } => c.owner === p.id && !!c.until);
    // chi ha già un noleggio lo può solo allungare fino al massimo
    const most = Math.max(0, Math.floor(CADDY_HOURS - (mine ? Math.max(0, mine.until - now) : 0) / 3600_000)); this.hours = Math.max(1, Math.min(this.hours, most));
    const cost = this.hours * CADDY_RENT, step = (by: number) => { this.hours += by; this.f.redraw(); };
    const pay = (price: number, label: string, why: string | false, go: () => Promise<{ ok: boolean }>) => {
      const short = p.money < price, no = why || (short && t('e_money'));
      return button(el('span', { class: 'tag' }, no && icon(ICONS.lock), no || label, money(price)), () => void go().then((r) => { if (r.ok) { h.sound.coins(); h.leave(); } }), { class: 'primary', disabled: !!no });
    };
    return [shopHead(this.f, 'caddy'), el('div', { class: 'wares two rental' },
      el('article', { class: 'ware flat' }, el('h3', {}, t('rentIt')), icon(findArt(caddyKey(1)), 'shot'), el('p', {}, t('rentNote', { n: CADDY_RENT })),
        mine && el('b', { class: 'have' }, t('rentLeft'), ' ', countdown(() => h.now(), mine.until)),
        el('span', { class: 'stepper' }, button('−', () => step(-1), { 'aria-label': t('less'), disabled: this.hours <= 1 }), el('b', {}, t('hoursN', { n: this.hours })), button('+', () => step(1), { 'aria-label': t('more'), disabled: this.hours >= most })),
        el('div', { class: 'act' }, pay(cost, t(mine ? 'rentMore' : 'rentIt'), most < 1 && t('rentFull'), () => this.f.act('rentCaddy', { hours: this.hours })))),
      el('article', { class: 'ware flat' }, el('h3', {}, t('buyIt')), icon(findArt(caddyKey(this.color)), 'shot'), el('p', {}, t('buyNote')),
        el('div', { class: 'paints', role: 'group', 'aria-label': t('color') }, ...CADDY_COLORS.map((c, i) => el('button', { type: 'button', class: 'paint', style: `background:${c.color}`, title: name(c.name), 'aria-label': name(c.name), 'aria-pressed': i === this.color ? 'true' : 'false', on: { click: () => { this.color = i; this.f.redraw(); } } }))),
        p.caddies > 0 && el('b', { class: 'have' }, t('caddiesN', { n: p.caddies })),
        el('div', { class: 'act' }, pay(CADDY_PRICE, t('buy'), p.bagUsed >= BAG_CAPACITY && t('bagFull'), () => this.f.act('buyCaddy', { color: this.color })))))];
  }
}
