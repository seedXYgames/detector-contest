// Comandi per telefono e tablet: leva per camminare a sinistra, sguardo trascinando a destra, piastra e azioni sotto il pollice.
import { ICONS } from './art';
import { button, el, icon } from './dom';
import { t } from './i18n';

export interface TouchHost {
  look(dx: number, dy: number): void;
  coil(dx: number, dy: number): void;
  hold(on: boolean): void;
  dig(): void; /** magnete: lancia */ cast(): void; marker(): void; menu(): void; chat(): void; torch(): void; battery(): void; zoom(): void; jump(): void;
}
const R = 52;

export class Touch {
  /** direzione della leva, -1..1; la corsa scatta a fondo corsa */
  x = 0; y = 0; run = false;
  on = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  readonly root = el('div', { class: 'touch' });
  private knob = el('i');
  private stick = el('div', { class: 'stick', 'aria-hidden': 'true' }, this.knob);
  private pad = el('div', { class: 'pad' });
  private digs = 0;

  constructor(canvas: HTMLElement, private h: TouchHost) {
    this.show();
    // il primo tocco attiva i comandi anche sui computer con schermo tattile
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.on) { this.on = true; this.show(); } }, true);
    this.drag(this.stick, (e, start) => {
      const b = this.stick.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / R);
      if (start || d > 6) { this.x = (dx / d) * k; this.y = (-dy / d) * k; }
      this.run = d > R * 1.35;
      this.knob.style.transform = `translate(${(dx / d) * k * R}px, ${(dy / d) * k * R}px)`; this.stick.classList.toggle('run', this.run);
    }, () => { this.x = this.y = 0; this.run = false; this.knob.style.transform = ''; this.stick.classList.remove('run'); });
    let lx = 0, ly = 0;
    this.drag(canvas, (e, start) => { if (!start) this.h.look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }, () => {}, true);
    let px = 0, py = 0;
    this.drag(this.pad, (e, start) => {
      if (this.pad.dataset.tool === 'digger') { if (start) { this.h.dig(); this.digs = window.setInterval(() => this.h.dig(), 420); } return; }
      if (this.pad.dataset.tool === 'magnet' && start) this.h.cast(); else if (start) this.h.hold(true); else this.h.coil(e.clientX - px, e.clientY - py);
      px = e.clientX; py = e.clientY;
    }, () => { clearInterval(this.digs); this.h.hold(false); });
  }
  private drag(target: HTMLElement, move: (e: PointerEvent, start: boolean) => void, end: () => void, touchOnly = false): void {
    let id = -1;
    target.addEventListener('pointerdown', (e) => { if (!this.on || id !== -1 || (touchOnly && e.pointerType !== 'touch')) return; id = e.pointerId; target.setPointerCapture(id); e.preventDefault(); move(e, true); });
    target.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e, false); });
    const stop = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; end(); } };
    target.addEventListener('pointerup', stop); target.addEventListener('pointercancel', stop); target.addEventListener('lostpointercapture', stop);
  }
  private show(): void { document.body.classList.toggle('touching', this.on); this.relabel(); }
  private canChange = false;
  setBattery(on: boolean): void {
    if (this.canChange !== on) { this.canChange = on; this.relabel(); }
  }
  relabel(): void {
    const b = (key: string, label: string, fn: () => void) => button(icon(key), fn, { class: 'tb', 'aria-label': label, title: label });
    this.root.replaceChildren(this.stick, this.pad, el('div', { class: 'tbar' }, b(ICONS.menu, t('menu'), () => this.h.menu()), b(ICONS.chat, t('chat'), () => this.h.chat()), b(ICONS.jump, t('jump'), () => this.h.jump()), b(ICONS.flag, t('marker'), () => this.h.marker()), b(ICONS.torch, t('torch'), () => this.h.torch()), this.canChange && b(ICONS.battery, t('change'), () => this.h.battery()), b(ICONS.zoom, t('zoom'), () => this.h.zoom())));
    this.setTool(this.pad.dataset.tool ?? 'detector');
  }
  /** La zona sotto il pollice destro guida la piastra o la sonda, oppure scava. */
  setTool(k: string): void { this.pad.dataset.tool = k; this.pad.hidden = k === 'none'; this.pad.replaceChildren(icon(k === 'digger' ? ICONS.dig : k === 'pinpointer' ? ICONS.pinpointer : k === 'magnet' ? ICONS.magnet : ICONS.detector), el('span', {}, t(k === 'digger' ? 'dig' : k === 'pinpointer' ? 'padProbe' : k === 'magnet' ? 'padMagnet' : 'padCoil'))); }
}
