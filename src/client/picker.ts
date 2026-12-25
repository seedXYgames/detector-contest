// Scelta del personaggio: un riquadro per ogni posto del profilo, con testa, nome, livello e Club.
import type { ServerMessage, SlotView } from '../shared/protocol';
import { button, el } from './dom';
import { t } from './i18n';
import { newPage, thumb } from './thumbs';

interface PickerHost {
  play(slot: number): void;
  create(slot: number): void;
  erase(slot: number, name: string): void;
  /** apre l'accesso SeedXY; null se non serve o non è raggiungibile */
  signIn(): (() => void) | null;
}

export class Picker {
  private root = el('div', { class: 'cast' });
  /** Posto di cui si sta chiedendo la conferma di cancellazione. */
  private doomed = -1;
  constructor(private h: PickerHost) {}

  draw(m: Extract<ServerMessage, { t: 'slots' }>): HTMLElement {
    newPage();
    const again = (slot: number) => { this.doomed = slot; this.draw(m); this.root.querySelector<HTMLElement>(slot < 0 ? 'button' : '.sure button')?.focus(); };
    this.root.replaceChildren(el('h2', {}, t('yourCast')), ...m.list.map((c, i) => (c ? this.taken(c, i, again) : m.account || !i ? this.free(i) : this.locked())));
    return this.root;
  }
  private taken(c: SlotView, slot: number, again: (slot: number) => void): HTMLElement {
    const head = thumb('face', c.body, c.outfit, 84);
    if (this.doomed === slot) return el('article', { class: 'sure', role: 'alertdialog', 'aria-label': t('eraseSure', { n: c.name }) }, head,
      el('div', {}, el('b', {}, t('eraseSure', { n: c.name })), el('small', {}, t('eraseNote'))),
      el('div', { class: 'acts' }, button(t('keepIt'), () => again(-1)), button(t('eraseYes'), () => { this.doomed = -1; this.h.erase(slot, c.name); }, { class: 'danger' })));
    return el('article', {}, head,
      el('div', {}, el('b', {}, c.name), el('span', {}, t('lv', { n: c.level }), ' ', c.club ? el('span', { class: 'clubname' }, `[${c.club}]`) : el('span', { class: 'dim' }, t('noClub')))),
      el('div', { class: 'acts' }, button(t('playAs'), () => this.h.play(slot), { class: 'primary', 'aria-label': `${t('playAs')}: ${c.name}` }), button(t('eraseIt'), () => again(slot), { class: 'small erase', 'aria-label': `${t('eraseIt')}: ${c.name}` })));
  }
  private free(slot: number): HTMLElement {
    return el('article', { class: 'free' }, el('i', { class: 'nobody' }), el('div', {}, el('span', {}, t('freeSlot'))), el('div', { class: 'acts' }, button(t('createOne'), () => this.h.create(slot))));
  }
  private locked(): HTMLElement {
    const go = this.h.signIn();
    return el('article', { class: 'free' }, el('i', { class: 'nobody' }), el('div', {}, el('span', {}, t('freeSlot')), el('small', {}, t('slotAccount'))), go && el('div', { class: 'acts' }, button(t('signIn'), go, { class: 'small' })));
  }
}
