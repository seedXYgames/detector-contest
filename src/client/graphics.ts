// \grafica: accende e spegne gli effetti uno per uno e misura quanto costano. Vale solo per chi lo scrive e non si salva.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { button, el } from './dom';
import { CALLED, effectNamed, EFFECTS, on, type Effect } from './effects';
import { getLang } from './i18n';
import type { Look } from './quality';

const it = (): boolean => getLang() === 'it';
const label = (e: Effect): string => CALLED[e][it() ? 'it' : 'en'][0];
const ms = (v: number): string => v.toFixed(v < 10 ? 2 : 1).replace('.', it() ? ',' : '.');
/** Fotogrammi scartati dopo ogni cambio (gli shader si preparano) e fotogrammi misurati. */
const WARM = 30, TAKE = 40;
const median = (a: number[]): number => a.slice().sort((x, y) => x - y)[a.length >> 1] ?? 0;

export class Graphics {
  private box: HTMLElement; private read = el('p', { class: 'dim' }); private boxes = new Map<Effect, HTMLInputElement>();
  private times: number[] = []; private span = 0; private n = 0; private tick = 0;
  private trial: { queue: Effect[]; e: Effect; was: number; phase: 0 | 1; n: number; got: [number[], number[]]; all: { e: Effect; ms: number }[]; full: number[] } | null = null;
  constructor(root: HTMLElement, private engine: AbstractEngine, private look: () => Look, private say: (text: string) => void) {
    const rows = EFFECTS.map((e) => { const c = el('input', { type: 'checkbox', on: { change: () => this.set(e, c.checked) } }); this.boxes.set(e, c); return el('label', { 'data-e': e }, c, el('span')); });
    this.box = el('div', { class: 'fxpanel', hidden: true, on: { pointerdown: (ev) => ev.stopPropagation() } }, el('b'), ...rows, this.read, el('div', { class: 'row' }, button('', () => this.measure(), { class: 'small' }), button('×', () => { this.box.hidden = true; }, { class: 'small' })));
    root.append(this.box);
  }
  /** Durante la prova la risoluzione automatica deve stare ferma. */
  get busy(): boolean { return !!this.trial; }

  /** Ciò che si scrive dopo \grafica: niente = pannello, un nome = quell'effetto, "prova" = misura. */
  command(word: string): boolean {
    const w = word.trim().toLowerCase();
    if (!w) { this.box.hidden = !this.box.hidden; this.paint(); return true; }
    if (w === 'prova' || w === 'test') { this.measure(); return true; }
    const e = effectNamed(w);
    if (!e) { this.say(`${it() ? 'Effetti' : 'Effects'}: ${EFFECTS.map((x) => label(x).toLowerCase()).join(', ')}`); return true; }
    this.set(e, !on[e]);
    this.say(this.can(e) ? `${label(e)}: ${on[e] ? (it() ? 'acceso' : 'on') : it() ? 'spento' : 'off'}` : `${label(e)}: ${it() ? 'con questa qualità non è attivo' : 'not active at this quality'}`);
    return true;
  }
  private set(e: Effect, yes: boolean): void { if (this.trial) return; on[e] = yes ? 1 : 0; this.paint(); }
  /** Con la Bassa ombre, occlusione dello schermo, riflessi e nebbia volumetrica non ci sono. */
  private can(e: Effect): boolean { const l = this.look(); return e === 'ombre' ? l.shadowMap > 0 : e === 'riflessi' ? l.mirror > 0 : e === 'nebbia' ? l.fog > 0 : true; }
  private paint(): void {
    this.box.querySelector('b')!.textContent = it() ? 'Effetti grafici' : 'Graphics effects'; this.box.querySelector('.row button')!.textContent = it() ? 'Misura i costi' : 'Measure costs';
    for (const [e, c] of this.boxes) { c.checked = on[e] > 0; c.disabled = !this.can(e) || !!this.trial; c.nextElementSibling!.textContent = label(e); }
  }

  measure(): void {
    if (this.trial) return;
    const queue = EFFECTS.filter((e) => this.can(e) && on[e]);
    if (!queue.length) return;
    this.say(it() ? 'Misuro ogni effetto acceso e spento: resta fermo, ci vogliono circa 30 secondi' : 'Measuring each effect on and off: stand still, it takes about 30 seconds');
    this.trial = { queue, e: queue.shift()!, was: 1, phase: 0, n: 0, got: [[], []], all: [], full: [] }; this.paint();
  }

  /** Disegna un fotogramma. Quando serve il tempo vero si aspetta la scheda grafica: gli fps da soli non bastano, lo schermo li blocca a 60. */
  draw(render: () => void, dt: number): void {
    const T = this.trial, open = !this.box.hidden, exact = !!T || (open && ++this.tick % 8 === 0), t0 = performance.now();
    render();
    if (exact) {
      const gl = (this.engine as unknown as { _gl: WebGL2RenderingContext })._gl;
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const cost = performance.now() - t0;
      if (T) this.step(T, cost); else { this.times.push(cost); if (this.times.length > 9) this.times.shift(); }
    }
    if (!open) return;
    this.span += dt; this.n++;
    if (this.span > 0.5) { this.read.textContent = T ? `${label(T.e)}…` : `${Math.round(this.n / this.span)} fps · ${ms(median(this.times))} ms`; this.span = this.n = 0; }
  }

  private step(T: NonNullable<Graphics['trial']>, cost: number): void {
    if (++T.n > WARM) T.got[T.phase].push(cost);
    if (T.n < WARM + TAKE) return;
    T.n = 0;
    if (T.phase === 0) { T.phase = 1; on[T.e] = 0; return; }
    const a = median(T.got[0]), b = median(T.got[1]);
    on[T.e] = T.was; T.all.push({ e: T.e, ms: a - b }); T.full.push(a);
    this.say(`${label(T.e)}: ${ms(Math.max(0, a - b))} ms (${it() ? 'da' : 'from'} ${Math.round(1000 / Math.max(b, 0.1))} ${it() ? 'a' : 'to'} ${Math.round(1000 / Math.max(a, 0.1))} fps ${it() ? 'possibili' : 'possible'})`);
    const next = T.queue.shift();
    if (next) { T.e = next; T.phase = 0; T.got = [[], []]; return; }
    const f = median(T.full), top = T.all.sort((x, y) => y.ms - x.ms).slice(0, 3).map((o) => label(o.e).toLowerCase()).join(', ');
    this.say(it() ? `Fotogramma intero: ${ms(f)} ms, per 60 fps servono meno di 16,7. I più cari: ${top}` : `Whole frame: ${ms(f)} ms, 60 fps needs less than 16.7. Most expensive: ${top}`);
    this.trial = null; this.paint();
  }
}
