// Passata illustrata: sezione del terreno, piastra, display, vista dall'alto con la direzione e traccia dell'ID.
// Usa la stessa simulazione della ricerca; serve alla guida.
import { findType, type DetectorModel } from '../shared/catalog';
import { IRON_MAX, respond, type Reading, type Target, type Weather } from '../shared/signal';
import { portraitUrl } from './art';
import type { Sound } from './audio';
import { el } from './dom';
import { t } from './i18n';

export interface SweepSetup {
  targets: Target[]; mineral: number; model: DetectorModel; weather?: Weather;
  /** direzione, scostamento laterale e metà lunghezza della passata (m) */
  dir: number; off: number; half: number;
  hidden?: boolean;
}
const MS = 2600;
const images = new Map<string, HTMLCanvasElement>();
/** Il pezzo coi colori di catalogo; la tela resta vuota finché le immagini non arrivano, poi avvisa con `load`. */
function image(type: string): HTMLCanvasElement {
  let i = images.get(type);
  if (!i) {
    const box = i = el('canvas', { width: 128, height: 128 }), { metal, rest, color } = portraitUrl(type), c = box.getContext('2d')!;
    images.set(type, i);
    void Promise.all([metal, rest].map((src) => { const m = new Image(); m.src = src; return m.decode().then(() => m); })).then(([m, r]) => {
      c.drawImage(m, 0, 0, 128, 128); c.globalCompositeOperation = 'overlay'; c.fillStyle = color; c.fillRect(0, 0, 128, 128);
      c.globalCompositeOperation = 'destination-in'; c.drawImage(m, 0, 0, 128, 128); c.globalCompositeOperation = 'source-over'; c.drawImage(r, 0, 0, 128, 128);
      box.dispatchEvent(new Event('load'));
    }, () => { /* senza immagine la passata si legge lo stesso */ });
  }
  return i;
}
export const idColor = (id: number): string => (id === 0 ? '#7f918f' : id <= IRON_MAX ? '#b0563c' : id < 60 ? '#d99a2e' : '#2f8f7a');

let playing: Sweep | null = null;
/** Una passata alla volta: due suoni insieme non si distinguono. */
export function stopSweeps(): void { playing?.stop(); }

export class Sweep {
  readonly root: HTMLElement;
  private canvas = el('canvas', { width: 640, height: 300, role: 'img' });
  private readings: Reading[] = [];
  private start = 0;
  private raf = 0;
  constructor(private sound: Sound, private title: string, private setup: () => SweepSetup) {
    this.canvas.setAttribute('aria-label', title);
    this.root = el('figure', { class: 'sweep' }, this.canvas, el('figcaption', {}, el('b', {}, title), el('button', { type: 'button', class: 'small', on: { click: () => this.play() } }, t('replay'))));
    this.refresh();
    for (const x of this.setup().targets) image(x.type).addEventListener('load', () => { if (this !== playing) this.draw(1); });
  }
  refresh(): void {
    const s = this.setup(), n = 160;
    this.readings = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 * s.half - s.half;
      this.readings.push(respond(s.targets, { x: Math.cos(s.dir) * u - Math.sin(s.dir) * s.off, z: Math.sin(s.dir) * u + Math.cos(s.dir) * s.off, dir: s.dir }, s.model, s.mineral, s.weather ?? 'sun'));
    }
    if (playing !== this) this.draw(1);
  }
  play(): void {
    playing?.stop();
    playing = this;
    this.sound.start();
    this.start = performance.now();
    const step = () => {
      const s = this.setup(), ms = performance.now() - this.start, k = ms / MS;
      if (!this.root.isConnected || ms > MS + s.model.response) return this.stop();
      // il suono arriva con il ritardo del modello
      const r = this.readings[Math.floor(((ms - s.model.response) / MS) * (this.readings.length - 1))];
      if (r) this.sound.signal(r.id, r.strength, r.good); else this.sound.quiet();
      this.draw(Math.min(1, k), r ?? null);
      this.raf = requestAnimationFrame(step);
    };
    step();
  }
  stop(): void { cancelAnimationFrame(this.raf); this.sound.quiet(); if (playing === this) playing = null; if (this.root.isConnected) this.draw(1); }

  /** Vista dall'alto: la passata ruota con la direzione scelta, i pezzi restano fermi. */
  private above(c: CanvasRenderingContext2D, s: SweepSetup, u: number): void {
    const X0 = 566, Y0 = 168, R = 58, M = R / 0.46, dx = Math.cos(s.dir), dz = Math.sin(s.dir);
    /** punto della passata a distanza `a` dal suo centro */
    const at = (a: number): [number, number] => [X0 + (dx * a - dz * s.off) * M, Y0 - (dz * a + dx * s.off) * M];
    c.save();
    c.beginPath(); c.arc(X0, Y0, R, 0, 7); c.fillStyle = s.mineral > 0.46 ? '#a9593a' : '#7a5638'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#173f47'; c.stroke(); c.clip();
    if (!s.hidden) for (const o of s.targets) { c.drawImage(image(o.type), X0 + o.x * M - 13, Y0 - o.z * M - 13, 26, 26); }
    const [ax, ay] = at(-s.half), [bx, by] = at(s.half), [px, py] = at(u);
    c.strokeStyle = '#fff4dd'; c.fillStyle = '#fff4dd'; c.lineWidth = 4; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
    // punta di freccia: da che parte va la piastra
    c.beginPath(); c.moveTo(bx + dx * 7, by - dz * 7); c.lineTo(bx - dx * 9 + dz * 9, by + dz * 9 + dx * 9); c.lineTo(bx - dx * 9 - dz * 9, by + dz * 9 - dx * 9); c.fill();
    c.strokeStyle = '#e08a35'; c.lineWidth = 5; c.beginPath(); c.arc(px, py, 0.13 * M, 0, 7); c.stroke();
    c.restore();
    c.fillStyle = '#173f47'; c.textAlign = 'left'; c.font = '700 20px "Trebuchet MS", system-ui, sans-serif'; c.fillText(t('fromAbove'), 412, 150);
    c.font = '800 32px "Trebuchet MS", system-ui, sans-serif'; c.fillText(`${Math.round((s.dir * 180) / Math.PI)}°`, 412, 186);
  }

  private draw(k: number, now?: Reading | null): void {
    const c = this.canvas.getContext('2d')!, W = 640, s = this.setup(), G = 96, B = 226, SPAN = 0.42;
    const X = (u: number) => 200 + (u / SPAN) * 190, Y = (d: number) => G + (d / 0.42) * (B - G);
    c.clearRect(0, 0, W, 300);
    c.fillStyle = '#dcebe6'; c.fillRect(0, 0, 400, G);
    const g = c.createLinearGradient(0, G, 0, B), red = s.mineral > 0.46;
    g.addColorStop(0, red ? '#a9593a' : '#7a5638'); g.addColorStop(1, red ? '#7c3b26' : '#4c3424');
    c.fillStyle = g; c.fillRect(0, G, 400, B - G);
    c.fillStyle = red ? '#d08a5a55' : '#c9a57a33';
    for (let i = 0; i < 46; i++) c.fillRect((i * 97) % 400, G + 6 + ((i * 53) % (B - G - 12)), 3, 2);
    c.fillStyle = '#6f9a45'; c.fillRect(0, G - 4, 400, 6);
    if (!s.hidden)
      for (const o of s.targets) {
        const u = o.x * Math.cos(s.dir) + o.z * Math.sin(s.dir), v = -o.x * Math.sin(s.dir) + o.z * Math.cos(s.dir) - s.off;
        // più il pezzo è lontano dal piano della passata, più è sbiadito
        c.globalAlpha = Math.max(0.3, 1 - Math.abs(v) * 4);
        const z = 34;
        c.drawImage(image(o.type), X(u) - z / 2, Y(o.depth) - z / 2 + 6, z, z);
        c.globalAlpha = 1;
      }
    const u = -s.half + k * 2 * s.half;
    c.strokeStyle = '#173f47'; c.lineWidth = 2; c.setLineDash([4, 5]); c.beginPath(); c.moveTo(X(-s.half), G - 12); c.lineTo(X(s.half), G - 12); c.stroke(); c.setLineDash([]);
    c.lineWidth = 5; c.beginPath(); c.moveTo(X(u), G - 14); c.lineTo(X(u) + 46, 8); c.stroke();
    c.fillStyle = '#173f47'; c.beginPath(); c.ellipse(X(u), G - 11, 34, 7, 0, 0, 7); c.fill(); c.fillStyle = '#e08a35'; c.beginPath(); c.ellipse(X(u), G - 13, 9, 4, 0, 0, 7); c.fill();
    // display
    const peak = this.readings.reduce((a, r) => (r.strength > a.strength ? r : a), this.readings[0]);
    const r = now === undefined ? peak : now;
    c.fillStyle = '#173f47'; c.beginPath(); c.roundRect(414, 8, 212, 96, 14); c.fill();
    c.fillStyle = '#e9f2dc'; c.beginPath(); c.roundRect(422, 16, 196, 80, 8); c.fill();
    c.fillStyle = idColor(r?.id ?? 0); c.font = '800 54px "Trebuchet MS", system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(r?.id ? String(r.id) : '--', 520, 68);
    for (let i = 0; i < 12; i++) { c.fillStyle = i / 12 < (r?.strength ?? 0) ? '#173f47' : '#c4d3c4'; c.fillRect(436 + i * 14.2, 78, 11, 12); }
    this.above(c, s, u);
    // traccia dell'ID lungo la passata
    const TX = (i: number) => 14 + (i / (this.readings.length - 1)) * 612, TY = (id: number) => 294 - (id / 99) * 56;
    c.fillStyle = '#f7efd8'; c.fillRect(0, 232, W, 68);
    c.fillStyle = '#b0563c22'; c.fillRect(0, TY(IRON_MAX), W, 300 - TY(IRON_MAX));
    const upto = Math.floor(k * (this.readings.length - 1));
    this.readings.forEach((q, i) => { if (i > upto || !q.strength) return; c.fillStyle = idColor(q.id); c.globalAlpha = 0.35 + 0.65 * Math.min(1, q.strength * 1.6); c.beginPath(); c.arc(TX(i), TY(q.id), 2.5 + 3 * q.strength, 0, 7); c.fill(); });
    c.globalAlpha = 1;
  }
}
export const sample = (type: string, depth: number, x = 0, z = 0, angle = 0.4, salt = 77): Target => ({ type: findType(type).key, x, z, depth, angle, salt });
